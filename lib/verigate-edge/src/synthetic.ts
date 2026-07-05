import {
  canonicalize,
  codewordTag,
  sha256hex,
  type CodewordAttestation,
  type PayloadEnvelope,
} from "@workspace/verigate-contract";
import { DEMO_CODEWORD_KEY, DEMO_CODEWORD_KEY_ID } from "./registry.js";

/**
 * Synthetic decoded-telemetry generators. SYNTHETIC ONLY — these stand in for
 * real NeurPac-decoded payloads so the gate can be exercised end to end. They
 * also act as the synthetic ENCODER: each track is stamped with a Codeword
 * Round-Trip Attestation (CRTA) keyed under the demo key, so the edge can verify
 * the codeword↔codebook binding. The `forged` case keys the tag against a
 * DIFFERENT codebook version than the envelope claims, simulating a substituted
 * codebook — the only check that catches it is `codeword.roundtrip`.
 */
export type ScenarioKind =
  | "clean"
  | "drifted"
  | "corrupted"
  | "injected"
  | "incoherent"
  | "forged";

function attachChecksum(data: Record<string, unknown>): Record<string, unknown> {
  const { checksum: _drop, ...rest } = data;
  return { ...rest, checksum: sha256hex(canonicalize(rest)) };
}

function baseTrack(seq: number): Record<string, unknown> {
  return {
    trackId: `TRK-${1000 + seq}`,
    lat: 34.05 + seq * 0.001,
    lon: -118.24 + seq * 0.001,
    altM: 9000 + seq,
    headingDeg: (seq * 7) % 360,
    speedMps: 240 + (seq % 50),
  };
}

/**
 * Synthetic codeword block for a payload — a hex stand-in for the bits the
 * decoder consumed (NOT a real NeurPac codeword). Deterministic in the data so
 * the same payload always yields the same block.
 */
function codewordBits(data: Record<string, unknown>): string {
  return sha256hex(canonicalize(data)).slice(0, 40);
}

/**
 * Stamp a keyed codeword attestation. `tagVersion` is the codebook version the
 * ENCODER keys the tag against; passing a value that differs from the envelope's
 * codebook version simulates a substituted/drifted codebook (forged round-trip).
 */
function stampCodeword(
  codebookId: string,
  tagVersion: string,
  bits: string,
  sequence: number,
): CodewordAttestation {
  return {
    keyId: DEMO_CODEWORD_KEY_ID,
    bits,
    sequence,
    tag: codewordTag(DEMO_CODEWORD_KEY, {
      codebookId,
      codebookVersion: tagVersion,
      bits,
      sequence,
    }),
  };
}

let seq = 0;

/**
 * Build a synthetic Link 16-class track envelope for the given scenario.
 * - clean: fully valid ⇒ verified
 * - drifted: unknown codebook version ⇒ caveated (soft)
 * - corrupted: a field mutated after checksum ⇒ rejected (hard, checksum)
 * - injected: physically impossible value ⇒ rejected (hard, range)
 * - incoherent: in-range fields, impossible combination ⇒ caveated (soft, consistency)
 * - forged: valid payload, but the codeword tag was keyed against a substituted
 *   codebook version ⇒ rejected (hard, codeword.roundtrip) — caught ONLY by CRTA
 */
export function makeTrack(kind: ScenarioKind): PayloadEnvelope {
  const n = seq++;
  const data = baseTrack(n);

  const codebookId = "nrp-link16";
  let codebookVersion = "1.1.0";
  let withChecksum = attachChecksum(data);
  const decodedBytes = 96;

  if (kind === "drifted") {
    codebookVersion = "9.9.9"; // not in the accepted set
    withChecksum = attachChecksum(data);
  } else if (kind === "corrupted") {
    // Compute the checksum over the honest data, then tamper a field.
    withChecksum = attachChecksum(data);
    withChecksum = { ...withChecksum, altM: 9000 + n + 777 };
  } else if (kind === "injected") {
    // An injected codeword decodes to a structurally-valid but impossible value.
    const bad = { ...data, lat: 412.7 };
    withChecksum = attachChecksum(bad);
  } else if (kind === "incoherent") {
    // Each field is individually in-range, but the COMBINATION is impossible:
    // supersonic speed at very low altitude. Caught only by the cross-field
    // consistency rule, never by the per-field range checks.
    const bad = { ...data, speedMps: 900, altM: 200 };
    withChecksum = attachChecksum(bad);
  }

  const bits = codewordBits(withChecksum);
  // The encoder keys the tag against the version it actually used. For `forged`
  // that version differs from what the envelope claims, so the decode-side
  // recomputation (against the claimed version) won't match.
  const tagVersion = kind === "forged" ? "1.0.0-substituted" : codebookVersion;
  const codeword = stampCodeword(codebookId, tagVersion, bits, n);

  return {
    payloadId: `pl-${Date.now().toString(36)}-${n}`,
    codebook: { id: codebookId, version: codebookVersion, sourceNode: "node-A7" },
    schemaId: "link16.track",
    decodedAt: new Date().toISOString(),
    data: withChecksum,
    decodedBytes,
    codeword,
  };
}

export const SCENARIOS: ScenarioKind[] = [
  "clean",
  "drifted",
  "corrupted",
  "injected",
  "incoherent",
  "forged",
];

// ─── Image anchor synthetic generators ───────────────────────────────────────

/**
 * ISR image verification scenarios — three innovation layers (C → A → B).
 *
 *  img_clean        — C+A+B all valid: pHash matches, sha256 committed, Merkle
 *                     geometry consistent → VERIFIED
 *  img_reencoded    — C soft: same scene, pHash 4-bit drift from JPEG artifact →
 *                     CAVEATED
 *  img_substituted  — C hard: pHash 37 bits from reference, different image →
 *                     REJECTED
 *  img_merkle_gap   — B soft: Merkle chunk geometry inconsistent with declared
 *                     size → CAVEATED
 */
export type ImageScenarioKind =
  | "img_clean"
  | "img_reencoded"
  | "img_substituted"
  | "img_merkle_gap";

/**
 * Registered reference pHash for the synthetic UAS feed "uas-feed-A7".
 * Stands in for the last verified frame's 64-bit dHash the decoder node holds.
 */
const ISR_PHASH_REF = "f8c842a76b3d1e5f";

/**
 * Same scene, re-encoded: XOR with 0x000000000000000f flips bits 0–3 of the
 * last nibble (5f → 50), giving Hamming distance 4 ≤ PHASH_SOFT_MAX (10).
 */
const ISR_PHASH_REENCODED = "f8c842a76b3d1e50";

/**
 * Substituted image: XOR distance ~37 bits ≫ PHASH_HARD_MAX (20).
 * Verified: 0xe2e37eea357764d4 has popcount ≈ 37.
 */
const ISR_PHASH_SUBSTITUTED = "1a2b3c4d5e6f7a8b";

export function makeImageAnchor(kind: ImageScenarioKind): PayloadEnvelope {
  const n = seq++;
  const streamId = `uas-feed-A7-${n.toString().padStart(4, "0")}`;
  const imgSha256 = sha256hex(`synthetic-image-frame-${n}`);

  let phash = ISR_PHASH_REF;
  let merkle_root: string | undefined;
  let chunk_count: number | undefined;
  let chunk_size_bytes: number | undefined;
  const size_bytes = 8_420_000; // synthetic 8.4 MB ISR frame

  if (kind === "img_reencoded") {
    // C: Hamming 4 — same scene, JPEG re-encoded in transit
    phash = ISR_PHASH_REENCODED;
  } else if (kind === "img_substituted") {
    // C: Hamming ~37 — entirely different image, doctored
    phash = ISR_PHASH_SUBSTITUTED;
  } else if (kind === "img_merkle_gap") {
    // B: geometry fails — (200-1)×65536 = 13,041,664 > 8,420,000
    merkle_root = sha256hex(`merkle-root-${n}`);
    chunk_count = 200;
    chunk_size_bytes = 65_536;
  }

  if (kind === "img_clean") {
    // B: valid geometry — 128×65536=8,388,608 < 8,420,000 ≤ 129×65536=8,454,144
    chunk_count = 129;
    chunk_size_bytes = 65_536;
    merkle_root = sha256hex(`merkle-root-${n}`);
  }

  const imageAnchor: Record<string, unknown> = {
    phash,
    phash_ref: ISR_PHASH_REF,
    sha256: imgSha256,
    stream_id: streamId,
    size_bytes,
    mime: "image/jpeg",
    ...(merkle_root !== undefined && { merkle_root, chunk_count, chunk_size_bytes }),
  };

  return {
    payloadId: `pl-img-${Date.now().toString(36)}-${n}`,
    codebook: { id: "nrp-uas-isr-img", version: "1.0.0", sourceNode: "node-A7" },
    schemaId: "link16.image-anchor.v1",
    decodedAt: new Date().toISOString(),
    data: { image_anchor: imageAnchor },
    decodedBytes: size_bytes,
  };
}

export const IMAGE_SCENARIOS: ImageScenarioKind[] = [
  "img_clean",
  "img_reencoded",
  "img_substituted",
  "img_merkle_gap",
];
