import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

/* This deliberately mounts the production router.  The small stateful store
 * models the unique ticket/nonce constraints needed by boundary tests. */
const state = vi.hoisted(() => ({ tickets: [] as any[], queries: [] as any[] }));
vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
  pool: {
    query: vi.fn(async (text: string, values: any[] = []) => {
      state.queries.push({ text, values });
      if (text.startsWith("SELECT owner_email")) return { rows: [{ owner_email: "owner@example.test" }] };
      if (text.startsWith("INSERT INTO c2e_bridge_enrollment_tickets")) {
        state.tickets.push({ hash: values[0], projectId: values[1], nodeId: values[2] }); return { rows: [] };
      }
      return { rows: [] };
    }),
    connect: vi.fn(),
  },
}));
vi.mock("drizzle-orm", () => ({ sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }) }));
vi.mock("../middleware/security.js", () => ({
  requireApiKey: (req: any, res: any, next: any) => req.headers["x-api-key"] === "machine-key" ? next() : res.status(401).json({ error: "invalid_api_key" }),
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers.authorization === "Bearer owner") { req.verifiedEmail = "owner@example.test"; req.verifiedIsAdmin = false; return next(); }
    if (req.headers.authorization === "Bearer admin") { req.verifiedEmail = "admin@example.test"; req.verifiedIsAdmin = true; return next(); }
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  },
  requireAdmin: (req: any, res: any, next: any) =>
    req.verifiedIsAdmin === true ? next() : res.status(403).json({ error: "admin_required" }),
  requireSuperAdmin: (req: any, res: any, next: any) =>
    req.verifiedEmail === "global-admin@example.test" ? next() : res.status(403).json({ error: "super_admin_required" }),
}));
vi.mock("../services/agentActivityLedger.js", () => ({ appendLedgerEvent: vi.fn(), canonicalJson: (v: any) => JSON.stringify(v) }));

describe("C2 Edge bridge endpoint security", () => {
  let server: http.Server, base = "";
  beforeAll(async () => {
    const { c2EdgeRouter } = await import("./c2-edge.js");
    const app = express(); app.use(express.json()); app.use("/c2edge", c2EdgeRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/c2edge`;
  });
  afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
  const post = async (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

  it("permits the verified owner and stores only an enrollment-token hash", async () => {
    const res = await post("/bridge/v1/projects/7/enrollment-tickets", { nodeId: "edge-007" }, { authorization: "Bearer owner" });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.enrollmentTicket).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(state.tickets).toHaveLength(1);
    expect(state.tickets[0].hash).toBe(crypto.createHash("sha256").update(body.enrollmentTicket).digest("hex"));
    expect(JSON.stringify(state.queries)).not.toContain(body.enrollmentTicket);
  });

  it("denies unauthenticated owners and applies outer machine authentication before heartbeat parsing", async () => {
    expect((await post("/bridge/v1/projects/7/enrollment-tickets", { nodeId: "edge-008" })).status).toBe(401);
    expect((await post("/bridge/v1/heartbeat", { malformed: true })).status).toBe(401);
  });

  it("uses real canonical Ed25519 SPKI material in the production primitive", async () => {
    const { canonicalEd25519PublicKey } = await import("../services/ledgerPrimitives.js");
    const pair = crypto.generateKeyPairSync("ed25519");
    const publicPem = String(pair.publicKey.export({ type: "spki", format: "pem" }));
    expect(canonicalEd25519PublicKey(publicPem).canonicalPublicKeyPem).toContain("BEGIN PUBLIC KEY");
    const privatePem = String(pair.privateKey.export({ type: "pkcs8", format: "pem" }));
    expect(() => canonicalEd25519PublicKey(privatePem)).toThrow();
  });

  it("applies identical active-source criteria to valid, revoked, expired, fingerprint and key mismatches", async () => {
    const { bridgeLedgerSourceAccepted } = await import("./c2-edge.js");
    const { canonicalEd25519PublicKey } = await import("../services/ledgerPrimitives.js");
    const first = crypto.generateKeyPairSync("ed25519"), second = crypto.generateKeyPairSync("ed25519");
    const key = canonicalEd25519PublicKey(String(first.publicKey.export({ type: "spki", format: "pem" })));
    const other = canonicalEd25519PublicKey(String(second.publicKey.export({ type: "spki", format: "pem" })));
    const node = { project_id:7,ledger_source_id:"c2-edge:edge-007",ledger_key_id:"c2-edge-key:edge-007",key_fingerprint:key.fingerprint,public_key_pem:key.canonicalPublicKeyPem };
    const source = { tenant_id:"project:7",project_id:7,source_id:node.ledger_source_id,key_id:node.ledger_key_id,active:true,revoked_at:null,expires_at:null,public_key:key.canonicalPublicKeyPem,public_key_fingerprint:key.fingerprint };
    expect(bridgeLedgerSourceAccepted(node, source)).toBe(true);
    expect(bridgeLedgerSourceAccepted(node, { ...source, active:false })).toBe(false);
    expect(bridgeLedgerSourceAccepted(node, { ...source, revoked_at:new Date().toISOString() })).toBe(false);
    expect(bridgeLedgerSourceAccepted(node, { ...source, expires_at:new Date(0).toISOString() })).toBe(false);
    expect(bridgeLedgerSourceAccepted(node, { ...source, public_key_fingerprint:other.fingerprint })).toBe(false);
    expect(bridgeLedgerSourceAccepted(node, { ...source, public_key:other.canonicalPublicKeyPem })).toBe(false);
  });
});