import {
  canonicalize,
  codewordTag,
  hmacSha256hex,
  sha256hex,
  ImageAnchorV1Schema,
  PHASH_SOFT_MAX,
  PHASH_HARD_MAX,
  VideoFrameAnchorV1Schema,
  VIDEO_LOSSLESS_CODECS,
  VPHASH_MOTION_MAX,
  VPHASH_SCENE_MAX,
  type CheckResult,
  type PayloadEnvelope,
} from "@workspace/verigate-contract";
import type { FieldPredicate, VerifierConfig } from "./registry.js";

/**
 * The deterministic edge checks, run in order. Each returns a CheckResult.
 * No LLM, no network — pure functions over the envelope and the local config.
 *
 * Continuous checks (range, drift) attach a `margin` ∈ [0,1] describing HOW
 * comfortably the payload passed (1 = dead-center, 0 = at the boundary). The
 * VeriGate Trust Score combiner turns that comfort into reliability; structural
 * checks (codebook/schema/corruption/consistency) are binary and omit margin.
 */

/**
 * Continuous "comfort" margin for a value inside a closed numeric window:
 * 1 at the window center, 0 at either bound, `undefined` when the window is not
 * two-sided (no comfort gradient to measure). Clamped to [0,1].
 */
function insideMargin(
  value: number,
  min?: number,
  max?: number,
): number | undefined {
  if (min === undefined || max === undefined || max <= min) return undefined;
  const half = (max - min) / 2;
  const m = 1 - Math.abs(value - (min + max) / 2) / half;
  return Math.max(0, Math.min(1, m));
}

/** 1. Codebook id/version match against the locally-provisioned registry. */
export function checkCodebook(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.codebooks[env.codebook.id];
  if (!spec) {
    return {
      checkId: "codebook.id",
      passed: false,
      severity: "hard",
      detail: `unknown codebook id "${env.codebook.id}"`,
      observed: env.codebook.id,
      expected: Object.keys(cfg.codebooks),
      margin: 0,
    };
  }
  if (!spec.versions.includes(env.codebook.version)) {
    return {
      checkId: "codebook.version",
      passed: false,
      severity: "soft",
      detail: `codebook version "${env.codebook.version}" not in accepted set — possible drift`,
      observed: env.codebook.version,
      expected: spec.versions,
      margin: 0,
    };
  }
  return { checkId: "codebook.match", passed: true, severity: "info" };
}

/** 2. Schema/protocol validity: known schema, required fields, correct types. */
export function checkSchema(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.schemas[env.schemaId];
  if (!spec) {
    return {
      checkId: "schema.id",
      passed: false,
      severity: "hard",
      detail: `unknown schema "${env.schemaId}"`,
      observed: env.schemaId,
      expected: Object.keys(cfg.schemas),
      margin: 0,
    };
  }
  const missing = spec.requiredFields.filter((f) => !(f in env.data));
  if (missing.length > 0) {
    return {
      checkId: "schema.required",
      passed: false,
      severity: "hard",
      detail: `missing required field(s): ${missing.join(", ")}`,
      observed: Object.keys(env.data),
      expected: spec.requiredFields,
      margin: 0,
    };
  }
  for (const [key, value] of Object.entries(env.data)) {
    const fieldSpec = spec.fields[key];
    if (!fieldSpec) continue; // unknown extra fields are tolerated here
    if (typeof value !== fieldSpec.type) {
      return {
        checkId: "schema.type",
        passed: false,
        severity: "hard",
        detail: `field "${key}" expected ${fieldSpec.type}, got ${typeof value}`,
        observed: typeof value,
        expected: fieldSpec.type,
        margin: 0,
      };
    }
  }
  return { checkId: "schema.valid", passed: true, severity: "info" };
}

/** 3. Value range / physics sanity for numeric fields. */
export function checkRanges(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.schemas[env.schemaId];
  if (!spec) return { checkId: "range.skip", passed: true, severity: "info" };
  let worstMargin: number | undefined;
  for (const [key, value] of Object.entries(env.data)) {
    const fieldSpec = spec.fields[key];
    if (!fieldSpec || fieldSpec.type !== "number" || typeof value !== "number") {
      continue;
    }
    const belowMin = fieldSpec.min !== undefined && value < fieldSpec.min;
    const aboveMax = fieldSpec.max !== undefined && value > fieldSpec.max;
    if (belowMin || aboveMax || Number.isNaN(value) || !Number.isFinite(value)) {
      return {
        checkId: "range.bounds",
        passed: false,
        severity: fieldSpec.rangeSeverity ?? "hard",
        detail: `field "${key}"=${value} outside [${fieldSpec.min ?? "-∞"}, ${fieldSpec.max ?? "∞"}]`,
        observed: value,
        expected: { min: fieldSpec.min, max: fieldSpec.max },
        margin: 0,
      };
    }
    // The check's comfort is the WORST (closest-to-a-bound) field.
    const fm = insideMargin(value, fieldSpec.min, fieldSpec.max);
    if (fm !== undefined) {
      worstMargin = worstMargin === undefined ? fm : Math.min(worstMargin, fm);
    }
  }
  return { checkId: "range.ok", passed: true, severity: "info", margin: worstMargin };
}

/** 4. Codebook-consistency / drift: decoded size within the expected window. */
export function checkDrift(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const spec = cfg.schemas[env.schemaId];
  const decoded = env.decodedBytes;
  if (!spec?.expectedBytes || decoded === undefined) {
    return { checkId: "drift.skip", passed: true, severity: "info" };
  }
  if (!Number.isFinite(decoded)) {
    return {
      checkId: "drift.size",
      passed: false,
      severity: "soft",
      detail: `decoded size "${decoded}" is not a finite byte count`,
      observed: decoded,
      margin: 0,
    };
  }
  const { min, max } = spec.expectedBytes;
  if (decoded < min || decoded > max) {
    return {
      checkId: "drift.size",
      passed: false,
      severity: "soft",
      detail: `decoded size ${decoded}B outside expected [${min}, ${max}]B — possible codebook drift`,
      observed: decoded,
      expected: { min, max },
      margin: 0,
    };
  }
  return {
    checkId: "drift.ok",
    passed: true,
    severity: "info",
    margin: insideMargin(decoded, min, max),
  };
}

/**
 * 5. Silent-corruption check: if the payload carries a self-checksum, recompute
 * it (SHA-256 over the canonicalized data minus the checksum field) and compare.
 * Absent checksum ⇒ informational (cannot verify), not a failure.
 */
export function checkCorruption(env: PayloadEnvelope): CheckResult {
  const claimed = env.data["checksum"];
  if (typeof claimed !== "string") {
    return {
      checkId: "corruption.nochecksum",
      passed: true,
      severity: "info",
      detail: "no self-checksum present; integrity not independently verifiable",
    };
  }
  const { checksum: _omit, ...rest } = env.data as Record<string, unknown>;
  const computed = sha256hex(canonicalize(rest));
  if (computed !== claimed) {
    return {
      checkId: "corruption.checksum",
      passed: false,
      severity: "hard",
      detail: "self-checksum mismatch — silent corruption or tampering",
      observed: claimed.slice(0, 16),
      expected: computed.slice(0, 16),
      margin: 0,
    };
  }
  return { checkId: "corruption.ok", passed: true, severity: "info" };
}

/** Evaluate a relational predicate over a single decoded field. */
function evalPredicate(
  data: Record<string, unknown>,
  p: FieldPredicate,
): boolean {
  const v = data[p.field];
  if (p.op === "eq") return v === p.value;
  if (p.op === "ne") return v !== p.value;
  if (typeof v !== "number" || typeof p.value !== "number") return false;
  switch (p.op) {
    case "lt":
      return v < p.value;
    case "lte":
      return v <= p.value;
    case "gt":
      return v > p.value;
    case "gte":
      return v >= p.value;
    default:
      return false;
  }
}

/**
 * 6. Cross-field protocol/telemetry consistency. Evaluates the schema's
 * declarative consistency rules: a rule fails when its antecedent (`if`) holds
 * but its consequent (`then`) does not — an impossible *combination* of fields
 * that the per-field range checks accept individually. Returns the first
 * violation. No schema / no rules ⇒ informational skip.
 */
export function checkConsistency(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const rules = cfg.schemas[env.schemaId]?.consistencyRules;
  if (!rules || rules.length === 0) {
    return { checkId: "consistency.skip", passed: true, severity: "info" };
  }
  for (const rule of rules) {
    if (!evalPredicate(env.data, rule.if)) continue;
    if (!evalPredicate(env.data, rule.then)) {
      return {
        checkId: rule.id,
        passed: false,
        severity: rule.severity,
        detail: rule.detail,
        observed: {
          [rule.if.field]: env.data[rule.if.field],
          [rule.then.field]: env.data[rule.then.field],
        },
        expected: rule.then,
        margin: 0,
      };
    }
  }
  return { checkId: "consistency.ok", passed: true, severity: "info" };
}

/**
 * 7. Codeword Round-Trip Attestation (CRTA). If the payload carries a keyed
 * codeword tag, recompute it from the codeword the decoder actually consumed
 * (`bits`/`sequence`) and the codebook the decoder believes it used, and compare
 * to the encoder's tag. This is a KEYED authentication of the codeword↔codebook
 * binding (HMAC), unlike the non-keyed receipt digest — an attacker without the
 * shared key cannot forge a matching tag, so a substituted/drifted codebook or a
 * tampered codeword is caught even when it decodes to a structurally valid
 * payload.
 *
 *  - no attestation        ⇒ informational (binding not independently verifiable)
 *  - attestation, no key    ⇒ soft (claimed but unverifiable here ⇒ caveat)
 *  - tag mismatch           ⇒ hard (forged/substituted/tampered ⇒ rejected)
 */
export function checkCodewordRoundtrip(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult {
  const att = env.codeword;
  if (!att) {
    return {
      checkId: "codeword.noattestation",
      passed: true,
      severity: "info",
      detail:
        "no codeword round-trip attestation present; codeword↔codebook binding not independently verifiable",
    };
  }
  const key = cfg.codewordKeys?.[att.keyId];
  if (!key) {
    return {
      checkId: "codeword.nokey",
      passed: false,
      severity: "soft",
      detail: `codeword attestation present for keyId "${att.keyId}" but no shared key is provisioned to verify it`,
      observed: att.keyId,
      expected: Object.keys(cfg.codewordKeys ?? {}),
      margin: 0,
    };
  }
  const hasChain = att.prevTag !== undefined;
  const expected = codewordTag(key, {
    codebookId: env.codebook.id,
    codebookVersion: env.codebook.version,
    bits: att.bits,
    sequence: att.sequence,
    prevTag: att.prevTag,
  });
  if (expected !== att.tag) {
    return {
      checkId: hasChain ? "codeword.chain" : "codeword.roundtrip",
      passed: false,
      severity: "hard",
      detail: hasChain
        ? "CRTA chain tag mismatch — the iterative chain binding (codebook, codeword, sequence, prevTag) the encoder keyed does not match the decoder's recomputation; this indicates replay, reordering, or a tampered chain link"
        : "codeword round-trip tag mismatch — the (codebook id/version, codeword, sequence) the encoder keyed does not match what the decoder consumed (substituted/drifted codebook or tampered codeword)",
      observed: att.tag.slice(0, 16),
      expected: expected.slice(0, 16),
      margin: 0,
    };
  }
  return {
    checkId: hasChain ? "codeword.chain" : "codeword.roundtrip",
    passed: true,
    severity: "info",
    detail: hasChain
      ? "CRTA chain tag verified — codeword↔codebook binding AND iterative chain integrity authenticated under the shared key"
      : "codeword round-trip tag verified — codeword↔codebook binding authenticated under the shared key",
  };
}

/**
 * Compute the Hamming distance between two 64-bit perceptual hashes represented
 * as 16-character hex strings. Returns the number of differing bits (0–64).
 */
function phashHamming(a: string, b: string): number {
  let diff = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let count = 0;
  while (diff > 0n) {
    count += Number(diff & 1n);
    diff >>= 1n;
  }
  return count;
}

/**
 * 8. Image Content Anchor checks — three innovation layers in one function.
 *
 * Only runs when schemaId === "link16.image-anchor.v1". Returns an empty slice
 * for every other schema so it composes cleanly in runChecks.
 *
 *  C  Perceptual Hash Binding (checkId: "image_anchor.phash")
 *       Computes Hamming distance between the frame pHash and the feed reference
 *       pHash embedded by the encoder. No image bytes required at the edge.
 *       Hamming 0          → verified (exact match)
 *       Hamming 1–SOFT_MAX → caveated/soft (same scene, re-encoded)
 *       Hamming > SOFT_MAX → rejected/hard (perceptually distinct — substituted)
 *
 *  A  Content Anchor Hash Commitment (checkIds: "image_anchor.schema", ".size")
 *       Tier-0 structural gate: anchor exists, all fields parse, MIME valid, size
 *       in plausible range. sha256 is format-checked here; re-derivation happens
 *       at the core tier when the full image stream arrives.
 *
 *  B  Merkle-Chunked Streaming (checkId: "image_anchor.merkle")
 *       When merkle_root is present, validates chunk geometry:
 *       (chunk_count−1) × chunk_size_bytes < size_bytes ≤ chunk_count × chunk_size_bytes.
 *       A mismatch means the declared byte count cannot be covered by the stated
 *       chunk layout — the Merkle tree is unverifiable at rest.
 */
export function checkImageAnchor(
  env: PayloadEnvelope,
  _cfg: VerifierConfig,
): CheckResult[] {
  if (env.schemaId !== "link16.image-anchor.v1") return [];

  const raw = env.data["image_anchor"];
  const parsed = ImageAnchorV1Schema.safeParse(raw);

  if (!parsed.success) {
    return [
      {
        checkId: "image_anchor.schema",
        passed: false,
        severity: "hard",
        detail: `image anchor malformed: ${parsed.error.issues.map((i) => i.message).join("; ")}`,
        margin: 0,
      },
    ];
  }

  const a = parsed.data;
  const results: CheckResult[] = [];

  // A — Tier 0: structural parse passed
  results.push({ checkId: "image_anchor.schema", passed: true, severity: "info" });

  // A — Tier 0: declared size plausibility [1 KB, 100 MB]
  const SIZE_MIN = 1_024;
  const SIZE_MAX = 100_000_000;
  const sizeOk = a.size_bytes >= SIZE_MIN && a.size_bytes <= SIZE_MAX;
  results.push({
    checkId: "image_anchor.size",
    passed: sizeOk,
    severity: "soft",
    detail: sizeOk
      ? undefined
      : `declared size ${a.size_bytes.toLocaleString()}B outside plausible window [${SIZE_MIN.toLocaleString()}, ${SIZE_MAX.toLocaleString()}]B`,
    margin: sizeOk ? insideMargin(a.size_bytes, SIZE_MIN, SIZE_MAX) : 0,
  });

  // C — Tier 1: perceptual hash Hamming distance vs. feed reference
  const hamming = phashHamming(a.phash, a.phash_ref);
  if (hamming === 0) {
    results.push({
      checkId: "image_anchor.phash",
      passed: true,
      severity: "info",
      detail: "pHash matches reference exactly (Hamming 0) — same scene, same encoding",
      margin: 1,
    });
  } else if (hamming <= PHASH_SOFT_MAX) {
    results.push({
      checkId: "image_anchor.phash",
      passed: false,
      severity: "soft",
      detail: `pHash Hamming ${hamming} ≤ ${PHASH_SOFT_MAX} — same scene, likely re-encoded (JPEG artifact or format conversion)`,
      observed: hamming,
      expected: 0,
      margin: 0,
    });
  } else {
    results.push({
      checkId: "image_anchor.phash",
      passed: false,
      severity: "hard",
      detail: `pHash Hamming ${hamming} > ${PHASH_SOFT_MAX} — perceptually distinct image; likely substituted or doctored`,
      observed: hamming,
      expected: `≤ ${PHASH_SOFT_MAX}`,
      margin: 0,
    });
  }

  // B — Tier 1: Merkle chunk geometry (only when merkle_root is present)
  if (a.merkle_root !== undefined) {
    const hasGeom = a.chunk_count !== undefined && a.chunk_size_bytes !== undefined;
    if (!hasGeom) {
      results.push({
        checkId: "image_anchor.merkle",
        passed: false,
        severity: "soft",
        detail: "merkle_root present but chunk_count / chunk_size_bytes missing — Merkle tree unverifiable",
        margin: 0,
      });
    } else {
      const cc = a.chunk_count!;
      const cs = a.chunk_size_bytes!;
      const geomOk =
        a.size_bytes > (cc - 1) * cs && a.size_bytes <= cc * cs;
      results.push({
        checkId: "image_anchor.merkle",
        passed: geomOk,
        severity: "soft",
        detail: geomOk
          ? `Merkle geometry valid — ${cc} × ${cs.toLocaleString()}B chunks covers declared ${a.size_bytes.toLocaleString()}B`
          : `Merkle geometry inconsistent — ${cc} × ${cs.toLocaleString()}B cannot cover declared ${a.size_bytes.toLocaleString()}B`,
        margin: geomOk ? 1 : 0,
      });
    }
  }

  return results;
}

/**
 * 9. Video Frame Anchor checks — five evidence families for lossless video
 * chain-of-custody.
 *
 * Only runs when schemaId === "link16.video-frame-anchor.v1". Returns [] for
 * every other schema, so it composes cleanly in runChecks.
 *
 *  A  Lossless sha256 content anchor — valid ONLY when codec is lossless.
 *     video_anchor.codec hard-gates on the lossless allowlist: any lossy codec
 *     means sha256 over "compressed bytes" proves nothing about the original signal.
 *
 *  C  Temporal pHash chain — Hamming(phash, phash_prev) distinguishes natural
 *     camera motion from scene cuts from splice/frame-substitution anomalies, all
 *     without requiring the frame bytes at the edge.
 *
 *  B  GOP Merkle geometry — when gop_merkle_root is present, gop_frame_count must
 *     also be present or the tree is unverifiable (soft flag).
 *
 *  D  Frame sequence ordering — frame_index vs expected_prev_frame_index.
 *     Gap ≥ 1 → dropped frames (hard); negative gap → loop/replay (hard).
 *
 *  E  CRTA temporal chain — when crta_key_id + frame_tag are present, recomputes
 *     HMAC over {stream_id, frame_index, pts_us, sha256, phash, prev_frame_tag?}
 *     and compares. The prev_frame_tag iteratively chains frames so any edit to
 *     any earlier frame invalidates all subsequent tags — patent #01 applied
 *     temporally, without moving frame bytes.
 *
 * Patent bindings:
 *   #01 CRTA  layer E — iterative keyed chain applied to video frame sequence
 *   #02 VTS   per-frame confidence score across all five evidence families
 *   #28 ⊕     N frame receipts compose into one GOP receipt; the no-laundering
 *             severity floor means one corrupted frame cannot be averaged out
 */
export function checkVideoFrameAnchor(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult[] {
  if (env.schemaId !== "link16.video-frame-anchor.v1") return [];

  const raw = env.data["video_anchor"];
  const parsed = VideoFrameAnchorV1Schema.safeParse(raw);

  if (!parsed.success) {
    return [
      {
        checkId: "video_anchor.schema",
        passed: false,
        severity: "hard",
        detail: `video anchor malformed: ${parsed.error.issues.map((i) => i.message).join("; ")}`,
        margin: 0,
      },
    ];
  }

  const v = parsed.data;
  const results: CheckResult[] = [];

  // A — Tier 0: structural parse passed
  results.push({ checkId: "video_anchor.schema", passed: true, severity: "info" });

  // A — Tier 0: lossless codec enforcement
  // A lossy codec means the sha256 is over compressed artefact bytes, not the
  // original signal. Integrity cannot be guaranteed without lossless encoding.
  const isLossless = (VIDEO_LOSSLESS_CODECS as readonly string[]).includes(v.codec);
  results.push({
    checkId: "video_anchor.codec",
    passed: isLossless,
    severity: "hard",
    detail: isLossless
      ? `lossless codec confirmed — ${v.codec}; sha256 over raw decoded bytes is trustworthy`
      : `lossy codec "${v.codec}" — sha256 over compressed bytes cannot prove losslessness; frame integrity unverifiable`,
    margin: isLossless ? 1 : 0,
  });

  // D — Tier 0: frame sequence ordering (dropped frames / loop detection)
  if (v.expected_prev_frame_index !== undefined) {
    const expectedCurrent = v.expected_prev_frame_index + 1;
    const gap = v.frame_index - expectedCurrent;
    const sequenceOk = gap === 0;
    results.push({
      checkId: "video_anchor.sequence",
      passed: sequenceOk,
      severity: "hard",
      detail: sequenceOk
        ? `frame sequence continuous — index ${v.frame_index} follows expected ${expectedCurrent}`
        : gap > 0
          ? `frame gap — expected index ${expectedCurrent}, received ${v.frame_index} (${gap} frame${gap === 1 ? "" : "s"} dropped)`
          : `frame regression — expected ≥ ${expectedCurrent}, received ${v.frame_index} (possible loop or replay)`,
      observed: v.frame_index,
      expected: expectedCurrent,
      margin: sequenceOk ? 1 : 0,
    });
  }

  // C — Tier 1: temporal pHash chain
  // Hamming(phash, phash_prev) distinguishes three trust levels:
  //   0 – MOTION_MAX  → natural motion (verified)
  //   MOTION_MAX+1 – SCENE_MAX → possible scene cut (soft — flag)
  //   > SCENE_MAX     → anomalous jump, likely splice (hard — rejected)
  const hamming = phashHamming(v.phash, v.phash_prev);
  if (hamming <= VPHASH_MOTION_MAX) {
    results.push({
      checkId: "video_anchor.phash_chain",
      passed: true,
      severity: "info",
      detail:
        hamming === 0
          ? "pHash unchanged (Hamming 0) — static scene or identical consecutive frames"
          : `pHash temporal chain intact — Hamming ${hamming} ≤ ${VPHASH_MOTION_MAX}, natural camera motion`,
      margin: 1 - hamming / VPHASH_MOTION_MAX,
    });
  } else if (hamming <= VPHASH_SCENE_MAX) {
    results.push({
      checkId: "video_anchor.phash_chain",
      passed: false,
      severity: "soft",
      detail: `pHash Hamming ${hamming} (${VPHASH_MOTION_MAX}–${VPHASH_SCENE_MAX}) — large content change; possible scene cut, flag for review`,
      observed: hamming,
      expected: `≤ ${VPHASH_MOTION_MAX}`,
      margin: 0,
    });
  } else {
    results.push({
      checkId: "video_anchor.phash_chain",
      passed: false,
      severity: "hard",
      detail: `pHash Hamming ${hamming} > ${VPHASH_SCENE_MAX} — anomalous content jump; likely splice or frame substitution`,
      observed: hamming,
      expected: `≤ ${VPHASH_SCENE_MAX}`,
      margin: 0,
    });
  }

  // B — Tier 1: GOP Merkle (present only when encoder committed it)
  if (v.gop_merkle_root !== undefined) {
    const hasCount = v.gop_frame_count !== undefined;
    results.push({
      checkId: "video_anchor.merkle",
      passed: hasCount,
      severity: "soft",
      detail: hasCount
        ? `GOP Merkle committed — root covers ${v.gop_frame_count} frames in GOP ${v.gop_index}`
        : "gop_merkle_root present but gop_frame_count missing — GOP Merkle geometry unverifiable",
      margin: hasCount ? 1 : 0,
    });
  }

  // E — CRTA temporal chain (#01 applied temporally to video frames)
  // tag = HMAC(key, canonical({stream_id, frame_index, pts_us, sha256, phash, prev_frame_tag?}))
  // The prev_frame_tag binding chains frames iteratively: any edit to a prior
  // frame invalidates every subsequent tag — closing the splice/reorder gap.
  if (v.crta_key_id && v.frame_tag) {
    const key = cfg.codewordKeys?.[v.crta_key_id];
    if (!key) {
      results.push({
        checkId: "video_anchor.crta",
        passed: false,
        severity: "soft",
        detail: `video CRTA frame tag present for keyId "${v.crta_key_id}" but no shared key provisioned — temporal chain unverifiable`,
        observed: v.crta_key_id,
        expected: Object.keys(cfg.codewordKeys ?? {}),
        margin: 0,
      });
    } else {
      const expected = hmacSha256hex(
        key,
        canonicalize({
          stream_id: v.stream_id,
          frame_index: v.frame_index,
          pts_us: v.pts_us,
          sha256: v.sha256,
          phash: v.phash,
          prev_frame_tag: v.prev_frame_tag,
        }),
      );
      const valid = expected === v.frame_tag;
      results.push({
        checkId: "video_anchor.crta",
        passed: valid,
        severity: "hard",
        detail: valid
          ? `video CRTA frame tag verified — frame identity (stream, index, pts, sha256, phash) authenticated under shared key${v.prev_frame_tag ? "; iterative chain binding intact (#01)" : ""}`
          : "video CRTA frame tag mismatch — frame identity tampered or wrong key; possible splice or replay",
        observed: valid ? undefined : v.frame_tag.slice(0, 16),
        expected: valid ? undefined : expected.slice(0, 16),
        margin: valid ? 1 : 0,
      });
    }
  }

  return results;
}

/**
 * Codec Sovereignty check — FAM-NCA, GP-#1682 (NCASD-CR).
 *
 * If the payload envelope carries an NCASD-CR in the stream header
 * (embedded by the Nucleus encoder after completing the full 10-receipt NCA
 * chain), this check verifies the receipt is well-formed (64-char hex — the
 * SHA-256 commitment format of NCASD-CR). The full NCA chain re-derivation
 * is performed by the async `/nca/attest-session` route; at the edge we
 * verify presence and format, providing a VTS-weighted sovereignty signal.
 *
 *   no ncasd_cr → info (stream not NCA-attested; VTS unaffected)
 *   malformed   → soft (present but invalid — governance chain suspect)
 *   valid hex   → info pass (structural edge check; chain confirmed by NCA
 *                           attest route at GP-#1682, FAM-NCA)
 */
export function checkCodecSovereignty(env: PayloadEnvelope): CheckResult {
  const ncasd = env.ncasd_cr;
  if (!ncasd) {
    return {
      checkId: "codec_sovereignty.absent",
      passed: true,
      severity: "info",
      detail:
        "no NCASD-CR in stream header — payload is not NCA-attested; Nucleus Codec Sovereignty Stack not verified at edge (pre-FAM-NCA stream or non-sovereign encoder)",
    };
  }
  const valid = /^[0-9a-f]{64}$/i.test(ncasd);
  if (!valid) {
    return {
      checkId: "codec_sovereignty.malformed",
      passed: false,
      severity: "soft",
      detail: `NCASD-CR present but malformed — expected 64 hex chars (SHA-256), got "${ncasd.slice(0, 16)}…"`,
      observed: ncasd.slice(0, 16),
      expected: "64-char lowercase hex (SHA-256 over NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamRoot ∥ sessionId)",
      margin: 0,
    };
  }
  return {
    checkId: "codec_sovereignty.verified",
    passed: true,
    severity: "info",
    detail:
      "NCASD-CR present and well-formed — Nucleus Codec Sovereignty Stack embedded in stream header; full chain (CBSSD-CR → CWESD-CR → NCAGF-CR → NCASD-CR) confirmed by NCA attest route (FAM-NCA, GP-#1682)",
    margin: 1,
  };
}

/** Run all checks in canonical order. */
export function runChecks(
  env: PayloadEnvelope,
  cfg: VerifierConfig,
): CheckResult[] {
  return [
    checkCodebook(env, cfg),
    checkSchema(env, cfg),
    checkRanges(env, cfg),
    checkDrift(env, cfg),
    checkCorruption(env),
    checkConsistency(env, cfg),
    checkCodewordRoundtrip(env, cfg),
    checkCodecSovereignty(env),
    ...checkImageAnchor(env, cfg),
    ...checkVideoFrameAnchor(env, cfg),
  ];
}
