import { describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createOfficeDemoRouter } from "./office-governance-demo.js";
import { runOfficeDemo } from "../services/officeGovernanceDemo.js";
import { landingTelemetrySnapshot } from "../services/landingTelemetry.js";

async function withServer(work: (base: string) => Promise<void>, run = runOfficeDemo) {
  const app = express(); app.use(express.json()); app.use(express.urlencoded({ extended: false }));
  app.use("/api", createOfficeDemoRouter(run));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try { await work(`http://127.0.0.1:${(server.address() as { port: number }).port}/api/public/office-governance-demo`); }
  finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}
describe("public fixed synthetic demo boundary", () => {
  it("runs anonymously, refuses arbitrary inputs, bounds requests and forbids cached evidence", async () => {
    await withServer(async base => {
      for (const body of [{ resource: "/private" }, [], "command"]) {
        const response = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        expect(response.status).toBe(400);
      }
      expect((await fetch(base + "?ownerId=other", { method: "POST" })).status).toBe(400);
      expect((await fetch(base)).status).toBe(404);
      const result = await fetch(base, { method: "POST" });
      expect(result.status).toBe(200);
      expect(result.headers.get("cache-control")).toBe("no-store");
      expect((await result.json()).receipts.map((r: any) => r.decision)).toEqual(["allowed", "denied", "expired"]);
      const limited = await fetch(base, { method: "POST" });
      expect(limited.status).toBe(429);
      expect(limited.headers.get("retry-after")).toBe("5");
    });
  });
  it("returns failure, not canned successful receipts, when execution fails", async () => {
    const before = landingTelemetrySnapshot().runtime.observedEvents;
    await withServer(async base => {
      const result = await fetch(base, { method: "POST" });
      expect(result.status).toBe(503);
      expect((await result.json()).receipts).toBeUndefined();
    }, async () => { throw new Error("fixture execution failure"); });
    expect(landingTelemetrySnapshot().runtime.observedEvents).toBe(before);
  });
  it("streams a verified attachment with complete signature context and rejects corrupt evidence", async () => {
    const bundle = await runOfficeDemo();
    await withServer(async base => {
      const result = await fetch(base + "/download", { method: "POST",
        body: new URLSearchParams({ bundleJson: JSON.stringify(bundle), receiptIndex: "1" }) });
      expect(result.status).toBe(200);
      expect(result.headers.get("content-disposition")).toContain(`attachment; filename="governance-evidence-${bundle.runId}-2-denied.json"`);
      expect(result.headers.get("content-type")).toContain("application/json");
      expect(result.headers.get("cache-control")).toBe("no-store");
      const saved = await result.json();
      expect(saved.publicKeySpkiBase64).toBe(bundle.publicKeySpkiBase64);
      expect(saved.receipts).toEqual(bundle.receipts);
      expect(saved.selectedReceipt.signatureBase64).toBe(bundle.receipts[1].signatureBase64);
      const corrupt = structuredClone(bundle); corrupt.receipts[0].payloadJson += " ";
      expect((await fetch(base + "/download", { method: "POST",
        body: new URLSearchParams({ bundleJson: JSON.stringify(corrupt) }) })).status).toBe(400);
    });
  });
  it("publishes all completed synthetic outcomes with explicit provenance", async () => {
    const before = landingTelemetrySnapshot().runtime.observedEvents;
    await withServer(async base => { expect((await fetch(base, { method: "POST" })).status).toBe(200); });
    const snapshot = landingTelemetrySnapshot();
    expect(snapshot.runtime.observedEvents).toBe(before + 3);
    expect(snapshot.events.slice(0, 3).every(e => e.label.startsWith("Synthetic office"))).toBe(true);
    expect(snapshot.events[0].assurance).toContain("not a production Governor");
  });
  it("mounts only the exact synthetic route ahead of unrelated catch-all guards", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    expect(source.indexOf("router.use(officeGovernanceDemoRouter)")).toBeLessThan(source.indexOf("router.use(\"/spiderclaw\""));
    expect(source.indexOf("router.use(officeGovernanceDemoRouter)")).toBeLessThan(source.indexOf("const protectedRouter"));
  });
});
