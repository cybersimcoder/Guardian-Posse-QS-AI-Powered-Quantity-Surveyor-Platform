export type EvidenceAcceptanceStatus =
  | "receipt_bound_ack"
  | "legacy_unbound"
  | "not_accepted";

export interface EvidenceAckVerification {
  ackVerified: boolean;
  acceptanceStatus: EvidenceAcceptanceStatus;
}

/**
 * Classify only what the durable local row proves.
 * A receipt-bound ack is not independent proof of payload validity or GP custody.
 */
export function classifyEvidenceAck(
  relayStatus: string,
  value: unknown,
  receiptId: string,
  digest: string,
): EvidenceAckVerification {
  if (relayStatus !== "relayed") {
    return { ackVerified: false, acceptanceStatus: "not_accepted" };
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ackVerified: false, acceptanceStatus: "legacy_unbound" };
  }

  const ack = value as Record<string, unknown>;
  const bound =
    (ack.status === "accepted" || ack.status === "already_accepted") &&
    typeof ack.ack_id === "string" &&
    ack.ack_id.trim().length > 0 &&
    ack.ack_id.length <= 256 &&
    ack.receipt_id === receiptId &&
    ack.digest === digest;

  return bound
    ? { ackVerified: true, acceptanceStatus: "receipt_bound_ack" }
    : { ackVerified: false, acceptanceStatus: "legacy_unbound" };
}