/**
 * PUF Entropy-Gated Key Admission (PEGKA) — Invention #53, PCM-XXX
 *
 * Composes two EXISTING, independently implemented PCM primitives that
 * currently never talk to each other:
 *   - PCM-IV PUFKeyManager (innovations.ts) derives a `PUFDerivedKey` from
 *     fuzzy-extractor enrollment data, which carries a `minEntropy` field —
 *     the fuzzy extractor's own bits-of-min-entropy estimate for the key
 *     material it just produced (`PUFDerivedKey.minEntropy`, types.ts).
 *   - Every downstream tag-computation site in this portfolio that consumes
 *     a hex key string (NormBinder.computeTag PCM-VI, ADNB.computeAdnbTag
 *     #51, and any future HMAC-keyed CRTA site) takes `keyHex: string` and
 *     nothing else — it has no parameter, and no code path, through which a
 *     caller could pass or check `minEntropy`.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: A SECURITY-RELEVANT FIELD IS COMPUTED AND THEN NEVER READ
 *
 * `PUFDerivedKey.minEntropy` is populated by every enrollment path
 * (`pcm-card.ts` sets it to a fixed estimate in the surrogate; a real fuzzy
 * extractor would vary it with helper-data quality) but a repo-wide search
 * turns up exactly ONE writer of this field and ZERO readers. Nothing gates
 * `getCRTAKeyHex()` — the only consumer-facing accessor — on whether the key
 * it just handed out actually cleared any minimum-entropy bar. A degraded
 * enrollment (noisy silicon, corrupted helper data, a surrogate card wired
 * with an artificially low estimate for testing) could hand out a key with
 * `minEntropy` far below any usable threshold, and it would key NormBinder's
 * or ADNB's HMAC exactly the same as a healthy key — every downstream
 * integrity guarantee assumes "this key is high-entropy" but nothing in the
 * chain from enrollment to tag ever checks that assumption.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * PEGKA FIX (non-invasive gate + non-invasive material extension):
 *
 * 1. `admitKey(derivedKey, floor)` compares `derivedKey.minEntropy` against
 *    a caller-supplied floor (bits) and returns an `admitted: boolean`
 *    verdict plus the values compared — a pure decision, no key material is
 *    read or copied into the result (PEGKA.1).
 * 2. Raising the floor can only turn an admitted key into a rejected one,
 *    never the reverse: admission is anti-tone in the floor (PEGKA.2),
 *    mirroring the threshold-monotonicity shape already proved for PCM-X
 *    (`TemporalNormGate`, `pcm_x_threshold_antitone`).
 * 3. `buildPegkaMaterial(material, admission)` OPTIONALLY extends an
 *    existing CRTA material JSON string (e.g. from `NormBinder.
 *    buildCRTAMaterial` or `buildAdnbMaterial`) with the admission's
 *    `deviceId`, `minEntropy`, `floor`, and `admitted` fields — so a
 *    verifier can later confirm, from the signed material alone, that a
 *    stated entropy floor was checked for the key that produced a given
 *    tag, WITHOUT the material ever containing the key itself. Called with
 *    no `admission` argument, the material is returned byte-identical
 *    (PEGKA.3) — the same non-invasive-extension pattern as ADNB (#51).
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/PufEntropyGatedKeyAdmission_Properties.thy):
 *
 *   PEGKA.1 (Admission soundness): `admitKey(k, floor).admitted` holds iff
 *     `k.minEntropy >= floor` — the gate never disagrees with its own stated
 *     comparison.
 *
 *   PEGKA.2 (Floor anti-tone monotonicity): for floors `f1 <= f2`, if a key
 *     is admitted at `f2` it is also admitted at `f1` — admission can only
 *     shrink, never grow, as the floor is raised.
 *
 *   PEGKA.3 (Non-invasive extension): `buildPegkaMaterial(material)` called
 *     with no second argument returns `material` unchanged — the entropy
 *     commitment is strictly additive and never alters a tag computed for
 *     material that carries no PEGKA admission.
 *
 * SCOPE (honest): this composes two existing PCM primitives; it does not
 * claim NIST SP 800-90B entropy-source validation, a certified min-entropy
 * ESTIMATOR, or any change to how `PUFKeyManager` itself derives keys — it
 * gates and records the estimate that primitive ALREADY computes and
 * otherwise discards. `minEntropy` is exactly whatever `PCMGeometricCard.
 * derivePUFKey()` reports (a fixed value in the surrogate implementation).
 * This module is browser-safe (no node:crypto — it performs no hashing
 * itself; callers pass the resulting material to an existing tag function).
 */

import type { PUFDerivedKey } from "./types.js";

export interface PegkaAdmission {
  deviceId: string;
  minEntropy: number;
  floor: number;
  admitted: boolean;
}

/** Default minimum acceptable bits of entropy for a PUF-derived key. */
export const PEGKA_DEFAULT_FLOOR_BITS = 128;

/**
 * PEGKA.1 — decide whether a derived key clears a minimum-entropy floor.
 * Reads only `minEntropy` and `deviceId`; never touches `keyBytes`.
 */
export function admitKey(
  derivedKey: Pick<PUFDerivedKey, "minEntropy" | "deviceId">,
  floor: number = PEGKA_DEFAULT_FLOOR_BITS,
): PegkaAdmission {
  if (!Number.isFinite(floor) || floor < 0) {
    throw new Error("PEGKA: floor must be a finite number >= 0");
  }
  return {
    deviceId: derivedKey.deviceId,
    minEntropy: derivedKey.minEntropy,
    floor,
    admitted: derivedKey.minEntropy >= floor,
  };
}

/**
 * PEGKA.2 — re-check an already-computed admission against a NEW floor,
 * without re-deriving the key. Exposed separately so a verifier can replay
 * the monotonicity property against a recorded `PegkaAdmission` alone.
 */
export function admittedAtFloor(admission: Pick<PegkaAdmission, "minEntropy">, floor: number): boolean {
  if (!Number.isFinite(floor) || floor < 0) {
    throw new Error("PEGKA: floor must be a finite number >= 0");
  }
  return admission.minEntropy >= floor;
}

/**
 * PEGKA.3 — extend an existing CRTA material JSON string with an OPTIONAL
 * entropy-admission commitment. With `admission` omitted, `material` is
 * returned byte-identical.
 */
export function buildPegkaMaterial(material: string, admission?: PegkaAdmission): string {
  if (!admission) return material;
  const parsed: Record<string, unknown> = JSON.parse(material);
  parsed.pufDeviceId = admission.deviceId;
  parsed.pufMinEntropy = admission.minEntropy;
  parsed.pufFloor = admission.floor;
  parsed.pufAdmitted = admission.admitted;
  return JSON.stringify(parsed);
}
