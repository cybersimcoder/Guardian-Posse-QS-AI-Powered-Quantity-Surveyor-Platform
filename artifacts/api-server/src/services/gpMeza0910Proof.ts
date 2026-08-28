/**
 * GP-MEZA-09 / GP-MEZA-10 candidate-specific proof gates.
 *
 * This module is intentionally separate from the existing RTCR receipt service:
 * RTCR binds caller-asserted task context, while these gates perform the
 * candidate-specific admission and persistent-state decisions.
 *
 * HONESTY BOUNDARY:
 * - The deterministic proof runner executes in the Node host process.
 * - It is not evidence of MCU timing, WCET, memory footprint, certification,
 *   compliance, or patentability.
 * - The state store below is a concrete in-process store for reproducible
 *   compare-and-commit tests; production persistence must preserve the same
 *   atomic predecessor check.
 */

import { createHash } from "node:crypto";

export const MEZA09_DECISIONS = [
  "ADMITTED",
  "DEFERRED",
  "CAPABILITY_REJECTED",
  "BUDGET_REJECTED",
  "PREDECESSOR_MISMATCH",
  "DEADLINE_UNRESOLVED",
] as const;
export type Meza09Decision = (typeof MEZA09_DECISIONS)[number];

export const MEZA10_DECISIONS = [
  "COMMITTED",
  "STALE_PREDECESSOR",
  "AUTHORITY_DENIED",
  "WRITE_CLASS_DENIED",
  "POLICY_EPOCH_MISMATCH",
  "TRANSITION_REPLAYED",
] as const;
export type Meza10Decision = (typeof MEZA10_DECISIONS)[number];

export type TimingContract = {
  deadlineMs: number | null;
  expectedExecutionMs: number;
};

export type Meza09TaskDescriptor = {
  taskId: string;
  declaredCapability: string;
  priority: number;
  resourceBudget: number;
  resourceUse: number;
  timingContract: TimingContract;
  predecessorStateDigest: string;
  evidenceMode: "inline" | "deferred";
};

export type Meza09Policy = {
  capabilities: Record<string, { maxResourceUse: number }>;
  currentPredecessorStateDigest: string;
};

export type Meza09Receipt = {
  docket: "GP-MEZA-09";
  sequence: number;
  task: Meza09TaskDescriptor;
  decision: Meza09Decision;
  reason: Meza09Decision;
  schedulerObserved: boolean;
  evidenceDisposition: "inline" | "queued" | "not-created";
  observedAt: string;
  previousReceiptHash: string;
  receiptHash: string;
  provenanceEligible: boolean;
};

export type Meza09Result = {
  decision: Meza09Decision;
  receipt: Meza09Receipt;
  handoff: Meza09Handoff | null;
};

export type Meza09Handoff = {
  source: "GP-MEZA-09";
  taskId: string;
  taskAuthority: string;
  predecessorStateDigest: string;
  schedulerReceiptHash: string;
  schedulerDecision: "ADMITTED";
  handoffDigest: string;
};

const GENESIS_HASH = "0".repeat(64);

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, canonicalize(entry)]),
    );
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export function digest(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export class Meza09Scheduler {
  private readonly receipts: Meza09Receipt[] = [];
  private nextSequence = 1;
  private authoritativePredecessor: string;

  constructor(
    private readonly policy: Meza09Policy,
    private readonly clock: () => number = () => Date.now(),
    private readonly maxReceipts = 256,
  ) {
    this.authoritativePredecessor = policy.currentPredecessorStateDigest;
  }

  admit(descriptor: Meza09TaskDescriptor): Meza09Result {
    const capability = this.policy.capabilities[descriptor.declaredCapability];
    let decision: Meza09Decision;

    if (
      descriptor.timingContract.deadlineMs === null ||
      descriptor.timingContract.deadlineMs <= 0 ||
      descriptor.timingContract.expectedExecutionMs > descriptor.timingContract.deadlineMs
    ) {
      decision = "DEADLINE_UNRESOLVED";
    } else if (descriptor.predecessorStateDigest !== this.authoritativePredecessor) {
      decision = "PREDECESSOR_MISMATCH";
    } else if (!capability) {
      decision = "CAPABILITY_REJECTED";
    } else if (
      descriptor.resourceUse > descriptor.resourceBudget ||
      descriptor.resourceUse > capability.maxResourceUse
    ) {
      decision = "BUDGET_REJECTED";
    } else if (descriptor.evidenceMode === "deferred") {
      decision = "DEFERRED";
    } else {
      decision = "ADMITTED";
    }

    const sequence = this.nextSequence++;
    const schedulerObserved = decision === "ADMITTED";
    const receiptWithoutHash = {
      docket: "GP-MEZA-09" as const,
      sequence,
      task: descriptor,
      decision,
      reason: decision,
      schedulerObserved,
      evidenceDisposition:
        decision === "ADMITTED"
          ? ("inline" as const)
          : decision === "DEFERRED"
            ? ("queued" as const)
            : ("not-created" as const),
      observedAt: new Date(this.clock()).toISOString(),
      previousReceiptHash: this.receipts.at(-1)?.receiptHash ?? GENESIS_HASH,
      provenanceEligible: schedulerObserved,
    };
    const receipt: Meza09Receipt = {
      ...receiptWithoutHash,
      receiptHash: digest(receiptWithoutHash),
    };
    this.receipts.push(receipt);
    if (this.receipts.length > this.maxReceipts) {
      this.receipts.splice(0, this.receipts.length - this.maxReceipts);
    }

    return {
      decision,
      receipt,
      handoff: schedulerObserved
        ? (() => {
            const handoffBody = {
            source: "GP-MEZA-09",
            taskId: descriptor.taskId,
            taskAuthority: descriptor.declaredCapability,
            predecessorStateDigest: descriptor.predecessorStateDigest,
            schedulerReceiptHash: receipt.receiptHash,
            schedulerDecision: "ADMITTED",
            } as const;
            return { ...handoffBody, handoffDigest: digest(handoffBody) };
          })()
        : null,
    };
  }

  getReceipts(): readonly Meza09Receipt[] {
    return this.receipts;
  }

  setAuthoritativePredecessor(stateDigest: string): void {
    this.authoritativePredecessor = stateDigest;
  }

  getAuthoritativePredecessor(): string {
    return this.authoritativePredecessor;
  }

  verifyHandoff(handoff: Meza09Handoff): boolean {
    const receipt = this.receipts.find(
      (candidate) => candidate.receiptHash === handoff.schedulerReceiptHash,
    );
    return Boolean(
      receipt &&
      receipt.decision === "ADMITTED" &&
      receipt.schedulerObserved &&
      receipt.task.taskId === handoff.taskId &&
      receipt.task.declaredCapability === handoff.taskAuthority &&
      receipt.task.predecessorStateDigest === handoff.predecessorStateDigest &&
      handoff.handoffDigest ===
        digest({
          source: handoff.source,
          taskId: handoff.taskId,
          taskAuthority: handoff.taskAuthority,
          predecessorStateDigest: handoff.predecessorStateDigest,
          schedulerReceiptHash: handoff.schedulerReceiptHash,
          schedulerDecision: handoff.schedulerDecision,
        }),
    );
  }
}

export type Meza10TransitionRequest = {
  transitionId: string;
  taskId: string;
  taskAuthority: string;
  currentPredecessorDigest: string;
  permittedWriteClass: string;
  policyEpoch: string;
  proposedState: string;
  handoff: Meza09Handoff | null;
};

export type Meza10AuthorityPolicy = {
  authorities: Record<string, { writeClasses: string[] }>;
  currentPolicyEpoch: string;
};

export type Meza10StateSnapshot = {
  stateId: string;
  state: string;
  digest: string;
  version: number;
  policyEpoch: string;
};

export type Meza10Receipt = {
  docket: "GP-MEZA-10";
  transitionId: string;
  taskId: string;
  taskAuthority: string;
  priorStateDigest: string;
  proposedStateDigest: string;
  permittedWriteClass: string;
  policyEpoch: string;
  decision: Meza10Decision;
  reason: Meza10Decision;
  committedStateId: string | null;
  previousReceiptHash: string;
  receiptHash: string;
  observedAt: string;
};

export type Meza10Result = {
  decision: Meza10Decision;
  receipt: Meza10Receipt;
  state: Meza10StateSnapshot;
};

export class Meza10StateStore {
  private current: Meza10StateSnapshot;
  private readonly receipts: Meza10Receipt[] = [];
  private readonly committedTransitionIds = new Set<string>();
  private readonly committedTransitionOrder: string[] = [];

  constructor(
    initialState: string,
    private readonly policy: Meza10AuthorityPolicy,
    private readonly verifyHandoff: (handoff: Meza09Handoff) => boolean,
    private readonly clock: () => number = () => Date.now(),
    private readonly maxReceipts = 256,
    private readonly maxReplayIds = 256,
    private readonly onCommit?: (state: Meza10StateSnapshot) => void,
  ) {
    this.current = this.makeState("state-0", initialState, 0, policy.currentPolicyEpoch);
  }

  private makeState(
    stateId: string,
    state: string,
    version: number,
    policyEpoch: string,
  ): Meza10StateSnapshot {
    return {
      stateId,
      state,
      digest: digest({ stateId, state, version, policyEpoch }),
      version,
      policyEpoch,
    };
  }

  /**
   * Synchronous compare-and-commit is atomic with respect to Node's event loop:
   * no await occurs between checking the predecessor and replacing current.
   */
  transition(request: Meza10TransitionRequest): Meza10Result {
    let decision: Meza10Decision;
    const authority = this.policy.authorities[request.taskAuthority];

    if (this.committedTransitionIds.has(request.transitionId)) {
      decision = "TRANSITION_REPLAYED";
    } else if (
      !request.handoff ||
      request.handoff.source !== "GP-MEZA-09" ||
      request.handoff.schedulerDecision !== "ADMITTED" ||
      request.handoff.taskId !== request.taskId ||
      request.handoff.taskAuthority !== request.taskAuthority ||
      !this.verifyHandoff(request.handoff)
    ) {
      decision = "AUTHORITY_DENIED";
    } else if (!authority) {
      decision = "AUTHORITY_DENIED";
    } else if (!authority.writeClasses.includes(request.permittedWriteClass)) {
      decision = "WRITE_CLASS_DENIED";
    } else if (request.policyEpoch !== this.policy.currentPolicyEpoch) {
      decision = "POLICY_EPOCH_MISMATCH";
    } else if (
      request.handoff.predecessorStateDigest !== request.currentPredecessorDigest ||
      request.currentPredecessorDigest !== this.current.digest
    ) {
      decision = "STALE_PREDECESSOR";
    } else {
      decision = "COMMITTED";
    }

    const proposedStateDigest = digest({
      proposedState: request.proposedState,
      priorStateDigest: this.current.digest,
      transitionId: request.transitionId,
    });
    const committedStateId =
      decision === "COMMITTED" ? `state-${this.current.version + 1}` : null;
    const receiptWithoutHash = {
      docket: "GP-MEZA-10" as const,
      transitionId: request.transitionId,
      taskId: request.taskId,
      taskAuthority: request.taskAuthority,
      priorStateDigest: this.current.digest,
      proposedStateDigest,
      permittedWriteClass: request.permittedWriteClass,
      policyEpoch: request.policyEpoch,
      decision,
      reason: decision,
      committedStateId,
      previousReceiptHash: this.receipts.at(-1)?.receiptHash ?? GENESIS_HASH,
      observedAt: new Date(this.clock()).toISOString(),
    };
    const receipt: Meza10Receipt = {
      ...receiptWithoutHash,
      receiptHash: digest(receiptWithoutHash),
    };
    this.receipts.push(receipt);
    if (this.receipts.length > this.maxReceipts) {
      this.receipts.splice(0, this.receipts.length - this.maxReceipts);
    }

    if (decision === "COMMITTED") {
      this.current = this.makeState(
        committedStateId!,
        request.proposedState,
        this.current.version + 1,
        request.policyEpoch,
      );
      this.committedTransitionIds.add(request.transitionId);
      this.committedTransitionOrder.push(request.transitionId);
      while (this.committedTransitionOrder.length > this.maxReplayIds) {
        const evicted = this.committedTransitionOrder.shift();
        if (evicted) this.committedTransitionIds.delete(evicted);
      }
      this.onCommit?.(this.current);
    }

    return { decision, receipt, state: this.current };
  }

  snapshot(): Meza10StateSnapshot {
    return this.current;
  }

  getReceipts(): readonly Meza10Receipt[] {
    return this.receipts;
  }
}

export const DEFAULT_MEZA09_POLICY: Meza09Policy = {
  currentPredecessorStateDigest: digest({
    stateId: "state-0",
    state: "READY",
    version: 0,
    policyEpoch: "epoch-1",
  }),
  capabilities: {
    "telemetry.read": { maxResourceUse: 100 },
    "governance.seal": { maxResourceUse: 50 },
  },
};

export const DEFAULT_MEZA10_POLICY: Meza10AuthorityPolicy = {
  currentPolicyEpoch: "epoch-1",
  authorities: {
    "telemetry.read": { writeClasses: ["STATE_UPDATE"] },
    "governance.seal": { writeClasses: ["STATE_UPDATE", "RECEIPT_SEAL"] },
  },
};

export const LIVE_MEZA09_SCHEDULER = new Meza09Scheduler(DEFAULT_MEZA09_POLICY);
export const LIVE_MEZA10_STORE = new Meza10StateStore(
  "READY",
  DEFAULT_MEZA10_POLICY,
  (handoff) => LIVE_MEZA09_SCHEDULER.verifyHandoff(handoff),
  () => Date.now(),
  256,
  256,
  (state) => LIVE_MEZA09_SCHEDULER.setAuthoritativePredecessor(state.digest),
);

function baseDescriptor(overrides: Partial<Meza09TaskDescriptor> = {}): Meza09TaskDescriptor {
  return {
    taskId: "telemetry-cycle-001",
    declaredCapability: "telemetry.read",
    priority: 2,
    resourceBudget: 50,
    resourceUse: 20,
    timingContract: { deadlineMs: 100, expectedExecutionMs: 40 },
    predecessorStateDigest: DEFAULT_MEZA09_POLICY.currentPredecessorStateDigest,
    evidenceMode: "inline",
    ...overrides,
  };
}

function requireDecision<T extends { decision: string }>(
  actual: T,
  expected: string,
  label: string,
): T {
  if (actual.decision !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual.decision}`);
  }
  return actual;
}

export type Meza0910ProofReport = {
  schema: "gp-meza-09-10-proof/v1";
  runId: "GP-MEZA-09-10-PROOF-0001";
  executionSurface: "node-host-process";
  targetExecution: false;
  realtimeGuarantees: false;
  honesty:
    "Host-process software gate evidence; not MCU/on-target timing, WCET, footprint, certification, compliance, or patentability.";
  schedulerCases: Array<{
    name: string;
    expected: Meza09Decision;
    actual: Meza09Decision;
    receiptHash: string;
    schedulerObserved: boolean;
    evidenceDisposition: Meza09Receipt["evidenceDisposition"];
  }>;
  transitionCases: Array<{
    name: string;
    expected: Meza10Decision;
    actual: Meza10Decision;
    receiptHash: string;
    stateDigestAfter: string;
  }>;
  handoffChecks: Array<{ name: string; actual: Meza10Decision; passed: boolean }>;
  invariants: {
    allSchedulerDecisionsCovered: boolean;
    allTransitionDecisionsCovered: boolean;
    rejectedTransitionsPreserveState: boolean;
    concurrentSingleCommit: boolean;
    schedulerDoesNotAuthorizePersistentWrite: boolean;
    appendOnlyReceipts: boolean;
  };
  recordHash: string;
};

export function runMeza0910Proof(): Meza0910ProofReport {
  const fixedNow = () => 1_704_067_200_000;
  const scheduler = new Meza09Scheduler(DEFAULT_MEZA09_POLICY, fixedNow);
  const schedulerCases = [
    ["admitted", "ADMITTED", baseDescriptor()],
    ["deferred evidence", "DEFERRED", baseDescriptor({ evidenceMode: "deferred" })],
    [
      "capability mismatch",
      "CAPABILITY_REJECTED",
      baseDescriptor({ declaredCapability: "unknown.capability" }),
    ],
    [
      "budget exceeded",
      "BUDGET_REJECTED",
      baseDescriptor({ resourceUse: 60 }),
    ],
    [
      "predecessor mismatch",
      "PREDECESSOR_MISMATCH",
      baseDescriptor({ predecessorStateDigest: "f".repeat(64) }),
    ],
    [
      "deadline unresolved",
      "DEADLINE_UNRESOLVED",
      baseDescriptor({ timingContract: { deadlineMs: 20, expectedExecutionMs: 40 } }),
    ],
  ] as const;
  const schedulerResults = schedulerCases.map(([name, expected, descriptor]) => {
    const result = requireDecision(scheduler.admit(descriptor), expected, name);
    return {
      name,
      expected,
      actual: result.decision,
      receiptHash: result.receipt.receiptHash,
      schedulerObserved: result.receipt.schedulerObserved,
      evidenceDisposition: result.receipt.evidenceDisposition,
    };
  });
  const admitted = scheduler.admit(baseDescriptor({ taskId: "handoff-task-001" }));
  requireDecision(admitted, "ADMITTED", "handoff admission");

  const store = new Meza10StateStore(
    "READY",
    DEFAULT_MEZA10_POLICY,
    (handoff) => scheduler.verifyHandoff(handoff),
    fixedNow,
  );
  const initialState = store.snapshot();
  const acceptedRequest: Meza10TransitionRequest = {
    transitionId: "transition-accepted-001",
    taskId: "handoff-task-001",
    taskAuthority: "telemetry.read",
    currentPredecessorDigest: initialState.digest,
    permittedWriteClass: "STATE_UPDATE",
    policyEpoch: "epoch-1",
    proposedState: "RUNNING",
    handoff: admitted.handoff,
  };
  const committed = requireDecision(
    store.transition(acceptedRequest),
    "COMMITTED",
    "committed transition",
  );
  const committedState = committed.state;

  const transitionInputs: Array<[string, Meza10Decision, Meza10TransitionRequest]> = [
    [
      "stale predecessor",
      "STALE_PREDECESSOR",
      { ...acceptedRequest, transitionId: "transition-stale-001", currentPredecessorDigest: initialState.digest },
    ],
    [
      "authority denied",
      "AUTHORITY_DENIED",
      { ...acceptedRequest, transitionId: "transition-authority-001", taskAuthority: "unknown.authority", handoff: null },
    ],
    [
      "write class denied",
      "WRITE_CLASS_DENIED",
      { ...acceptedRequest, transitionId: "transition-write-class-001", currentPredecessorDigest: committedState.digest, permittedWriteClass: "FORBIDDEN_WRITE" },
    ],
    [
      "policy epoch mismatch",
      "POLICY_EPOCH_MISMATCH",
      { ...acceptedRequest, transitionId: "transition-epoch-001", currentPredecessorDigest: committedState.digest, policyEpoch: "epoch-stale" },
    ],
    [
      "transition replay",
      "TRANSITION_REPLAYED",
      acceptedRequest,
    ],
  ];
  const transitionCases = transitionInputs.map(([name, expected, request]) => {
    const before = store.snapshot();
    const result = requireDecision(store.transition(request), expected, name);
    if (expected !== "COMMITTED" && result.state.digest !== before.digest) {
      throw new Error(`${name}: rejected transition changed persistent state`);
    }
    return {
      name,
      expected,
      actual: result.decision,
      receiptHash: result.receipt.receiptHash,
      stateDigestAfter: result.state.digest,
    };
  });

  const alteredHandoff = {
    ...acceptedRequest,
    transitionId: "handoff-altered-001",
    currentPredecessorDigest: committedState.digest,
    handoff: { ...admitted.handoff!, schedulerReceiptHash: "a".repeat(64) },
  };
  const missingHandoff = {
    ...acceptedRequest,
    transitionId: "handoff-missing-001",
    currentPredecessorDigest: committedState.digest,
    handoff: null,
  };
  const outOfScopeHandoff = {
    ...acceptedRequest,
    transitionId: "handoff-out-of-scope-001",
    currentPredecessorDigest: committedState.digest,
    handoff: { ...admitted.handoff!, source: "GP-MEZA-09" as const, taskId: "other-task" },
  };
  const handoffChecks = [alteredHandoff, missingHandoff, outOfScopeHandoff].map((request) => {
    const result = store.transition(request);
    return {
      name: request.transitionId,
      actual: result.decision,
      passed: result.decision === "AUTHORITY_DENIED" && result.state.digest === committedState.digest,
    };
  });

  const concurrentScheduler = new Meza09Scheduler(DEFAULT_MEZA09_POLICY, fixedNow);
  const concurrentAdmission = concurrentScheduler.admit(
    baseDescriptor({ taskId: "handoff-task-001" }),
  );
  const concurrentStore = new Meza10StateStore(
    "READY",
    DEFAULT_MEZA10_POLICY,
    (handoff) => concurrentScheduler.verifyHandoff(handoff),
    fixedNow,
  );
  const concurrentInitial = concurrentStore.snapshot();
  const concurrentRequests = [1, 2].map((n) => ({
    ...acceptedRequest,
    transitionId: `concurrent-${n}`,
    currentPredecessorDigest: concurrentInitial.digest,
    handoff: concurrentAdmission.handoff,
  }));
  const concurrentResults = concurrentRequests.map((request) => concurrentStore.transition(request));
  const commitCount = concurrentResults.filter((result) => result.decision === "COMMITTED").length;
  const allSchedulerDecisionsCovered = new Set(schedulerResults.map((item) => item.actual)).size === 6;
  const allTransitionDecisionsCovered =
    new Set(["COMMITTED", ...transitionCases.map((item) => item.actual)]).size === 6;
  const rejectedTransitionsPreserveState = transitionCases.every(
    (item) => item.expected === "COMMITTED" || item.stateDigestAfter === committedState.digest,
  );
  const handoffPassed = handoffChecks.every((item) => item.passed);
  const appendOnlyReceipts =
    scheduler.getReceipts().length === 7 &&
    store.getReceipts().length === 9 &&
    scheduler.getReceipts().every((receipt, index) => receipt.sequence === index + 1);
  const body = {
    schema: "gp-meza-09-10-proof/v1" as const,
    runId: "GP-MEZA-09-10-PROOF-0001" as const,
    executionSurface: "node-host-process" as const,
    targetExecution: false as const,
    realtimeGuarantees: false as const,
    honesty:
      "Host-process software gate evidence; not MCU/on-target timing, WCET, footprint, certification, compliance, or patentability." as const,
    schedulerCases: schedulerResults,
    transitionCases,
    handoffChecks,
    invariants: {
      allSchedulerDecisionsCovered,
      allTransitionDecisionsCovered,
      rejectedTransitionsPreserveState,
      concurrentSingleCommit: commitCount === 1,
      schedulerDoesNotAuthorizePersistentWrite: admitted.handoff !== null && !("committedStateId" in admitted),
      appendOnlyReceipts,
    },
  };
  const report = { ...body, recordHash: digest(body) };
  if (
    !allSchedulerDecisionsCovered ||
    !allTransitionDecisionsCovered ||
    !rejectedTransitionsPreserveState ||
    commitCount !== 1 ||
    !handoffPassed ||
    !appendOnlyReceipts
  ) {
    throw new Error("GP-MEZA-09/10 proof invariants failed");
  }
  return report;
}