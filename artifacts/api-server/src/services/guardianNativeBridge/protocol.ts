import { createHash, createPublicKey, KeyObject, sign, verify, type KeyLike } from "node:crypto";
import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/);
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const timestamp = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const commandSchema = z.object({
  schema: z.literal("gp.native.document-command.v1"),
  mode: z.literal("qualification"),
  commandId: z.string().uuid(), projectId: z.number().int().positive(),
  agentId: id, nodeKeyId: id, hubId: id, campaignId: id,
  toolId: z.literal("hub.document.inspect"), action: z.literal("inspect"),
  taskId: id, resourceId: id, resourceSha256: digest,
  resourceBytes: z.number().int().min(0).max(65536),
  catalogDigest: digest, workerDigest: digest,
  policyVersion: z.number().int().positive(), policyDigest: digest,
  approvalId: id, leaseId: id,
  issuedAt: timestamp, expiresAt: timestamp, windowStart: timestamp, windowEnd: timestamp,
  maxRuntimeMs: z.number().int().min(100).max(2000),
}).strict();
export type NativeCommand = z.infer<typeof commandSchema>;
export const envelopeSchema = z.object({
  command: commandSchema, issuerSignature: z.string().max(200), nodeSignature: z.string().max(200),
}).strict();
export type NativeEnvelope = z.infer<typeof envelopeSchema>;
export const authoritySchema = z.object({
  schema: z.literal("gp.native.authority.v1"), mode: z.literal("qualification"),
  phase: z.enum(["admit", "execute", "monitor"]),
  commandHash: digest, projectId: z.number().int().positive(), hubId: id,
  agentId: id, nodeKeyId: id, campaignId: id, taskId: id, resourceId: id,
  policyVersion: z.number().int().positive(), policyDigest: digest,
  approvalId: id, leaseId: id,
  approved: z.boolean(), nodeActive: z.boolean(), campaignActive: z.boolean(),
  epoch: z.number().int().nonnegative(), nonce: z.string().uuid(),
  issuedAt: timestamp, validUntil: timestamp,
}).strict();
export type NativeAuthority = z.infer<typeof authoritySchema>;
export const controlSchema = z.object({
  schema: z.literal("gp.native.control.v1"), mode: z.literal("qualification"),
  operation: z.enum(["stop", "read"]),
  commandId: z.string().uuid(), commandHash: digest,
  projectId: z.number().int().positive(), hubId: id,
  nonce: z.string().uuid(), issuedAt: timestamp, expiresAt: timestamp,
}).strict();
export type NativeControl = z.infer<typeof controlSchema>;
export interface SignedValue<T> { value: T; signature: string }

export class NativeBridgeDenied extends Error {
  constructor(public readonly reason: string) { super(reason); }
}
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
}
export function hash(value: string | Uint8Array) { return createHash("sha256").update(value).digest("hex"); }
export function keyFingerprint(key: KeyLike) {
  const publicKey = key instanceof KeyObject && key.type === "public" ? key : createPublicKey(key);
  if (publicKey.asymmetricKeyType !== "ed25519") throw new NativeBridgeDenied("ed25519_key_required");
  return hash(publicKey.export({ format: "der", type: "spki" }));
}
export function signValue(value: unknown, key: KeyLike, domain: string) {
  return sign(null, Buffer.from(`${domain}\n${canonical(value)}`), key).toString("base64url");
}
export function verifyValue(value: unknown, signature: string, key: KeyLike, domain: string) {
  try {
    const publicKey = key instanceof KeyObject && key.type === "public" ? key : createPublicKey(key);
    return publicKey.asymmetricKeyType === "ed25519" && /^[A-Za-z0-9_-]{86}$/.test(signature) &&
      verify(null, Buffer.from(`${domain}\n${canonical(value)}`), publicKey, Buffer.from(signature, "base64url"));
  } catch { return false; }
}
export function checkTime(command: NativeCommand, now = Date.now()) {
  if (!(command.windowStart <= command.issuedAt && command.issuedAt <= now &&
    now < command.expiresAt && command.expiresAt <= command.windowEnd &&
    command.expiresAt - command.issuedAt <= 120000 && command.windowStart < command.windowEnd)) {
    throw new NativeBridgeDenied("expired_or_invalid_window");
  }
}
export function verifyAuthority(value: unknown, signature: string, command: NativeCommand,
  issuerKey: KeyLike, phase: NativeAuthority["phase"], minimumEpoch: number, now = Date.now()) {
  const authority = authoritySchema.parse(value);
  if (!verifyValue(authority, signature, issuerKey, "gp.native.authority.v1")) throw new NativeBridgeDenied("authority_signature_invalid");
  checkTime(command, now);
  if (authority.phase !== phase || authority.commandHash !== hash(canonical(command)) ||
    authority.epoch < minimumEpoch || authority.issuedAt > now || now >= authority.validUntil ||
    authority.validUntil - authority.issuedAt > 5000 ||
    !authority.approved || !authority.nodeActive || !authority.campaignActive) {
    throw new NativeBridgeDenied("authority_expired_revoked_or_stale");
  }
  for (const field of ["projectId", "hubId", "agentId", "nodeKeyId", "campaignId", "taskId", "resourceId",
    "policyVersion", "policyDigest", "approvalId", "leaseId"] as const) {
    if (authority[field] !== command[field]) throw new NativeBridgeDenied("authority_binding_mismatch");
  }
  return authority;
}