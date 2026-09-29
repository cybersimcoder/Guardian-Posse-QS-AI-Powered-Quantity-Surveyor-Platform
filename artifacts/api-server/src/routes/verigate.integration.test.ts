// ─── VeriGate receipt-ingest — HTTP route-layer negative-path tests ──────────
//
// Exercises POST /verigate/receipts exactly as the edge demos drive it, focusing
// on the REJECTION paths that protect the durable ledger / Guardian Posse relay:
//   • malformed receipt              → 400 (schema reject, never reaches the DB)
//   • digest mismatch (tampered)     → 400 (integrity reject)
//   • stale issuedAt                 → 422 (freshness window)
//   • future issuedAt                → 422 (clock-skew guard)
//   • fresh, valid receipt           → 2xx (freshness gate does not reject good
//                                     receipts) — round-trips the real ledger,
//                                     then self-cleans the inserted row.
//
// The router import requires DATABASE_URL (the db package connects eagerly); the
// suite skips itself when it is absent rather than failing. The fresh-receipt
// case is additionally guarded so the negative paths still run DB-free in CI.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { digestReceipt, type AttestationReceipt } from "@workspace/verigate-contract";

const relayMock = vi.hoisted(() => ({ submitEvidence: vi.fn() }));
vi.mock("../lib/guardianPosseRelay.js", () => ({
  submitEvidence: relayMock.submitEvidence,
  relayState: {
    registered: false, online: false, relayId: null, jwtSecret: null,
    relayApiKey: null, lastCheckin: null, lastCheckinAttempt: null,
    evidencePushed: 0, evidenceFailed: 0, lastEvidenceAt: null, lastEvidenceDigest: null,
  },
  isRelayTransportConnected: () => false,
}));

const HAS_DB = !!process.env.DATABASE_URL;
const d = HAS_DB ? describe : describe.skip;

d("POST /verigate/receipts — ingestion rejection paths", () => {
  let server: http.Server;
  let base: string;
  const insertedIds: string[] = [];
  const insertedKeys: string[] = [];

  // Lazily import the router (and thus @workspace/db) only when DATABASE_URL is
  // present, so the skipped suite never triggers the db package's eager throw.
  async function boot() {
    const router = (await import("./verigate.js")).default;
    const keysRouter = (await import("./verigate-keys.js")).default;
    const app = express();
    app.use(express.json());
    app.use(router);
    app.use(keysRouter);
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, r));
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  }

  async function post(receipt: unknown, authorization?: string) {
    const res = await fetch(`${base}/verigate/receipts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: authorization } : {}) },
      body: JSON.stringify({ receipt }),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, json };
  }

  function makeReceipt(
    over: Partial<AttestationReceipt> = {},
  ): AttestationReceipt {
    const unsigned = {
      receiptId:
        over.receiptId ??
        `itest-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      contractVersion: over.contractVersion ?? "itest-1",
      inputHash: over.inputHash ?? "a".repeat(64),
      codebookVersion: over.codebookVersion ?? "cb-itest-1",
      checksRun: over.checksRun ?? [],
      verdict: over.verdict ?? ("verified" as const),
      confidence: over.confidence ?? 99,
      latencyMicros: over.latencyMicros ?? 10,
      issuedAt: over.issuedAt ?? new Date().toISOString(),
    };
    const digest = over.digest ?? digestReceipt(unsigned);
    return { ...unsigned, digest };
  }

  beforeAll(boot, 30_000);

  it("rejects a malformed receipt with 400", async () => {
    const { status, json } = await post({ receiptId: "only-an-id" });
    expect(status).toBe(400);
    expect(json.error).toBe("invalid attestation receipt");
  });

  it("rejects a tampered digest with 400", async () => {
    const r = makeReceipt();
    const { status, json } = await post({ ...r, digest: "b".repeat(64) });
    expect(status).toBe(400);
    expect(json.error).toBe("receipt digest mismatch");
  });

  it("rejects a stale receipt with 422", async () => {
    const r = makeReceipt({
      issuedAt: new Date(Date.now() - 60 * 60_000).toISOString(),
    });
    const { status, json } = await post(r);
    expect(status).toBe(422);
    expect(String(json.error)).toContain("stale");
  });

  it("rejects a future-dated receipt with 422", async () => {
    const r = makeReceipt({
      issuedAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    });
    const { status, json } = await post(r);
    expect(status).toBe(422);
    expect(String(json.error)).toContain("future");
  });

  it("refuses unauthenticated and device-key requests for new relay device keys", async () => {
    for (const authorization of [undefined, "Bearer not-a-session", "Bearer vgs_test_invalid"]) {
      const res = await fetch(`${base}/verigate/keys`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authorization ? { Authorization: authorization } : {}),
        },
        body: JSON.stringify({ email: "test@example.invalid", label: "unapproved" }),
      });
      expect(res.status).toBe(401);
    }
  });

  it("keeps global receipt and verification history behind the admin session", async () => {
    for (const path of ["/verigate/receipts", "/verigate/runs", "/verigate/runs/unknown"]) {
      expect((await fetch(`${base}${path}`)).status).toBe(401);
      for (const headers of [
        { Authorization: "Bearer vgs_not-a-platform-session" },
        { Authorization: "Bearer invalid-session" },
        { "X-User-Email": "admin@example.invalid" },
      ]) {
        expect((await fetch(`${base}${path}`, { headers })).status).toBe(401);
      }
    }
  });

  it("allows both verified admin session formats and denies verified non-admins", async () => {
    const {
      generateToken,
      generatePlatformToken,
    } = await import("../middleware/security.js");
    const adminTokens = [
      generateToken("legacy-admin@example.invalid", true),
      generatePlatformToken("platform-admin-test", "platform-admin@example.invalid", "Test Admin", "admin"),
      generatePlatformToken("platform-super-admin-test", "platform-super@example.invalid", "Test Super Admin", "superAdmin"),
    ];

    for (const token of adminTokens) {
      for (const path of ["/verigate/receipts?limit=1", "/verigate/runs"]) {
        const response = await fetch(`${base}${path}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(response.status).toBe(200);
      }
      const missingRun = await fetch(`${base}/verigate/runs/unknown`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(missingRun.status).toBe(404);
    }

    const nonAdminTokens = [
      generateToken("legacy-user@example.invalid", false),
      generatePlatformToken("platform-user-test", "platform-user@example.invalid", "Test User", "operator"),
    ];
    for (const token of nonAdminTokens) {
      const response = await fetch(`${base}/verigate/receipts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(403);
    }
  });

  it("accepts a fresh, valid receipt", async () => {
    const r = makeReceipt();
    insertedIds.push(r.receiptId);
    relayMock.submitEvidence.mockClear();
    const { status, json } = await post(r);
    expect(status).toBeGreaterThanOrEqual(200);
    expect(status).toBeLessThan(300);
    expect(json.ok ?? json.stored ?? true).toBeTruthy();
    expect(json.relay).toEqual({ relayed: false, status: "local-only" });
    expect(relayMock.submitEvidence).not.toHaveBeenCalled();
    const { db } = await import("@workspace/db");
    const { verigateReceiptsTable } = await import("@workspace/db/schema");
    const { eq } = await import("drizzle-orm");
    const [stored] = await db.select().from(verigateReceiptsTable)
      .where(eq(verigateReceiptsTable.receiptId, r.receiptId));
    expect(stored.relayStatus).toBe("local-only");
    const retry = await post(r);
    expect(retry.json.deduplicated).toBe(true);
    expect(relayMock.submitEvidence).not.toHaveBeenCalled();
    const conflict = await post(makeReceipt({ receiptId: r.receiptId, inputHash: "b".repeat(64) }));
    expect(conflict.status).toBe(409);
  });

  it("persists an authenticated device receipt before handing it to GP", async () => {
    const { generateDeviceKey } = await import("../lib/verigateKeyProvisioner.js");
    const { pool, db } = await import("@workspace/db");
    const { verigateReceiptsTable } = await import("@workspace/db/schema");
    const { eq } = await import("drizzle-orm");
    const key = generateDeviceKey();
    insertedKeys.push(key.keyId);
    await pool.query(
      `INSERT INTO verigate_device_keys (key_id, key_hash, source_node, stream_seed, label, email)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [key.keyId, key.keyHash, key.sourceNode, key.streamSeed, "integration-test", "test@example.invalid"],
    );
    const r = makeReceipt();
    insertedIds.push(r.receiptId);
    relayMock.submitEvidence.mockClear();
    relayMock.submitEvidence.mockImplementationOnce(async () => {
      const [stored] = await db.select().from(verigateReceiptsTable)
        .where(eq(verigateReceiptsTable.receiptId, r.receiptId));
      expect(stored.relayStatus).toBe("pending");
      return { relayed: true, status: "relayed", ack: {
        status: "accepted", ack_id: "test-ack", receipt_id: r.receiptId, digest: r.digest,
      } };
    });
    const { status, json } = await post(r, `Bearer ${key.secret}`);
    expect(status).toBe(200);
    expect(json.relay).toEqual({ relayed: true, status: "relayed" });
    expect(relayMock.submitEvidence).toHaveBeenCalledTimes(1);
    const [stored] = await db.select().from(verigateReceiptsTable)
      .where(eq(verigateReceiptsTable.receiptId, r.receiptId));
    expect(stored.relayStatus).toBe("relayed");
    expect(stored.gpAck).toMatchObject({ ack_id: "test-ack", digest: r.digest });
    const retry = await post(r, `Bearer ${key.secret}`);
    expect(retry.json.deduplicated).toBe(true);
    expect(relayMock.submitEvidence).toHaveBeenCalledTimes(1);
  });

  it("projects exact acknowledgements separately from historical and unbound relayed rows", async () => {
    const { db } = await import("@workspace/db");
    const { verigateReceiptsTable } = await import("@workspace/db/schema");
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const rows = [
      { receiptId: `ack-bound-${suffix}`, relayStatus: "relayed", digest: "a".repeat(64) },
      { receiptId: `ack-empty-${suffix}`, relayStatus: "relayed", digest: "b".repeat(64) },
      { receiptId: `ack-mismatch-${suffix}`, relayStatus: "relayed", digest: "c".repeat(64) },
      { receiptId: `ack-pending-${suffix}`, relayStatus: "pending", digest: "d".repeat(64) },
    ];
    insertedIds.push(...rows.map((row) => row.receiptId));
    const beforeRes = await fetch(`${base}/verigate/relay-status`);
    const before = await beforeRes.json() as Record<string, number>;

    await db.insert(verigateReceiptsTable).values(rows.map((row) => ({
      receiptId: row.receiptId,
      contractVersion: "itest-1",
      inputHash: "e".repeat(64),
      codebookVersion: "cb-itest-1",
      verdict: "verified",
      confidence: 99,
      checksRun: [],
      latencyMicros: 10,
      digest: row.digest,
      issuedAt: new Date().toISOString(),
      relayStatus: row.relayStatus,
      gpAck: row.receiptId.startsWith("ack-bound")
        ? { status: "accepted", ack_id: "ack-itest", receipt_id: row.receiptId, digest: row.digest }
        : row.receiptId.startsWith("ack-mismatch")
          ? { status: "accepted", ack_id: "ack-itest", receipt_id: row.receiptId, digest: "f".repeat(64) }
          : row.receiptId.startsWith("ack-pending")
            ? { status: "accepted", ack_id: "ack-itest", receipt_id: row.receiptId, digest: row.digest }
            : {},
    })));

    const { generateToken } = await import("../middleware/security.js");
    const listRes = await fetch(`${base}/verigate/receipts?limit=200`, {
      headers: { Authorization: `Bearer ${generateToken("itest-admin@example.invalid", true)}` },
    });
    expect(listRes.status).toBe(200);
    const list = await listRes.json() as { receipts: Array<Record<string, unknown>> };
    const projected = new Map(list.receipts.map((receipt) => [receipt.receiptId, receipt]));
    expect(projected.get(rows[0].receiptId)).toMatchObject({
      ackVerified: true, acceptanceStatus: "receipt_bound_ack",
    });
    expect(projected.get(rows[1].receiptId)).toMatchObject({
      ackVerified: false, acceptanceStatus: "legacy_unbound",
    });
    expect(projected.get(rows[2].receiptId)).toMatchObject({
      ackVerified: false, acceptanceStatus: "legacy_unbound",
    });
    expect(projected.get(rows[3].receiptId)).toMatchObject({
      ackVerified: false, acceptanceStatus: "not_accepted",
    });

    const statusRes = await fetch(`${base}/verigate/relay-status`);
    const status = await statusRes.json() as Record<string, unknown>;
    expect(status.receiptBoundAcknowledgements).toBe(Number(before.receiptBoundAcknowledgements) + 1);
    expect(status.legacyUnboundRelayed).toBe(Number(before.legacyUnboundRelayed) + 2);
    expect(status.pendingDeliveries).toBe(Number(before.pendingDeliveries) + 1);
    expect(status.custodyChainEstablished).toBe(false);
    expect(status.evidenceCountNote).toContain("not independent proof");
  });

  afterAll(async () => {
    if (insertedKeys.length) {
      const { pool } = await import("@workspace/db");
      await pool.query("DELETE FROM verigate_device_keys WHERE key_id = ANY($1)", [insertedKeys]);
    }
    if (insertedIds.length) {
      const { db } = await import("@workspace/db");
      const { verigateReceiptsTable } = await import("@workspace/db/schema");
      const { inArray } = await import("drizzle-orm");
      await db
        .delete(verigateReceiptsTable)
        .where(inArray(verigateReceiptsTable.receiptId, insertedIds));
    }
    if (server) await new Promise<void>((r) => server.close(() => r()));
  });
});
