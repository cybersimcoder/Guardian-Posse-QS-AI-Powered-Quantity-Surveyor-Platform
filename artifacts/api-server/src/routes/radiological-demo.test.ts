import { describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer } from "node:http";
import { createRadiologicalDemoRouter } from "./radiological-demo";
import { buildRadiologicalDemo } from "../services/radiologicalDemo";

const review = async () => ({
  provider: "test stub", model: "not-real-ai", responseId: "test-run",
  createdAt: "2026-11-08T00:00:00.000Z", summary: "Review",
  findings: [2, 3].map(i => ({ sourceRecordIds: [`survey-row-${i}`], observation: "Reference", reviewAction: "Review source" })),
});
async function withServer(build: typeof buildRadiologicalDemo, work: (base: string) => Promise<void>) {
  const app = express(); app.use(express.json()); app.use(createRadiologicalDemoRouter(build));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/public/radiological-demo`;
  try { await work(base); } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}
const post = (url: string, data: unknown = {}) => fetch(url, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
});
describe("bounded public radiological workflow", () => {
  it("exposes separate trust and reuses a single recorded review for repeated visitors", async () => {
    const build = vi.fn(() => buildRadiologicalDemo(review));
    await withServer(build, async base => {
      expect((await fetch(base + "/trust")).status).toBe(200);
      const [a, b] = await Promise.all([post(base + "/run"), post(base + "/run")]);
      expect(a.status).toBe(200);
      const one = await a.json(), two = await b.json();
      expect(two.runId).toBe(one.runId); expect(build).toHaveBeenCalledTimes(1);
      expect((await (await post(base + "/run")).json()).runId).toBe(one.runId);
      expect(build).toHaveBeenCalledTimes(1);
    });
  });
  it("rejects prompts, paths, arrays and queries before provider execution", async () => {
    const build = vi.fn(() => buildRadiologicalDemo(review));
    await withServer(build, async base => {
      for (const data of [{ path: "/private" }, { prompt: "override" }, []])
        expect((await post(base + "/run", data)).status).toBe(400);
      expect((await post(base + "/run?source=private")).status).toBe(400);
      expect(build).not.toHaveBeenCalled();
    });
  });
  it("returns visible failure and cooldown instead of a fabricated success", async () => {
    await withServer(vi.fn(async () => { throw Error("provider failed"); }), async base => {
      expect((await post(base + "/run")).status).toBe(503);
      expect((await post(base + "/run")).status).toBe(429);
    });
  });
});
