import { describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createOfficeDemoRouter } from "./office-governance-demo.js";
import { runOfficeDemo } from "../services/officeGovernanceDemo.js";

async function withServer(work: (base: string) => Promise<void>, run = runOfficeDemo) {
  const app = express(); app.use(express.json());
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
    await withServer(async base => {
      const result = await fetch(base, { method: "POST" });
      expect(result.status).toBe(503);
      expect((await result.json()).receipts).toBeUndefined();
    }, async () => { throw new Error("fixture execution failure"); });
  });
  it("mounts only the exact synthetic route ahead of unrelated catch-all guards", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    expect(source.indexOf("router.use(officeGovernanceDemoRouter)")).toBeLessThan(source.indexOf("router.use(\"/spiderclaw\""));
    expect(source.indexOf("router.use(officeGovernanceDemoRouter)")).toBeLessThan(source.indexOf("const protectedRouter"));
  });
});
