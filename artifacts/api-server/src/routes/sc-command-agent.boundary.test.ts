import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

const { query, execFile } = vi.hoisted(() => ({
  query: vi.fn(async () => ({ rows: [] })),
  execFile: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("node:child_process", () => ({ execFile }));
vi.mock("../middleware/security.js", () => ({
  verifyToken: vi.fn(() => ({ email: "operator@example.invalid", isAdmin: true })),
  // Native Overwatch is outside this dispatch fixture; never grant it admin.
  requireAdmin: (_req: express.Request, res: express.Response) =>
    res.status(403).json({ error: "Admin fixture unavailable" }),
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.headers.authorization === "Bearer signed-fixture"
      ? next()
      : res.status(401).json({ error: "Authentication required" }),
}));
vi.mock("../services/internalAgentActivityRecorder.js", () => ({
  recordInternalActivityInvocation: vi.fn(async () => undefined),
  recordInternalAgentActivity: vi.fn(async () => undefined),
}));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: vi.fn().mockResolvedValue({ status: "RECORDED" }) }));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({ authorizeSpiderclawInference: vi.fn().mockResolvedValue("synthetic:authorization") }));

const { default: router } = await import("./sc-command-agent.js");
const app = express();
app.use(express.json());
app.use(router);

describe("SpiderClaw command dispatch boundary", () => {
  const previousFlag = process.env.SPIDERCLAW_LOCAL_COMMANDS;
  beforeEach(() => {
    query.mockClear();
    execFile.mockClear();
    process.env.SPIDERCLAW_LOCAL_COMMANDS = "1";
  });
  afterEach(() => {
    if (previousFlag === undefined) delete process.env.SPIDERCLAW_LOCAL_COMMANDS;
    else process.env.SPIDERCLAW_LOCAL_COMMANDS = previousFlag;
  });

  async function request(command: string, authorization?: string) {
    const server = app.listen(0, "127.0.0.1");
    try {
      await new Promise<void>(resolve => server.once("listening", resolve));
      const address = server.address() as AddressInfo;
      return await fetch(`http://127.0.0.1:${address.port}/agent/command/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authorization ? { Authorization: authorization } : {}),
        },
        body: JSON.stringify({ command }),
      });
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close(error => error ? reject(error) : resolve()),
      );
    }
  }

  it("rejects anonymous callers before any command or database action", async () => {
    expect((await request("uptime")).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
    expect(execFile).not.toHaveBeenCalled();
  });

  it("records a denial before returning and never dispatches a chained command", async () => {
    const response = await request("uptime; touch /tmp/unwanted", "Bearer signed-fixture");
    expect(response.status).toBe(403);
    expect(query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO sc_command_history"))).toBe(true);
    expect(execFile).not.toHaveBeenCalled();
  });

  it("fails closed when the local Hub execution flag is absent", async () => {
    delete process.env.SPIDERCLAW_LOCAL_COMMANDS;
    expect((await request("uptime", "Bearer signed-fixture")).status).toBe(503);
    expect(execFile).not.toHaveBeenCalled();
  });
});