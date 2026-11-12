import { beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { createRtosTelemetryRouter } from "./rtos-telemetry.js";
import { runRtosTelemetryExecution } from "../services/rtosTelemetryExecution.js";
let packet: Awaited<ReturnType<typeof runRtosTelemetryExecution>>;
async function withServer(fn: (url: string) => Promise<void>, run = async () => structuredClone(packet)) {
  const app = express(); app.use(express.json({ limit: "1mb" }), express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(createRtosTelemetryRouter(run));
  const server: Server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  const address = server.address();
  try { await fn(`http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`); }
  finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}
describe("public fixed RTOS telemetry boundary", () => {
  beforeAll(async () => { packet = await runRtosTelemetryExecution(); });
  it("returns verified hosted evidence without account auth and enforces cooldown", async () => {
    await withServer(async url => {
      const result = await fetch(`${url}/public/rtos-telemetry/run`, { method: "POST" });
      expect(result.status).toBe(200); expect(result.headers.get("cache-control")).toBe("no-store");
      expect((await result.json()).source).toBe("api-host");
      const next = await fetch(`${url}/public/rtos-telemetry/run`, { method: "POST" });
      expect(next.status).toBe(429); expect(next.headers.get("retry-after")).toBe("5");
    });
  });
  it("rejects caller commands, target identities and query parameters before invoking work", async () => {
    const run = vi.fn(async () => packet);
    await withServer(async url => {
      expect((await fetch(`${url}/public/rtos-telemetry/run?target=pi1`, { method: "POST" })).status).toBe(400);
      expect((await fetch(`${url}/public/rtos-telemetry/run`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ command: "shell" }) })).status).toBe(400);
      expect(run).not.toHaveBeenCalled();
    }, run);
  });
  it("exports all signature context and rejects altered evidence", async () => {
    await withServer(async url => {
      const download = (p: unknown) => fetch(`${url}/public/rtos-telemetry/download`, { method: "POST",
        body: new URLSearchParams({ bundleJson: JSON.stringify(p) }) });
      const response = await download(packet);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-disposition")).toContain(`rtos-evidence-${packet.runId}.json`);
      expect((await response.json()).receipts).toHaveLength(3);
      const altered = structuredClone(packet); altered.receipts[0].receiptHash = "f".repeat(64);
      expect((await download(altered)).status).toBe(400);
    });
  });
  it("does not present invalid producer results as successful execution", async () => {
    await withServer(async url => {
      expect((await fetch(`${url}/public/rtos-telemetry/run`, { method: "POST" })).status).toBe(503);
    }, async () => ({ ...packet, keyFingerprint: "f".repeat(64) }));
  });
});
