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