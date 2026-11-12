import * as crypto from "node:crypto";
import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type NextFunction, type Request, type Response } from "express";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalFieldEvent } from "@guardian-posse/nucleus-sdk";

type Row = Record<string, any>;
const state = { nodes: new Map<string, Row>(), credentials: new Map<string, Row>(), receipts: [] as Row[], fail: false };
const result = (rows: Row[] = []) => ({ rowCount: rows.length, rows });

async function query(sql: string, values: any[] = []) {
  if (state.fail) throw new Error("database offline");
  if (sql.startsWith("CREATE TABLE") || ["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return result();
  if (sql.includes("pg_advisory_xact_lock")) return result();
  if (sql.startsWith("INSERT INTO nucleus_field_nodes")) {
    const [nodeId, nodeLabel, mode, platform, credentialId, ownerId] = values;
    if (state.nodes.has(nodeId) || [...state.nodes.values()].some(n => n.current_credential_id === credentialId)) throw Object.assign(new Error("duplicate"), { code: "23505" });
    state.nodes.set(nodeId, { node_id: nodeId, node_label: nodeLabel, mode, platform, current_credential_id: credentialId, owner_id: ownerId, active: true, last_heartbeat_sequence: 0, last_receipt_sequence: 0 });
    return result();
  }
  if (sql.startsWith("INSERT INTO nucleus_field_credentials")) {
    const [credentialId, nodeId, publicKey, fingerprint] = values;
    if (state.credentials.has(credentialId)) throw Object.assign(new Error("duplicate"), { code: "23505" });
    state.credentials.set(credentialId, { credential_id: credentialId, node_id: nodeId, public_key: publicKey, public_key_fingerprint: fingerprint, active: true });
    return result();
  }
  if (sql.startsWith("SELECT current_credential_id")) {
    const node = state.nodes.get(values[0]);
    return result(node ? [node] : []);
  }
  if (sql.startsWith("UPDATE nucleus_field_credentials SET active=false")) {
    const credential = state.credentials.get(values[0]);
    if (credential) credential.active = false;
    return result(credential ? [credential] : []);
  }
  if (sql.startsWith("UPDATE nucleus_field_nodes SET current_credential_id")) {
    const node = state.nodes.get(values[0]); if (node) Object.assign(node, { current_credential_id: values[1], active: true, revoked_at: null });
    return result(node ? [node] : []);
  }
  if (sql.startsWith("WITH n AS")) {
    const node = state.nodes.get(values[0]); if (!node) return result();
    node.active = false; const credential = state.credentials.get(node.current_credential_id); if (credential) credential.active = false;
    return result(credential ? [credential] : []);
  }
  if (sql.startsWith("SELECT n.*,c.public_key")) {
    const node = state.nodes.get(values[0]); const credential = node && state.credentials.get(node.current_credential_id);
    return result(node && credential && node.current_credential_id === values[1] && node.active && credential.active ? [{ ...node, ...credential }] : []);
  }
  if (sql.startsWith("SELECT hub_chain_tag")) {
    return result(state.receipts.filter(r => r.node_id === values[0]).sort((a, b) => b.sequence - a.sequence).slice(0, 1));
  }
  if (sql.startsWith("SELECT receipt_id,hub_chain_tag,node_signature")) {
    return result(state.receipts.filter(r => r.node_id === values[0] && r.sequence === values[1]));
  }
  if (sql.startsWith("INSERT INTO nucleus_field_receipts")) {
    const keys = ["receipt_id", "node_id", "credential_id", "public_key_fingerprint", "source_receipt_id", "sequence", "type", "session_id", "chain_head", "block_count", "original_bytes", "compression_ratio", "chain_valid", "failed_blocks", "codebook_artifact_digest", "runtime_version", "event_ts", "node_signature", "previous_hub_tag", "hub_chain_tag"];
    const row = Object.fromEntries(keys.map((key, index) => [key, values[index]]));
    if (state.receipts.some(r => r.node_id === row.node_id && (r.sequence === row.sequence || r.source_receipt_id === row.source_receipt_id))) throw Object.assign(new Error("duplicate"), { code: "23505" });
    state.receipts.push(row); return result();
  }
  if (sql.startsWith("UPDATE nucleus_field_nodes SET last_heartbeat")) {
    const node = state.nodes.get(values[0]);
    if (node) Object.assign(node, {
      last_heartbeat_sequence: values[1],
      last_heartbeat_signature: values[8],
      last_heartbeat_event_digest: values[9],
    });
    return result(node ? [node] : []);
  }
  if (sql.startsWith("UPDATE nucleus_field_nodes SET last_receipt")) {
    const node = state.nodes.get(values[0]); if (node) Object.assign(node, { last_receipt_sequence: values[1] }); return result(node ? [node] : []);
  }
  if (sql.includes("FROM nucleus_field_nodes WHERE")) return result(state.nodes.has(values[0]) ? [state.nodes.get(values[0])!] : []);
  if (sql.includes("FROM nucleus_field_receipts")) return result(state.receipts);
  return result([...state.nodes.values()]);
}

vi.mock("@workspace/db", () => ({
  pool: { query, connect: async () => ({ query, release: vi.fn() }) },
}));
vi.mock("./pi-telemetry.js", () => ({
  requirePiTelemetryOwner: (req: Request, _res: Response, next: NextFunction) => {
    (req as any).piTelemetryOwnerId = "clerk:verified-test-owner";
    next();
  },
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) => (req as any).actor ? next() : res.status(401).json({ error: "Unauthorized" }),
  requireAdmin: (req: Request, res: Response, next: NextFunction) => (req as any).actor === "admin" ? next() : res.status(403).json({ error: "Forbidden" }),
  requireSuperAdmin: (req: Request, res: Response, next: NextFunction) => (req as any).actor === "super-admin" ? next() : res.status(403).json({ error: "Super-admin access required." }),
}));

const { default: router } = await import("./nucleus-field.js");
let server: Server;
let baseUrl = "";
beforeEach(() => {
  state.nodes.clear(); state.credentials.clear(); state.receipts.length = 0; state.fail = false;
  process.env.NUCLEUS_FIELD_CHAIN_KEY = "test-chain-key";
});
const ready = new Promise<void>((resolve) => {
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { (req as any).actor = req.header("x-actor"); next(); });
  app.use(router); server = http.createServer(app);
  server.listen(0, "127.0.0.1", () => { baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; resolve(); });
});
afterAll(async () => { await ready; await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });

async function call(path: string, body?: unknown, actor?: string) {
  await ready;
  const response = await fetch(`${baseUrl}${path}`, { method: "POST", headers: { "content-type": "application/json", ...(actor ? { "x-actor": actor } : {}) }, body: JSON.stringify(body) });
  const raw = await response.text();
  try {
    return { status: response.status, body: JSON.parse(raw) };
  } catch {
    throw new Error(`Expected JSON from ${path}, received HTTP ${response.status}: ${raw.slice(0, 500)}`);
  }
}
function enrollment(pair: crypto.KeyPairSyncResult<string, string>, credentialId = "cred-1") {
  return { nodeId: "node-1", nodeLabel: "Field Node", mode: "encoder", credentialId, publicKey: pair.publicKey };
}
function signed(event: "heartbeat" | "receipt", privateKey: string, values: Row): Row {
  const body = { ...values, signature: "" };
  body.signature = crypto.sign(null, Buffer.from(canonicalFieldEvent(event, body)), privateKey).toString("base64");
  return body;
}
const heartbeat = (privateKey: string, credentialId = "cred-1", sequence = 1) => signed("heartbeat", privateKey, { nodeId: "node-1", credentialId, sequence, ts: new Date().toISOString(), nodeLabel: "Field Node", mode: "encoder", uptimeMs: 1, sessionsTotal: 1, blocksTotal: 1, lastChainHead: "a".repeat(64) });
const receipt = (privateKey: string, credentialId = "cred-1", sequence = 1) => signed("receipt", privateKey, { nodeId: "node-1", credentialId, sequence, ts: new Date().toISOString(), type: "ENCODER-CRTA", sourceReceiptId: `source-${sequence}`, sessionId: "session-1", chainHead: "b".repeat(64), blockCount: 1, originalBytes: 4 });

describe("Nucleus Field request authentication", () => {
  it("accepts enrolled legacy events through the canonical verifier and reconciles exact retries across paths", async () => {
    const pair = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" },
      privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    await call("/nucleus/field/enroll", enrollment(pair), "admin");
    const event = heartbeat(pair.privateKey);
    expect((await call("/neurpac/field/heartbeat", event)).status).toBe(200);
    const heartbeatRetry = await call("/nucleus/field/heartbeat", event);
    expect(heartbeatRetry.status).toBe(200);
    expect(heartbeatRetry.body.idempotentReplay).toBe(true);
    const evidence = receipt(pair.privateKey);
    const accepted = await call("/neurpac/field/receipt", evidence);
    expect(accepted.status).toBe(200);
    const retry = await call("/nucleus/field/receipt", evidence);
    expect(retry.status).toBe(200);
    expect(retry.body.receiptId).toBe(accepted.body.receiptId);
    expect(retry.body.idempotentReplay).toBe(true);
    expect(state.receipts).toHaveLength(1);
    expect(state.nodes.size).toBe(1);
  });
  it("rejects malformed, unenrolled, tampered, out-of-order and revoked legacy events", async () => {
    const pair = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" },
      privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    for (const event of ["heartbeat", "receipt"]) {
      expect((await call(`/neurpac/field/${event}`, {})).status).toBe(400);
    }
    const first = heartbeat(pair.privateKey);
    expect((await call("/neurpac/field/heartbeat", first)).status).toBe(401);
    await call("/nucleus/field/enroll", enrollment(pair), "admin");
    expect((await call("/neurpac/field/heartbeat", { ...first, uptimeMs: 999999 })).status).toBe(401);
    expect((await call("/neurpac/field/receipt", { ...receipt(pair.privateKey), originalBytes: 999999 })).status).toBe(401);
    expect((await call("/neurpac/field/heartbeat", first)).status).toBe(200);
    expect((await call("/neurpac/field/heartbeat", heartbeat(pair.privateKey, "cred-1", 2))).status).toBe(200);
    expect((await call("/neurpac/field/heartbeat", first)).status).toBe(409);
    await call("/nucleus/field/revoke", { nodeId: "node-1" }, "admin");
    expect((await call("/neurpac/field/heartbeat", heartbeat(pair.privateKey, "cred-1", 3))).status).toBe(401);
    expect((await call("/neurpac/field/receipt", receipt(pair.privateKey))).status).toBe(401);
  });
  it("does not add legacy aliases for enrollment, lifecycle or private reads", async () => {
    await ready;
    for (const action of ["enroll", "enroll-mine", "register-node", "rotate", "revoke", "nodes", "telemetry-mine"]) {
      const response = await fetch(`${baseUrl}/neurpac/field/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      expect(response.status).toBe(404);
      await response.text();
    }
    expect(state.nodes.size).toBe(0);
    expect(state.credentials.size).toBe(0);
  });
  function macEnrollment(pair: { publicKey: crypto.KeyObject; privateKey: crypto.KeyObject }) {
    const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    return { version: 1, nodeId: "node-1", nodeLabel: "Mac Encoder", mode: "encoder",
      credentialId: "cred-1", publicKeyPem,
      fingerprint: crypto.createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex") };
  }
  it("requires administrator approval and rejects client-supplied ownership", async () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const request = macEnrollment(pair);
    expect((await call("/nucleus/field/enroll-mine", request)).status).toBe(401);
    expect((await call("/nucleus/field/enroll-mine", request, "member")).status).toBe(403);
    expect((await call("/nucleus/field/enroll-mine", { ...request, ownerId: "other-owner" }, "admin")).status).toBe(400);
    expect(state.nodes.size).toBe(0);
  });
  it("binds the existing public key to the verified owner and accepts signed publisher events", async () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const request = macEnrollment(pair);
    expect((await call("/nucleus/field/enroll-mine", request, "admin")).status).toBe(200);
    expect(state.nodes.get("node-1")?.owner_id).toBe("clerk:verified-test-owner");
    const privateKey = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect((await call("/nucleus/field/heartbeat", heartbeat(privateKey))).status).toBe(200);
    expect((await call("/nucleus/field/receipt", receipt(privateKey))).status).toBe(200);
    expect((await call("/nucleus/field/enroll-mine", request, "admin")).status).toBe(409);
    expect(state.nodes.get("node-1")?.owner_id).toBe("clerk:verified-test-owner");
  });
  it("rejects mismatched fingerprints and private PEM without enrollment", async () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const request = macEnrollment(pair);
    expect((await call("/nucleus/field/enroll-mine", { ...request, fingerprint: "0".repeat(64) }, "admin")).status).toBe(400);
    expect((await call("/nucleus/field/enroll-mine", { ...request,
      publicKeyPem: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString() }, "admin")).status).toBe(400);
    expect(state.nodes.size).toBe(0);
  });
  it("denies anonymous/non-admin enrollment and all reads", async () => {
    const pair = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" }, privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    expect((await call("/nucleus/field/enroll", enrollment(pair))).status).toBe(401);
    expect((await call("/nucleus/field/enroll", enrollment(pair), "user")).status).toBe(403);
    expect((await call("/nucleus/field/nodes", undefined)).status).toBe(401);
  });
  it("enrolls once, authenticates real Ed25519 events, and keeps sequences independent", async () => {
    const pair = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" }, privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    expect((await call("/nucleus/field/enroll", enrollment(pair), "admin")).status).toBe(200);
    expect((await call("/nucleus/field/enroll", enrollment(pair), "admin")).status).toBe(409);
    const firstHeartbeat = heartbeat(pair.privateKey);
    const firstReceipt = receipt(pair.privateKey);
    expect((await call("/nucleus/field/heartbeat", firstHeartbeat)).status).toBe(200);
    const accepted = await call("/nucleus/field/receipt", firstReceipt);
    expect(accepted.status).toBe(200); expect(accepted.body.nodeSignatureVerification).toBe("verified_ed25519");
    expect(accepted.body.hubChainVerification).toBe("hub_chain_tag_created");
    expect(state.receipts[0].public_key_fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(state.receipts[0].hub_chain_tag).not.toBe(state.receipts[0].node_signature);
    expect((await call("/nucleus/field/heartbeat", firstHeartbeat)).body.idempotentReplay).toBe(true);
    expect((await call("/nucleus/field/receipt", firstReceipt)).body.idempotentReplay).toBe(true);
    expect((await call("/nucleus/field/heartbeat", heartbeat(pair.privateKey, "cred-1", 3))).status).toBe(409);
    expect((await call("/nucleus/field/receipt", receipt(pair.privateKey, "cred-1", 3))).status).toBe(409);
  });
  it("rejects wrong, stale, revoked, and unallowlisted signed traffic", async () => {
    const pair = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" }, privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    const other = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" }, privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    await call("/nucleus/field/enroll", enrollment(pair), "admin");
    expect((await call("/nucleus/field/heartbeat", heartbeat(other.privateKey))).status).toBe(401);
    expect((await call("/nucleus/field/heartbeat", { ...heartbeat(pair.privateKey), unexpected: true })).status).toBe(400);
    expect((await call("/nucleus/field/revoke", { nodeId: "node-1" }, "admin")).status).toBe(200);
    expect((await call("/nucleus/field/heartbeat", heartbeat(pair.privateKey))).status).toBe(401);
  });
  it("retains credential provenance across rotation and fails closed on database errors", async () => {
    const first = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" }, privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    const second = crypto.generateKeyPairSync("ed25519", { publicKeyEncoding: { format: "pem", type: "spki" }, privateKeyEncoding: { format: "pem", type: "pkcs8" } });
    await call("/nucleus/field/enroll", enrollment(first), "admin");
    await call("/nucleus/field/receipt", receipt(first.privateKey));
    const oldFingerprint = state.receipts[0].public_key_fingerprint;
    expect((await call("/nucleus/field/rotate", enrollment(second, "cred-2"), "admin")).status).toBe(200);
    expect((await call("/nucleus/field/heartbeat", heartbeat(first.privateKey, "cred-1"))).status).toBe(401);
    expect((await call("/nucleus/field/heartbeat", heartbeat(second.privateKey, "cred-2", 1))).status).toBe(200);
    const rotatedReceipt = receipt(second.privateKey, "cred-2", 2);
    expect((await call("/nucleus/field/receipt", rotatedReceipt)).status).toBe(200);
    expect((await call("/nucleus/field/receipt", rotatedReceipt)).body.idempotentReplay).toBe(true);
    expect(state.receipts[0].public_key_fingerprint).toBe(oldFingerprint);
    state.fail = true;
    expect((await call("/nucleus/field/heartbeat", heartbeat(second.privateKey, "cred-2", 2))).status).toBe(503);
  });
});