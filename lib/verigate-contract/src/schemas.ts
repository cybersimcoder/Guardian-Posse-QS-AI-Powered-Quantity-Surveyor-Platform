import { z } from "zod";

/**
 * verigate wire schemas — the single source of truth shared by the edge and
 * core tiers. Neither tier imports the other; both import these.
 */

/** Final verdict from any verification pass. */
export const VerdictSchema = z.enum(["verified", "caveated", "rejected"]);
export type Verdict = z.infer<typeof VerdictSchema>;

/**
 * Severity of an individual check failure.
 * - info: observational, never changes the verdict
 * - soft: at least one soft failure ⇒ caveated (unless a hard failure rejects)
 * - hard: any hard failure ⇒ rejected
 */
export const SeveritySchema = z.enum(["info", "soft", "hard"]);
export type Severity = z.infer<typeof SeveritySchema>;

/** Identifies the codebook used to decode a payload. */
export const CodebookRefSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  sourceNode: z.string().min(1),
});
export type CodebookRef = z.infer<typeof CodebookRefSchema>;

/**
 * Codeword Round-Trip Attestation (CRTA) carried alongside a decoded payload.
 *
 * The encoder stamps `tag` = HMAC(key, {codebookId, codebookVersion, bits,
 * sequence}). At the decode window the verifier recomputes the tag from the
 * codeword the decoder actually consumed (`bits`/`sequence`) and the codebook it
 * believes it used, and accepts only on agreement. Unlike the receipt digest
 * (non-keyed, forgeable), this is a KEYED authentication of the codeword↔codebook
 * binding. SCOPE: `bits` are synthetic stand-ins in this prototype and the key is
 * a co-located demo key (real deployments provision per-link keys out of band).
 */
export const CodewordAttestationSchema = z.object({
  /** Which shared key the verifier should use to recompute the tag. */
  keyId: z.string().min(1),
  /** The codeword block the decoder consumed (hex stand-in in this prototype). */
  bits: z.string().min(1),
  /** Monotonic block sequence number (binds ordering / resists replay). */
  sequence: z.number().int().nonnegative(),
  /** The encoder's keyed HMAC-SHA256 tag, hex-encoded. */
  tag: z.string().min(1),
});
export type CodewordAttestation = z.infer<typeof CodewordAttestationSchema>;

/** A decoded payload presented to the edge gate for verification. */
export const PayloadEnvelopeSchema = z.object({
  payloadId: z.string().min(1),
  codebook: CodebookRefSchema,
  /** Names the expected schema/protocol of `data` (e.g. "link16.j2.2"). */
  schemaId: z.string().min(1),
  /** ISO-8601 timestamp of decode. */
  decodedAt: z.string().min(1),
  /** The decoded fields. Synthetic in this prototype. */
  data: z.record(z.string(), z.unknown()),
  /** Optional size of the decoded payload, for drift/consistency heuristics. */
  decodedBytes: z.number().int().nonnegative().optional(),
  /** Optional keyed codeword round-trip attestation (CRTA). */
  codeword: CodewordAttestationSchema.optional(),
});
export type PayloadEnvelope = z.infer<typeof PayloadEnvelopeSchema>;

/** Result of a single deterministic edge check. */
export const CheckResultSchema = z.object({
  checkId: z.string().min(1),
  passed: z.boolean(),
  severity: SeveritySchema,
  detail: z.string().optional(),
  observed: z.unknown().optional(),
  expected: z.unknown().optional(),
  /**
   * Continuous pass-comfort margin in [0,1] for checks that have one (e.g.
   * distance inside a numeric range, or from a drift-window center): 1 = maximal
   * comfort, 0 = at the boundary / failed. Absent for structural-binary checks,
   * which the VeriGate Trust Score combiner treats as the identity (reliability 1).
   */
  margin: z.number().min(0).max(1).optional(),
});
export type CheckResult = z.infer<typeof CheckResultSchema>;

/**
 * Content-addressable attestation produced by the edge gate for every payload.
 * `digest` is a non-keyed SHA-256 over the canonicalized receipt body (all
 * fields except `digest` itself). It is tamper-EVIDENCE for transport — it
 * detects accidental corruption — NOT authentication: anyone can recompute it,
 * so it is forgeable. Authenticity (per-node Ed25519 signing) is future work;
 * the core's real integrity guarantee comes from re-deriving the verdict from
 * the payload, not from trusting this digest.
 */
export const AttestationReceiptSchema = z.object({
  receiptId: z.string().min(1),
  contractVersion: z.string().min(1),
  /** SHA-256 over the canonicalized PayloadEnvelope. */
  inputHash: z.string().length(64),
  codebookVersion: z.string().min(1),
  checksRun: z.array(CheckResultSchema),
  verdict: VerdictSchema,
  confidence: z.number().min(0).max(100),
  latencyMicros: z.number().nonnegative(),
  issuedAt: z.string().min(1),
  digest: z.string().length(64),
});
export type AttestationReceipt = z.infer<typeof AttestationReceiptSchema>;
/** Receipt body before digesting — the digest is computed over this. */
export type UnsignedReceipt = Omit<AttestationReceipt, "digest">;

/** Why a receipt was uplinked to the core tier for deep-check. */
export const UplinkReasonSchema = z.enum(["rejected", "flagged", "sampled"]);
export type UplinkReason = z.infer<typeof UplinkReasonSchema>;

/**
 * Edge → core message. The payload is included only when the core needs to
 * re-examine it (rejected/flagged); pure sampling can omit it.
 */
export const UplinkMessageSchema = z.object({
  receipt: AttestationReceiptSchema,
  reason: UplinkReasonSchema,
  payload: PayloadEnvelopeSchema.optional(),
});
export type UplinkMessage = z.infer<typeof UplinkMessageSchema>;

/** One agent's vote in the core consensus pass. */
export const AgentVerdictSchema = z.object({
  agentId: z.string().min(1),
  role: z.string().min(1),
  passed: z.boolean(),
  confidence: z.number().min(0).max(100),
  rationale: z.string(),
});
export type AgentVerdict = z.infer<typeof AgentVerdictSchema>;

/**
 * Core deep-check result. `reconciledVerdict`/`calibratedConfidence` are the
 * output of the deterministic reconciliation layer, NOT the raw agent average.
 */
export const DeepCheckResultSchema = z.object({
  receiptId: z.string().min(1),
  agents: z.array(AgentVerdictSchema),
  reconciledVerdict: VerdictSchema,
  calibratedConfidence: z.number().min(0).max(100),
  /** True if a replay under identical config reproduced the verdict. */
  stable: z.boolean(),
  /** Suggested adjustment to an edge threshold, if the core recommends one. */
  thresholdDelta: z.number().optional(),
  notes: z.string().optional(),
});
export type DeepCheckResult = z.infer<typeof DeepCheckResultSchema>;
