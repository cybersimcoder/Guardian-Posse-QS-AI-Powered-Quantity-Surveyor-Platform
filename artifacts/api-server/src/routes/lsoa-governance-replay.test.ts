import { afterAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (sql: string) => {
      if (sql.includes("SELECT session_id FROM lsoa_sessions")) {
        return { rows: [{ session_id: "session-0001" }], rowCount: 1 };
      }
      if (sql.includes("SELECT chain_hash")) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    }),
  },
}));

vi.mock("../lib/governance-action.js", () => ({
  hashGovernanceValue: (value: unknown) => `hash:${JSON.stringify(value)}`,
  findGovernanceActionByRequestId: vi.fn().mockResolvedValue(null),
  validateGovernanceApproval: vi.fn(),
  appendGovernanceAction: vi.fn().mockResolvedValue({
    rowId: 42,
    replayed: true,
    envelope: {
      actionId: "winner-action",
      requestId: "lsoa:seal:same-request",
      outcome: "requested",
    },
  }),
}));

import { pool } from "@workspace/db";
import lsoaRouter from "./lsoa.js";
import {
  appendGovernanceAction,
  findGovernanceActionByRequestId,
  hashGovernanceValue,
} from "../lib/governance-action.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/api", lsoaRouter);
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

describe("LSOA canonical replay gate", () => {
  it("rejects live Zapier-style action payloads before any seal is written", async () => {
    await serverReady;
    vi.mocked(pool.query).mockClear();
    vi.mocked(appendGovernanceAction).mockClear();

    const response = await fetch(`${baseUrl}/api/lsoa/action/seal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lsoa-session-id": "session-0001",
      },
      body: JSON.stringify({
        actionType: "zap",
        instruction: "send a live message",
        resolvedTool: "zapier.run",
        resolvedParams: {
          app: "Slack",
          event: "Send channel message",
          mode: "live",
          dataSummary: "A live message",
        },
        idempotencyKey: "live-zap-request",
      }),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: "zapier_dry_run_contract_required",
    });
    expect(appendGovernanceAction).not.toHaveBeenCalled();
    const specializedInserts = vi.mocked(pool.query).mock.calls.filter(
      ([sql]) => String(sql).includes("INSERT INTO lsoa_audit_chain"),
    );
    expect(specializedInserts).toHaveLength(0);
  });

  it("returns the winning action before writing a second specialized seal", async () => {
    await serverReady;
    vi.mocked(findGovernanceActionByRequestId).mockResolvedValue(null);
    vi.mocked(appendGovernanceAction).mockResolvedValue({
      rowId: 42,
      replayed: true,
      envelope: {
        actionId: "winner-action",
        requestId: "lsoa:seal:same-request",
        outcome: "requested",
      },
    } as never);
    const response = await fetch(`${baseUrl}/api/lsoa/action/seal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lsoa-session-id": "session-0001",
      },
      body: JSON.stringify({
        actionType: "file_write",
        instruction: "write governed output",
        idempotencyKey: "same-request",
      }),
    });

    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({
      replayed: true,
      originalActionId: "winner-action",
      governanceReceiptId: 42,
      status: "in_progress",
    });
    const specializedInserts = vi.mocked(pool.query).mock.calls.filter(
      ([sql]) => String(sql).includes("INSERT INTO lsoa_audit_chain"),
    );
    expect(specializedInserts).toHaveLength(0);
  });

  it("lets exactly one of two distinct completion requests claim and terminate the action", async () => {
    await serverReady;
    vi.mocked(pool.query).mockClear();
    vi.mocked(appendGovernanceAction).mockClear();
    let claimCount = 0;
    vi.mocked(pool.query).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM lsoa_audit_chain") && sql.includes("requires_confirm")) {
        return {
          rows: [{
            action_id: "action-1",
            action_type: "file_read",
            requires_confirm: false,
            status: "pending",
            pre_seal_hash: "a".repeat(64),
            chain_hash: "b".repeat(64),
            completion_claim_id: null,
            completion_payload_hash: null,
          }],
          rowCount: 1,
        } as never;
      }
      if (sql.includes("completion_claim_id") && sql.includes("status = 'pending'")) {
        claimCount += 1;
        return claimCount === 1
          ? { rows: [{ action_id: "action-1" }], rowCount: 1 } as never
          : { rows: [], rowCount: 0 } as never;
      }
      if (sql.includes("AND status = 'completing'")) {
        return { rows: [{ action_id: "action-1" }], rowCount: 1 } as never;
      }
      return { rows: [], rowCount: 0 } as never;
    });
    vi.mocked(appendGovernanceAction).mockImplementation(async (input) => ({
      rowId: 43,
      replayed: false,
      envelope: {
        ...input,
        outcome: input.outcome,
      },
    } as never));

    const submit = (idempotencyKey: string, status: string) =>
      fetch(`${baseUrl}/api/lsoa/action/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lsoa-session-id": "session-0001",
        },
        body: JSON.stringify({
          actionId: "action-1",
          status,
          idempotencyKey,
          resultContent: `result-${idempotencyKey}`,
        }),
      });
    const responses = await Promise.all([
      submit("completion-a", "executed"),
      submit("completion-b", "failed"),
    ]);
    const statuses = responses.map((response) => response.status).sort();

    expect(statuses).toEqual([200, 409]);
    expect(appendGovernanceAction).toHaveBeenCalledTimes(1);
    const terminalUpdates = vi.mocked(pool.query).mock.calls.filter(
      ([sql]) => String(sql).includes("AND status = 'completing'"),
    );
    expect(terminalUpdates).toHaveLength(1);
  });

  it("reconciles a reserved completion from its canonical receipt on same-key retry", async () => {
    await serverReady;
    vi.mocked(pool.query).mockClear();
    vi.mocked(appendGovernanceAction).mockClear();
    const payloadHash = hashGovernanceValue({
      status: "failed",
      resultHash: null,
      resultSummary: hashGovernanceValue(null),
      userConfirmed: false,
      modelName: null,
      modelProvider: null,
      approvalReference: null,
    });
    const retryRequestId = `lsoa:complete:action-1:${hashGovernanceValue("same-result")}`;
    vi.mocked(pool.query).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM lsoa_audit_chain") && sql.includes("requires_confirm")) {
        return {
          rows: [{
            action_id: "action-1",
            action_type: "file_read",
            requires_confirm: false,
            status: "completing",
            pre_seal_hash: "a".repeat(64),
            chain_hash: "b".repeat(64),
            completion_claim_id: retryRequestId,
            completion_payload_hash: payloadHash,
          }],
          rowCount: 1,
        } as never;
      }
      if (sql.includes("AND status = 'completing'")) {
        return { rows: [{ action_id: "action-1" }], rowCount: 1 } as never;
      }
      return { rows: [], rowCount: 0 } as never;
    });
    vi.mocked(appendGovernanceAction).mockResolvedValue({
      rowId: 44,
      replayed: true,
      envelope: {
        actionId: "action-1",
        requestId: retryRequestId,
        outcome: "failed",
      },
    } as never);

    const response = await fetch(`${baseUrl}/api/lsoa/action/complete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lsoa-session-id": "session-0001",
      },
      body: JSON.stringify({
        actionId: "action-1",
        status: "failed",
        idempotencyKey: "same-result",
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      replayed: true,
      actionId: "action-1",
      governanceReceiptId: 44,
      status: "failed",
    });
    const terminalUpdates = vi.mocked(pool.query).mock.calls.filter(
      ([sql]) => String(sql).includes("AND status = 'completing'"),
    );
    expect(terminalUpdates).toHaveLength(1);
  });
});