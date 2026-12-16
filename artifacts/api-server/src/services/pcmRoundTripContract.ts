/**
 * Separately versioned HOST COMPONENT profile. Not an NC2 native allowlist,
 * Isabelle profile, generated-codebook attestation, or RTOS entry permit.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { authorityStamp } from "./localAccountAuthority.js";

export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`).join(",")}}`;
}
export const hash = (value: unknown) => createHash("sha256").update(canonical(value)).digest("hex");
export const bytesHash = (value: Buffer) => createHash("sha256").update(value).digest("hex");
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const identitySchema = z.object({
  sourceDigest: digest, toolchainDigest: digest, codecDigest: digest,
}).strict();
export type RuntimeIdentity = z.infer<typeof identitySchema>;
export const inputSchema = z.string().min(4).max(5464).refine(value => {
  const input = Buffer.from(value, "base64");
  return input.length > 0 && input.length <= 4096 && input.toString("base64") === value;
}, "canonical_base64_1_to_4096_bytes_required");
export const jobSchema = z.object({
  schema: z.literal("gp.pcm.host-roundtrip.job.v1"),
  id: z.string().uuid(), actor: z.string().min(1).max(160),
  target: z.literal("sandbox-in-process-nc2"),
  operation: z.literal("nucleus.nc2.host-roundtrip"),
  parameters: z.object({ profile: z.literal("nc2-lz77-v2-binary") }).strict(),
  inputDigest: digest, inputBytes: z.number().int().min(1).max(4096),
  identity: identitySchema,
  policyVersion: z.literal("gp.pcm.host-roundtrip.policy.v1"),
  requestedAt: z.number().int().nonnegative(), expiresAt: z.number().int().positive(),
  limits: z.object({ inputBytes: z.literal(4096), dispatches: z.literal(1) }).strict(),
}).strict().refine(job => job.expiresAt > job.requestedAt &&
  job.expiresAt - job.requestedAt === 300_000, "five_minute_job_lifetime_required");
export type RoundTripJob = z.infer<typeof jobSchema>;
export const approvalSchema = z.object({
  reference: z.string().min(1).max(200),
  approver: z.string().min(1).max(160), jobDigest: digest,
  decidedAt: z.number().int().nonnegative(), expiresAt: z.number().int().positive(),
  // Separately versioned local stamp; legacy composition remains unstamped.
  localAuthority: authorityStamp.optional(),
}).strict();
export type VerifiedApproval = z.infer<typeof approvalSchema>;
/** Server composition capability, NEVER populated from a request body. */
export type ApprovalReader = (id: string, reference: string, jobDigest: string) =>
  Promise<VerifiedApproval | null>;

export const receiptSchema = z.object({
  schema: z.literal("gp.pcm.host-roundtrip.receipt.v1"),
  jobId: z.string().uuid(), jobDigest: digest, approvalDigest: digest,
  admissionDigest: digest, encodedDigest: digest, restoredDigest: digest,
  encodedBase64: z.string().max(5464), encodedBytes: z.number().int().min(1).max(4096),
  strategy: z.enum(["packed", "raw-passthrough"]),
  classification: z.literal("HOST_COMPONENT_LOCAL_INTEGRITY_ONLY"),
  nativeRtosDispatch: z.literal(false), kernelChecked: z.literal(false),
  generatedCodebookCrta: z.literal(false), productionReady: z.literal(false),
}).strict();
export type RoundTripReceipt = z.infer<typeof receiptSchema>;
