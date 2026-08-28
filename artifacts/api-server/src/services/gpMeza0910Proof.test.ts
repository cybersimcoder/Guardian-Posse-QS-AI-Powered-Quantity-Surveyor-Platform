import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEZA09_POLICY,
  DEFAULT_MEZA10_POLICY,
  Meza09Scheduler,
  Meza10StateStore,
  digest,
  runMeza0910Proof,
  type Meza09TaskDescriptor,
  type Meza10TransitionRequest,
} from "./gpMeza0910Proof.js";

const fixedClock = () => 1_704_067_200_000;

function admittedContext() {
  const scheduler = new Meza09Scheduler(DEFAULT_MEZA09_POLICY, fixedClock);
  const task: Meza09TaskDescriptor = {
    taskId: "task-1",
    declaredCapability: "telemetry.read",
    priority: 1,
    resourceBudget: 50,
    resourceUse: 10,
    timingContract: { deadlineMs: 100, expectedExecutionMs: 25 },
    predecessorStateDigest: DEFAULT_MEZA09_POLICY.currentPredecessorStateDigest,
    evidenceMode: "inline",
  };
  const admitted = scheduler.admit(task);
  expect(admitted.decision).toBe("ADMITTED");
  expect(admitted.handoff).not.toBeNull();
  return { handoff: admitted.handoff!, scheduler };
}

describe("GP-MEZA-09 scheduler admission gate", () => {
  it("covers every required decision without awarding rejected provenance", () => {
    const report = runMeza0910Proof();
    expect(report.invariants.allSchedulerDecisionsCovered).toBe(true);
    expect(
      report.schedulerCases
        .filter((item) => item.actual !== "ADMITTED")
        .every((item) => !item.schedulerObserved),
    ).toBe(true);
    expect(report.schedulerCases.find((item) => item.actual === "DEFERRED")?.evidenceDisposition)
      .toBe("queued");
  });

  it("appends hash-linked receipts without overwriting earlier receipts", () => {
    const scheduler = new Meza09Scheduler(DEFAULT_MEZA09_POLICY, fixedClock);
    const descriptor: Meza09TaskDescriptor = {
      taskId: "task-1",
      declaredCapability: "telemetry.read",
      priority: 1,
      resourceBudget: 20,
      resourceUse: 10,
      timingContract: { deadlineMs: 100, expectedExecutionMs: 10 },
      predecessorStateDigest: DEFAULT_MEZA09_POLICY.currentPredecessorStateDigest,
      evidenceMode: "inline",
    };
    const first = scheduler.admit(descriptor);
    const firstCopy = structuredClone(first.receipt);
    const second = scheduler.admit({ ...descriptor, taskId: "task-2", resourceUse: 30 });
    expect(second.decision).toBe("BUDGET_REJECTED");
    expect(scheduler.getReceipts()).toHaveLength(2);
    expect(scheduler.getReceipts()[0]).toEqual(firstCopy);
    expect(second.receipt.previousReceiptHash).toBe(first.receipt.receiptHash);
  });
});

describe("GP-MEZA-10 authorized compare-and-commit gate", () => {
  it("leaves state unchanged for each rejected transition class", () => {
    const { handoff, scheduler } = admittedContext();
    const store = new Meza10StateStore(
      "READY",
      DEFAULT_MEZA10_POLICY,
      (candidate) => scheduler.verifyHandoff(candidate),
      fixedClock,
    );
    const initial = store.snapshot();
    const base: Meza10TransitionRequest = {
      transitionId: "t-base",
      taskId: handoff.taskId,
      taskAuthority: handoff.taskAuthority,
      currentPredecessorDigest: initial.digest,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: DEFAULT_MEZA10_POLICY.currentPolicyEpoch,
      proposedState: "RUNNING",
      handoff,
    };
    const requests: Array<[string, Meza10TransitionRequest]> = [
      ["AUTHORITY_DENIED", { ...base, transitionId: "t-a", handoff: null }],
      ["WRITE_CLASS_DENIED", { ...base, transitionId: "t-w", permittedWriteClass: "DELETE_ALL" }],
      ["POLICY_EPOCH_MISMATCH", { ...base, transitionId: "t-e", policyEpoch: "old" }],
      ["STALE_PREDECESSOR", { ...base, transitionId: "t-s", currentPredecessorDigest: digest("stale") }],
    ];
    for (const [expected, request] of requests) {
      const before = store.snapshot();
      expect(store.transition(request).decision).toBe(expected);
      expect(store.snapshot()).toEqual(before);
    }
  });

  it("allows at most one concurrent caller to commit a shared predecessor", async () => {
    const { handoff, scheduler } = admittedContext();
    const store = new Meza10StateStore(
      "READY",
      DEFAULT_MEZA10_POLICY,
      (candidate) => scheduler.verifyHandoff(candidate),
      fixedClock,
    );
    const predecessor = store.snapshot().digest;
    const request = (n: number): Meza10TransitionRequest => ({
      transitionId: `concurrent-${n}`,
      taskId: handoff.taskId,
      taskAuthority: handoff.taskAuthority,
      currentPredecessorDigest: predecessor,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: DEFAULT_MEZA10_POLICY.currentPolicyEpoch,
      proposedState: `RUNNING-${n}`,
      handoff,
    });
    const results = await Promise.all(
      [1, 2, 3, 4].map((n) => Promise.resolve().then(() => store.transition(request(n)))),
    );
    expect(results.filter((result) => result.decision === "COMMITTED")).toHaveLength(1);
    expect(results.filter((result) => result.decision === "STALE_PREDECESSOR")).toHaveLength(3);
    expect(store.snapshot().version).toBe(1);
  });

  it("supports sequential admit-commit cycles while rejecting stale reuse", () => {
    const scheduler = new Meza09Scheduler(DEFAULT_MEZA09_POLICY, fixedClock);
    const store = new Meza10StateStore(
      "READY",
      DEFAULT_MEZA10_POLICY,
      (candidate) => scheduler.verifyHandoff(candidate),
      fixedClock,
      20,
      20,
      (state) => scheduler.setAuthoritativePredecessor(state.digest),
    );
    const admit = (taskId: string) =>
      scheduler.admit({
        taskId,
        declaredCapability: "telemetry.read",
        priority: 1,
        resourceBudget: 20,
        resourceUse: 10,
        timingContract: { deadlineMs: 100, expectedExecutionMs: 10 },
        predecessorStateDigest: store.snapshot().digest,
        evidenceMode: "inline",
      });
    const first = admit("cycle-1");
    expect(first.decision).toBe("ADMITTED");
    const firstPredecessor = store.snapshot().digest;
    expect(store.transition({
      transitionId: "cycle-transition-1",
      taskId: "cycle-1",
      taskAuthority: "telemetry.read",
      currentPredecessorDigest: firstPredecessor,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: "epoch-1",
      proposedState: "RUNNING",
      handoff: first.handoff,
    }).decision).toBe("COMMITTED");

    const second = admit("cycle-2");
    expect(second.decision).toBe("ADMITTED");
    const secondPredecessor = store.snapshot().digest;
    expect(second.handoff?.predecessorStateDigest).toBe(secondPredecessor);
    expect(store.transition({
      transitionId: "cycle-transition-2",
      taskId: "cycle-2",
      taskAuthority: "telemetry.read",
      currentPredecessorDigest: secondPredecessor,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: "epoch-1",
      proposedState: "COMPLETE",
      handoff: second.handoff,
    }).decision).toBe("COMMITTED");
    expect(store.snapshot().version).toBe(2);

    expect(store.transition({
      transitionId: "stale-reuse",
      taskId: "cycle-1",
      taskAuthority: "telemetry.read",
      currentPredecessorDigest: firstPredecessor,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: "epoch-1",
      proposedState: "STALE",
      handoff: first.handoff,
    }).decision).toBe("STALE_PREDECESSOR");
  });

  it("rejects missing, altered, stale, and out-of-scope handoff context", () => {
    const report = runMeza0910Proof();
    expect(report.handoffChecks.every((item) => item.passed)).toBe(true);
    expect(report.invariants.concurrentSingleCommit).toBe(true);
    expect(report.invariants.rejectedTransitionsPreserveState).toBe(true);
  });

  it("rejects a wholly forged but internally self-consistent handoff", () => {
    const { handoff, scheduler } = admittedContext();
    const store = new Meza10StateStore(
      "READY",
      DEFAULT_MEZA10_POLICY,
      (candidate) => scheduler.verifyHandoff(candidate),
      fixedClock,
    );
    const forgedBody = {
      source: "GP-MEZA-09" as const,
      taskId: "never-admitted",
      taskAuthority: "telemetry.read",
      predecessorStateDigest: store.snapshot().digest,
      schedulerReceiptHash: "b".repeat(64),
      schedulerDecision: "ADMITTED" as const,
    };
    const result = store.transition({
      transitionId: "forged",
      taskId: forgedBody.taskId,
      taskAuthority: forgedBody.taskAuthority,
      currentPredecessorDigest: store.snapshot().digest,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: "epoch-1",
      proposedState: "FORGED",
      handoff: { ...forgedBody, handoffDigest: digest(forgedBody) },
    });
    expect(result.decision).toBe("AUTHORITY_DENIED");
    expect(result.state.version).toBe(0);
    expect(handoff.taskId).toBe("task-1");
  });

  it("bounds retained receipts and invalidates evicted scheduler handoffs", () => {
    const scheduler = new Meza09Scheduler(DEFAULT_MEZA09_POLICY, fixedClock, 2);
    const descriptor: Meza09TaskDescriptor = {
      taskId: "retained-1",
      declaredCapability: "telemetry.read",
      priority: 1,
      resourceBudget: 20,
      resourceUse: 10,
      timingContract: { deadlineMs: 100, expectedExecutionMs: 10 },
      predecessorStateDigest: DEFAULT_MEZA09_POLICY.currentPredecessorStateDigest,
      evidenceMode: "inline",
    };
    const evicted = scheduler.admit(descriptor).handoff!;
    scheduler.admit({ ...descriptor, taskId: "retained-2" });
    scheduler.admit({ ...descriptor, taskId: "retained-3" });
    expect(scheduler.getReceipts()).toHaveLength(2);
    expect(scheduler.verifyHandoff(evicted)).toBe(false);

    const retained = scheduler.admit({ ...descriptor, taskId: "retained-4" }).handoff!;
    const store = new Meza10StateStore(
      "READY",
      DEFAULT_MEZA10_POLICY,
      (candidate) => scheduler.verifyHandoff(candidate),
      fixedClock,
      2,
      2,
    );
    const request: Meza10TransitionRequest = {
      transitionId: "bounded-1",
      taskId: retained.taskId,
      taskAuthority: retained.taskAuthority,
      currentPredecessorDigest: store.snapshot().digest,
      permittedWriteClass: "STATE_UPDATE",
      policyEpoch: "epoch-1",
      proposedState: "ONE",
      handoff: retained,
    };
    store.transition(request);
    store.transition({ ...request, transitionId: "bounded-reject-1" });
    store.transition({ ...request, transitionId: "bounded-reject-2" });
    expect(store.getReceipts()).toHaveLength(2);
  });

  it("produces an identical hash-bound proof record on repeated runs", () => {
    const first = runMeza0910Proof();
    const second = runMeza0910Proof();
    expect(first).toEqual(second);
    const { recordHash, ...body } = first;
    expect(recordHash).toBe(digest(body));
  });
});