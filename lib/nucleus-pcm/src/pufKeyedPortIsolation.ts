/**
 * PUF-Keyed Port Isolation (PKPI) — Invention #48, PCM-XXVI
 *
 * Composes two EXISTING, independently implemented PCM primitives that
 * currently never talk to each other:
 *   - PCM-III DualPortIsolation (innovations.ts) classifies each codebook
 *     access as belonging to Port A (decode/read) or Port B (encode/write)
 *     and flags a mismatch against the caller's declared mode as a
 *     violation — but a violation is only a COUNTER increment. Nothing
 *     cryptographically prevents an access that has already been flagged
 *     from continuing to produce output the rest of the system accepts.
 *   - PCM-IV PUFKeyManager derives exactly ONE CRTA-wide key from chip
 *     fabrication variance (`deriveKey()` / `getCRTAKeyHex()`). Every tag
 *     produced anywhere in the system — Port A or Port B — is signed under
 *     that same single key.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: A SINGLE SHARED KEY MAKES PORTS CRYPTOGRAPHICALLY INDISTINGUISHABLE
 *
 * Because PUFKeyManager issues one key for the whole device, a tag computed
 * over a Port B (write-port) access and a tag computed over a Port A
 * (read-port) access are verified identically — the key carries no
 * per-port information. An attacker who obtains a validly-signed Port B tag
 * (e.g. by observing a legitimate encode operation) can replay it as
 * evidence of a Port A access; DualPortIsolation's own `checkAccess` would
 * flag the port mismatch by INDEX, but nothing stops a caller from
 * bypassing `checkAccess` and presenting the raw tag directly to a verifier
 * that only checks HMAC validity under the one shared key — the tag itself
 * carries no port commitment.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * PKPI FIX (HMAC-based key separation, non-invasive composition):
 *
 * Derive two independent per-port sub-keys from the ONE root PUF key via
 * HMAC-based key separation (a domain-separated derivation, not a new PUF
 * enrollment):
 *
 *   keyA = HMAC(pufKeyHex, "PORT-A")   -- read/decode port
 *   keyB = HMAC(pufKeyHex, "PORT-B")   -- write/encode port
 *
 * Every access is tagged under the sub-key for its EXPECTED port (the same
 * `mode` DualPortIsolation.checkAccess already receives), not the root key.
 * A verifier who wants to confirm "this access was Port A" recomputes the
 * tag under keyA; a tag produced under keyB (a genuine access, just to the
 * wrong port) fails that check even though the pufKeyHex root key itself
 * never left the device and even though content/sequence are identical to
 * a legitimate Port A tag.
 *
 * This is a pure post-processing layer over the two unmodified primitives:
 * PKPI does not modify DualPortIsolation's counting logic or
 * PUFKeyManager's enrollment/derivation — it only selects which of two
 * HMAC-derived sub-keys a given access's tag is computed under, exactly the
 * non-invasive-composition pattern used by WRCG (#44).
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/PufKeyedPortIsolation_Properties.thy):
 *
 *   PKPI.1 (Key separation): keyA(pufKey) != keyB(pufKey) for any pufKey,
 *     assuming HMAC-SHA256 output collision-avoidance on the two distinct
 *     domain-separation labels "PORT-A" / "PORT-B" (same reduction basis as
 *     CRTA #01's own collision-resistance assumption).
 *
 *   PKPI.2 (Cross-port replay rejection): a tag computed under keyB and
 *     verified against keyA (or vice versa) fails, for any content and
 *     sequence — a genuine Port B tag cannot be replayed as Port A evidence.
 *
 *   PKPI.3 (Non-invasive composition / no new false rejection): whenever
 *     DualPortIsolation.checkAccess would already report `violation: false`
 *     (portAssigned === portExpected), PKPI's check is exactly the standard
 *     single-key CRTA verification under that port's own sub-key — it adds
 *     no additional rejection condition on already-legitimate accesses.
 *
 * SCOPE (honest): this composes two existing PCM primitives; it does not
 * claim new hardware access, on-target execution, or RTOS certification.
 * "PUF key" here means whatever `PUFKeyManager.getCRTAKeyHex()` returns from
 * the caller's enrolled or surrogate PCM card. This module is browser-safe
 * (uses @workspace/verigate-contract's hmac, not node:crypto).
 */

import { hmacSha256hex, canonicalize } from "@workspace/verigate-contract";

export type PkpiPort = "A" | "B";

const PORT_A_LABEL = "PORT-A";
const PORT_B_LABEL = "PORT-B";

/** PKPI.1 — derive the domain-separated sub-key for one port from the root PUF key. */
export function derivePortKey(pufKeyHex: string, port: PkpiPort): string {
  const label = port === "A" ? PORT_A_LABEL : PORT_B_LABEL;
  return hmacSha256hex(pufKeyHex, canonicalize({ label }));
}

/** Fields bound by a port-tagged access, mirroring DualPortIsolation's own access shape. */
export interface PkpiTagInput {
  patternIndex: number;
  mode: "encode" | "decode";
  sequence: number;
}

function portForMode(mode: "encode" | "decode"): PkpiPort {
  return mode === "decode" ? "A" : "B";
}

/**
 * Tag an access under its EXPECTED port's sub-key (derived from the root
 * PUF key, never the root key itself).
 */
export function pkpiTag(pufKeyHex: string, input: PkpiTagInput): { tag: string; port: PkpiPort } {
  const port = portForMode(input.mode);
  const portKey = derivePortKey(pufKeyHex, port);
  const tag = hmacSha256hex(
    portKey,
    canonicalize({ patternIndex: input.patternIndex, mode: input.mode, sequence: input.sequence }),
  );
  return { tag, port };
}

/**
 * PKPI.2 — verify a tag against a CLAIMED port. Returns false if the tag was
 * computed under the other port's sub-key (a genuine access to the wrong
 * port, or a cross-port replay), regardless of content/sequence match.
 */
export function pkpiVerify(
  pufKeyHex: string,
  input: PkpiTagInput,
  claimedPort: PkpiPort,
  tag: string,
): boolean {
  const portKey = derivePortKey(pufKeyHex, claimedPort);
  const expected = hmacSha256hex(
    portKey,
    canonicalize({ patternIndex: input.patternIndex, mode: input.mode, sequence: input.sequence }),
  );
  return expected === tag;
}
