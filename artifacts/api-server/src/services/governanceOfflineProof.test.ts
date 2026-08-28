import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock("../lib/audit-chain.js", () => ({
  appendChainedAudit: vi.fn(),
  loadAndVerifyChain: vi.fn(),
}));

vi.mock("../lib/guardianPosseRelay.js", () => ({
  relayState: {
    online: false,
    registered: false,
  },
  dispatchGovernanceCommand: vi.fn(),
}));

vi.mock("../routes/agents.js", () => ({
  reviewLocalAgentAction: vi.fn(),
}));

vi.mock("../routes/evidence-packages.js", () => ({
  projectGovernanceEvidence: vi.fn((input: {
    runId: string;
    subject: string;
    steps: Array<{ receiptId: string }>;
  }) => ({
    packageId: `GP-GOV-EP-${input.runId}`,
    generatedAt: "2026-08-26T12:00:00.000Z",
    subject: input.subject,
    source: "governance-run",
    chainRoot: "e".repeat(64),
    chainRootAlgorithm: "SHA-256 test root",
    receiptIds: input.steps.map(step => step.receiptId),
    status: "projected",
    disclaimer: "test projection",
  })),
}));

import { db } from "@workspace/db";
import {
  appendChainedAudit,
  loadAndVerifyChain,
} from "../lib/audit-chain.js";
import {
  dispatchGovernanceCommand,
  relayState,
} from "../lib/guardianPosseRelay.js";
import { reviewLocalAgentAction } from "../routes/agents.js";
import {
  GOVERNANCE_PROOF_STEPS,
  replayQueuedGovernanceRun,
  runGovernanceOfflineProof,
} from "./governanceOfflineProof.js";

const executeMock = vi.mocked(db.execute);
const transactionMock = vi.mocked(db.transaction);
const appendMock = vi.mocked(appendChainedAudit);
const verifyMock = vi.mocked(loadAndVerifyChain);
const reviewMock = vi.mocked(reviewLocalAgentAction);
const dispatchMock = vi.mocked(dispatchGovernanceCommand);
const originalSessionSecret = process.env["SESSION_SECRET"];

beforeEach(() => {
  process.env["SESSION_SECRET"] = "governance-proof-test-session-secret";
  vi.clearAllMocks();
  relayState.online = false;
  relayState.registered = false;
  executeMock.mockResolvedValue({
    rows: [
      {
        id: 42,
        decision_id: 42,
        subject: "DOE facility governance demonstration",
        operation: "governed-decision",
        crta_hash: "c".repeat(64),
        created_at: "2026-08-26T12:00:00.000Z",
        n: 1,
      },
    ],
  } as never);
  transactionMock.mockImplementation(
    async (callback: (tx: { execute: typeof db.execute }) => unknown) =>
      callback({ execute: db.execute }) as never,
  );
  let auditId = 100;
  appendMock.mockImplementation(async () => auditId++);
  verifyMock.mockResolvedValue({
    valid: true,
    count: 11,
    brokenAt: -1,
    reason: "chain intact — all links authenticated",
    ids: Array.from({ length: 11 }, (_, index) => 100 + index),
    truncated: false,
  });
  reviewMock.mockReturnValue({
    agentId: "guardian-posse-relay",
    action: "governed-decision",
    status: "degraded",
    observedStatus: "down",
    reason: "relay down; queued for replay",
  });
  dispatchMock.mockResolvedValue({
    accepted: false,
    status: "unavailable",
    dispatchId: null,
    reason: "relay unavailable",
    httpStatus: null,
  });
});

afterAll(() => {
  if (originalSessionSecret === undefined) {
    delete process.env["SESSION_SECRET"];
  } else {
    process.env["SESSION_SECRET"] = originalSessionSecret;
  }
});

describe("runGovernanceOfflineProof", () => {
  it.each([
    ["empty object", {}],
    ["null", null],
    ["array", ["not", "a", "governed", "object"]],
    ["primitive", "raw text"],
  ])("fails closed at INPUT-CR for explicit %s input", async (_label, input) => {
    const result = await runGovernanceOfflineProof(
      {
        subject: "DOE facility governance demonstration",
        operation: "governed-decision",
        input: input as never,
      },
      "operator@example.test",
    );

    expect(result.steps).toHaveLength(11);
    expect(result.steps[0]?.inputPayload).toEqual({
      subject: "DOE facility governance demonstration",
      operation: "governed-decision",
      input,
    });
    expect(result.steps[0]).toMatchObject({
      id: "input",
      receiptId: "INPUT-CR",
      status: "failed",
    });
    expect(result.steps[0]?.failureReason).toMatch(/input must/i);
    expect(result.steps.find(step => step.id === "governer")?.status).toBe("skipped");
    expect(result.terminal.sealed).toBe(false);
    expect(result.status).toBe("failed");
  });

  it("records all 11 receipts with predecessor linkage and honest offline degradation", async () => {
    const result = await runGovernanceOfflineProof(
      {
        subject: "DOE facility governance demonstration",
        operation: "governed-decision",
        input: { source: "test" },
      },
      "operator@example.test",
    );

    expect(result.steps).toHaveLength(11);
    expect(result.steps.map(step => step.receiptId)).toEqual(
      GOVERNANCE_PROOF_STEPS.map(step => step.receiptId),
    );
    expect(result.mode).toBe("offline");
    expect(result.status).toBe("degraded");
    expect(result.terminal.sealed).toBe(true);
    expect(result.terminal.verification.valid).toBe(true);
    expect(
      result.steps.find(step => step.id === "spiderclaw")?.status,
    ).toBe("degraded");
    const dispatch = result.steps.find(step => step.id === "pi-mesh");
    expect(dispatch?.status).toBe("queued");
    expect(dispatch?.replay).toMatchObject({
      capability: "relay.replay",
      endpoint: expect.stringMatching(
        /^\/api\/gpcr\/governance-runs\/.+\/replay$/,
      ),
      method: "POST",
    });

    for (let index = 0; index < result.steps.length; index += 1) {
      const step = result.steps[index]!;
      expect(step.inputHash).toMatch(/^[0-9a-f]{64}$/);
      expect(step.outputHash).toMatch(/^[0-9a-f]{64}$/);
      expect(step.predecessorHash).toMatch(/^[0-9a-f]{64}$/);
      expect(step.auditId).not.toBeNull();
      if (index > 0) {
        expect(step.predecessorHash).toBe(
          result.steps[index - 1]!.outputHash,
        );
      }
    }
    expect(appendMock).toHaveBeenCalledTimes(11);
    expect(appendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        signingKey: "governance-proof-test-session-secret",
      }),
    );
    expect(verifyMock).toHaveBeenCalledWith(
      expect.stringMatching(/^governance-proof:/),
      2000,
      200_000,
      { explicitKey: "governance-proof-test-session-secret" },
    );
  });

  it("reports completed only when relay work and terminal verification succeed", async () => {
    relayState.online = true;
    relayState.registered = true;
    dispatchMock.mockResolvedValue({
      accepted: true,
      status: "accepted",
      dispatchId: "relay-dispatch-001",
      reason: null,
      httpStatus: 202,
    });
    reviewMock.mockReturnValue({
      agentId: "guardian-posse-relay",
      action: "governed-decision",
      status: "passed",
      observedStatus: "ok",
      reason: "agent action review completed",
    });

    const result = await runGovernanceOfflineProof(
      { subject: "DOE facility governance demonstration" },
      "operator@example.test",
    );

    expect(result.mode).toBe("online");
    expect(result.status).toBe("completed");
    expect(result.steps.every(step => step.status === "passed")).toBe(true);
    expect(result.terminal.sealed).toBe(true);
    expect(result.terminal.verification.valid).toBe(true);
  });

  it("refuses a completed result when terminal chain verification fails", async () => {
    relayState.online = true;
    relayState.registered = true;
    dispatchMock.mockResolvedValue({
      accepted: true,
      status: "accepted",
      dispatchId: "relay-dispatch-002",
      reason: null,
      httpStatus: 202,
    });
    reviewMock.mockReturnValue({
      agentId: "guardian-posse-relay",
      action: "governed-decision",
      status: "passed",
      observedStatus: "ok",
      reason: "agent action review completed",
    });
    verifyMock.mockResolvedValue({
      valid: false,
      count: 11,
      brokenAt: 0,
      reason: "entry 0 is unsigned",
      ids: Array.from({ length: 11 }, (_, index) => 100 + index),
      truncated: false,
    });

    const result = await runGovernanceOfflineProof(
      { subject: "DOE facility governance demonstration" },
      "operator@example.test",
    );

    expect(result.status).toBe("failed");
    expect(result.terminal.sealed).toBe(true);
    expect(result.terminal.verification.valid).toBe(false);
    expect(result.terminal.failureReason).toContain("unsigned");
  });

  it("queues relay work when the authenticated dispatch is not acknowledged", async () => {
    relayState.online = true;
    relayState.registered = true;
    reviewMock.mockReturnValue({
      agentId: "guardian-posse-relay",
      action: "governed-decision",
      status: "passed",
      observedStatus: "ok",
      reason: "agent action review completed",
    });
    dispatchMock.mockResolvedValue({
      accepted: false,
      status: "rejected",
      dispatchId: null,
      reason: "relay rejected governance command",
      httpStatus: 422,
    });

    const result = await runGovernanceOfflineProof(
      { subject: "DOE facility governance demonstration" },
      "operator@example.test",
    );

    expect(result.status).toBe("degraded");
    expect(result.terminal.sealed).toBe(true);
    expect(result.steps.find(step => step.id === "pi-mesh")).toMatchObject({
      status: "queued",
      failureReason: "relay rejected governance command",
    });
  });

  it("fails closed when an audit append is unavailable without rewriting the step hash", async () => {
    appendMock.mockResolvedValueOnce(null);

    const result = await runGovernanceOfflineProof(
      { subject: "DOE facility governance demonstration" },
      "operator@example.test",
    );

    expect(result.status).toBe("failed");
    expect(result.terminal.sealed).toBe(false);
    expect(result.steps[0]).toMatchObject({
      status: "passed",
      auditId: null,
      failureReason: "local audit-chain append unavailable",
    });
    expect(result.steps[1]?.status).toBe("skipped");
  });

  it("fails closed when a durable receipt cannot be finalized", async () => {
    let executeCount = 0;
    executeMock.mockImplementation(async () => {
      executeCount += 1;
      if (executeCount === 6) {
        throw new Error("receipt finalization write failed");
      }
      return {
        rows: [
          {
            id: 42,
            decision_id: 42,
            subject: "DOE facility governance demonstration",
            operation: "governed-decision",
            crta_hash: "c".repeat(64),
            n: 1,
          },
        ],
      } as never;
    });

    const result = await runGovernanceOfflineProof(
      { subject: "DOE facility governance demonstration" },
      "operator@example.test",
    );

    expect(result.status).toBe("failed");
    expect(result.terminal.sealed).toBe(false);
    expect(result.terminal.verification.valid).toBe(true);
    expect(result.terminal.failureReason).toContain(
      "receipt finalization write failed",
    );
  });
});

describe("replayQueuedGovernanceRun", () => {
  const runId = "11111111-1111-4111-8111-111111111111";

  it("leaves replay queued while the relay remains unavailable", async () => {
    const result = await replayQueuedGovernanceRun(
      runId,
      "operator@example.test",
    );

    expect(result.status).toBe("queued");
    expect(result.replayed).toBe(false);
    expect(executeMock).not.toHaveBeenCalled();
  });

  it("dispatches and audit-records queued work after relay recovery", async () => {
    relayState.online = true;
    relayState.registered = true;
    dispatchMock.mockResolvedValue({
      accepted: true,
      status: "accepted",
      dispatchId: "relay-dispatch-replay-001",
      reason: null,
      httpStatus: 202,
    });

    const result = await replayQueuedGovernanceRun(
      runId,
      "operator@example.test",
    );

    expect(result.status).toBe("completed");
    expect(result.replayed).toBe(true);
    expect(result.decisionId).toBe(42);
    expect(result.fccCommandId).toBe("relay-dispatch-replay-001");
    expect(result.feedbackIds).toEqual([42]);
    expect(appendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        stream: `governance-replay:${runId}`,
        eventType: "governance.proof.replay",
      }),
    );
  });

  it("releases a replay lease after a transient dispatch failure", async () => {
    relayState.online = true;
    relayState.registered = true;
    dispatchMock.mockResolvedValue({
      accepted: true,
      status: "accepted",
      dispatchId: "relay-dispatch-replay-002",
      reason: null,
      httpStatus: 202,
    });
    transactionMock.mockRejectedValueOnce(new Error("temporary database fault"));

    const result = await replayQueuedGovernanceRun(
      runId,
      "operator@example.test",
    );

    expect(result.status).toBe("failed");
    expect(result.replayed).toBe(false);
    expect(result.reason).toContain("temporary database fault");
    expect(executeMock).toHaveBeenCalled();
  });

  it("does not mark replay complete without a relay acknowledgement", async () => {
    relayState.online = true;
    relayState.registered = true;
    dispatchMock.mockResolvedValue({
      accepted: false,
      status: "rejected",
      dispatchId: null,
      reason: "relay rejected governance command",
      httpStatus: 422,
    });

    const result = await replayQueuedGovernanceRun(
      runId,
      "operator@example.test",
    );

    expect(result.status).toBe("failed");
    expect(result.replayed).toBe(false);
    expect(result.auditId).toBeNull();
    expect(result.reason).toContain("relay rejected");
    expect(appendMock).not.toHaveBeenCalled();
  });
});