import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
const s = vi.hoisted(() => {
  const execFile = vi.fn();
  Object.defineProperty(execFile, Symbol.for("nodejs.util.promisify.custom"), {
    value: vi.fn(async () => ({ stdout: "synthetic read-only observation", stderr: "" })),
  });
  return { query: vi.fn(), log: vi.fn(), model: vi.fn(), execFile };
});
vi.mock("@workspace/db", () => ({ pool: { query: s.query } }));
vi.mock("node:child_process", () => ({ execFile: s.execFile, exec: vi.fn() }));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: s.log }));
vi.mock("../lib/spiderclawIdentity.js", () => ({ spiderclawInferenceActor: () => "platform:synthetic" }));
vi.mock("../lib/localAiConfig.js", () => ({ resolveOpenAICompatEndpoint: () => ({
  model: "synthetic-model", baseUrl: "http://synthetic-model.invalid", apiKey: "fixture", isLocal: true,
}) }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.headers.authorization === "Bearer synthetic" ? next() : res.status(401).json({ error: "Sign in" }),
  requireAdmin: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
  getUserEmail: () => "synthetic@example.test", verifyToken: () => ({ isAdmin: true }),
}));
vi.mock("../middleware/clerkOrLegacyAdmin.js", () => ({
  requireClerkAdminOrLegacyAuth: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
}));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({ authorizeSpiderclawInference: vi.fn() }));
vi.mock("../services/internalAgentActivityRecorder.js", () => ({
  recordInternalActivityInvocation: vi.fn(), recordInternalAgentActivity: vi.fn(),
}));
import commandRouter from "./sc-command-agent";
import coachRouter from "./sc-cmmc-coach";
const nativeFetch = globalThis.fetch;
const app = express(); app.use(express.json()); app.use(commandRouter); app.use(coachRouter);
let server: ReturnType<typeof app.listen>, base: string;
beforeAll(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => {
  vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "1");
  vi.stubGlobal("fetch", s.model);
  s.query.mockReset().mockResolvedValue({ rows: [{ id: 77 }], rowCount: 1 });
  s.log.mockReset().mockResolvedValue({ status: "RECORDED", governance: "LINKED" });
  s.model.mockReset();
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const request = (path: string, data?: unknown) => nativeFetch(`${base}${path}`, {
  method: data === undefined ? "GET" : "POST", headers: {
    Authorization: "Bearer synthetic", "Content-Type": "application/json",
  }, ...(data === undefined ? {} : { body: JSON.stringify(data) }),
});
it("records a blocked command without attempting to execute it", async () => {
  const response = await request("/agent/command/execute", { command: "rm -rf /" });
  expect(response.status).toBe(403);
  expect(s.log).toHaveBeenCalledWith(expect.objectContaining({
    userLabel: "platform:synthetic", sourceKind: "tool", outcome: "denied", route: "sc-command/execute",
  }));
  expect(s.model).not.toHaveBeenCalled();
});
it("records actual read-only command completion separately from an AI inference", async () => {
  const response = await request("/agent/command/execute", { command: "uptime" });
  expect(response.status).toBe(200);
  expect(s.log).toHaveBeenCalledWith(expect.objectContaining({
    sourceKind: "tool", outcome: "succeeded", userLabel: "platform:synthetic",
  }));
  expect((await response.json()).actionAudit.status).toBe("RECORDED");
});
it("warns that a command already ran if its result could not be retained", async () => {
  s.log.mockResolvedValue({ status: "UNAVAILABLE" });
  const response = await request("/agent/command/execute", { command: "uptime" });
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ executed: true, error: expect.stringContaining("Do not rerun") });
});
it.each([
  ["/agent/firewall", undefined],
  ["/cmmc-coach/generate-policy", { controlId: "AC.L1-3.1.22" }],
])("records attributed failed model attempts for %s", async (path, body) => {
  s.model.mockRejectedValue(new Error("synthetic provider failure"));
  expect((await request(path as string, body)).status).toBe(500);
  expect(s.log).toHaveBeenCalledWith(expect.objectContaining({
    userLabel: "platform:synthetic", sourceKind: "model", outcome: "failed",
  }));
});
it("does not record an upstream HTTP error or empty policy as a successful inference", async () => {
  s.model.mockResolvedValue(new Response("failure", { status: 500 }));
  const response = await request("/cmmc-coach/generate-policy", { controlId: "AC.L1-3.1.22" });
  expect(response.status).toBe(500);
  expect(s.log.mock.calls.every(([record]) => record.outcome === "failed")).toBe(true);
});
it("releases no governed policy when its audit is unavailable", async () => {
  s.model.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "synthetic policy" } }] })));
  s.log.mockResolvedValue({ status: "UNAVAILABLE" });
  const response = await request("/cmmc-coach/generate-policy", { controlId: "AC.L1-3.1.22" });
  expect(response.status).toBe(503);
  expect((await response.json()).policy).toBeUndefined();
});
