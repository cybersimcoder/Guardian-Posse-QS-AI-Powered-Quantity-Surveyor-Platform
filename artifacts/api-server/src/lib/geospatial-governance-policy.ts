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

export const GEOSPATIAL_SCHEMA_VERSION = "https://json-schema.org/draft/2020-12/schema";
export const GEOSPATIAL_FORBIDDEN_METADATA_FIELDS = ["geometry", "coordinates", "latitude", "longitude", "imagery", "binary", "file", "upload"] as const;
const document = (id: string, required: string[], properties: Record<string, unknown>, additionalProperties = false) =>
  ({ $schema: GEOSPATIAL_SCHEMA_VERSION, $id: `https://api.guardianposse.com/schemas/${id}`, type: "object", required, additionalProperties, properties });
const hash = { type: "string", pattern: "^[a-f0-9]{64}$" };
const eventProperties = {
  eventId: { type: "string", format: "uuid" }, eventType: { type: "string", enum: ["source_asset", "processing", "derived_asset", "review", "model_revision", "access_grant", "access_revoke", "release", "export", "defect"] },
  tenantId: { type: "string", minLength: 1, maxLength: 128 }, projectId: { type: "string", minLength: 1, maxLength: 128 },
  occurredAt: { type: "string", format: "date-time" }, idempotencyKey: { type: "string", minLength: 1, maxLength: 256 },
  subjectIdentifiers: { type: "array", maxItems: 100, items: { type: "string", minLength: 1, maxLength: 256 } },
  hashes: { type: "array", maxItems: 100, items: { type: "object", additionalProperties: false, required: ["algorithm", "value"], properties: { algorithm: { enum: ["SHA-256", "SHA-384", "SHA-512"] }, value: { type: "string", pattern: "^[a-fA-F0-9]{64,128}$" }, subjectIdentifier: { type: "string", maxLength: 256 } } } },
  marking: { type: "string", maxLength: 256 }, evidenceReferences: { type: "array", maxItems: 100, items: { type: "string", minLength: 1, maxLength: 512 } }, limitations: { type: "array", maxItems: 50, items: { type: "string", minLength: 1, maxLength: 2000 } },
};
const receiptProperties = { receiptId: { type: "string", format: "uuid" }, replayed: { type: "boolean" }, tenantId: { type: "string" }, projectId: { type: "string" }, eventId: { type: "string", format: "uuid" }, eventType: eventProperties.eventType, payloadSha256: hash, predecessorHash: { anyOf: [hash, { type: "null" }] }, hash, receivedAt: { type: "string", format: "date-time" }, disclaimer: { type: "string" } };
const codecProperties = { requestId: { type: "string", format: "uuid" }, tenantId: { type: "string" }, projectId: { type: "string" }, algorithm: { const: "NC2-LZ77" }, codecFingerprint: hash, originalBytes: { type: "integer", minimum: 0, maximum: 262144 }, compressedBytes: { type: "integer", minimum: 0, maximum: 524288 }, ratio: { type: "number", minimum: 0 }, sourceSha256: hash, compressedSha256: hash, decodedSha256: hash, roundTripEqual: { const: true }, receiptId: { type: "string", format: "uuid" }, receivedAt: { type: "string", format: "date-time" }, disclaimer: { type: "string" } };
const deliveryInputProperties = { eventId: { type: "string", format: "uuid" }, receiptId: { type: "string", format: "uuid" }, receiptHash: hash, codecReceiptId: { type: "string", format: "uuid" }, codecReceiptHash: hash, idempotencyKey: { type: "string", minLength: 1, maxLength: 256 }, evidenceReferences: { type: "array", maxItems: 100, items: { type: "string", minLength: 1, maxLength: 512 } }, limitations: { type: "array", maxItems: 50, items: { type: "string", minLength: 1, maxLength: 2000 } } };
const deliveryResultProperties = { deliveryId: { type: "string", format: "uuid" }, status: { const: "ACCEPTED" }, replayed: { type: "boolean" }, governanceActionReceiptId: { type: "integer", minimum: 1 }, eventId: deliveryInputProperties.eventId, receiptId: deliveryInputProperties.receiptId, receiptHash: hash, codecReceiptId: deliveryInputProperties.codecReceiptId, codecReceiptHash: hash, acceptedAt: { type: "string", format: "date-time" }, disclaimer: { type: "string" } };
export const GEOSPATIAL_CONTRACT_SCHEMAS = {
  eventInput: document("geospatial-governance/event-input.json", ["eventId", "eventType", "tenantId", "projectId", "occurredAt", "idempotencyKey"], eventProperties),
  receipt: document("geospatial-governance/receipt.json", ["receiptId", "replayed", "tenantId", "projectId", "eventId", "eventType", "payloadSha256", "predecessorHash", "hash", "receivedAt", "disclaimer"], receiptProperties),
  eventRecord: document("geospatial-governance/event-record.json", ["event", "receipt"], { event: { $ref: "https://api.guardianposse.com/schemas/geospatial-governance/event-input.json" }, receipt: { $ref: "https://api.guardianposse.com/schemas/geospatial-governance/receipt.json" } }),
  codecRoundTripInput: document("geospatial-governance/codec-round-trip-input.json", ["tenantId", "projectId", "requestId", "encoding", "data"], { tenantId: eventProperties.tenantId, projectId: eventProperties.projectId, requestId: { type: "string", format: "uuid" }, label: { type: "string", minLength: 1, maxLength: 256 }, encoding: { enum: ["utf8", "base64"] }, data: { type: "string", maxLength: 262144 } }),
  codecRoundTripResult: document("geospatial-governance/codec-round-trip-result.json", Object.keys(codecProperties), codecProperties),
  deliveryInput: document("geospatial-governance/delivery-input.json", ["eventId", "receiptId", "receiptHash", "idempotencyKey"], deliveryInputProperties),
  deliveryResult: document("geospatial-governance/delivery-result.json", ["deliveryId", "status", "replayed", "governanceActionReceiptId", "eventId", "receiptId", "receiptHash", "acceptedAt", "disclaimer"], deliveryResultProperties),
  errorEnvelope: document("error-envelope.json", [], { error: { type: "string" } }, true),
} as const;
export const GEOSPATIAL_CONTRACT_EXAMPLES = {
  eventInput: { eventId: "00000000-0000-4000-8000-000000000001", eventType: "processing", tenantId: "tenant-example", projectId: "project-example", occurredAt: "2025-01-01T00:00:00.000Z", idempotencyKey: "example-processing-1", subjectIdentifiers: ["asset-example"] },
  receipt: { receiptId: "00000000-0000-4000-8000-000000000002", replayed: false, tenantId: "tenant-example", projectId: "project-example", eventId: "00000000-0000-4000-8000-000000000001", eventType: "processing", payloadSha256: "0".repeat(64), predecessorHash: null, hash: "1".repeat(64), receivedAt: "2025-01-01T00:00:01.000Z", disclaimer: "Metadata integrity only." },
  codecRoundTripInput: { tenantId: "tenant-example", projectId: "project-example", requestId: "00000000-0000-4000-8000-000000000003", encoding: "utf8", data: "example" },
  codecRoundTripResult: { requestId: "00000000-0000-4000-8000-000000000003", tenantId: "tenant-example", projectId: "project-example", algorithm: "NC2-LZ77", codecFingerprint: "2".repeat(64), originalBytes: 7, compressedBytes: 7, ratio: 1, sourceSha256: "3".repeat(64), compressedSha256: "4".repeat(64), decodedSha256: "3".repeat(64), roundTripEqual: true, receiptId: "00000000-0000-4000-8000-000000000004", receivedAt: "2025-01-01T00:00:01.000Z", disclaimer: "Codec integrity only." },
  deliveryInput: { eventId: "00000000-0000-4000-8000-000000000001", receiptId: "00000000-0000-4000-8000-000000000002", receiptHash: "1".repeat(64), idempotencyKey: "spiderclaw-delivery-1", evidenceReferences: ["evidence-123"] },
  deliveryResult: { deliveryId: "00000000-0000-4000-8000-000000000005", status: "ACCEPTED", replayed: false, governanceActionReceiptId: 1, eventId: "00000000-0000-4000-8000-000000000001", receiptId: "00000000-0000-4000-8000-000000000002", receiptHash: "1".repeat(64), acceptedAt: "2025-01-01T00:00:02.000Z", disclaimer: "Governed local delivery claim only; not certification, compliance, or spatial correctness." },
} as const;