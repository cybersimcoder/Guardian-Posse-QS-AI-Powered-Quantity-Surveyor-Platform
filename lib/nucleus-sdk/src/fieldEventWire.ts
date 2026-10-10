/** Existing field protocol: signatures exclude signature itself. */
export function canonicalFieldEvent(eventType: "heartbeat" | "receipt", body: Record<string, unknown>): string {
  const text = (value: unknown) => typeof value === "string" ? value : "";
  return JSON.stringify(eventType === "heartbeat"
    ? { eventType, nodeId: text(body.nodeId), credentialId: text(body.credentialId), sequence: body.sequence, ts: text(body.ts), nodeLabel: text(body.nodeLabel), mode: text(body.mode), uptimeMs: body.uptimeMs, sessionsTotal: body.sessionsTotal, blocksTotal: body.blocksTotal, lastChainHead: body.lastChainHead ?? null }
    : { eventType, nodeId: text(body.nodeId), credentialId: text(body.credentialId), sequence: body.sequence, ts: text(body.ts), type: text(body.type), sourceReceiptId: text(body.sourceReceiptId), sessionId: text(body.sessionId), chainHead: text(body.chainHead), blockCount: body.blockCount, originalBytes: body.originalBytes, compressionRatio: body.compressionRatio ?? null, chainValid: body.chainValid ?? null, failedBlocks: body.failedBlocks ?? null, codebookArtifactDigest: body.codebookArtifactDigest ?? null, ...(body.runtimeVersion == null ? {} : { runtimeVersion: text(body.runtimeVersion) }) });
}
