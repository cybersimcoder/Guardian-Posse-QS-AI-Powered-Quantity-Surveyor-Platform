import {
  BoundedReceipts,
  digest,
  verifyMezaCandidateBinding,
} from "./gpMeza2124Shared.js";

export const MEZA21_DECISIONS = [
  "ACCEPTED",
  "DENIED",
  "DEFERRED",
  "DEGRADED",
  "EXPIRED",
  "UNRESOLVED",
] as const;
export type Meza21Decision = (typeof MEZA21_DECISIONS)[number];

export type Meza21Node = {
  nodeId: string;
  interfaceId: string;
  scope: string;
};

export type Meza21PolicyEdge = {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  policyId: string;
  allowed: boolean;
};

export type Meza21ObservationWindow = {
  startMs: number;
  endMs: number;
};

export type Meza21PathRequest = {
  pathId: string;
  scope: string;
  declaredPath: string[];
  observedPath: string[];
  nodes: Meza21Node[];
  policyEdges: Meza21PolicyEdge[];
  observationWindow: Meza21ObservationWindow;
  observedAtMs: number;
  observationComplete: boolean;
  predecessorDigest: string;
  candidateBindingDigest: string;
};

export type Meza21RouteTransition = {
  ordinal: number;
  fromNodeId: string;
  toNodeId: string;
  reason:
    | "DECLARED_MATCH"
    | "DECLARED_OBSERVED_MISMATCH"
    | "POLICY_EDGE_DENIED"
    | "OBSERVATION_UNRESOLVED";
};

export type Meza21Receipt = {
  docket: "GP-MEZA-21";
  sequence: number;
  pathId: string;
  scope: string;
  declaredPathDigest: string;
  observedPathDigest: string;
  predecessorDigest: string;
  candidateBindingDigest: string;
  observationWindow: Meza21ObservationWindow;
  graph: {
    nodes: Meza21Node[];
    policyEdges: Meza21PolicyEdge[];
    declaredPath: string[];
    observedPath: string[];
    transitions: Meza21RouteTransition[];
  };
  decision: Meza21Decision;
  reason: string;
  previousReceiptHash: string;
  receiptHash: string;
};

export type Meza21Handoff = {
  source: "GP-MEZA-21";
  pathId: string;
  scope: string;
  decision: "ACCEPTED";
  receiptHash: string;
  observedPathDigest: string;
  predecessorDigest: string;
  candidateBindingDigest: string;
};

export type Meza21Result = {
  decision: Meza21Decision;
  receipt: Meza21Receipt;
  handoff: Meza21Handoff | null;
};

export class Meza21PathProvenanceGate {
  private readonly receipts: BoundedReceipts<Meza21Receipt>;

  constructor(
    private readonly clock: () => number = () => Date.now(),
    maxReceipts = 256,
  ) {
    this.receipts = new BoundedReceipts<Meza21Receipt>(maxReceipts);
  }

  evaluate(request: Meza21PathRequest): Meza21Result {
    const nodeIds = new Set(request.nodes.map((node) => node.nodeId));
    const edgeKey = (from: string, to: string) => `${from}->${to}`;
    const allowedEdges = new Set(
      request.policyEdges
        .filter((edge) => edge.allowed)
        .map((edge) => edgeKey(edge.fromNodeId, edge.toNodeId)),
    );
    const pathInScope = (path: string[]) =>
      path.length >= 2 &&
      path.every(
        (nodeId) =>
          nodeIds.has(nodeId) &&
          request.nodes.find((node) => node.nodeId === nodeId)?.scope === request.scope,
      );
    const transitions: Meza21RouteTransition[] = [];
    const observedEdgesAllowed = request.observedPath
      .slice(0, -1)
      .every((fromNodeId, ordinal) => {
        const toNodeId = request.observedPath[ordinal + 1];
        const allowed = allowedEdges.has(edgeKey(fromNodeId, toNodeId));
        transitions.push({
          ordinal,
          fromNodeId,
          toNodeId,
          reason: allowed
            ? request.declaredPath[ordinal] === fromNodeId &&
                request.declaredPath[ordinal + 1] === toNodeId
              ? "DECLARED_MATCH"
              : "DECLARED_OBSERVED_MISMATCH"
            : "POLICY_EDGE_DENIED",
        });
        return allowed;
      });
    const time = this.clock();
    let decision: Meza21Decision;
    let reason: string;
    if (
      !request.scope ||
      !request.pathId ||
      !request.predecessorDigest ||
      !verifyMezaCandidateBinding("GP-MEZA-21", request.candidateBindingDigest)
    ) {
      decision = "UNRESOLVED";
      reason = "MISSING_SCOPED_INPUT";
    } else if (
      request.observationWindow.startMs > request.observationWindow.endMs ||
      request.observationWindow.endMs < time ||
      request.observedAtMs < request.observationWindow.startMs ||
      request.observedAtMs > request.observationWindow.endMs
    ) {
      decision = "EXPIRED";
      reason = "OBSERVATION_WINDOW_EXPIRED";
    } else if (
      !pathInScope(request.declaredPath) ||
      !pathInScope(request.observedPath)
    ) {
      decision = "DENIED";
      reason = "PATH_NODE_OUT_OF_SCOPE";
    } else if (!request.observationComplete) {
      decision = "DEFERRED";
      reason = "OBSERVATION_INCOMPLETE";
    } else if (!observedEdgesAllowed) {
      decision = "DENIED";
      reason = "POLICY_EDGE_DENIED";
    } else if (
      request.declaredPath.length !== request.observedPath.length ||
      request.declaredPath.some((nodeId, index) => nodeId !== request.observedPath[index])
    ) {
      decision = "DEGRADED";
      reason = "DECLARED_OBSERVED_PATH_DIVERGENCE";
    } else {
      decision = "ACCEPTED";
      reason = "DECLARED_OBSERVED_PATH_MATCH";
    }

    const receipt = this.receipts.append((sequence, previousReceiptHash) => {
      const body = {
        docket: "GP-MEZA-21" as const,
        sequence,
        pathId: request.pathId,
        scope: request.scope,
        declaredPathDigest: digest(request.declaredPath),
        observedPathDigest: digest(request.observedPath),
        predecessorDigest: request.predecessorDigest,
        candidateBindingDigest: request.candidateBindingDigest,
        observationWindow: request.observationWindow,
        graph: {
          nodes: request.nodes,
          policyEdges: request.policyEdges,
          declaredPath: request.declaredPath,
          observedPath: request.observedPath,
          transitions,
        },
        decision,
        reason,
        previousReceiptHash,
      };
      return { ...body, receiptHash: digest(body) };
    });

    return {
      decision,
      receipt,
      handoff:
        decision === "ACCEPTED"
          ? {
              source: "GP-MEZA-21",
              pathId: request.pathId,
              scope: request.scope,
              decision: "ACCEPTED",
              receiptHash: receipt.receiptHash,
              observedPathDigest: receipt.observedPathDigest,
              predecessorDigest: request.predecessorDigest,
              candidateBindingDigest: request.candidateBindingDigest,
            }
          : null,
    };
  }

  verifyHandoff(handoff: Meza21Handoff): boolean {
    const receipt = this.receipts.findReceipt(handoff.receiptHash);
    return Boolean(
      receipt &&
        receipt.decision === "ACCEPTED" &&
        receipt.pathId === handoff.pathId &&
        receipt.scope === handoff.scope &&
        receipt.observedPathDigest === handoff.observedPathDigest &&
        receipt.predecessorDigest === handoff.predecessorDigest &&
        receipt.candidateBindingDigest === handoff.candidateBindingDigest &&
        verifyMezaCandidateBinding("GP-MEZA-21", handoff.candidateBindingDigest),
    );
  }

  getReceipts(): readonly Meza21Receipt[] {
    return this.receipts.all();
  }
}