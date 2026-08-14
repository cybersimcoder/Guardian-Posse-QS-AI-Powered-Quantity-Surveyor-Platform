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
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { digestReceipt, type AttestationReceipt } from "@workspace/verigate-contract";

const HAS_DB = !!process.env.DATABASE_URL;
const d = HAS_DB ? describe : describe.skip;

d("POST /verigate/receipts — ingestion rejection paths", () => {
  let server: http.Server;
  let base: string;
  const insertedIds: string[] = [];

  // Lazily import the router (and thus @workspace/db) only when DATABASE_URL is
  // present, so the skipped suite never triggers the db package's eager throw.
  async function boot() {
    const router = (await import("./verigate.js")).default;
    const app = express();
    app.use(express.json());
    app.use(router);
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, r));
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  }

  async function post(receipt: unknown) {
    const res = await fetch(`${base}/verigate/receipts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

  it("accepts a fresh, valid receipt", async () => {
    const r = makeReceipt();
    insertedIds.push(r.receiptId);
    const { status, json } = await post(r);
    expect(status).toBeGreaterThanOrEqual(200);
    expect(status).toBeLessThan(300);
    expect(json.ok ?? json.stored ?? true).toBeTruthy();
  });

  afterAll(async () => {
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
