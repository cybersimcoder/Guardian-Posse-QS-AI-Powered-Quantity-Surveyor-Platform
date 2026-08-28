import {
  BoundedReceipts,
  digest,
  verifyMezaCandidateBinding,
} from "./gpMeza2124Shared.js";
import type { Meza21Handoff } from "./gpMeza21PathProvenance.js";

export const MEZA22_DECISIONS = [
  "ACCEPTED",
  "DENIED",
  "DEFERRED",
  "DEGRADED",
  "EXPIRED",
  "UNRESOLVED",
] as const;
export type Meza22Decision = (typeof MEZA22_DECISIONS)[number];

export type Meza22RouteCandidate = {
  routeId: string;
  destination: string;
  dataClass: string;
  trustContext: string;
  cost: number;
  authorized: boolean;
  available: boolean;
};

export type Meza22Request = {
  requestId: string;
  destination: string;
  dataClass: string;
  trustContext: string;
  maxCost: number;
  allowedDestinations: string[];
  candidates: Meza22RouteCandidate[];
  predecessorDigest: string;
  pathHandoff: Meza21Handoff;
  requestedAtMs: number;
  validUntilMs: number;
  candidateBindingDigest: string;
};

export type Meza22RejectedAlternative = {
  routeId: string;
  reasons: Array<
    | "DESTINATION_MISMATCH"
    | "DATA_CLASS_MISMATCH"
    | "TRUST_CONTEXT_MISMATCH"
    | "COST_EXCEEDED"
    | "UNAUTHORIZED"
    | "UNAVAILABLE"
  >;
};

export type Meza22Receipt = {
  docket: "GP-MEZA-22";
  sequence: number;
  requestId: string;
  predecessorDigest: string;
  candidateBindingDigest: string;
  request: Meza22Request;
  selectedRouteId: string | null;
  rejectedAlternatives: Meza22RejectedAlternative[];
  decision: Meza22Decision;
  reason: string;
  previousReceiptHash: string;
  receiptHash: string;
};

export type Meza22Result = {
  decision: Meza22Decision;
  receipt: Meza22Receipt;
  selectedRoute: Meza22RouteCandidate | null;
};

export class Meza22EgressSelector {
  private readonly receipts: BoundedReceipts<Meza22Receipt>;

  constructor(
    private readonly verifyPathHandoff: (handoff: Meza21Handoff) => boolean = () => true,
    maxReceipts = 256,
  ) {
    this.receipts = new BoundedReceipts<Meza22Receipt>(maxReceipts);
  }

  select(request: Meza22Request): Meza22Result {
    const rejectedAlternatives: Meza22RejectedAlternative[] = [];
    const eligible: Meza22RouteCandidate[] = [];
    for (const candidate of request.candidates) {
      const reasons: Meza22RejectedAlternative["reasons"] = [];
      if (candidate.destination !== request.destination) reasons.push("DESTINATION_MISMATCH");
      if (candidate.dataClass !== request.dataClass) reasons.push("DATA_CLASS_MISMATCH");
      if (candidate.trustContext !== request.trustContext) reasons.push("TRUST_CONTEXT_MISMATCH");
      if (candidate.cost > request.maxCost) reasons.push("COST_EXCEEDED");
      if (!candidate.authorized) reasons.push("UNAUTHORIZED");
      if (!candidate.available) reasons.push("UNAVAILABLE");
      if (reasons.length) rejectedAlternatives.push({ routeId: candidate.routeId, reasons });
      else eligible.push(candidate);
    }
    eligible.sort((a, b) => a.cost - b.cost || a.routeId.localeCompare(b.routeId));
    const eligibleRoute = eligible[0] ?? null;
    let decision: Meza22Decision;
    let reason: string;
    if (
      !request.requestId ||
      !request.destination ||
      !request.dataClass ||
      !request.trustContext ||
      !Number.isFinite(request.maxCost) ||
      !request.predecessorDigest
    ) {
      decision = "UNRESOLVED";
      reason = "MISSING_EGRESS_CONTEXT";
    } else if (!verifyMezaCandidateBinding("GP-MEZA-22", request.candidateBindingDigest)) {
      decision = "UNRESOLVED";
      reason = "CANDIDATE_BINDING_MISMATCH";
    } else if (
      !request.pathHandoff ||
      !this.verifyPathHandoff(request.pathHandoff) ||
      request.predecessorDigest !== request.pathHandoff.receiptHash
    ) {
      decision = "UNRESOLVED";
      reason = "PATH_PROVENANCE_CONTEXT_INVALID";
    } else if (request.requestedAtMs >= request.validUntilMs) {
      decision = "EXPIRED";
      reason = "EGRESS_REQUEST_EXPIRED";
    } else if (!request.allowedDestinations.includes(request.destination)) {
      decision = "DENIED";
      reason = "DESTINATION_OUT_OF_SCOPE";
    } else if (!request.candidates.length) {
      decision = "DEFERRED";
      reason = "NO_ROUTE_CANDIDATES";
    } else if (!eligibleRoute) {
      decision = "DENIED";
      reason = "NO_ELIGIBLE_ROUTE";
    } else if (rejectedAlternatives.length) {
      decision = "DEGRADED";
      reason = "ROUTE_SELECTED_WITH_REJECTED_ALTERNATIVES";
    } else {
      decision = "ACCEPTED";
      reason = "ROUTE_CONSTRAINTS_SATISFIED";
    }
    const selectedRoute =
      decision === "ACCEPTED" || decision === "DEGRADED" ? eligibleRoute : null;
    const receipt = this.receipts.append((sequence, previousReceiptHash) => {
      const body = {
        docket: "GP-MEZA-22" as const,
        sequence,
        requestId: request.requestId,
        predecessorDigest: request.predecessorDigest,
        candidateBindingDigest: request.candidateBindingDigest,
        request,
        selectedRouteId: selectedRoute?.routeId ?? null,
        rejectedAlternatives,
        decision,
        reason,
        previousReceiptHash,
      };
      return { ...body, receiptHash: digest(body) };
    });
    return { decision, receipt, selectedRoute };
  }

  getReceipts(): readonly Meza22Receipt[] {
    return this.receipts.all();
  }
}