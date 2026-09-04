import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const GEOSPATIAL_MAX_CLOCK_SKEW_MS = 300_000;
export const geospatialSha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
export const canonicalGeospatialSignatureInput = (method: string, path: string, timestamp: string, nonce: string, bodyHash: string) =>
  `${method}\n${path}\n${timestamp}\n${nonce}\n${bodyHash}`;
export function constantTimeGeospatialEqual(a: string, b: string): boolean {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function geospatialSignature(token: string, method: string, path: string, timestamp: string, nonce: string, bodyHash: string) {
  return createHmac("sha256", token).update(canonicalGeospatialSignatureInput(method, path, timestamp, nonce, bodyHash)).digest("hex");
}
export function isFreshGeospatialTimestamp(timestamp: string, now = Date.now()) {
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) && Math.abs(now - parsed) <= GEOSPATIAL_MAX_CLOCK_SKEW_MS;
}
export function machineClientAllows(client: { tenant_id: string; allowed_project_ids: string[]; scopes: string[] }, scope: string, tenantId: string, projectId: string) {
  return client.scopes.includes(scope) && client.tenant_id === tenantId && client.allowed_project_ids.includes(projectId);
}
export function idempotencyOutcome(existingPayloadHash: string | null, incomingPayloadHash: string): "create" | "replay" | "conflict" {
  return existingPayloadHash === null ? "create" : constantTimeGeospatialEqual(existingPayloadHash, incomingPayloadHash) ? "replay" : "conflict";
}
/** Maps the atomic INSERT ... ON CONFLICT result to its externally safe policy. */
export const nonceOutcome = (inserted: boolean): "accepted" | "replayed" => inserted ? "accepted" : "replayed";
export function geospatialChainHash(eventId: string, payloadHash: string, predecessorHash: string | null) {
  return geospatialSha256(JSON.stringify({ eventId, payloadHash, predecessor: predecessorHash }));
}
/** Redacts the persistence-only hash and intentionally has no token property. */
export function publicServiceClient(client: Record<string, unknown>) {
  const { token, tokenSha256, token_sha256, ...safe } = client;
  return safe;
}
export function nativeSourceProjection(sourceId: string, evidenceCount: number, catalogDenominator: number, score: number | null, checkedAt: Date) {
  const hasEvidence = evidenceCount > 0;
  return {
    sourceId,
    status: hasEvidence ? "CONNECTED_WITH_EVIDENCE" : "CONNECTED_NO_EVIDENCE",
    score: catalogDenominator > 0 ? score : null,
    evidenceCount,
    checkedAt,
  } as const;
}
/** Base64 must be canonical and represent valid UTF-8 so the embedded UTF-8 codec is byte-preserving. */
export function decodeCodecInput(encoding: "utf8" | "base64", data: string): Buffer | null {
  if (encoding === "utf8") return Buffer.from(data, "utf8");
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) return null;
  const decoded = Buffer.from(data, "base64");
  if (decoded.toString("base64") !== data) return null;
  const asText = decoded.toString("utf8");
  return Buffer.from(asText, "utf8").equals(decoded) ? decoded : null;
}
export const roundTripHashesMatch = (source: Buffer, decoded: Buffer) =>
  source.equals(decoded) && constantTimeGeospatialEqual(geospatialSha256(source), geospatialSha256(decoded));