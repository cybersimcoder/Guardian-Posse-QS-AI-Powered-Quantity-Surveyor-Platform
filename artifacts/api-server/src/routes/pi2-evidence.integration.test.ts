import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  query: vi.fn(),
  nodeKey: {} as Record<string, unknown>,
  bindingOwner: "clerk:pi2-integration-owner",
  captures: [] as Record<string, unknown>[],
  receipts: [] as Record<string, unknown>[],
  errors: [] as unknown[],
}));

vi.mock("@workspace/db", () => ({ pool: { query: state.query } }));
vi.mock("../lib/objectStorage.js", () => ({
  objectStorageClient: { bucket: vi.fn() },
  ObjectStorageService: class {
    getPrivateObjectDir() {
      throw new Error("App Storage is intentionally unused by this offline-Hub integration test");
    }
  },
}));
vi.mock("../services/pi2ZapierNotice.js", () => ({
  queuePi2EvidenceZapierNotice: vi.fn().mockResolvedValue({
    status: "skipped",
    reason: "destination_not_configured",
  }),
}));
vi.mock("../middleware/piOperatorAdmin.js", () => ({
  requirePiGlobalOperatorAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const DOMAIN = "GP-PI2-EVIDENCE-v1\0";
const OWNER_ID = "clerk:pi2-integration-owner";
const NODE_ID = "integration-node";
const KEY_ID = "integration-key-001";
const CAMPAIGN_ID = "integration-passive-campaign";
const keyPair = crypto.generateKeyPairSync("ed25519");
const pcapBytes = Buffer.from("d4c3b2a10200040000000000000000000000010001000000", "hex");
let server: Server;
let baseUrl = "";
let pcapDirectory = "";
let priorEnvironment: Record<string, string | undefined> = {};
let routeModule: typeof import("./pi2-evidence.js") | undefined;

function signedReceipt(bytes: Buffer) {
  const fields = {
    version: 1 as const,
    algorithm: "Ed25519" as const,
    nodeId: NODE_ID,
    keyId: KEY_ID,
    campaignId: CAMPAIGN_ID,
    type: "pcap" as const,
    filename: "integration-empty.pcap",
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    sizeBytes: bytes.length,
    issuedAt: new Date().toISOString(),
    nonce: "fedcba0987654321",
    metadata: null,
  };
  const signature = crypto.sign(
    null,
    Buffer.from(DOMAIN + routeModule!.pi2EvidenceSigningPayload(fields)),
    keyPair.privateKey,
  ).toString("base64");
  return { ...fields, signature };
}

async function postCapture(receipt: ReturnType<typeof signedReceipt>) {
  return fetch(`${baseUrl}/telemetry/pi2/evidence/upload`, {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "x-gp-pi2-evidence": Buffer.from(JSON.stringify(receipt)).toString("base64url"),
    },
    body: pcapBytes,
  });
}

describe("Pi2 evidence route + private capture-store integration", () => {
  beforeEach(async () => {
    priorEnvironment = {
      PCAP_STORAGE_MODE: process.env.PCAP_STORAGE_MODE,
      PCAP_DIR: process.env.PCAP_DIR,
      PRIVATE_OBJECT_DIR: process.env.PRIVATE_OBJECT_DIR,
      REPLIT_DEPLOYMENT: process.env.REPLIT_DEPLOYMENT,
      NODE_ENV: process.env.NODE_ENV,
    };
    delete process.env.PRIVATE_OBJECT_DIR;
    delete process.env.REPLIT_DEPLOYMENT;
    process.env.PCAP_STORAGE_MODE = "hub-local-filesystem";
    process.env.NODE_ENV = "test";
    pcapDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "pi2-route-store-integration-"));
    process.env.PCAP_DIR = pcapDirectory;
    routeModule = await import("./pi2-evidence.js");

    state.captures = [];
    state.receipts = [];
    state.errors = [];
    state.nodeKey = {
      key_id: KEY_ID,
      node_id: NODE_ID,
      public_node_id: NODE_ID,
      public_key_id: KEY_ID,
      owner_id: OWNER_ID,
      public_key_pem: keyPair.publicKey.export({ type: "spki", format: "pem" }).toString(),
      algorithm: "Ed25519",
      status: "active",
    };
    state.bindingOwner = OWNER_ID;

    state.query.mockReset().mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (/CREATE TABLE IF NOT EXISTS/.test(sql)) return { rows: [], rowCount: 0 };

      if (/FROM pentest_campaign_authorizations/.test(sql)) {
        return {
          rows: [{
            campaign_id: CAMPAIGN_ID,
            authorization_confirmed: true,
            operator_approved: true,
            status: "approved",
            mode: "passive",
            window_start: null,
            window_end: null,
          }],
          rowCount: 1,
        };
      }
      if (/FROM pi_telemetry_node_keys/.test(sql)) {
        if (sql.includes("owner_id=$1")) {
          const matches = state.nodeKey.owner_id === values[0] &&
            state.nodeKey.status === "active" && state.nodeKey.algorithm === "Ed25519";
          return { rows: matches ? [state.nodeKey] : [], rowCount: matches ? 1 : 0 };
        }
        const matches = state.nodeKey.node_id === values[0] && state.nodeKey.key_id === values[1] &&
          state.nodeKey.owner_id != null && state.nodeKey.status === "active" &&
          state.nodeKey.algorithm === "Ed25519";
        return { rows: matches ? [state.nodeKey] : [], rowCount: matches ? 1 : 0 };
      }
      if (/FROM pi2_campaign_owner_bindings/.test(sql)) {
        return { rows: [{ owner_id: state.bindingOwner }], rowCount: 1 };
      }

      if (/FROM pi2_capture_artifacts/.test(sql)) {
        let rows: Record<string, unknown>[];
        if (sql.includes("AND id = $2")) {
          rows = state.captures.filter(row => row.owner_id === values[0] && row.id === values[1]);
        } else if (values.length === 1) {
          rows = state.captures.filter(row => row.owner_id === values[0]);
        } else {
          rows = state.captures.filter(row =>
            row.owner_id === values[0] && row.node_id === values[1] &&
            row.campaign_id === values[2] && row.receipt_hash === values[3],
          );
        }
        return { rows, rowCount: rows.length };
      }
      if (/INSERT INTO pi2_capture_artifacts/.test(sql)) {
        const [
          id, owner_id, node_id, campaign_id, filename, object_path,
          object_generation, local_path, sha256, size_bytes, receipt_hash, storage_mode,
        ] = values;
        const existing = state.captures.find(row =>
          row.owner_id === owner_id && row.node_id === node_id &&
          row.campaign_id === campaign_id && row.receipt_hash === receipt_hash,
        );
        if (existing) return { rows: [] };
        const row = {
          id, owner_id, node_id, campaign_id, filename, object_path, object_generation,
          local_path, sha256, size_bytes, receipt_hash, storage_mode,
          created_at: new Date().toISOString(),
        };
        state.captures.push(row);
        return { rows: [row], rowCount: 1 };
      }

      if (/FROM pi2_signed_evidence_receipts/.test(sql)) {
        let rows: Record<string, unknown>[];
        if (/WHERE owner_id=\$1 AND node_id=\$2 AND nonce=\$3/.test(sql)) {
          rows = state.receipts.filter(row =>
            row.owner_id === values[0] && row.node_id === values[1] && row.nonce === values[2],
          );
        } else if (/WHERE receipt_hash=\$1/.test(sql)) {
          rows = state.receipts.filter(row => row.receipt_hash === values[0]);
        } else if (/WHERE evidence_id=\$1 AND owner_id=\$2/.test(sql)) {
          rows = state.receipts.filter(row => row.evidence_id === values[0] && row.owner_id === values[1]);
        } else {
          rows = state.receipts.filter(row => row.owner_id === values[0]);
        }
        return { rows, rowCount: rows.length };
      }
      if (/INSERT INTO pi2_signed_evidence_receipts/.test(sql)) {
        const [
          evidence_id, owner_id, node_id, campaign_id, evidence_type, filename, sha256,
          size_bytes, receipt_hash, nonce, capture_id, metadata, issued_at,
        ] = values;
        if (state.receipts.some(row =>
          row.owner_id === owner_id && row.node_id === node_id && row.nonce === nonce,
        )) return { rows: [], rowCount: 0 };
        const row = {
          evidence_id, owner_id, node_id, campaign_id, evidence_type, filename, sha256,
          size_bytes, receipt_hash, nonce, capture_id, metadata,
          issued_at, created_at: new Date().toISOString(),
        };
        state.receipts.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (/UPDATE pi2_signed_evidence_receipts/.test(sql)) {
        const row = state.receipts.find(item =>
          item.evidence_id === values[0] && item.owner_id === values[2] &&
          item.receipt_hash === values[3] && item.capture_id == null,
        );
        if (!row) return { rows: [], rowCount: 0 };
        row.capture_id = values[1];
        return { rows: [row], rowCount: 1 };
      }
      throw new Error(`Unexpected integration database query: ${sql}`);
    });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as typeof req & { log?: { error: (fields: { err: unknown }, message: string) => void } }).log = {
        error: fields => state.errors.push(fields.err),
      };
      next();
    });
    app.use("/api", express.raw({ type: "application/octet-stream", limit: "100mb" }));
    app.use("/api", routeModule.pi2EvidenceRouter);
    await new Promise<void>(resolve => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("integration server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}/api`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    for (const [key, value] of Object.entries(priorEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(pcapDirectory, { recursive: true, force: true });
  });

  it("returns metadata from the owner-scoped persistent store with a genuine byte digest on initial acceptance and retry", async () => {
    const receipt = signedReceipt(pcapBytes);
    const expectedSha256 = crypto.createHash("sha256").update(pcapBytes).digest("hex");
    expect(expectedSha256).not.toBe("a".repeat(64));

    const racedResponses = await Promise.all([postCapture(receipt), postCapture(receipt)]);
    expect(racedResponses.map(response => response.status).sort()).toEqual([200, 201]);
    const responseBodies = await Promise.all(racedResponses.map(response => response.json())) as Array<{
      duplicate: boolean;
      evidence: { id: string; sizeBytes: number; sha256: string; storageMode: string };
    }>;
    for (const body of responseBodies) {
      expect(body.evidence).toMatchObject({
        sizeBytes: pcapBytes.length,
        sha256: expectedSha256,
        storageMode: "hub-local-filesystem",
      });
    }
    expect(responseBodies.filter(body => body.duplicate)).toHaveLength(1);
    expect(state.captures).toHaveLength(1);
    expect(state.receipts[0]?.capture_id).toBe(responseBodies[0]?.evidence.id);
    const savedPath = String(state.captures[0]?.local_path);
    const storedBytes = fs.readFileSync(savedPath);
    expect(storedBytes).toEqual(pcapBytes);
    expect(crypto.createHash("sha256").update(storedBytes).digest("hex")).toBe(expectedSha256);
    expect(JSON.stringify(responseBodies)).not.toContain(savedPath);

    const retry = await postCapture(receipt);
    expect(retry.status).toBe(200);
    const retryBody = await retry.json() as {
      duplicate: boolean;
      evidence: { sizeBytes: number; sha256: string; storageMode: string };
    };
    expect(retryBody.duplicate).toBe(true);
    expect(retryBody.evidence).toMatchObject({
      sizeBytes: pcapBytes.length,
      sha256: expectedSha256,
      storageMode: "hub-local-filesystem",
    });
    expect(state.captures).toHaveLength(1);
  });
});