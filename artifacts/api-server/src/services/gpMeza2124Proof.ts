import {
  MEZA_EXECUTION_HONESTY,
  MEZA_FILING_INPUTS,
  digest,
  mezaCandidateBindingDigest,
} from "./gpMeza2124Shared.js";
import {
  MEZA21_DECISIONS,
  Meza21PathProvenanceGate,
  type Meza21PathRequest,
  type Meza21Result,
} from "./gpMeza21PathProvenance.js";
import {
  MEZA22_DECISIONS,
  Meza22EgressSelector,
  type Meza22Request,
  type Meza22Result,
} from "./gpMeza22EgressSelector.js";
import {
  MEZA23_DECISIONS,
  Meza23NetworkTwinReconciler,
  type Meza23Request,
  type Meza23Result,
} from "./gpMeza23NetworkTwin.js";
import {
  MEZA24_DECISIONS,
  Meza24TrustBudgetChain,
  type Meza24Grant,
  type Meza24Result,
  type Meza24TransferRequest,
} from "./gpMeza24TrustHandoff.js";

const FIXED_NOW = 1_704_067_200_000;
const fixedClock = () => FIXED_NOW;

function requireDecision<T extends { decision: string }>(
  result: T,
  expected: string,
  label: string,
): T {
  if (result.decision !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${result.decision}`);
  }
  return result;
}

function basePath(overrides: Partial<Meza21PathRequest> = {}): Meza21PathRequest {
  return {
    pathId: "path-001",
    scope: "network.alpha",
    declaredPath: ["n1", "n2", "n3"],
    observedPath: ["n1", "n2", "n3"],
    nodes: [
      { nodeId: "n1", interfaceId: "if-1", scope: "network.alpha" },
      { nodeId: "n2", interfaceId: "if-2", scope: "network.alpha" },
      { nodeId: "n3", interfaceId: "if-3", scope: "network.alpha" },
      { nodeId: "n4", interfaceId: "if-4", scope: "network.alpha" },
    ],
    policyEdges: [
      { edgeId: "e12", fromNodeId: "n1", toNodeId: "n2", policyId: "p1", allowed: true },
      { edgeId: "e23", fromNodeId: "n2", toNodeId: "n3", policyId: "p2", allowed: true },
      { edgeId: "e24", fromNodeId: "n2", toNodeId: "n4", policyId: "p3", allowed: true },
    ],
    observationWindow: { startMs: FIXED_NOW - 1_000, endMs: FIXED_NOW + 1_000 },
    observedAtMs: FIXED_NOW,
    observationComplete: true,
    predecessorDigest: digest("MEZA-21-PREDECESSOR"),
    candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-21"),
    ...overrides,
  };
}

function baseEgress(
  pathResult: Meza21Result,
  overrides: Partial<Meza22Request> = {},
): Meza22Request {
  return {
    requestId: "egress-001",
    destination: "evidence.example",
    dataClass: "CUI",
    trustContext: "HIGH",
    maxCost: 20,
    allowedDestinations: ["evidence.example"],
    candidates: [
      {
        routeId: "route-a",
        destination: "evidence.example",
        dataClass: "CUI",
        trustContext: "HIGH",
        cost: 10,
        authorized: true,
        available: true,
      },
    ],
    predecessorDigest: pathResult.receipt.receiptHash,
    pathHandoff: pathResult.handoff!,
    requestedAtMs: FIXED_NOW,
    validUntilMs: FIXED_NOW + 1_000,
    candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-22"),
    ...overrides,
  };
}

function baseTwin(
  pathResult: Meza21Result,
  overrides: Partial<Meza23Request> = {},
): Meza23Request {
  return {
    twinId: "twin-001",
    scope: "network.alpha",
    alignmentWindow: { startMs: FIXED_NOW - 1_000, endMs: FIXED_NOW + 1_000 },
    observations: [
      { source: "local", topologyDigest: "topology-a", observedAtMs: FIXED_NOW, scope: "network.alpha" },
      { source: "edge", topologyDigest: "topology-a", observedAtMs: FIXED_NOW, scope: "network.alpha" },
      { source: "external", topologyDigest: "topology-a", observedAtMs: FIXED_NOW, scope: "network.alpha" },
    ],
    predecessorDigest: pathResult.receipt.receiptHash,
    pathHandoff: pathResult.handoff!,
    verificationAvailable: true,
    candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-23"),
    ...overrides,
  };
}

function rootGrant(grantId: string, overrides: Partial<Meza24Grant> = {}): Meza24Grant {
  return {
    grantId,
    scope: ["READ_PATH", "SEAL_RECEIPT"],
    budget: 10,
    expiresAtMs: FIXED_NOW + 10_000,
    predecessorDigest: digest(`origin:${grantId}`),
    revoked: false,
    parentReceiptHash: null,
    parentGrantId: null,
    consumed: false,
    candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-24"),
    ...overrides,
  };
}

function transferFor(
  grant: Meza24Grant,
  overrides: Partial<Meza24TransferRequest> = {},
): Meza24TransferRequest {
  return {
    transferId: `transfer:${grant.grantId}`,
    grantId: grant.grantId,
    relayId: "relay-a",
    requestedScope: ["READ_PATH"],
    requestedSpend: grant.budget,
    nowMs: FIXED_NOW,
    predecessorDigest: grant.predecessorDigest,
    parentReceiptHash: grant.parentReceiptHash,
    relayReady: true,
    candidateBindingDigest: grant.candidateBindingDigest,
    ...overrides,
  };
}

type CaseSummary = {
  name: string;
  expected: string;
  actual: string;
  reason: string;
  receiptHash: string;
};

export type Meza2124ProofReport = {
  schema: "gp-meza-21-24-proof/v1";
  runId: "GP-MEZA-21-24-PROOF-0001";
  executionSurface: "node-host-process";
  stateDurability: "process-lifetime-bounded";
  targetExecution: false;
  legalConclusion: false;
  complianceCertification: false;
  honesty: typeof MEZA_EXECUTION_HONESTY;
  acceptanceCriteriaDigests: Record<"GP-MEZA-21" | "GP-MEZA-22" | "GP-MEZA-23" | "GP-MEZA-24", string>;
  filingInputs: typeof MEZA_FILING_INPUTS;
  cases: {
    meza21: CaseSummary[];
    meza22: CaseSummary[];
    meza23: CaseSummary[];
    meza24: CaseSummary[];
  };
  invariants: {
    everyDecisionClassCovered: boolean;
    declaredAndObservedPathsPreserved: boolean;
    rejectedAlternativesRecorded: boolean;
    broaderFallbackNeverImplicitlyAuthorized: boolean;
    noObserverBecomesUniversalTruth: boolean;
    typedPathContextTransfersNoRouteAuthority: boolean;
    trustBudgetNeverExceeded: boolean;
    unusedAuthorityReturned: boolean;
    relayScopeCannotExpand: boolean;
    predecessorSingleUseIsAtomic: boolean;
    chainCannotCloseWithoutReceipt: boolean;
    appendOnlyAndBounded: boolean;
  };
  recordHash: string;
};

export function runMeza2124Proof(): Meza2124ProofReport {
  const pathGate = new Meza21PathProvenanceGate(fixedClock, 16);
  const pathInputs: Array<[string, string, Meza21PathRequest]> = [
    ["matching path", "ACCEPTED", basePath()],
    ["declared-observed divergence", "DEGRADED", basePath({ pathId: "path-diverged", observedPath: ["n1", "n2", "n4"] })],
    ["denied policy edge", "DENIED", basePath({
      pathId: "path-denied",
      policyEdges: basePath().policyEdges.map((edge) => edge.edgeId === "e23" ? { ...edge, allowed: false } : edge),
    })],
    ["incomplete observation", "DEFERRED", basePath({ pathId: "path-deferred", observationComplete: false })],
    ["expired observation", "EXPIRED", basePath({
      pathId: "path-expired",
      observationWindow: { startMs: FIXED_NOW - 2_000, endMs: FIXED_NOW - 1 },
      observedAtMs: FIXED_NOW - 1,
    })],
    ["missing scope", "UNRESOLVED", basePath({ pathId: "", scope: "" })],
  ];
  const pathResults = pathInputs.map(([name, expected, input]) => {
    const result = requireDecision(pathGate.evaluate(input), expected, name);
    return { name, expected, result };
  });
  const acceptedPath = pathResults[0].result;

  const egressSelector = new Meza22EgressSelector(
    (handoff) => pathGate.verifyHandoff(handoff),
    16,
  );
  const broadRoute = {
    routeId: "route-broad",
    destination: "evidence.example",
    dataClass: "PUBLIC",
    trustContext: "LOW",
    cost: 1,
    authorized: true,
    available: true,
  };
  const preferredUnavailable = {
    ...baseEgress(acceptedPath).candidates[0],
    routeId: "route-preferred-unavailable",
    available: false,
  };
  const forgedHandoff = {
    ...acceptedPath.handoff!,
    receiptHash: "f".repeat(64),
  };
  const egressInputs: Array<[string, string, Meza22Request]> = [
    ["eligible route", "ACCEPTED", baseEgress(acceptedPath)],
    ["selected route with rejected alternatives", "DEGRADED", baseEgress(acceptedPath, {
      requestId: "egress-degraded",
      candidates: [...baseEgress(acceptedPath).candidates, broadRoute],
    })],
    ["no implicit broader fallback", "DENIED", baseEgress(acceptedPath, {
      requestId: "egress-denied",
      candidates: [preferredUnavailable, broadRoute],
    })],
    ["no candidates", "DEFERRED", baseEgress(acceptedPath, { requestId: "egress-deferred", candidates: [] })],
    ["expired request", "EXPIRED", baseEgress(acceptedPath, {
      requestId: "egress-expired",
      validUntilMs: FIXED_NOW,
    })],
    ["forged path context", "UNRESOLVED", baseEgress(acceptedPath, {
      requestId: "egress-unresolved",
      pathHandoff: forgedHandoff,
      predecessorDigest: forgedHandoff.receiptHash,
    })],
  ];
  const egressResults = egressInputs.map(([name, expected, input]) => {
    const result = requireDecision(egressSelector.select(input), expected, name);
    return { name, expected, result };
  });

  const twinReconciler = new Meza23NetworkTwinReconciler(
    fixedClock,
    16,
    (handoff) => pathGate.verifyHandoff(handoff),
  );
  const divergent = baseTwin(acceptedPath).observations.map((observation) =>
    observation.source === "external"
      ? { ...observation, topologyDigest: "topology-b" }
      : observation,
  );
  const twinInputs: Array<[string, string, Meza23Request]> = [
    ["aligned agreement", "ACCEPTED", baseTwin(acceptedPath)],
    ["bounded divergence", "DEGRADED", baseTwin(acceptedPath, { twinId: "twin-diverged", observations: divergent })],
    ["verification route deferred", "DEFERRED", baseTwin(acceptedPath, {
      twinId: "twin-deferred",
      observations: divergent,
      verificationAvailable: false,
    })],
    ["scope conflict", "DENIED", baseTwin(acceptedPath, {
      twinId: "twin-denied",
      observations: baseTwin(acceptedPath).observations.map((observation) =>
        observation.source === "external" ? { ...observation, scope: "network.other" } : observation,
      ),
    })],
    ["expired alignment", "EXPIRED", baseTwin(acceptedPath, {
      twinId: "twin-expired",
      observations: baseTwin(acceptedPath).observations.map((observation) => ({
        ...observation,
        observedAtMs: FIXED_NOW - 2_000,
      })),
    })],
    ["missing observer", "UNRESOLVED", baseTwin(acceptedPath, {
      twinId: "twin-unresolved",
      observations: baseTwin(acceptedPath).observations.filter((observation) => observation.source !== "external"),
    })],
  ];
  const twinResults = twinInputs.map(([name, expected, input]) => {
    const result = requireDecision(twinReconciler.reconcile(input), expected, name);
    return { name, expected, result };
  });

  const trustCases: Array<{ name: string; expected: string; result: Meza24Result }> = [];
  const runTrustCase = (
    name: string,
    expected: string,
    grant: Meza24Grant | null,
    request: Meza24TransferRequest,
    setup?: (chain: Meza24TrustBudgetChain) => void,
  ) => {
    const chain = new Meza24TrustBudgetChain(fixedClock, 16, 16, 16);
    if (grant) chain.issue(grant);
    setup?.(chain);
    const result = requireDecision(chain.transfer(request), expected, name);
    trustCases.push({ name, expected, result });
    return { chain, result };
  };
  const acceptedGrant = rootGrant("grant-accepted");
  const acceptedTrust = runTrustCase(
    "budget exhausted",
    "ACCEPTED",
    acceptedGrant,
    transferFor(acceptedGrant),
  );
  const remainderGrant = rootGrant("grant-remainder");
  const remainderTrust = runTrustCase(
    "unused authority returned",
    "DEGRADED",
    remainderGrant,
    transferFor(remainderGrant, { requestedSpend: 4 }),
  );
  const deferredGrant = rootGrant("grant-deferred");
  runTrustCase(
    "relay not ready",
    "DEFERRED",
    deferredGrant,
    transferFor(deferredGrant, { relayReady: false }),
  );
  const deniedGrant = rootGrant("grant-denied");
  runTrustCase(
    "scope expansion denied",
    "DENIED",
    deniedGrant,
    transferFor(deniedGrant, { requestedScope: ["ADMIN"] }),
  );
  const expiredGrant = rootGrant("grant-expired", { expiresAtMs: FIXED_NOW });
  runTrustCase(
    "expired grant",
    "EXPIRED",
    expiredGrant,
    transferFor(expiredGrant),
  );
  runTrustCase(
    "missing grant",
    "UNRESOLVED",
    null,
    transferFor(rootGrant("grant-missing")),
  );

  const atomicChain = new Meza24TrustBudgetChain(fixedClock, 16, 16, 16);
  const atomicGrant = rootGrant("grant-atomic");
  atomicChain.issue(atomicGrant);
  const atomicResults = [1, 2].map((ordinal) =>
    atomicChain.transfer(
      transferFor(atomicGrant, { transferId: `atomic-${ordinal}` }),
    ),
  );
  const childGrant = remainderTrust.result.remainingGrant!;
  const childScopeAttempt = remainderTrust.chain.transfer(
    transferFor(childGrant, {
      transferId: "child-scope-expansion",
      requestedScope: ["SEAL_RECEIPT"],
      requestedSpend: 1,
    }),
  );
  const closeWithoutReceipt = acceptedTrust.chain.close(acceptedGrant.grantId, null);
  const closeWithReceipt = acceptedTrust.chain.close(
    acceptedGrant.grantId,
    acceptedTrust.result.receipt.receiptHash,
  );

  const boundedPathGate = new Meza21PathProvenanceGate(fixedClock, 2);
  boundedPathGate.evaluate(basePath({ pathId: "bounded-1" }));
  boundedPathGate.evaluate(basePath({ pathId: "bounded-2" }));
  boundedPathGate.evaluate(basePath({ pathId: "bounded-3" }));

  const criteria = {
    "GP-MEZA-21":
      "Preserve declared and observed paths separately with nodes, interfaces, policy edges, observation windows, transition reasons, and append-oriented receipts.",
    "GP-MEZA-22":
      "Select egress only when destination, data class, trust context, authorization, availability, and cost all pass; record every rejected alternative without broader fallback.",
    "GP-MEZA-23":
      "Preserve local, edge, and external observations, align their windows, classify divergence, and emit a bounded verification route without universal-observer truth.",
    "GP-MEZA-24":
      "Transfer only a scoped trust-budget remainder with expiry, revocation, predecessor, replay, unused-return, and receipt-gated closure checks.",
  } as const;
  const summarize = <T extends { decision: string; receipt: { reason: string; receiptHash: string } }>(
    item: { name: string; expected: string; result: T },
  ): CaseSummary => ({
    name: item.name,
    expected: item.expected,
    actual: item.result.decision,
    reason: item.result.receipt.reason,
    receiptHash: item.result.receipt.receiptHash,
  });
  const everyDecisionClassCovered =
    new Set(pathResults.map((item) => item.result.decision)).size === MEZA21_DECISIONS.length &&
    new Set(egressResults.map((item) => item.result.decision)).size === MEZA22_DECISIONS.length &&
    new Set(twinResults.map((item) => item.result.decision)).size === MEZA23_DECISIONS.length &&
    new Set(trustCases.map((item) => item.result.decision)).size === MEZA24_DECISIONS.length;
  const body = {
    schema: "gp-meza-21-24-proof/v1" as const,
    runId: "GP-MEZA-21-24-PROOF-0001" as const,
    executionSurface: "node-host-process" as const,
    stateDurability: "process-lifetime-bounded" as const,
    targetExecution: false as const,
    legalConclusion: false as const,
    complianceCertification: false as const,
    honesty: MEZA_EXECUTION_HONESTY,
    acceptanceCriteriaDigests: Object.fromEntries(
      Object.entries(criteria).map(([docket, text]) => [docket, digest(text)]),
    ) as Meza2124ProofReport["acceptanceCriteriaDigests"],
    filingInputs: MEZA_FILING_INPUTS,
    cases: {
      meza21: pathResults.map(summarize),
      meza22: egressResults.map(summarize),
      meza23: twinResults.map(summarize),
      meza24: trustCases.map(summarize),
    },
    invariants: {
      everyDecisionClassCovered,
      declaredAndObservedPathsPreserved:
        pathResults[1].result.receipt.graph.declaredPath.join(",") === "n1,n2,n3" &&
        pathResults[1].result.receipt.graph.observedPath.join(",") === "n1,n2,n4",
      rejectedAlternativesRecorded:
        egressResults[1].result.receipt.rejectedAlternatives.length === 1,
      broaderFallbackNeverImplicitlyAuthorized:
        egressResults[2].result.selectedRoute === null &&
        egressResults[2].result.receipt.rejectedAlternatives.some(
          (item) => item.routeId === "route-broad",
        ),
      noObserverBecomesUniversalTruth:
        twinResults[1].result.receipt.verificationRoute === "VERIFY_PAIRWISE",
      typedPathContextTransfersNoRouteAuthority:
        egressResults[2].result.receipt.request.pathHandoff?.decision === "ACCEPTED" &&
        egressResults[2].result.decision === "DENIED",
      trustBudgetNeverExceeded:
        trustCases.every(
          (item) =>
            item.result.decision !== "ACCEPTED" && item.result.decision !== "DEGRADED"
              ? item.result.receipt.consumedBudget === 0
              : item.result.receipt.consumedBudget >= 0 &&
                item.result.receipt.returnedBudget >= 0 &&
                item.result.receipt.consumedBudget +
                  item.result.receipt.returnedBudget ===
                  item.result.receipt.sourceBudget,
        ),
      unusedAuthorityReturned:
        remainderTrust.result.receipt.returnedBudget === 6 &&
        remainderTrust.result.remainingGrant?.budget === 6,
      relayScopeCannotExpand: childScopeAttempt.decision === "DENIED",
      predecessorSingleUseIsAtomic:
        atomicResults.filter((item) => item.decision === "ACCEPTED").length === 1 &&
        atomicResults.filter((item) => item.decision === "DENIED").length === 1,
      chainCannotCloseWithoutReceipt:
        closeWithoutReceipt === "UNRESOLVED" && closeWithReceipt === "ACCEPTED",
      appendOnlyAndBounded:
        pathGate.getReceipts().length === 6 &&
        egressSelector.getReceipts().length === 6 &&
        twinReconciler.getReceipts().length === 6 &&
        boundedPathGate.getReceipts().length === 2,
    },
  };
  const report = { ...body, recordHash: digest(body) };
  if (!Object.values(report.invariants).every(Boolean)) {
    throw new Error("GP-MEZA-21/24 proof invariants failed");
  }
  return report;
}