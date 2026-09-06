import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { canonicalEd25519PublicKey, canonicalJson } from "../services/ledgerPrimitives.js";

/* This mounts the production router.  The store deliberately enforces the two
 * receipt uniqueness constraints, while source/Guardian/Nucleus rows remain
 * mutable so each authorization and projection branch is exercised. */
const state = vi.hoisted(() => ({
  receipts: [] as any[], node: null as any, source: null as any, guardian: false,
  nucleus: false, queries: [] as any[],
}));
vi.mock("drizzle-orm", () => ({ sql: (strings: TemplateStringsArray, ...values: any[]) => ({ strings, values }) }));
vi.mock("../middleware/security.js", () => ({
  requireApiKey: (req: any, res: any, next: any) => req.headers["x-api-key"] === "machine-key" ? next() : res.status(401).json({ error: "invalid_api_key" }),
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers.authorization === "Bearer owner") { req.verifiedEmail = "owner@example.test"; req.verifiedIsAdmin = false; return next(); }
    if (req.headers.authorization === "Bearer admin") { req.verifiedEmail = "admin@example.test"; req.verifiedIsAdmin = true; return next(); }
    return res.status(401).json({ error: "authentication_required" });
  },
  requireAdmin: (req: any, res: any, next: any) => req.verifiedIsAdmin ? next() : res.status(403).json({ error: "admin_required" }),
  requireSuperAdmin: (req: any, res: any, next: any) => req.verifiedEmail === "global-admin@example.test" ? next() : res.status(403).json({ error: "super_admin_required" }),
}));
vi.mock("../services/agentActivityLedger.js", () => ({ appendLedgerEvent: vi.fn() }));
vi.mock("../services/agentActivityLedgerBootstrap.js", () => ({ ensureAgentActivityLedgerReady: vi.fn() }));
vi.mock("../services/piCommandLifecycle.js", () => ({ queuePiCommandInTransaction: vi.fn() }));
vi.mock("@workspace/db", () => ({
  fpePiNodes: {}, c2EdgePiBindingsTable: {}, c2EdgeDelegationsTable: {}, c2EdgeCommandRelaysTable: {},
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }), select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }) },
  pool: { query: vi.fn(async (text: string, values: any[] = []) => {
    state.queries.push({ text, values });
    if (text.startsWith("SELECT owner_email")) return { rows: [{ owner_email: "owner@example.test" }] };
    if (text.startsWith("SELECT * FROM c2e_bridge_nodes")) return { rows: state.node && state.node.project_id === values[0] && state.node.node_id === values[1] ? [state.node] : [] };
    if (text.includes("FROM c2e_bridge_nodes n LEFT JOIN")) {
      if (!state.node) return { rows: [] };
      const n = state.node, s = state.source;
      return { rows: [{ ...n, source_tenant_id:s?.tenant_id, source_project_id:s?.project_id, source_source_id:s?.source_id, source_key_id:s?.key_id, source_active:s?.active, source_revoked_at:s?.revoked_at, source_expires_at:s?.expires_at, source_public_key:s?.public_key, source_public_key_fingerprint:s?.public_key_fingerprint, last_ledger_event_at:null }] };
    }
    if (text.includes("FROM ai_ledger_sources")) return { rows: state.source ? [state.source] : [] };
    if (text.includes("FROM guardian_connections")) return { rows: state.guardian ? [{ id: 1 }] : [] };
    if (text.includes("FROM nucleus_field_receipts")) return { rows: state.nucleus ? [{ receipt_id: values[0] }] : [] };
    if (text.startsWith("SELECT receipt_id,component")) {
      return { rows: state.receipts.filter(r => r.project_id === values[0] && r.node_id === values[1] && r.receipt_id === values[2]) };
    }
    if (text.startsWith("INSERT INTO c2e_component_receipts")) {
      const [receipt_id, project_id, node_id, component, observed_at, expires_at, nonce_sha256, claims, signature] = values;
      if (state.receipts.some(r => r.project_id === project_id && r.node_id === node_id && (r.receipt_id === receipt_id || r.nonce_sha256 === nonce_sha256))) {
        const error: any = new Error("unique"); error.code = "23505"; throw error;
      }
      state.receipts.push({ receipt_id, project_id, node_id, component, observed_at, expires_at, nonce_sha256, claims, signature, revoked_at: null, created_at: new Date().toISOString() });
      return { rows: [] };
    }
    if (text.startsWith("UPDATE c2e_component_receipts")) {
      const row = state.receipts.find(r => r.project_id === values[0] && r.receipt_id === values[1] && !r.revoked_at);
      if (!row) return { rows: [] }; row.revoked_at = new Date().toISOString(); return { rows: [{ receipt_id: row.receipt_id }] };
    }
    if (text.includes('FROM c2e_component_receipts WHERE project_id=$1 AND node_id=$2 AND revoked_at IS NULL'))
      return { rows: state.receipts.filter(r => r.project_id === values[0] && r.node_id === values[1] && !r.revoked_at).reverse() };
    if (text.includes('FROM c2e_component_receipts WHERE project_id=$1 ORDER')) return { rows: state.receipts.filter(r => r.project_id === values[0]) };
    if (text.includes("SELECT EXISTS(SELECT 1 FROM c2e_pi_bindings")) return { rows: [{ active: false, delegated: false }] };
    return { rows: [] };
  }) },
}));

describe("C2 Edge component receipts", () => {
  let server: http.Server, base = "";
  const pair = crypto.generateKeyPairSync("ed25519");
  const other = crypto.generateKeyPairSync("ed25519");
  const key = canonicalEd25519PublicKey(String(pair.publicKey.export({ type: "spki", format: "pem" })));
  const hex = "a".repeat(64);
  const reset = () => {
    state.receipts.length = 0; state.guardian = true; state.nucleus = true;
    state.source = { tenant_id:"project:7", project_id:7, source_id:"c2-edge:edge-007", key_id:"c2-edge-key:edge-007", active:true, revoked_at:null, expires_at:null, public_key:key.canonicalPublicKeyPem, public_key_fingerprint:key.fingerprint };
    state.node = { project_id:7, node_id:"edge-007", capabilities:["WIREGUARD_DECLARED","FABRIC_DECLARED","NUCLEUS_LOCAL_INFERENCE_DECLARED"], wireguard_public_key_fingerprint:hex, last_verified_heartbeat_at:new Date().toISOString(), heartbeat_interval_seconds:60, ledger_source_id:state.source.source_id, ledger_key_id:state.source.key_id, key_fingerprint:key.fingerprint, public_key_pem:key.canonicalPublicKeyPem };
  };
  beforeAll(async () => {
    reset();
    const { c2EdgeRouter } = await import("./c2-edge.js");
    const app = express(); app.use(express.json()); app.use(c2EdgeRouter);
    server = http.createServer(app); await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>(r => server.close(() => r())));
  const post = (path: string, body: any, headers: any = {}) => fetch(base + path, { method:"POST", headers:{"content-type":"application/json", ...headers}, body:JSON.stringify(body) });
  const get = (path: string, headers: any = {}) => fetch(base + path, { headers });
  const receipt = (component = "WIREGUARD_SESSION", overrides: any = {}, signingKey = pair.privateKey) => {
    const claims: any = component === "GUARDIAN_FABRIC"
      ? { kind:component, pilotId:"pilot-7", partnerId:"partner-7", manifestDigest:hex, keyFingerprint:hex, ackMessageId:crypto.randomUUID() }
      : component === "NUCLEUS_LOCAL_INFERENCE"
        ? { kind:component, fieldNodeId:"field-7", credentialId:"cred-7", fieldReceiptId:crypto.randomUUID() }
        : { kind:component, publicKeyFingerprint:hex, attestedSessionActive:true };
    const body: any = { projectId:7, nodeId:"edge-007", receiptId:crypto.randomUUID(), component, observedAt:new Date().toISOString(), expiresAt:new Date(Date.now()+120_000).toISOString(), nonce:`nonce-${crypto.randomUUID()}`, claims, ...overrides };
    const signed = (({ projectId,nodeId,receiptId,component,observedAt,expiresAt,nonce,claims }) => ({ projectId,nodeId,receiptId,component,observedAt,expiresAt,nonce,claims }))(body);
    body.signature = crypto.sign(null, Buffer.from(canonicalJson(signed)), signingKey).toString("base64");
    return body;
  };
  const machine = { "x-api-key":"machine-key", "x-gp-node-id":"edge-007" };

  it("requires API key before parsing, node assertion, and a real Ed25519 signature", async () => {
    expect((await post("/bridge/v1/component-receipts", {})).status).toBe(401);
    expect((await post("/bridge/v1/component-receipts", receipt(), { "x-api-key":"machine-key", "x-gp-node-id":"other" })).status).toBe(401);
    expect((await post("/bridge/v1/component-receipts", receipt("WIREGUARD_SESSION", {}, other.privateKey), machine)).status).toBe(401);
    expect((await post("/bridge/v1/component-receipts", receipt("WIREGUARD_SESSION", { projectId:8 }), machine)).status).toBe(403);
  });

  it("ingests all narrow component kinds and records inactive source facts without accepting content", async () => {
    reset();
    for (const kind of ["GUARDIAN_FABRIC", "NUCLEUS_LOCAL_INFERENCE", "WIREGUARD_SESSION"])
      expect((await post("/bridge/v1/component-receipts", receipt(kind), machine)).status).toBe(201);
    for (const raw of [
      receipt("WIREGUARD_SESSION", { arbitrary:"no" }),
      receipt("WIREGUARD_SESSION", { rawContent:"secret" }),
      receipt("WIREGUARD_SESSION", { url:"https://untrusted.example/evidence" }),
      receipt("WIREGUARD_SESSION", { claims:{ kind:"WIREGUARD_SESSION", publicKeyFingerprint:hex, attestedSessionActive:true, source:"spiderclaw" } }),
      receipt("WIREGUARD_SESSION", { claims:{ kind:"WIREGUARD_SESSION", publicKeyFingerprint:hex, attestedSessionActive:true, remediation:"x" } }),
    ]) expect((await post("/bridge/v1/component-receipts", raw, machine)).status).toBe(400);
    expect(state.receipts).toHaveLength(3);
  });

  it("rejects stale/future/expired timestamps and does so before nonce storage", async () => {
    reset();
    for (const body of [
      receipt("WIREGUARD_SESSION", { observedAt:"2020-01-01T00:00:00.000Z" }),
      receipt("WIREGUARD_SESSION", { observedAt:new Date(Date.now()+301_000).toISOString() }),
      receipt("WIREGUARD_SESSION", { expiresAt:new Date(Date.now()-1).toISOString() }),
    ]) expect((await post("/bridge/v1/component-receipts", body, machine)).status).toBe(400);
    expect(state.receipts).toHaveLength(0);
  });

  it("rejects cryptographically valid undeclared control receipts before nonce storage", async () => {
    for (const [component, capability] of [
      ["GUARDIAN_FABRIC", "FABRIC_DECLARED"],
      ["NUCLEUS_LOCAL_INFERENCE", "NUCLEUS_LOCAL_INFERENCE_DECLARED"],
      ["WIREGUARD_SESSION", "WIREGUARD_DECLARED"],
    ]) {
      reset();
      state.node.capabilities = state.node.capabilities.filter((c: string) => c !== capability);
      if (component === "WIREGUARD_SESSION") state.node.wireguard_public_key_fingerprint = null;
      expect((await post("/bridge/v1/component-receipts", receipt(component), machine)).status).toBe(403);
      expect(state.receipts).toHaveLength(0);
    }
  });

  it("does not activate a legacy stored receipt after its capability is undeclared", async () => {
    reset();
    const body = receipt("WIREGUARD_SESSION");
    await post("/bridge/v1/component-receipts", body, machine);
    state.node.capabilities = [];
    state.node.wireguard_public_key_fingerprint = null;
    const status: any = await (await get("/bridge/v1/projects/7/status", { authorization:"Bearer owner" })).json();
    expect(status.nodes[0].bindings.wireguard).toMatchObject({ receiptObserved:true, active:false, inactiveReason:"component_not_declared_or_eligible" });
  });

  it("is idempotent only for the same receipt ID and rejects nonce replay", async () => {
    reset(); const first = receipt();
    expect((await post("/bridge/v1/component-receipts", first, machine)).status).toBe(201);
    expect((await post("/bridge/v1/component-receipts", first, machine)).status).toBe(200);
    expect((await post("/bridge/v1/component-receipts", receipt("WIREGUARD_SESSION", { receiptId:first.receiptId }), machine)).status).toBe(409);
    expect((await post("/bridge/v1/component-receipts", receipt("WIREGUARD_SESSION", { nonce:first.nonce }), machine)).status).toBe(409);
  });

  it("requires an active exact ledger source and fresh verified heartbeat", async () => {
    for (const mutate of [
      () => { state.source = null; }, () => { state.source.active = false; }, () => { state.source.revoked_at = new Date().toISOString(); },
      () => { state.source.expires_at = new Date(0).toISOString(); }, () => { state.source.public_key_fingerprint = "b".repeat(64); },
      () => { state.source.project_id = 8; }, () => { state.source.source_id = "other-source"; },
      () => { state.source.key_id = "other-key"; }, () => { state.node.last_verified_heartbeat_at = new Date(Date.now()-181_000).toISOString(); },
    ]) { reset(); mutate(); expect((await post("/bridge/v1/component-receipts", receipt(), machine)).status).toBe(403); }
  });

  it("projects Guardian and Nucleus only from pinned verified/current source rows", async () => {
    reset(); state.guardian = false;
    expect((await (await post("/bridge/v1/component-receipts", receipt("GUARDIAN_FABRIC"), machine)).json()).inactiveReason).toMatch(/guardian_connection/);
    reset(); state.nucleus = false;
    expect((await (await post("/bridge/v1/component-receipts", receipt("NUCLEUS_LOCAL_INFERENCE"), machine)).json()).inactiveReason).toMatch(/nucleus_chain/);
    reset();
    expect((await (await post("/bridge/v1/component-receipts", receipt("GUARDIAN_FABRIC"), machine)).json()).active).toBe(true);
    expect((await (await post("/bridge/v1/component-receipts", receipt("NUCLEUS_LOCAL_INFERENCE"), machine)).json()).active).toBe(true);
  });

  it("keeps WireGuard attestation distinct from transport verification and admin revocation immediate", async () => {
    reset();
    const body = receipt(); expect((await post("/bridge/v1/component-receipts", body, machine)).status).toBe(201);
    expect((await post(`/bridge/v1/projects/7/component-receipts/${body.receiptId}/revoke`, {}, { authorization:"Bearer owner" })).status).toBe(403);
    const before: any = await (await get("/bridge/v1/projects/7/status", { authorization:"Bearer owner" })).json();
    expect(before.nodes[0].bindings.wireguard).toMatchObject({ declared:true, receiptObserved:true, active:true, transportVerified:false });
    expect((await post(`/bridge/v1/projects/7/component-receipts/${body.receiptId}/revoke`, {}, { authorization:"Bearer admin" })).status).toBe(200);
    const after: any = await (await get("/bridge/v1/projects/7/status", { authorization:"Bearer owner" })).json();
    expect(after.nodes[0].bindings.wireguard).toMatchObject({ receiptObserved:false, active:false, inactiveReason:"no_current_component_receipt" });
    expect((await get("/bridge/v1/projects/7/component-receipts", { authorization:"Bearer owner" })).status).toBe(200);
  });
});