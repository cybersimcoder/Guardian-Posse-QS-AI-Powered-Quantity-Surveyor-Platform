import { createHash, verify } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { db } from "@workspace/db";
import { guardianAuditEventsTable, guardianConnectionsTable, guardianEnvelopesTable, guardianPartnerKeysTable } from "@workspace/db/schema";
import { guardianFabricManifestDigest } from "../lib/guardianFabric.js";

export const GUARDIAN_FABRIC_PROTOCOL = "guardian-connection-fabric/v1";
export const GUARDIAN_FABRIC_SCHEMA = "https://guardianposse.com/schema/guardian-connection-fabric/envelope/v1";
const HEX = /^[a-f0-9]{64}$/;
const FORBIDDEN = new Set(["payload", "content", "document", "body", "rawpayload", "rawcontent"]);

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}
export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

function rawContentPath(value: unknown, path = "$"): string | null {
  if (!value || typeof value !== "object") return null;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    // `payload` is the required, reference-only envelope metadata object.  It
    // is not itself raw content; raw-content names beneath it (and everywhere
    // else) remain forbidden.
    const allowedReferenceMetadata = path === "$" && key === "payload";
    if (!allowedReferenceMetadata && FORBIDDEN.has(key.toLowerCase())) return `${path}.${key}`;
    const nested = rawContentPath(child, `${path}.${key}`);
    if (nested) return nested;
  }
  return null;
}

const payload = z.object({ sha256: z.string().regex(HEX), byteCount: z.number().int().min(0).max(1_048_576), reference: z.string().min(1).max(512).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/) }).strict();
export const envelopeSchema = z.object({
  protocolVersion: z.literal(GUARDIAN_FABRIC_PROTOCOL), schema: z.literal(GUARDIAN_FABRIC_SCHEMA),
  messageId: z.string().uuid(), sender: z.string().min(1).max(128), recipient: z.string().min(1).max(128),
  keyId: z.string().min(1).max(128), tenant: z.string().regex(/^project:[1-9][0-9]*$/), project: z.number().int().positive(),
  pilot: z.string().min(1).max(128), purpose: z.string().min(1).max(128), classification: z.enum(["PUBLIC", "INTERNAL", "CUI"]),
  payload, manifestDigest: z.string().regex(HEX), sequence: z.string().regex(/^[1-9][0-9]{0,18}$/),
  previousReceiptHash: z.string().regex(HEX).nullable(), issuedAt: z.string().datetime(), expiresAt: z.string().datetime(),
  nonce: z.string().min(16).max(256), signature: z.string().min(32).max(4096),
}).strict().superRefine((v, ctx) => {
  if (v.tenant !== `project:${v.project}`) ctx.addIssue({ code: "custom", message: "tenant_project_mismatch" });
  const issued = Date.parse(v.issuedAt), expires = Date.parse(v.expiresAt);
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || expires <= issued || expires - issued > 24 * 60 * 60_000) ctx.addIssue({ code: "custom", message: "invalid_expiry_window" });
});
export type FabricEnvelope = z.infer<typeof envelopeSchema>;

export function envelopePreimage(envelope: FabricEnvelope) {
  const { signature: _signature, ...preimage } = envelope;
  return canonicalJson(preimage);
}
export function validateEnvelope(input: unknown): FabricEnvelope {
  const forbidden = rawContentPath(input);
  if (forbidden) throw new Error(`raw_content_forbidden:${forbidden}`);
  return envelopeSchema.parse(input);
}

export async function appendGuardianAudit(tx: any, tenantId: string, actorId: string, type: string, entityId: string, data: unknown) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, 0x47434631))`);
  const [prior] = await tx.select({ hash: guardianAuditEventsTable.eventSha256 }).from(guardianAuditEventsTable)
    .where(eq(guardianAuditEventsTable.tenantId, tenantId)).orderBy(desc(guardianAuditEventsTable.id)).limit(1);
  const payloadSha256 = sha256(canonicalJson(data));
  const eventSha256 = sha256(canonicalJson({ tenantId, type, entityId, payloadSha256, previous: prior?.hash ?? null }));
  await tx.insert(guardianAuditEventsTable).values({ tenantId, eventType: type, actorId, entityId, payloadSha256, previousEventSha256: prior?.hash ?? null, eventSha256, metadata: { protocol: GUARDIAN_FABRIC_PROTOCOL } });
}

/** Verifies and durably records an inbound envelope. It never invokes a command or dereferences payload data. */
export async function receiveEnvelope(input: unknown, expectedRecipient: string) {
  const envelope = validateEnvelope(input);
  if (envelope.recipient !== expectedRecipient) throw new Error("wrong_recipient");
  if (envelope.manifestDigest !== guardianFabricManifestDigest(expectedRecipient)) throw new Error("local_manifest_digest_mismatch");
  const now = Date.now();
  if (Date.parse(envelope.issuedAt) > now + 300_000 || Date.parse(envelope.expiresAt) <= now) throw new Error("expired_or_future_envelope");
  const [key] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, envelope.tenant), eq(guardianPartnerKeysTable.partnerId, envelope.sender), eq(guardianPartnerKeysTable.keyId, envelope.keyId))).limit(1);
  if (!key || !key.active || key.revokedAt || (key.expiresAt && key.expiresAt.getTime() <= now)) throw new Error("unknown_or_revoked_key");
  const [connection] = await db.select().from(guardianConnectionsTable).where(and(
    eq(guardianConnectionsTable.tenantId, envelope.tenant), eq(guardianConnectionsTable.projectId, envelope.project),
    eq(guardianConnectionsTable.pilotId, envelope.pilot), eq(guardianConnectionsTable.partnerId, envelope.sender),
    eq(guardianConnectionsTable.state, "ENROLLED"), eq(guardianConnectionsTable.keyId, envelope.keyId),
    eq(guardianConnectionsTable.pinnedKeyFingerprint, key.fingerprint),
  )).limit(1);
  if (!connection) throw new Error("partner_not_enrolled_for_exact_pilot");
  const valid = verify(null, Buffer.from(envelopePreimage(envelope)), key.publicKeyPem, Buffer.from(envelope.signature, "base64url"));
  if (!valid) throw new Error("invalid_signature");
  const canonicalSha256 = sha256(envelopePreimage(envelope));
  try {
    await db.transaction(async tx => {
      await tx.insert(guardianEnvelopesTable).values({
        tenantId: envelope.tenant, projectId: envelope.project, pilotId: envelope.pilot, direction: "INBOUND", sender: envelope.sender, recipient: envelope.recipient,
        keyId: envelope.keyId, messageId: envelope.messageId, sequence: envelope.sequence, purpose: envelope.purpose, classification: envelope.classification,
        payloadSha256: envelope.payload.sha256, payloadByteCount: envelope.payload.byteCount, payloadReference: envelope.payload.reference, manifestDigest: envelope.manifestDigest,
        previousReceiptHash: envelope.previousReceiptHash, issuedAt: new Date(envelope.issuedAt), expiresAt: new Date(envelope.expiresAt), nonce: envelope.nonce,
        signature: envelope.signature, canonicalSha256, canonicalPreimage: envelopePreimage(envelope), state: "ACK_PENDING", receivedAt: new Date(),
      });
      await appendGuardianAudit(tx, envelope.tenant, `partner:${envelope.sender}`, "inbound.persisted", envelope.messageId, { canonicalSha256, purpose: envelope.purpose, pilot: envelope.pilot });
    });
  } catch (error: any) {
    if (error?.code === "23505") throw new Error("duplicate_or_out_of_order_envelope");
    throw error;
  }
  // No private key exists online. A semantic receipt can only be made by the offline operator.
  return { messageId: envelope.messageId, status: "ACK_PENDING" as const, httpStatus: 202 };
}