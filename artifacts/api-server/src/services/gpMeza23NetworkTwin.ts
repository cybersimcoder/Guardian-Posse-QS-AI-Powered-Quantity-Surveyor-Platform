import {
  BoundedReceipts,
  digest,
  verifyMezaCandidateBinding,
} from "./gpMeza2124Shared.js";
import type { Meza21Handoff } from "./gpMeza21PathProvenance.js";

export const MEZA23_DECISIONS = [
  "ACCEPTED",
  "DENIED",
  "DEFERRED",
  "DEGRADED",
  "EXPIRED",
  "UNRESOLVED",
] as const;
export type Meza23Decision = (typeof MEZA23_DECISIONS)[number];

export type Meza23Observation = {
  source: "local" | "edge" | "external";
  topologyDigest: string;
  observedAtMs: number;
  scope: string;
};

export type Meza23AlignmentWindow = {
  startMs: number;
  endMs: number;
};

export type Meza23Request = {
  twinId: string;
  scope: string;
  alignmentWindow: Meza23AlignmentWindow;
  observations: Meza23Observation[];
  predecessorDigest: string;
  pathHandoff: Meza21Handoff;
  verificationAvailable: boolean;
  candidateBindingDigest: string;
};

export type Meza23DivergenceClass =
  | "NONE"
  | "LOCAL_EDGE"
  | "LOCAL_EXTERNAL"
  | "EDGE_EXTERNAL"
  | "MULTI_SOURCE";

export type Meza23Receipt = {
  docket: "GP-MEZA-23";
  sequence: number;
  twinId: string;
  scope: string;
  predecessorDigest: string;
  candidateBindingDigest: string;
  observations: Meza23Observation[];
  alignmentWindow: Meza23AlignmentWindow;
  divergenceClass: Meza23DivergenceClass;
  verificationRoute:
    | "NO_ACTION"
    | "VERIFY_LOCAL"
    | "VERIFY_EDGE"
    | "VERIFY_EXTERNAL"
    | "VERIFY_PAIRWISE"
    | "DEFER";
  decision: Meza23Decision;
  reason: string;
  previousReceiptHash: string;
  receiptHash: string;
};

export type Meza23Result = {
  decision: Meza23Decision;
  receipt: Meza23Receipt;
};

export class Meza23NetworkTwinReconciler {
  private readonly receipts: BoundedReceipts<Meza23Receipt>;
  private readonly requiredSources = ["local", "edge", "external"] as const;

  constructor(
    private readonly clock: () => number = () => Date.now(),
    maxReceipts = 256,
    private readonly verifyPathHandoff: (handoff: Meza21Handoff) => boolean = () => true,
  ) {
    this.receipts = new BoundedReceipts<Meza23Receipt>(maxReceipts);
  }

  reconcile(request: Meza23Request): Meza23Result {
    const bySource = new Map(request.observations.map((observation) => [observation.source, observation]));
    const uniqueDigests = new Set(request.observations.map((observation) => observation.topologyDigest));
    const complete = this.requiredSources.every((source) => bySource.has(source));
    const timeAligned = request.observations.every(
      (observation) =>
        observation.observedAtMs >= request.alignmentWindow.startMs &&
        observation.observedAtMs <= request.alignmentWindow.endMs,
    );
    const scopeAligned = request.observations.every(
      (observation) => observation.scope === request.scope,
    );
    const local = bySource.get("local");
    const edge = bySource.get("edge");
    const external = bySource.get("external");
    let divergenceClass: Meza23DivergenceClass = "NONE";
    if (complete && uniqueDigests.size > 1) {
      if (local?.topologyDigest !== edge?.topologyDigest && local?.topologyDigest === external?.topologyDigest) {
        divergenceClass = "LOCAL_EDGE";
      } else if (local?.topologyDigest !== external?.topologyDigest && local?.topologyDigest === edge?.topologyDigest) {
        divergenceClass = "LOCAL_EXTERNAL";
      } else if (edge?.topologyDigest !== external?.topologyDigest && edge?.topologyDigest === local?.topologyDigest) {
        divergenceClass = "EDGE_EXTERNAL";
      } else {
        divergenceClass = "MULTI_SOURCE";
      }
    }
    let verificationRoute: Meza23Receipt["verificationRoute"] = "NO_ACTION";
    let decision: Meza23Decision;
    let reason: string;
    if (!request.twinId || !request.scope || !request.predecessorDigest) {
      decision = "UNRESOLVED";
      reason = "MISSING_TWIN_CONTEXT";
      verificationRoute = "DEFER";
    } else if (!verifyMezaCandidateBinding("GP-MEZA-23", request.candidateBindingDigest)) {
      decision = "UNRESOLVED";
      reason = "CANDIDATE_BINDING_MISMATCH";
      verificationRoute = "DEFER";
    } else if (
      !request.pathHandoff ||
      !this.verifyPathHandoff(request.pathHandoff) ||
      request.predecessorDigest !== request.pathHandoff.receiptHash
    ) {
      decision = "UNRESOLVED";
      reason = "PATH_PROVENANCE_CONTEXT_INVALID";
      verificationRoute = "DEFER";
    } else if (!complete) {
      decision = "UNRESOLVED";
      reason = "MISSING_OBSERVER";
      verificationRoute = "DEFER";
    } else if (!timeAligned) {
      decision = "EXPIRED";
      reason = "OBSERVATION_OUTSIDE_ALIGNMENT_WINDOW";
      verificationRoute = "DEFER";
    } else if (!scopeAligned) {
      decision = "DENIED";
      reason = "OBSERVER_SCOPE_CONFLICT";
      verificationRoute = "VERIFY_PAIRWISE";
    } else if (divergenceClass === "NONE") {
      decision = "ACCEPTED";
      reason = "ALL_OBSERVERS_AGREE";
    } else if (!request.verificationAvailable) {
      decision = "DEFERRED";
      reason = `VERIFICATION_ROUTE_UNAVAILABLE_${divergenceClass}`;
      verificationRoute = "DEFER";
    } else {
      decision = "DEGRADED";
      reason = `BOUNDED_DIVERGENCE_${divergenceClass}`;
      verificationRoute =
        divergenceClass === "LOCAL_EDGE"
          ? "VERIFY_PAIRWISE"
          : divergenceClass === "LOCAL_EXTERNAL"
            ? "VERIFY_PAIRWISE"
            : divergenceClass === "EDGE_EXTERNAL"
              ? "VERIFY_PAIRWISE"
              : "VERIFY_PAIRWISE";
    }
    const receipt = this.receipts.append((sequence, previousReceiptHash) => {
      const body = {
        docket: "GP-MEZA-23" as const,
        sequence,
        twinId: request.twinId,
        scope: request.scope,
        predecessorDigest: request.predecessorDigest,
        candidateBindingDigest: request.candidateBindingDigest,
        observations: request.observations,
        alignmentWindow: request.alignmentWindow,
        divergenceClass,
        verificationRoute,
        decision,
        reason,
        previousReceiptHash,
      };
      return { ...body, receiptHash: digest(body) };
    });
    return { decision, receipt };
  }

  getReceipts(): readonly Meza23Receipt[] {
    return this.receipts.all();
  }
}