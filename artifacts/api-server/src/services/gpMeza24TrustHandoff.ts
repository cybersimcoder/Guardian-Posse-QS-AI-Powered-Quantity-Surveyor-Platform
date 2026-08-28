import {
  BoundedReceipts,
  BoundedIdReservation,
  boundedSetAdd,
  digest,
  verifyMezaCandidateBinding,
} from "./gpMeza2124Shared.js";

export const MEZA24_DECISIONS = [
  "ACCEPTED",
  "DENIED",
  "DEFERRED",
  "DEGRADED",
  "EXPIRED",
  "UNRESOLVED",
] as const;
export type Meza24Decision = (typeof MEZA24_DECISIONS)[number];

export type Meza24Grant = {
  grantId: string;
  scope: string[];
  budget: number;
  expiresAtMs: number;
  predecessorDigest: string;
  revoked: boolean;
  parentReceiptHash: string | null;
  parentGrantId: string | null;
  consumed: boolean;
  candidateBindingDigest: string;
};

export type Meza24TransferRequest = {
  transferId: string;
  grantId: string;
  relayId: string;
  requestedScope: string[];
  requestedSpend: number;
  nowMs: number;
  predecessorDigest: string;
  parentReceiptHash: string | null;
  relayReady: boolean;
  candidateBindingDigest: string;
};

export type Meza24Receipt = {
  docket: "GP-MEZA-24";
  sequence: number;
  transferId: string;
  grantId: string;
  relayId: string;
  requestedScope: string[];
  requestedSpend: number;
  sourceBudget: number;
  consumedBudget: number;
  returnedBudget: number;
  remainingBudget: number;
  committed: boolean;
  expiresAtMs: number;
  predecessorDigest: string;
  candidateBindingDigest: string;
  parentReceiptHash: string | null;
  decision: Meza24Decision;
  reason: string;
  previousReceiptHash: string;
  receiptHash: string;
};

export type Meza24Result = {
  decision: Meza24Decision;
  receipt: Meza24Receipt;
  remainingGrant: Meza24Grant | null;
};

export type Meza24ChainStatus = {
  grant: Meza24Grant;
  closed: boolean;
  receipts: readonly Meza24Receipt[];
};

export class Meza24TrustBudgetChain {
  private readonly receipts: BoundedReceipts<Meza24Receipt>;
  private readonly grants = new Map<string, Meza24Grant>();
  private readonly grantOrder: string[] = [];
  private readonly completedTransfers = new Set<string>();
  private readonly completedTransferOrder: string[] = [];
  private readonly closedGrantIds: BoundedIdReservation;
  private readonly reservedGrantIds: BoundedIdReservation;

  constructor(
    private readonly clock: () => number = () => Date.now(),
    private readonly maxReceipts = 256,
    private readonly maxChains = 256,
    private readonly maxReplayIds = 256,
    reservationBits = 65_536,
  ) {
    this.receipts = new BoundedReceipts<Meza24Receipt>(maxReceipts);
    this.reservedGrantIds = new BoundedIdReservation(reservationBits);
    this.closedGrantIds = new BoundedIdReservation(reservationBits);
  }

  issue(grant: Meza24Grant): void {
    if (
      !grant.grantId ||
      grant.budget < 0 ||
      grant.scope.length === 0 ||
      !verifyMezaCandidateBinding("GP-MEZA-24", grant.candidateBindingDigest)
    ) {
      throw new Error("Invalid GP-MEZA-24 originating trust grant");
    }
    if (!this.reservedGrantIds.reserve(grant.grantId)) {
      throw new Error("GP-MEZA-24 grant identifier already exists");
    }
    this.grants.set(grant.grantId, {
      ...grant,
      scope: [...grant.scope],
      consumed: false,
    });
    this.grantOrder.push(grant.grantId);
    while (this.grantOrder.length > this.maxChains) {
      const evicted = this.grantOrder.shift();
      if (evicted) this.grants.delete(evicted);
    }
  }

  revoke(grantId: string): boolean {
    const grant = this.grants.get(grantId);
    if (!grant || this.closedGrantIds.has(grantId)) return false;
    grant.revoked = true;
    return true;
  }

  transfer(request: Meza24TransferRequest): Meza24Result {
    const grant = this.grants.get(request.grantId);
    let decision: Meza24Decision;
    let reason: string;
    let consumedBudget = 0;
    let returnedBudget = 0;
    let remainingBudget = grant?.budget ?? 0;
    let committed = false;
    if (this.completedTransfers.has(request.transferId)) {
      decision = "DEGRADED";
      reason = "TRANSFER_REPLAYED";
    } else if (!grant || !request.transferId || !request.relayId) {
      decision = "UNRESOLVED";
      reason = "MISSING_GRANT_OR_RELAY";
    } else if (
      !verifyMezaCandidateBinding("GP-MEZA-24", request.candidateBindingDigest) ||
      request.candidateBindingDigest !== grant.candidateBindingDigest
    ) {
      decision = "UNRESOLVED";
      reason = "CANDIDATE_BINDING_MISMATCH";
    } else if (this.closedGrantIds.has(request.grantId)) {
      decision = "DENIED";
      reason = "GRANT_CLOSED";
    } else if (grant.revoked) {
      decision = "DENIED";
      reason = "GRANT_REVOKED";
    } else if (grant.consumed) {
      decision = "DENIED";
      reason = "PREDECESSOR_ALREADY_CONSUMED";
    } else if (request.nowMs >= grant.expiresAtMs) {
      decision = "EXPIRED";
      reason = "GRANT_EXPIRED";
    } else if (request.predecessorDigest !== grant.predecessorDigest) {
      decision = "DENIED";
      reason = "PREDECESSOR_MISMATCH";
    } else if (request.parentReceiptHash !== grant.parentReceiptHash) {
      decision = "DENIED";
      reason = "PARENT_RECEIPT_MISMATCH";
    } else if (
      grant.parentReceiptHash &&
      (!this.receipts.findReceipt(grant.parentReceiptHash) ||
        this.receipts.findReceipt(grant.parentReceiptHash)?.grantId !==
          grant.parentGrantId)
    ) {
      decision = "UNRESOLVED";
      reason = "PARENT_RECEIPT_UNAVAILABLE";
    } else if (!request.relayReady) {
      decision = "DEFERRED";
      reason = "RELAY_NOT_READY";
    } else if (
      request.requestedScope.length === 0 ||
      request.requestedScope.some((item) => !grant.scope.includes(item))
    ) {
      decision = "DENIED";
      reason = "REQUESTED_SCOPE_OUT_OF_REMAINDER";
    } else if (
      !Number.isFinite(request.requestedSpend) ||
      request.requestedSpend < 0 ||
      request.requestedSpend > grant.budget
    ) {
      decision = "DENIED";
      reason = "TRUST_BUDGET_EXCEEDED";
    } else if (
      !this.reservedGrantIds.reserve(
        `${request.grantId}:${request.transferId}`,
      )
    ) {
      decision = "DENIED";
      reason = "CHILD_GRANT_ID_COLLISION";
    } else {
      consumedBudget = request.requestedSpend;
      returnedBudget = grant.budget - consumedBudget;
      remainingBudget = returnedBudget;
      decision = returnedBudget > 0 ? "DEGRADED" : "ACCEPTED";
      reason = returnedBudget > 0 ? "AUTHORITY_REMAINDER_RETURNED" : "BUDGET_EXHAUSTED";
      committed = true;
    }
    const receipt = this.receipts.append((sequence, previousReceiptHash) => {
      const body = {
        docket: "GP-MEZA-24" as const,
        sequence,
        transferId: request.transferId,
        grantId: request.grantId,
        relayId: request.relayId,
        requestedScope: request.requestedScope,
        requestedSpend: request.requestedSpend,
        sourceBudget: grant?.budget ?? 0,
        consumedBudget,
        returnedBudget,
        remainingBudget,
        committed,
        expiresAtMs: grant?.expiresAtMs ?? 0,
        predecessorDigest: request.predecessorDigest,
        candidateBindingDigest: request.candidateBindingDigest,
        parentReceiptHash: request.parentReceiptHash,
        decision,
        reason,
        previousReceiptHash,
      };
      return { ...body, receiptHash: digest(body) };
    });
    let remainingGrant: Meza24Grant | null = null;
    if (committed) {
      remainingGrant = {
        grantId: `${request.grantId}:${request.transferId}`,
        scope: [...request.requestedScope],
        budget: remainingBudget,
        expiresAtMs: grant!.expiresAtMs,
        predecessorDigest: receipt.receiptHash,
        revoked: false,
        parentReceiptHash: receipt.receiptHash,
        parentGrantId: request.grantId,
        consumed: false,
        candidateBindingDigest: grant!.candidateBindingDigest,
      };
      grant!.consumed = true;
      this.grants.set(remainingGrant.grantId, remainingGrant);
      this.grantOrder.push(remainingGrant.grantId);
      while (this.grantOrder.length > this.maxChains) {
        const evicted = this.grantOrder.shift();
        if (evicted) this.grants.delete(evicted);
      }
      boundedSetAdd(
        this.completedTransfers,
        this.completedTransferOrder,
        request.transferId,
        this.maxReplayIds,
      );
    }
    return { decision, receipt, remainingGrant };
  }

  close(grantId: string, finalReceiptHash: string | null): Meza24Decision {
    const grant = this.grants.get(grantId);
    if (!grant || !finalReceiptHash) return "UNRESOLVED";
    const receipt = this.receipts.findReceipt(finalReceiptHash);
    if (!receipt || receipt.grantId !== grantId) return "DENIED";
    if (
      grant.revoked ||
      !grant.consumed ||
      !receipt.committed ||
      (receipt.decision !== "ACCEPTED" && receipt.decision !== "DEGRADED")
    ) {
      return "DENIED";
    }
    this.closedGrantIds.reserve(grantId);
    return "ACCEPTED";
  }

  getChain(grantId: string): Meza24ChainStatus | null {
    const grant = this.grants.get(grantId);
    if (!grant) return null;
    const receipts = this.receipts.all().filter((receipt) => receipt.grantId === grantId);
    return { grant, closed: this.closedGrantIds.has(grantId), receipts };
  }

  getReceipts(): readonly Meza24Receipt[] {
    return this.receipts.all();
  }
}