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
 * Base tag: HMAC(key, {codebookId, codebookVersion, bits, sequence}).
 *
 * CRTA Chain Binding (when prevTag is supplied): the tag is computed over all
 * five fields — including the previous block's tag — creating an iterative chain:
 *
 *   tag_N = HMAC(key, {codebookId, version, bits_N, sequence_N, prevTag: tag_{N-1}})
 *
 * Chain binding closes the replay gap without requiring stateful verifier storage:
 * the encoder writes the chain; the shared key authenticates it. Verified with
 * checkId "codeword.chain" (distinct from "codeword.roundtrip") so the
 * intelligence layer can distinguish a base-only check from a chain-bound check.
 *
 * SCOPE: `bits` are synthetic stand-ins in this prototype and the key is a
 * co-located demo key (real deployments provision per-link keys out of band).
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
  /**
   * CRTA Chain Binding — previous block's tag hex string (optional).
   * When present, the tag was computed over all 5 fields (including prevTag),
   * forming an iterative chain. See crta.ts for the full construction.
   * Patent candidate: strengthens CRTA Invention #01 claim set.
   */
  prevTag: z.string().optional(),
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
 * Result of a single Outvoting-Prevention Monitor (OPM) assertion.
 *
 * The OPM asserts the machine-proved P3 severity-gating theorem at runtime:
 *   Isabelle/HOL: VTS_Properties.vts_severity_gate
 *   (formal/VeriGate/VTS_Properties.thy, sorry-free)
 *
 * For each hard-failed check j it checks:
 *   confidence ≤ round(100 · ε_hard ^ (w_j / Σ w_i))
 *
 * A `passed: false` result means the runtime diverged from the formal spec —
 * a security event, not a business-logic failure.
 *
 * See: lib/verigate-edge/src/opm.ts, formal/compliance-manifest.json
 */
export const FormalAssertionResultSchema = z.object({
  /** Isabelle theorem ID that was asserted. */
  theorem: z.string().min(1),
  /** Formal spec version at the time of assertion. */
  specVersion: z.string().min(1),
  /** The hard-failed check that triggered this assertion. */
  checkId: z.string().min(1),
  /** Formally proved upper bound on confidence (0–100 integer). */
  assertedBound: z.number().int().min(0).max(100),
  /** The actual confidence produced by computeVts. */
  observedValue: z.number().int().min(0).max(100),
  /** True if observedValue ≤ assertedBound + 1 (the +1 is rounding tolerance). */
  passed: z.boolean(),
  /** Human-readable description of the assertion result or violation. */
  detail: z.string().min(1),
});
export type FormalAssertionResult = z.infer<typeof FormalAssertionResultSchema>;

/**
 * Per-check sensitivity entry produced by the VTS Sensitivity Analysis module.
 *
 * For PASSING checks with a continuous margin:
 *   type = "gradient" — ∂confidence/∂m_i ≈ 100·T·(w_i/Σw)·(1−ρ_floor)/r_i
 *   Interpretation: each +0.01 margin improvement yields ~sensitivityValue·0.01
 *   additional confidence points.
 *
 * For FAILING checks:
 *   type = "counterfactual_lift" — liftFactor = ε^(-w_j/Σw)
 *   Formally backed by the machine-proved adversarial-verifier duality theorem
 *   (Isabelle/HOL: VTS_Properties.vts_dual_symmetry): the highest-lift failing
 *   check is simultaneously the adversary's optimal attack target.
 *   `recoveredConfidence` is the estimated confidence if this check were fixed.
 *
 * See: lib/verigate-edge/src/opm.ts, formal/VeriGate/VTS_Properties.thy §6,
 *      patent-filing/inventions/06-vts-adversarial-duality.md
 */
export const CheckSensitivitySchema = z.object({
  checkId: z.string().min(1),
  passed: z.boolean(),
  weight: z.number().positive(),
  /** w_i / Σ w_i — fraction of total evidence weight carried by this check. */
  weightShare: z.number().min(0).max(1),
  sensitivityType: z.enum(["gradient", "counterfactual_lift"]),
  /** Gradient value (passing) or lift multiplier (failing). See type JSDoc above. */
  sensitivityValue: z.number(),
  /**
   * For failing checks: the estimated confidence if this check were fixed.
   * Formally bounded by the duality theorem: highest value here = adversary's
   * optimal attack target.
   */
  recoveredConfidence: z.number().int().min(0).max(100).optional(),
  detail: z.string().min(1),
});
export type CheckSensitivity = z.infer<typeof CheckSensitivitySchema>;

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
  /**
   * Isabelle/HOL theorem IDs that apply unconditionally to every VTS computation
   * on this receipt: P1 bounded, P2 monotone, lossless reconstruction.
   * Resolved via formal/compliance-manifest.json § receiptProvedProperties.
   * Absent on receipts produced before OPM integration.
   */
  provedProperties: z.array(z.string().min(1)).optional(),
  /**
   * Outvoting-Prevention Monitor results — one entry per hard-failed check.
   * Each entry asserts the machine-proved P3 severity-gating bound.
   * A `passed: false` entry is a security event (runtime diverged from formal spec).
   * Empty array means no hard failures occurred (P3 vacuously holds).
   * Absent on receipts produced before OPM integration.
   */
  formalAssertions: z.array(FormalAssertionResultSchema).optional(),
  /**
   * VTS Sensitivity Analysis — per-check gradient (passing) or counterfactual
   * lift (failing) backed by the adversarial-verifier duality theorem.
   * Formally: the failing check with the highest `sensitivityValue` (liftFactor)
   * is simultaneously the adversary's optimal attack target and the verifier's
   * highest-value fix. See formal/VeriGate/VTS_Properties.thy §6.
   */
  checkSensitivity: z.array(CheckSensitivitySchema).optional(),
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

// ─── Large-image verification schemas ─────────────────────────────────────────

/**
 * Perceptual-hash Hamming distance thresholds (64-bit dHash).
 *   Hamming 0              → exact match, same encoding (VERIFIED)
 *   Hamming 1–SOFT_MAX     → same scene, likely re-encoded (CAVEATED / soft)
 *   Hamming SOFT_MAX+1–    → perceptually distinct, likely substituted
 *     HARD_MAX             →   (CAVEATED / soft — ambiguous zone, flag for review)
 *   Hamming > HARD_MAX     → different image, doctored/substituted (REJECTED / hard)
 */
export const PHASH_SOFT_MAX = 10;
export const PHASH_HARD_MAX = 20;

/**
 * Image Content Anchor — commitment embedded in a telemetry payload for
 * large-image chain-of-custody verification over a constrained link.
 *
 * Three innovation layers (built in this order):
 *
 *  C  Perceptual Hash Binding (ISR imagery)
 *       phash + phash_ref — 64-bit dHash pair. Edge computes Hamming distance
 *       without the image bytes, distinguishing substitution from re-encoding.
 *
 *  A  Content Anchor Hash Commitment
 *       sha256 + stream_id + size_bytes + mime. Edge verifies format/plausibility;
 *       core re-hashes the arriving stream to confirm.
 *
 *  B  Merkle-Chunked Streaming (optional overlay)
 *       merkle_root + chunk_count + chunk_size_bytes. Each chunk carries a leaf
 *       proof; core verifies Merkle inclusion progressively as chunks arrive.
 */
export const ImageAnchorV1Schema = z.object({
  // C: perceptual hash of this frame (64-bit dHash encoded as 16 hex chars)
  phash: z
    .string()
    .regex(/^[0-9a-f]{16}$/i, "phash must be 16 hex chars (64-bit dHash)"),
  // C: pHash of the last verified frame on this feed — encoder embeds it so
  //    the edge can compute Hamming distance without receiving the image.
  phash_ref: z
    .string()
    .regex(/^[0-9a-f]{16}$/i, "phash_ref must be 16 hex chars"),
  // A: SHA-256 of the raw image bytes, hex-encoded (64 chars)
  sha256: z.string().regex(/^[0-9a-f]{64}$/i, "sha256 must be 64 hex chars"),
  // A: stream identifier — used to retrieve chunks from the ingest endpoint
  stream_id: z.string().min(1).max(128),
  // A: declared byte size (encoder-reported; edge checks plausibility only)
  size_bytes: z.number().int().positive().max(500_000_000),
  // A: MIME type of the image
  mime: z.enum(["image/jpeg", "image/png", "image/webp", "image/tiff"]),
  // B: Merkle root of the chunk tree (64 hex chars) — optional; present when
  //    chunked streaming is used (schemaId v2 and above)
  merkle_root: z
    .string()
    .regex(/^[0-9a-f]{64}$/i)
    .optional(),
  // B: number of fixed-size chunks the encoder split the image into
  chunk_count: z.number().int().positive().max(10_000).optional(),
  // B: bytes per chunk (last chunk may be shorter than this)
  chunk_size_bytes: z.number().int().positive().max(10_485_760).optional(),
});
export type ImageAnchorV1 = z.infer<typeof ImageAnchorV1Schema>;
