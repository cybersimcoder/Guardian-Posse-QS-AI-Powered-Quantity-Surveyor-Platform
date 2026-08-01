import type { Severity } from "@workspace/verigate-contract";

/**
 * Edge verifier configuration. In a real deployment this is provisioned to the
 * decoder node (which codebooks/versions it should accept, the expected schema
 * of each decoded stream, physical bounds, and drift windows). Here it is a
 * synthetic but representative example for Link 16-class telemetry and UAS
 * mission streams.
 */

export interface FieldSpec {
  type: "number" | "string" | "boolean";
  min?: number;
  max?: number;
  /** Severity when a numeric value falls outside [min, max]. Default "hard". */
  rangeSeverity?: Severity;
}

/**
 * A simple relational predicate over one decoded field. Used to express
 * stateless cross-field protocol/telemetry consistency rules in the registry.
 */
export type PredicateOp = "lt" | "lte" | "gt" | "gte" | "eq" | "ne";
export interface FieldPredicate {
  field: string;
  op: PredicateOp;
  value: number | string | boolean;
}

/**
 * Cross-field consistency rule. The rule fires (fails) when its antecedent
 * (`if`) holds for a payload but its consequent (`then`) does NOT — an
 * impossible *combination* of fields that the per-field range checks accept
 * individually (e.g. supersonic speed at ground level).
 */
export interface ConsistencyRule {
  id: string;
  severity: Severity;
  detail: string;
  if: FieldPredicate;
  then: FieldPredicate;
}

export interface SchemaSpec {
  fields: Record<string, FieldSpec>;
  requiredFields: string[];
  /** Expected decoded size window; outside ⇒ soft drift flag. */
  expectedBytes?: { min: number; max: number };
  /** Stateless cross-field consistency rules for this protocol. */
  consistencyRules?: ConsistencyRule[];
}

export interface CodebookSpec {
  versions: string[];
}

/**
 * VeriGate Trust Score (VTS) policy — parameters for the deterministic evidence
 * combiner that maps per-check results to a single confidence in [0,100].
 *
 * Each check is mapped to a reliability rᵢ ∈ [ε_hard, 1]:
 *   - a passing check with a continuous margin m gives `rhoFloor + (1−rhoFloor)·m`
 *   - a passing structural/binary check (no margin) gives 1 (identity)
 *   - a failed check gives `epsHard` (hard) or `epsSoft` (soft), with epsHard ≪ epsSoft
 * and combined as a weighted geometric mean in the log domain (see verifier.ts).
 *
 * These are designed heuristics calibrated on SYNTHETIC data, NOT fielded-validated.
 */
export interface VtsPolicy {
  /** Reliability floor for a passing check at zero margin (ρ_floor ∈ (0,1]). */
  rhoFloor: number;
  /** Reliability assigned to a failed HARD check (ε_hard; must be ≪ epsSoft). */
  epsHard: number;
  /** Reliability assigned to a failed SOFT check (ε_soft). */
  epsSoft: number;
  /** Per-check-family weight (keyed by the checkId prefix before the first "."). */
  weights: Record<string, number>;
  /** Weight used for any check family not listed in `weights`. */
  defaultWeight: number;
}

export interface VerifierConfig {
  codebooks: Record<string, CodebookSpec>;
  schemas: Record<string, SchemaSpec>;
  /**
   * Shared keys for Codeword Round-Trip Attestation (CRTA), keyed by keyId. The
   * verifier recomputes a payload's codeword tag with the matching key. In a real
   * deployment these are per-link secrets provisioned to the decoder node out of
   * band; here they are SYNTHETIC demo keys co-located for the prototype.
   */
  codewordKeys?: Record<string, string>;
  /** VeriGate Trust Score combiner parameters. */
  vts: VtsPolicy;
  /**
   * Hot-path latency budget for the deterministic edge tier, in microseconds.
   * The fast path ALWAYS returns a verdict; this is only the target it is
   * measured against — a measured target on the running host, NOT a fielded
   * real-time guarantee.
   */
  fastPathBudgetMicros: number;
}

export const DEFAULT_VTS: VtsPolicy = {
  rhoFloor: 0.85,
  epsHard: 1e-4,
  epsSoft: 0.5,
  weights: {
    codebook: 2.5,
    schema: 2.5,
    range: 2.5,
    corruption: 2.5,
    codeword: 2.5,
    drift: 0.8,
    consistency: 1.5,
    image_anchor: 3.0,
    video_anchor: 3.5,
    codec_sovereignty: 3.0,
  },
  defaultWeight: 1.0,
};

/**
 * SYNTHETIC demo key for Codeword Round-Trip Attestation. This is NOT a real
 * provisioned secret — it is a fixed, public demo value so the in-browser
 * prototype can both stamp (encoder) and verify (decoder) codeword tags. Real
 * deployments provision per-link keys out of band and never ship them in client
 * code. It protects nothing real; do not treat it as a credential.
 */
export const DEMO_CODEWORD_KEY_ID = "demo-link16-2025";
export const DEMO_CODEWORD_KEY =
  "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

export const DEFAULT_CONFIG: VerifierConfig = {
  codebooks: {
    "nrp-link16": { versions: ["1.0.0", "1.1.0"] },
    "nrp-uas-isr": { versions: ["1.1.0", "2.0.0"] },
    "nrp-uas-isr-img": { versions: ["1.0.0"] },
    "nrp-uas-video": { versions: ["1.0.0"] },
    "nrp-well-gw": { versions: ["1.0.0", "1.1.0"] },
  },
  schemas: {
    "link16.track": {
      requiredFields: ["trackId", "lat", "lon", "altM", "headingDeg", "speedMps"],
      fields: {
        trackId: { type: "string" },
        lat: { type: "number", min: -90, max: 90 },
        lon: { type: "number", min: -180, max: 180 },
        altM: { type: "number", min: -500, max: 30000 },
        headingDeg: { type: "number", min: 0, max: 360 },
        speedMps: { type: "number", min: 0, max: 1200 },
        checksum: { type: "string" },
      },
      expectedBytes: { min: 48, max: 512 },
      consistencyRules: [
        {
          id: "consistency.supersonic-lowalt",
          severity: "soft",
          detail:
            "supersonic speed at very low altitude — kinematically implausible for this track class",
          if: { field: "speedMps", op: "gt", value: 600 },
          then: { field: "altM", op: "gte", value: 1000 },
        },
      ],
    },
    /**
     * Image anchor payload — structural fields validated entirely by
     * checkImageAnchor (the image_anchor value is an object, not a scalar).
     * Schema fields/ranges are left empty here; checkImageAnchor handles them.
     */
    "link16.image-anchor.v1": {
      requiredFields: ["image_anchor"],
      fields: {},
      expectedBytes: { min: 1_024, max: 500_000_000 },
    },
    /**
     * Video frame anchor — lossless chain-of-custody per decoded frame.
     * Structural/semantic validation delegated entirely to checkVideoFrameAnchor
     * (5 evidence families: codec, sequence, pHash chain, GOP Merkle, CRTA).
     */
    "link16.video-frame-anchor.v1": {
      requiredFields: ["video_anchor"],
      fields: {},
      expectedBytes: { min: 65_536, max: 500_000_000 },
    },
    "uas.mission": {
      requiredFields: ["missionId", "lat", "lon", "altM", "batteryPct"],
      fields: {
        missionId: { type: "string" },
        lat: { type: "number", min: -90, max: 90 },
        lon: { type: "number", min: -180, max: 180 },
        altM: { type: "number", min: 0, max: 18000 },
        batteryPct: { type: "number", min: 0, max: 100 },
        checksum: { type: "string" },
      },
      expectedBytes: { min: 40, max: 512 },
      consistencyRules: [
        {
          id: "consistency.airborne-deadbattery",
          severity: "hard",
          detail: "airborne with zero battery — impossible power state",
          if: { field: "altM", op: "gt", value: 0 },
          then: { field: "batteryPct", op: "gt", value: 0 },
        },
      ],
    },
    "well.telemetry": {
      requiredFields: [
        "wellId",
        "pressurePsi",
        "flowGpm",
        "waterLevelFt",
        "valveState",
        "wellStatus",
      ],
      fields: {
        wellId: { type: "string" },
        pressurePsi: { type: "number", min: 0, max: 100 },
        flowGpm: { type: "number", min: 0, max: 40 },
        waterLevelFt: { type: "number", min: 0, max: 400 },
        valveState: { type: "string" },
        wellStatus: { type: "string" },
        checksum: { type: "string" },
      },
      expectedBytes: { min: 40, max: 512 },
      consistencyRules: [
        {
          id: "consistency.throttled-highflow",
          severity: "soft",
          detail:
            "valve reported THROTTLED but flow is at/above nominal — inconsistent valve/flow state",
          if: { field: "valveState", op: "eq", value: "THROTTLED" },
          then: { field: "flowGpm", op: "lt", value: 5 },
        },
      ],
    },
  },
  codewordKeys: { [DEMO_CODEWORD_KEY_ID]: DEMO_CODEWORD_KEY },
  vts: DEFAULT_VTS,
  fastPathBudgetMicros: 1000,
};
