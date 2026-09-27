import crypto from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  saveCapture: vi.fn(),
  getCapture: vi.fn(),
  listCaptures: vi.fn(),
  queueNotice: vi.fn(),
  getCampaign: vi.fn(),
  listActive: vi.fn(),
  bindActive: vi.fn(),
  listLifecycle: vi.fn(),
  clerkUserId: "customer-a",
  piAdmin: true,
}));

vi.mock("@workspace/db", () => ({ pool: { query: mocks.query } }));
vi.mock("@clerk/express", () => ({ getAuth: () => ({ userId: mocks.clerkUserId }) }));
vi.mock("../services/pi2CaptureStore.js", () => ({
  savePi2Capture: mocks.saveCapture,
  getPi2Capture: mocks.getCapture,
  listPi2Captures: mocks.listCaptures,
}));
vi.mock("../services/pi2ZapierNotice.js", () => ({
  queuePi2EvidenceZapierNotice: mocks.queueNotice,
}));
vi.mock("../services/pentestCampaignGovernance.js", () => ({
  ensurePentestCampaignTables: vi.fn(),
  getCampaign: mocks.getCampaign,
}));
vi.mock("../services/pi2ActiveCampaignBinding.js", () => ({
  listPi2ActiveCampaignBindings: mocks.listActive,
  bindPi2ActiveCampaign: mocks.bindActive,
}));
vi.mock("../services/pentestPiLifecycle.js", () => ({
  listAndVerifyPiLifecycle: mocks.listLifecycle,
  PI_LIFECYCLE_VERIFICATION_LIMIT: 100,
}));
vi.mock("../middleware/piOperatorAdmin.js", () => ({
  requirePiGlobalOperatorAdmin: (_req: unknown, res: any, next: () => void) => {
    if (mocks.piAdmin) next();
    else res.status(403).json({ error: "admin_required" });
  },
}));

import {
  pi2EvidenceRouter,
  pi2EvidenceSigningPayload,
  pi2EvidenceZapierEnvKey,
  validPi2FindingMetadata,
} from "./pi2-evidence.js";

const DOMAIN = "GP-PI2-EVIDENCE-v1\0";
const keyPair = crypto.generateKeyPairSync("ed25519");
const publicKeyPem = keyPair.publicKey.export({ type: "spki", format: "pem" }).toString();
const bytes = Buffer.from("pcap test bytes");
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
let server: Server;
let baseUrl = "";
let evidenceRow: Record<string, unknown> | null;
let nodeKeys: Array<Record<string, unknown>>;
let boundOwnerId = "owner-a";
let saveCallCount = 0;

function makeReceipt(
  type: "pcap" | "finding" = "pcap",
  opts: { nonce?: string; ownerId?: string; metadata?: Record<string, unknown> } = {},
) {
  const metadata = type === "finding" ? (opts.metadata ?? {
    kind: "operator-observation",
    severity: "low",
    summary: "Operator observed a device response",
    details: "The Pi reported a response during a passive collection.",
    observedAt: new Date().toISOString(),
    evidenceSha256: null,
  }) : null;
  const findingBytes = metadata ? Buffer.from(JSON.stringify(metadata)) : bytes;
  const payload = {
    version: 1 as const,
    algorithm: "Ed25519" as const,
    nodeId: "node-a",
    keyId: "key-node-a",
    campaignId: "campaign-a",
    type,
    filename: type === "pcap" ? "capture.pcap" : null,
    sha256: type === "pcap" ? sha256 : crypto.createHash("sha256").update(
      // The signed schema hashes canonical JSON, independent of input property order.
      type === "finding" ? canonicalFinding(metadata!) : findingBytes,
    ).digest("hex"),
    sizeBytes: type === "pcap" ? bytes.length : Buffer.byteLength(canonicalFinding(metadata!)),
    issuedAt: new Date().toISOString(),
    nonce: opts.nonce ?? "abcdef1234567890",
    metadata,
  };
  const signature = crypto.sign(
    null,
    Buffer.from(DOMAIN + pi2EvidenceSigningPayload(payload)),
    keyPair.privateKey,
  ).toString("base64");
  return { ...payload, signature, ...(opts.ownerId ? { ownerId: opts.ownerId } : {}) };
}

function canonicalFinding(value: Record<string, unknown>): string {
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${JSON.stringify(value[key])}`).join(",")}}`;
}

async function post(path: string, receipt: Record<string, unknown>, body?: Buffer) {
  const headers: Record<string, string> = {};
  let requestBody: BodyInit;
  if (path.endsWith("/upload")) {
    headers["content-type"] = "application/octet-stream";
    headers["x-gp-pi2-evidence"] = Buffer.from(JSON.stringify(receipt)).toString("base64url");
    requestBody = body ?? bytes;
  } else {
    headers["content-type"] = "application/json";
    requestBody = JSON.stringify(receipt);
  }
  const response = await fetch(`${baseUrl}${path}`, { method: "POST", headers, body: requestBody });
  return { response, body: await response.json() as Record<string, unknown> };
}

describe("Pi2 signed evidence intake", () => {
  const ownerZapierEnvKey = pi2EvidenceZapierEnvKey("owner-a");

  beforeEach(async () => {
    delete process.env[ownerZapierEnvKey];
    evidenceRow = null;
    boundOwnerId = "owner-a";
    mocks.clerkUserId = "customer-a";
    mocks.piAdmin = true;
    saveCallCount = 0;
    nodeKeys = [{
      key_id: "key-node-a",
      node_id: "node-a",
      public_node_id: "node-a",
      public_key_id: "key-node-a",
      owner_id: "owner-a",
      public_key_pem: publicKeyPem,
      algorithm: "Ed25519",
      status: "active",
    }];
    mocks.query.mockReset().mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (/CREATE TABLE IF NOT EXISTS/.test(sql)) return { rows: [], rowCount: 0 };
      if (/FROM pi2_campaign_owner_bindings b/.test(sql)) {
        return { rows: values[0] === "clerk:customer-a" ? [{
          campaign_id: "campaign-a", mode: "passive", status: "approved",
          authorization_confirmed: true, operator_approved: true,
          allowed_hostnames: ["gpcybersecurity.com"], window_start: null, window_end: null,
          authorization_hash: "a".repeat(64),
        }] : [], rowCount: 1 };
      }
      if (/FROM pi_telemetry_node_keys/.test(sql)) {
        const active = nodeKeys.filter(key =>
          key.status === "active" && key.algorithm === "Ed25519" && key.owner_id != null,
        );
        return { rows: active, rowCount: active.length };
      }
      if (/FROM pi2_campaign_owner_bindings/.test(sql)) {
        return { rows: [{ owner_id: boundOwnerId }], rowCount: 1 };
      }
      if (/FROM pi2_signed_evidence_receipts/.test(sql)) {
        if (/WHERE owner_id=\$1 AND capture_id=\$2/.test(sql)) {
          const match = evidenceRow?.owner_id === values[0] && evidenceRow?.capture_id === values[1];
          return { rows: match ? [{ capture_id: values[1] }] : [], rowCount: match ? 1 : 0 };
        }
        if (/WHERE owner_id=\$1/.test(sql) && /ORDER BY/.test(sql)) {
          const matching = evidenceRow?.owner_id === values[0] ? [evidenceRow] : [];
          return { rows: matching, rowCount: matching.length };
        }
        const nonce = String(values[2] ?? "");
        const matching = evidenceRow?.nonce === nonce ? [evidenceRow] : [];
        return { rows: matching, rowCount: matching.length };
      }
      if (/UPDATE pi2_signed_evidence_receipts/.test(sql)) {
        if (!evidenceRow || evidenceRow.evidence_id !== values[0] ||
            evidenceRow.owner_id !== values[2] || evidenceRow.receipt_hash !== values[3]) {
          return { rows: [], rowCount: 0 };
        }
        evidenceRow.capture_id = values[1];
        return { rows: [evidenceRow], rowCount: 1 };
      }
      if (/INSERT INTO pi2_signed_evidence_receipts/.test(sql)) {
        const row = {
          evidence_id: String(values[0]),
          owner_id: String(values[1]),
          node_id: String(values[2]),
          campaign_id: String(values[3]),
          evidence_type: String(values[4]),
          filename: values[5],
          sha256: String(values[6]),
          size_bytes: values[7],
          receipt_hash: String(values[8]),
          nonce: String(values[9]),
          capture_id: values[10],
          metadata: values[11],
          issued_at: String(values[12]),
          created_at: new Date().toISOString(),
        };
        evidenceRow = row;
        return { rows: [row], rowCount: 1 };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    mocks.saveCapture.mockImplementation(async (input: { sha256: string; bytes: Buffer }) => {
      saveCallCount++;
      return {
        id: "fbe0e2ef-3489-4c90-87dc-a27e79c2c945",
        filename: "capture.pcap",
        sha256: input.sha256,
        sizeBytes: input.bytes.length,
        storageMode: "app-storage",
      };
    });
    mocks.getCapture.mockResolvedValue({
      capture: {
        id: "fbe0e2ef-3489-4c90-87dc-a27e79c2c945",
        filename: "capture.pcap",
        sha256,
        sizeBytes: bytes.length,
        storageMode: "app-storage",
      },
      bytes,
    });
    mocks.listCaptures.mockImplementation(async (ownerId: string) => evidenceRow?.owner_id === ownerId &&
      evidenceRow.capture_id ? [{
        id: evidenceRow.capture_id,
        ownerId,
        nodeId: "node-a",
        campaignId: "campaign-a",
        filename: "capture.pcap",
        sha256,
        sizeBytes: bytes.length,
        receiptHash: String(evidenceRow.receipt_hash),
        storageMode: "app-storage",
        createdAt: new Date().toISOString(),
      }] : []);
    mocks.queueNotice.mockResolvedValue({ status: "skipped", reason: "destination_not_configured" });
    mocks.listActive.mockReset().mockResolvedValue([]);
    mocks.bindActive.mockReset().mockResolvedValue({
      ok: true, state: "recorded", campaignId: "active-a", ownerId: "clerk:customer-a",
      nodeId: "node-a", keyId: "key-a",
    });
    mocks.listLifecycle.mockReset().mockResolvedValue({
      valid: true,
      verifiedThrough: "42",
      verificationScope: "bounded_tail",
      hasMore: true,
      events: [
        {
          sequence: "7", eventType: "result", campaignId: "campaign-a",
          policyHash: "private-policy-hash", requestHash: "private-request-hash",
          cmdId: "CMD-safe-7", nodeId: "node-a", status: "done",
          reasonCode: "enrolled_device_signature_verified",
          resultHash: "private-result-hash", previousHash: "private-prev-hash",
          eventHash: "private-event-hash", createdAt: "2026-04-10T12:00:00.000Z",
          command: "private-command", params: { secret: "private-params" },
          result: "private-result-body", publicKey: "private-key",
        },
        {
          sequence: "8", eventType: "failure", campaignId: "campaign-a",
          policyHash: "private-policy-hash", requestHash: "private-request-hash",
          cmdId: "CMD-safe-8", nodeId: "node-a", status: "error",
          reasonCode: "bearer_reported_unverified",
          resultHash: "private-result-hash", previousHash: "private-prev-hash",
          eventHash: "private-event-hash", createdAt: "2026-04-10T12:01:00.000Z",
          command: "private-command", params: { secret: "private-params" },
          result: "private-result-body", publicKey: "private-key",
        },
      ],
    });
    mocks.getCampaign.mockResolvedValue({
      authorization_confirmed: true,
      operator_approved: true,
      status: "approved",
      mode: "passive",
      window_start: null,
      window_end: null,
    });

    const app = express();
    app.use(express.json({ limit: "2mb" }));
    app.use("/api", express.raw({ type: "application/octet-stream", limit: "100mb" }));
    app.use("/api", pi2EvidenceRouter);
    await new Promise<void>(resolve => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}/api`;
  });

  afterEach(async () => {
    delete process.env[ownerZapierEnvKey];
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  it("scopes campaign posture to the verified owner and never grants execution", async () => {
    const response = await fetch(`${baseUrl}/telemetry/pi2/campaign-posture/mine`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json() as Record<string, unknown>;
    expect((body.passiveCampaigns as Array<Record<string, unknown>>)[0].campaignId).toBe("campaign-a");
    expect((body.activeExecution as Record<string, unknown>).actionAllowed).toBe(false);
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining("WHERE b.owner_id=$1"), ["clerk:customer-a"]);
    expect(mocks.listActive).toHaveBeenCalledWith("clerk:customer-a");
    mocks.clerkUserId = "customer-b";
    const other = await (await fetch(`${baseUrl}/telemetry/pi2/campaign-posture/mine`)).json() as Record<string, unknown>;
    expect(other.passiveCampaigns).toEqual([]);
    expect(mocks.listActive).toHaveBeenCalledWith("clerk:customer-b");
    mocks.clerkUserId = "";
    const denied = await fetch(`${baseUrl}/telemetry/pi2/campaign-posture/mine`);
    expect(denied.status).toBe(401);
  });

  it("serves a bounded metadata-only command lifecycle view to admins without exposing command payloads", async () => {
    const response = await fetch(`${baseUrl}/telemetry/pi2/command-lifecycle?campaignId=campaign-a&limit=1`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const raw = await response.text();
    const body = JSON.parse(raw) as Record<string, any>;
    expect(body).toMatchObject({
      ok: true,
      campaignId: "campaign-a",
      ledger: {
        valid: true,
        verificationScope: "bounded_tail",
        verifiedThrough: "42",
        latestEventAt: "2026-04-10T12:01:00.000Z",
        returnedCount: 1,
        hasMore: true,
      },
    });
    expect(body.events).toEqual([{
      campaignId: "campaign-a",
      eventType: "failure",
      cmdId: "CMD-safe-8",
      nodeId: "node-a",
      createdAt: "2026-04-10T12:01:00.000Z",
      verificationStrength: "bearer-reported-unverified",
      status: "error",
      reasonCode: "bearer_reported_unverified",
    }]);
    expect(raw).not.toMatch(/private-(?:policy-hash|request-hash|result-hash|prev-hash|event-hash|command|params|result-body|key)/);
    expect(mocks.listLifecycle).toHaveBeenCalledWith("campaign-a", 100);
  });

  it("fails closed for non-admin requests and rejects malformed lifecycle query limits", async () => {
    mocks.piAdmin = false;
    const denied = await fetch(`${baseUrl}/telemetry/pi2/command-lifecycle?campaignId=campaign-a`);
    expect(denied.status).toBe(403);
    expect(mocks.listLifecycle).not.toHaveBeenCalled();

    mocks.piAdmin = true;
    const invalid = await fetch(`${baseUrl}/telemetry/pi2/command-lifecycle?campaignId=campaign-a&limit=101`);
    expect(invalid.status).toBe(400);
    expect(mocks.listLifecycle).not.toHaveBeenCalled();
  });

  it("validates the exact active binding request and never returns action authority", async () => {
    const invalid = await fetch(`${baseUrl}/telemetry/pi2/active-campaign-bindings`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ campaignId: "active-a", ownerId: "clerk:customer-a", nodeId: "node-a" }),
    });
    expect(invalid.status).toBe(400);
    const response = await fetch(`${baseUrl}/telemetry/pi2/active-campaign-bindings`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ campaignId: "active-a", ownerId: "clerk:customer-a", nodeId: "node-a", keyId: "key-a" }),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ ok: true, actionAllowed: false });
  });

  it("persists signed bytes, then treats an exact retry as idempotent", async () => {
    const receipt = makeReceipt();
    const first = await post("/telemetry/pi2/evidence/upload", receipt);
    expect(first.response.status).toBe(201);
    expect(mocks.saveCapture).toHaveBeenCalledTimes(1);
    expect(first.body.evidence).toMatchObject({
      type: "pcap",
      sizeBytes: bytes.length,
      sha256,
      storageMode: "app-storage",
      origin: "pi2-key-signed-handoff",
      authorization: "passive-campaign",
    });
    expect(first.body.zapierNotice).toEqual({ status: "skipped", reason: "destination_not_configured" });

    const retry = await post("/telemetry/pi2/evidence/upload", receipt);
    expect(retry.response.status).toBe(200);
    expect(retry.body.duplicate).toBe(true);
    expect(mocks.saveCapture).toHaveBeenCalledTimes(1);
  });

  it("uses an owner-hash environment hook without returning or sending its URL in notice data", async () => {
    const privateHook = "https://hooks.zapier.com/hooks/catch/123456/private-token/";
    process.env[ownerZapierEnvKey] = privateHook;
    mocks.queueNotice.mockResolvedValue({ status: "queued", httpStatus: 200 });
    const result = await post(
      "/telemetry/pi2/evidence/upload",
      makeReceipt("pcap", { nonce: "1000000000000007" }),
    );
    expect(result.response.status).toBe(201);
    expect(mocks.queueNotice).toHaveBeenCalledWith(expect.objectContaining({
      userOwnedWebhookUrl: privateHook,
      sha256,
      receiptHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(JSON.stringify(result.body)).not.toContain(privateHook);
    expect(JSON.stringify(result.body.zapierNotice)).not.toContain("url");
  });

  it("rejects body tampering, owner spoofing, legacy unowned keys and ambiguous registrations", async () => {
    const tampered = await post("/telemetry/pi2/evidence/upload", makeReceipt(), Buffer.from("modified"));
    expect(tampered.response.status).toBe(422);

    const spoofed = await post("/telemetry/pi2/evidence/upload", makeReceipt("pcap", { ownerId: "victim" }));
    expect(spoofed.response.status).toBe(400);

    nodeKeys = [{ ...nodeKeys[0], owner_id: null }];
    const unowned = await post("/telemetry/pi2/evidence/upload", makeReceipt("pcap", { nonce: "1000000000000001" }));
    expect(unowned.response.status).toBe(403);

    nodeKeys = [{ ...nodeKeys[0], status: "revoked" }];
    const revoked = await post("/telemetry/pi2/evidence/upload", makeReceipt("pcap", { nonce: "1000000000000005" }));
    expect(revoked.response.status).toBe(403);

    nodeKeys = [nodeKeys[0]!, { ...nodeKeys[0] }];
    const ambiguous = await post("/telemetry/pi2/evidence/upload", makeReceipt("pcap", { nonce: "1000000000000002" }));
    expect(ambiguous.response.status).toBe(403);
  });

  it("enforces campaign owner binding and nonce replay protection", async () => {
    boundOwnerId = "owner-b";
    const crossOwner = await post("/telemetry/pi2/evidence/upload", makeReceipt("pcap", { nonce: "1000000000000003" }));
    expect(crossOwner.response.status).toBe(403);
    expect(mocks.saveCapture).not.toHaveBeenCalled();

    boundOwnerId = "owner-a";
    mocks.getCampaign.mockResolvedValue({
      authorization_confirmed: true,
      operator_approved: false,
      status: "approved",
      mode: "passive",
      window_start: null,
      window_end: null,
    });
    const unapproved = await post("/telemetry/pi2/evidence/upload", makeReceipt("pcap", { nonce: "1000000000000006" }));
    expect(unapproved.response.status).toBe(403);
    mocks.getCampaign.mockResolvedValue({
      authorization_confirmed: true,
      operator_approved: true,
      status: "approved",
      mode: "passive",
      window_start: null,
      window_end: null,
    });
    const receipt = makeReceipt("pcap", { nonce: "1000000000000004" });
    const first = await post("/telemetry/pi2/evidence/upload", receipt);
    expect(first.response.status).toBe(201);
    evidenceRow = { ...evidenceRow, sha256: "f".repeat(64) };
    const conflict = await post("/telemetry/pi2/evidence/upload", receipt);
    expect(conflict.response.status).toBe(409);
  });

  it("accepts signed operator observations only, never unconstrained finding payloads", async () => {
    expect(validPi2FindingMetadata({
      kind: "operator-observation",
      severity: "low",
      summary: "A reported condition",
      details: "A signed Pi observation.",
      observedAt: new Date().toISOString(),
      evidenceSha256: null,
    })).toBe(true);
    expect(validPi2FindingMetadata({
      kind: "operator-observation",
      severity: "critical",
      summary: "Unsupported analysis",
      details: "A".repeat(4001),
      observedAt: new Date().toISOString(),
      evidenceSha256: null,
      aiAnalysis: "invented",
    })).toBe(false);

    const receipt = makeReceipt("finding");
    const accepted = await post("/telemetry/pi2/evidence/finding", receipt);
    expect(accepted.response.status).toBe(201);
    expect(accepted.body.evidence).toMatchObject({
      type: "finding",
      origin: "pi2-key-signed-handoff",
    });
    expect(mocks.saveCapture).not.toHaveBeenCalled();
  });

  it("keeps owner listing and opaque-ID download scoped to the signed-in owner", async () => {
    const captureId = "fbe0e2ef-3489-4c90-87dc-a27e79c2c945";
    evidenceRow = {
      evidence_id: "88c7a692-c6b8-4d92-99cf-7dc90e905421",
      owner_id: "clerk:customer-a",
      node_id: "node-a",
      campaign_id: "campaign-a",
      evidence_type: "pcap",
      filename: "capture.pcap",
      sha256,
      size_bytes: bytes.length,
      receipt_hash: "a".repeat(64),
      nonce: "abcdef1234567890",
      capture_id: captureId,
      metadata: null,
      issued_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    const ownerResponse = await fetch(`${baseUrl}/telemetry/pi2/evidence/mine`);
    expect(ownerResponse.status).toBe(200);
    expect((await ownerResponse.json()).evidence).toHaveLength(1);

    mocks.clerkUserId = "customer-b";
    const otherOwnerResponse = await fetch(`${baseUrl}/telemetry/pi2/evidence/mine`);
    expect(otherOwnerResponse.status).toBe(200);
    expect((await otherOwnerResponse.json()).evidence).toEqual([]);

    mocks.clerkUserId = "customer-a";
    const ownerDownload = await fetch(`${baseUrl}/telemetry/pi2/evidence/${captureId}/download`);
    expect(ownerDownload.status).toBe(200);
    expect(Buffer.from(await ownerDownload.arrayBuffer())).toEqual(bytes);

    mocks.clerkUserId = "customer-b";
    const crossOwnerDownload = await fetch(`${baseUrl}/telemetry/pi2/evidence/${captureId}/download`);
    expect(crossOwnerDownload.status).toBe(404);
  });
});
