import { afterAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

vi.mock("../lib/governance-action.js", () => ({
  hashGovernanceValue: (value: unknown) => `hash:${JSON.stringify(value)}`,
  appendGovernanceAction: vi.fn(),
  findGovernanceActionByRequestId: vi.fn(),
  validateGovernanceApproval: vi.fn(),
}));

import agentsRouter from "./agents.js";
import {
  appendGovernanceAction,
  findGovernanceActionByRequestId,
  validateGovernanceApproval,
} from "../lib/governance-action.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/api/agents", agentsRouter);
  const instance = http.createServer(app);
  instance.listen(0, "127.0.0.1", () => {
    server = instance;
    baseUrl = `http://127.0.0.1:${(instance.address() as AddressInfo).port}`;
    resolve();
  });
  instance.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
});

describe("agent shell governance approval", () => {
  it("does not execute when the approval reference is forged", async () => {
    await serverReady;
    vi.mocked(findGovernanceActionByRequestId).mockImplementation(async (requestId) => {
      if (requestId.includes(":result:")) return null;
      return {
        rowId: 10,
        envelope: {
          actionId: "action-original",
          requestId,
          outcome: "requested",
        },
      } as never;
    });
    vi.mocked(validateGovernanceApproval).mockResolvedValue(null);
    vi.mocked(appendGovernanceAction).mockResolvedValue({ rowId: 11, replayed: false } as never);

    const response = await fetch(`${baseUrl}/api/agents/exec`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        command: "printf should-not-run",
        idempotencyKey: "same-command",
        approved: true,
        approvalReference: "operator-approval:forged",
      }),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "invalid_operator_approval" });
    expect(appendGovernanceAction).not.toHaveBeenCalled();
  });
});