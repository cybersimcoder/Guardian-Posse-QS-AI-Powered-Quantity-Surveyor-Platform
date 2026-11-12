/**
 * Opt-in HOST COMPONENT evidence exchange, not telemetry, CRTA, native RTOS,
 * production identity enrollment, or a new execution/approval mechanism.
 */
import { sign, verify, type KeyObject } from "node:crypto";
import { z } from "zod";
import {
  approvalSchema, hash, jobSchema, receiptSchema,
} from "./pcmRoundTripContract.js";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const label = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/);
export const transferSchema = z.object({
  job: jobSchema, approval: approvalSchema, admissionDigest: digest, receipt: receiptSchema,
}).strict();
export type TransferEvidence = z.infer<typeof transferSchema>;
export const envelopeBodySchema = z.object({
  schema: z.literal("gp.verigate.nc2-host.delivery.v1"),
  workspace: label, source: label, keyId: label,
  createdAt: z.number().int().nonnegative(),
  evidence: transferSchema,
}).strict();
const signature = z.string().regex(/^[A-Za-z0-9+/]{86}==$/);
export const envelopeSchema = z.object({ body: envelopeBodySchema, signature }).strict();
export type DeliveryEnvelope = z.infer<typeof envelopeSchema>;
export const ackBodySchema = z.object({
  schema: z.literal("gp.verigate.nc2-host.ack.v1"),
  receiver: label, keyId: label, workspace: label, source: label,
  deliveryDigest: digest, jobId: z.string().uuid(), receiptDigest: digest,
  receivedAt: z.number().int().nonnegative(),
  verdict: z.literal("HOST_COMPONENT_VERIFIED"),
  profile: z.literal("gp.verigate.nc2-host.v1"),
  nativeRtosDispatch: z.literal(false), generatedCodebookCrta: z.literal(false),
  productionReady: z.literal(false),
}).strict();
export const ackSchema = z.object({ body: ackBodySchema, signature }).strict();
export type ReceiverAck = z.infer<typeof ackSchema>;
export type Signer = { id: string; key: KeyObject };
export type ExpectedEvidence = {
  job: TransferEvidence["job"]; approval: TransferEvidence["approval"];
  admissionDigest: string; receiptDigest: string;
};
/** Trusted server-side historical authority/admission lookup, never sender claims.
 * Implementations must authenticate exact canonical authority AND committed result.
 */
export type EvidenceReader = (
  workspace: string, source: string, jobId: string,
) => Promise<ExpectedEvidence | null>;
export function signBody(body: unknown, key: KeyObject) {
  if (key.type !== "private" || key.asymmetricKeyType !== "ed25519") throw Error("ed25519_private_key_required");
  return sign(null, Buffer.from(hash(body), "hex"), key).toString("base64");
}
export function verifyBody(body: unknown, signature: string, key: KeyObject) {
  if (key.type !== "public" || key.asymmetricKeyType !== "ed25519" ||
      !verify(null, Buffer.from(hash(body), "hex"), key, Buffer.from(signature, "base64")))
    throw Error("signature_not_verified");
}
export function parseBounded<T>(value: unknown, schema: z.ZodType<T>): T {
  // Wire JSON callers must also reject duplicate keys before parsing.
  const serialized = JSON.stringify(value);
  if (!serialized || Buffer.byteLength(serialized) > 32_768) throw Error("evidence_size_limit");
  return schema.parse(JSON.parse(serialized));
}
