import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const keyMock = vi.hoisted(() => ({ validate: vi.fn() }));
vi.mock("./verigate2-subscriptions.js", () => ({
  validateVg2ApiKey: keyMock.validate,
}));

describe("VeriGate² production access and CSV quotas", () => {
  let server: http.Server;
  let base: string;
  let runJsonBodyLimit: number;

  beforeAll(async () => {
    const vg2 = await import("./verigate-squared.js");
    const router = vg2.default;
    runJsonBodyLimit = vg2.VG2_RUN_JSON_BODY_LIMIT;
    const app = express();
    app.use("/api/verigate2/run", express.json({ limit: runJsonBodyLimit }));
    app.use(express.json({ limit: "2mb" }));
    app.post("/unrelated-json", (_req, res) => res.json({ ok: true }));
    app.use(router);
    app.use("/api", router);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("refuses anonymous runs and global history before database work", async () => {
    const run = await fetch(`${base}/verigate2/run`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: [{ value: 1 }] }),
    });
    expect(run.status).toBe(401);
    expect((await fetch(`${base}/verigate2/runs`)).status).toBe(401);
    expect((await fetch(`${base}/verigate2/export/no-such-run`)).status).toBe(401);
    expect(keyMock.validate).not.toHaveBeenCalled();
  });

  it("counts CSV records and rejects oversized evaluate-tier runs", async () => {
    keyMock.validate.mockResolvedValueOnce({ tier: "evaluate", keyId: "test", email: "test@example.invalid" });
    const csv = "value\n" + Array.from({ length: 501 }, (_, i) => String(i)).join("\n");
    const res = await fetch(`${base}/verigate2/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer vg2s_test" },
      body: JSON.stringify({ format: "csv", csv }),
    });
    expect(res.status).toBe(400);
    expect(keyMock.validate).toHaveBeenCalledWith("Bearer vg2s_test", 501);
    expect((await res.json()).error).toContain("max 500 records");
  });

  it("persists a complete two-receipt analysis when the API key is valid", async () => {
    keyMock.validate.mockResolvedValueOnce({ tier: "evaluate", keyId: "test", email: "test@example.invalid" });
    const res = await fetch(`${base}/verigate2/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer vg2s_test" },
      body: JSON.stringify({ source_label: "integration-test", records: [
        { source: "node-a", seq: 1, value: 10 },
        { source: "node-a", seq: 2, value: 11 },
      ] }),
    });
    expect(res.status).toBe(200);
    const data = await res.json() as { runId: string; receipts: Array<{ prev_tag: string; crta_tag: string }>; verificationScope: { hashAndChainFieldsConsistent: boolean } };
    const { pool } = await import("@workspace/db");
    try {
      expect(data.receipts).toHaveLength(2);
      expect(data.receipts[1].prev_tag).toBe(data.receipts[0].crta_tag);
      expect(data.verificationScope.hashAndChainFieldsConsistent).toBe(true);
      const stored = await pool.query("SELECT COUNT(*)::int AS count FROM vg2_receipts WHERE run_id = $1", [data.runId]);
      expect(stored.rows[0].count).toBe(2);
    } finally {
      await pool.query("DELETE FROM vg2_receipts WHERE run_id = $1", [data.runId]);
      await pool.query("DELETE FROM vg2_runs WHERE run_id = $1", [data.runId]);
    }
  });

  it("rejects over-2MB bodies on unrelated routes", async () => {
    const payload = JSON.stringify({ blob: "x".repeat(2 * 1024 * 1024) });
    const res = await fetch(`${base}/unrelated-json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    expect(res.status).toBe(413);
  });

  it("analyzes and persists 50,000 realistic records within the bounded run allowance", async () => {
    keyMock.validate.mockResolvedValueOnce({ tier: "standard", keyId: "capacity-test", email: "capacity@example.invalid" });
    const records = Array.from({ length: 50_000 }, (_, i) => ({
      seq: i + 1,
      ts: 1_710_000_000_000 + i * 1_000,
      temperature: 18 + (i % 41) / 10,
      pressure: 998 + (i % 17) / 10,
    }));
    const requestBody = JSON.stringify({ source_label: "capacity-sensor", records });
    expect(Buffer.byteLength(requestBody)).toBeLessThan(runJsonBodyLimit);
    const started = performance.now();
    const res = await fetch(`${base}/api/verigate2/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer vg2s_capacity-test" },
      body: requestBody,
    });
    expect(res.status).toBe(200);
    const result = await res.json() as {
      runId: string;
      summary: { total: number };
      receipts: Array<{ record_index: number }>;
      verificationScope: { hashAndChainFieldsConsistent: boolean };
    };
    const elapsedMs = performance.now() - started;
    const { pool } = await import("@workspace/db");
    try {
      expect(result.summary.total).toBe(50_000);
      expect(result.receipts).toHaveLength(50_000);
      expect(result.receipts[49_999].record_index).toBe(49_999);
      expect(result.verificationScope.hashAndChainFieldsConsistent).toBe(true);
      const stored = await pool.query(
        "SELECT COUNT(*)::int AS count FROM vg2_receipts WHERE run_id = $1",
        [result.runId],
      );
      expect(stored.rows[0].count).toBe(50_000);
      expect(elapsedMs).toBeLessThan(120_000);
      console.info(`[vg2-capacity] 50,000 records, ${Buffer.byteLength(requestBody)} request bytes, ${elapsedMs.toFixed(0)} ms end-to-end`);
    } finally {
      await pool.query("DELETE FROM vg2_receipts WHERE run_id = $1", [result.runId]);
      await pool.query("DELETE FROM vg2_runs WHERE run_id = $1", [result.runId]);
    }
  }, 120_000);
});