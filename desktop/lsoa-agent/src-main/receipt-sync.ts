export type ReceiptRelayEnvelope = {
  schema: "lsoa-governance-receipt-v1";
  actionId: string;
  sessionId: string;
  seq: number;
  actionType: "chat";
  timestamp: string;
  modelProvider: "ollama";
  modelName: string;
  resultHash: string;
  priorHash: string | null;
  preSealHash: string;
  chainHash: string;
  keyFingerprint: string;
  regulationPackVersion: string | null;
  regulationPackHash: string | null;
};

export type RelayReceiptRecord = {
  actionId: string;
  sessionId: string;
  relayStatus?: "not-queued" | "queued" | "delivered";
  relayEnvelope?: ReceiptRelayEnvelope;
  relayError?: string;
};

export const MAX_RECEIPTS_PER_RELAY_ATTEMPT = 20;

export class SerialReceiptQueue {
  private tail: Promise<void> = Promise.resolve();

  run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.catch(() => {}).then(operation);
    this.tail = result.then(() => {}, () => {});
    return result;
  }

  idle(): Promise<void> {
    return this.tail;
  }
}

export function makeReceiptRelayEnvelope(receipt: {
  actionId: string;
  sessionId: string;
  seq: number;
  actionType: "chat";
  timestamp: string;
  modelProvider: "ollama";
  modelName: string;
  resultHash: string;
  priorHash: string | null;
  preSealHash: string;
  chainHash: string;
  keyFingerprint: string;
  regulationPackVersion?: string;
  regulationPackHash?: string;
}): ReceiptRelayEnvelope {
  return {
    schema: "lsoa-governance-receipt-v1",
    actionId: receipt.actionId,
    sessionId: receipt.sessionId,
    seq: receipt.seq,
    actionType: receipt.actionType,
    timestamp: receipt.timestamp,
    modelProvider: receipt.modelProvider,
    modelName: receipt.modelName,
    resultHash: receipt.resultHash,
    priorHash: receipt.priorHash,
    preSealHash: receipt.preSealHash,
    chainHash: receipt.chainHash,
    keyFingerprint: receipt.keyFingerprint,
    regulationPackVersion: receipt.regulationPackVersion ?? null,
    regulationPackHash: receipt.regulationPackHash ?? null,
  };
}

export function queueLocalReceipts<T extends RelayReceiptRecord & {
  seq: number;
  actionType: "chat";
  timestamp: string;
  modelProvider: "ollama";
  modelName: string;
  resultHash: string;
  priorHash: string | null;
  preSealHash: string;
  chainHash: string;
  keyFingerprint: string;
  regulationPackVersion?: string;
  regulationPackHash?: string;
}>(records: T[]): boolean {
  let changed = false;
  for (const record of records) {
    if (record.relayStatus === "delivered") continue;
    if (!record.relayEnvelope) {
      record.relayEnvelope = makeReceiptRelayEnvelope(record);
      changed = true;
    }
    if (record.relayStatus !== "queued") {
      record.relayStatus = "queued";
      changed = true;
    }
  }
  return changed;
}

/**
 * Attempts only already-persisted receipt envelopes. A queued receipt is
 * marked delivered only after the receiver acknowledges the same chain hash.
 * Failures leave it queued for a later retry; no action is re-executed.
 */
export async function relayQueuedReceipts<T extends RelayReceiptRecord>(
  records: T[],
  send: (envelope: ReceiptRelayEnvelope) => Promise<{ accepted: boolean; actionId: string; sessionId: string; chainHash: string }>,
  persist: (records: T[]) => Promise<void>,
  authority?: { signal: AbortSignal; assertCurrent: () => void },
): Promise<void> {
  let attempted = 0;
  for (const record of records) {
    if (record.relayStatus !== "queued" || !record.relayEnvelope) continue;
    if (authority?.signal.aborted) break;
    if (attempted >= MAX_RECEIPTS_PER_RELAY_ATTEMPT) break;
    attempted += 1;
    try {
      authority?.assertCurrent();
      const ack = await send(record.relayEnvelope);
      if (!ack.accepted || ack.actionId !== record.relayEnvelope.actionId
        || ack.sessionId !== record.relayEnvelope.sessionId || ack.chainHash !== record.relayEnvelope.chainHash) {
        throw new Error("Hub did not acknowledge this receipt");
      }
      record.relayStatus = "delivered";
      record.relayError = undefined;
      await persist(records);
    } catch {
      // Preserve queued status and the original immutable envelope.
      record.relayError = "Receipt relay is waiting for Hub acknowledgement";
      await persist(records);
      // Preserve ordering and stop on denial/unknown delivery. Never send later
      // chain entries (or hammer a rejected credential) after a failed send.
      break;
    }
  }
}