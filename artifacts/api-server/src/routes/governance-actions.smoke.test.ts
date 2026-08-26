import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

vi.mock("../middleware/security.js", () => ({
  requireAdmin: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.headers["x-test-admin"] === "yes") return next();
    return res.status(403).json({ error: "Admin access required" });
  },
  getUserEmail: () => "admin@example.test",
}));

vi.mock("../lib/governance-action.js", () => ({
  GOVERNANCE_OUTCOMES: ["requested", "allowed", "denied", "executed", "failed", "timed_out", "interrupted"],
  listGovernanceActions: vi.fn(),
  verifyGovernanceChain: vi.fn(),
  exportGovernanceActions: vi.fn(),
  getGovernanceActionByRowId: vi.fn(),
  findPendingGovernanceAction: vi.fn(),
  appendGovernanceAction: vi.fn(),
}));

import governanceActionsRouter from "./governance-actions.js";
import {
  getGovernanceActionByRowId,
  findPendingGovernanceAction,
  appendGovernanceAction,
  listGovernanceActions,
  verifyGovernanceChain,
} from "../lib/governance-action.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.headers["x-test-auth"] === "yes") return next();
    return res.status(401).json({ error: "Unauthorized" });
  });
  app.use("/api/governance-actions", governanceActionsRouter);
  const instance = http.createServer(app);
  instance.listen(0, "127.0.0.1", () => {
    server = instance;
    baseUrl = `http://127.0.0.1:${(instance.address() as AddressInfo).port}`;
    resolve();
  });
  instance.on("error", reject);
});

beforeEach(() => {
  vi.mocked(listGovernanceActions).mockResolvedValue([]);
  vi.mocked(verifyGovernanceChain).mockResolvedValue({
    valid: true,
    status: "intact",
    total: 0,
  } as never);
  vi.mocked(getGovernanceActionByRowId).mockResolvedValue(null);
  vi.mocked(findPendingGovernanceAction).mockResolvedValue(null);
  vi.mocked(appendGovernanceAction).mockResolvedValue({ rowId: 12, replayed: false } as never);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
});

describe("governance action operator access", () => {
  it("rejects unauthenticated and non-admin readers", async () => {
    await serverReady;
    expect((await fetch(`${baseUrl}/api/governance-actions`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/governance-actions`, { headers: { "x-test-auth": "yes" } })).status).toBe(403);
  });

  it("allows an authenticated admin to filter and verify the chain", async () => {
    await serverReady;
    const headers = { "x-test-auth": "yes", "x-test-admin": "yes" };
    const listResponse = await fetch(`${baseUrl}/api/governance-actions?agent=lsoa&outcome=failed`, { headers });
    expect(listResponse.status).toBe(200);
    expect(listGovernanceActions).toHaveBeenCalledWith(expect.objectContaining({ agent: "lsoa", outcome: "failed" }));
    expect((await fetch(`${baseUrl}/api/governance-actions/verify`, { headers })).status).toBe(200);
  });

  it("returns an explicit unknown state when verification cannot run", async () => {
    await serverReady;
    vi.mocked(verifyGovernanceChain).mockRejectedValueOnce(new Error("database unavailable"));
    const response = await fetch(`${baseUrl}/api/governance-actions/verify`, {
      headers: { "x-test-auth": "yes", "x-test-admin": "yes" },
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, status: "unknown" });
  });
});