import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn() },
}));

vi.mock("./audit-chain.js", () => ({
  appendChainedAudit: vi.fn(),
  loadAndVerifyChain: vi.fn(),
}));

import { pool } from "@workspace/db";
import { appendChainedAudit, loadAndVerifyChain } from "./audit-chain.js";
import {
  GOVERNANCE_OUTCOMES,
  appendGovernanceAction,
  buildGovernanceEnvelope,
  hashGovernanceValue,
  redactGovernancePayload,
  validateGovernanceApproval,
  verifyGovernanceChain,
} from "./governance-action.js";

const baseInput = {
  actionId: "action-1",
  requestId: "request-1",
  agent: "lsoa",
  actor: "operator:test",
  actionType: "file_write",
  target: "local-file",
  phase: "execution" as const,
  decision: "allowed" as const,
  outcome: "executed" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(pool.query).mockResolvedValue({ rows: [], rowCount: 0 } as never);
  vi.mocked(appendChainedAudit).mockResolvedValue(41);
});

describe("governance action envelope", () => {
  it("represents allowed, denied, failed, timeout and interruption distinctly", () => {
    expect(GOVERNANCE_OUTCOMES).toEqual(expect.arrayContaining([
      "allowed", "denied", "failed", "timed_out", "interrupted", "executed",
    ]));
    for (const outcome of ["allowed", "denied", "failed"] as const) {
      expect(buildGovernanceEnvelope({ ...baseInput, outcome }).outcome).toBe(outcome);
    }
  });

  it("makes the high-risk approval boundary explicit", () => {
    const pending = buildGovernanceEnvelope({
      ...baseInput,
      phase: "authorization",
      decision: "pending",
      outcome: "requested",
      approvalRequired: true,
      approvalSatisfied: false,
    });
    expect(pending.approvalBoundary).toEqual({ required: true, satisfied: false, approver: null });
  });

  it("redacts sensitive structured data and stores only payload hashes", async () => {
    const secret = "super-secret-value";
    expect(redactGovernancePayload({
      apiKey: secret,
      nested: { password: secret, safeCount: 2 },
      command: `curl -H Authorization:${secret}`,
    })).toEqual({
      apiKey: "[REDACTED]",
      nested: { password: "[REDACTED]", safeCount: 2 },
      command: "[REDACTED]",
    });

    await appendGovernanceAction({
      ...baseInput,
      payloadHashes: { command: hashGovernanceValue(secret) },
    });
    const chainedInput = vi.mocked(appendChainedAudit).mock.calls[0]?.[0];
    expect(JSON.stringify(chainedInput)).not.toContain(secret);
    expect(JSON.stringify(chainedInput)).toContain(hashGovernanceValue(secret));
  });

  it("preserves governance vocabulary while redacting credential-shaped values", () => {
    expect(redactGovernancePayload({
      phase: "authorization",
      decision: "allowed",
      bearer: "Bearer abcdefghijklmnopqrstuvwxyz.1234567890.signature",
    })).toEqual({
      phase: "authorization",
      decision: "allowed",
      bearer: "[REDACTED]",
    });
  });

  it("returns the original receipt for an idempotent replay", async () => {
    const envelope = buildGovernanceEnvelope(baseInput);
    vi.mocked(pool.query).mockResolvedValue({
      rows: [{
        id: 77,
        created_at: "2026-08-26T12:00:00.000Z",
        metadata: { governance: envelope, integrity: { keyed: true, mac: "abc", prevMac: "def" } },
      }],
      rowCount: 1,
    } as never);

    const result = await appendGovernanceAction(baseInput);
    expect(result).toMatchObject({ rowId: 77, replayed: true, envelope: { actionId: "action-1" } });
    expect(appendChainedAudit).not.toHaveBeenCalled();
  });

  it("links to the race winner when a concurrent unique request wins the append", async () => {
    const envelope = buildGovernanceEnvelope(baseInput);
    let lookupCount = 0;
    vi.mocked(pool.query).mockImplementation(async (sql) => {
      if (String(sql).includes("CREATE UNIQUE INDEX")) return { rows: [], rowCount: 0 } as never;
      lookupCount += 1;
      if (lookupCount === 1) return { rows: [], rowCount: 0 } as never;
      return {
        rows: [{
          id: 88,
          created_at: "2026-08-26T12:00:00.000Z",
          metadata: { governance: envelope, integrity: { keyed: true } },
        }],
        rowCount: 1,
      } as never;
    });
    vi.mocked(appendChainedAudit).mockResolvedValueOnce(null);

    await expect(appendGovernanceAction(baseInput)).resolves.toMatchObject({
      rowId: 88,
      replayed: true,
      envelope: { actionId: "action-1" },
    });
  });

  it("rejects a forged approval that is not bound to the submitted payload hashes", async () => {
    const approval = buildGovernanceEnvelope({
      ...baseInput,
      phase: "authorization",
      decision: "allowed",
      outcome: "allowed",
      approvalRequired: true,
      approvalSatisfied: true,
      approver: "admin@example.test",
      payloadHashes: { command: hashGovernanceValue("approved-command") },
    });
    vi.mocked(pool.query).mockResolvedValue({
      rows: [{
        id: 99,
        created_at: "2026-08-26T12:00:00.000Z",
        metadata: { governance: approval, integrity: { keyed: true } },
      }],
      rowCount: 1,
    } as never);

    await expect(validateGovernanceApproval(
      "action-1",
      "request-1",
      { command: hashGovernanceValue("different-command") },
    )).resolves.toBeNull();
  });

  it("reports a tampered chain as broken rather than silently valid", async () => {
    vi.mocked(loadAndVerifyChain).mockResolvedValue({
      valid: false,
      keyed: true,
      total: 3,
      errors: ["record 2 MAC mismatch"],
      truncated: false,
    } as never);
    await expect(verifyGovernanceChain()).resolves.toMatchObject({
      valid: false,
      status: "broken",
      errors: ["record 2 MAC mismatch"],
    });
  });
});