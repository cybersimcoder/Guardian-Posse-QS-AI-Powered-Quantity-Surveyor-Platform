import crypto from "node:crypto";

// v4 seals the resulting response and the exact model name as well as the
// pre-execution approval evidence. Earlier receipt versions remain verifiable.
export function v4ChainHash(
  key: Buffer,
  preSealHash: string,
  resultHash: string,
  modelName: string,
  priorHash: string,
): string {
  return crypto.createHmac("sha256", key)
    .update(JSON.stringify([preSealHash, resultHash, modelName, priorHash]))
    .digest("hex");
}

export function v5PreSealFields(record: {
  actionId: string; sessionId: string; actionType: string; instruction: string; response: string; timestamp: string;
  instructionHash?: string; governanceActionHash?: string; regulationPackVersion?: string; regulationPackHash?: string;
  retrievedSources?: Array<{ sourceId: string; sourceHash: string }>; approvedModel?: unknown;
}): unknown[] {
  return ["LSOA-LOCAL-RECEIPT-v5", record.actionId, record.sessionId, record.actionType, record.instruction,
    record.response, record.instructionHash, record.governanceActionHash, record.timestamp,
    record.regulationPackVersion, record.regulationPackHash,
    (record.retrievedSources ?? []).map(s => [s.sourceId, s.sourceHash]), record.approvedModel ?? null];
}