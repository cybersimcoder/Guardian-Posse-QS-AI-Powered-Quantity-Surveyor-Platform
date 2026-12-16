// ─── Cryptographic runtime attestation (SC-3.13.11 evidence, NOT a FIPS claim) ─
//
// This module reports — honestly, at runtime — what cryptographic posture the
// process is actually running under. It is the single seam the enclave uses to
// answer "is FIPS mode on?" and "should we refuse to boot without it?".
//
// HONESTY BOUNDARY (read before quoting any field):
//   * `fipsModeActive` reflects `crypto.getFips() === 1` — i.e. the linked
//     OpenSSL provider is *operating in FIPS mode*. That is a runtime fact we
//     can observe.
//   * It does NOT, by itself, mean the crypto is performed by a CMVP-validated
//     module. Validation depends on the HOST's OpenSSL build being a FIPS 140
//     validated module (a CMVP certificate number), which software cannot
//     self-assert. Therefore `cmvpValidated` is hard-coded `false` here and must
//     stay that way until an operator attests a validated provider out of band.
//   * Stock Replit / upstream Node is NOT a FIPS build, so in this environment
//     `fipsModeActive` will be `false`. That is the correct, honest answer — not
//     a bug to paper over.

import crypto from "node:crypto";
import {
  assertPqcFipsPolicy,
  pqcProviderAttestation,
  type PqcProviderAttestation,
} from "./pqcCrypto.js";

const TRUTHY = new Set(["1", "true", "yes", "on"]);

/** The keyed algorithm in use across the enclave (audit origin + CRTA). */
export const KEYED_ALGORITHM = "HMAC-SHA256" as const;

/** True when the operator has demanded the enclave run under FIPS mode. */
export function isFipsRequired(): boolean {
  const v = (process.env.ENCLAVE_REQUIRE_FIPS ?? "").trim().toLowerCase();
  return TRUTHY.has(v);
}

/**
 * Observe whether the linked OpenSSL provider is operating in FIPS mode.
 * Some non-FIPS Node builds throw on `getFips()`; treat any failure as "off".
 */
export function fipsModeActive(): boolean {
  try {
    return typeof crypto.getFips === "function" && crypto.getFips() === 1;
  } catch {
    return false;
  }
}

export interface CryptoAttestation {
  /** Operator demanded FIPS mode (ENCLAVE_REQUIRE_FIPS). */
  fipsModeRequested: boolean;
  /** OpenSSL provider is operating in FIPS mode right now (crypto.getFips()). */
  fipsModeActive: boolean;
  /**
   * Whether the module performing crypto is a CMVP-validated FIPS 140 module.
   * Always false: software cannot self-assert validation; this is an operator /
   * host-OpenSSL determination tied to a CMVP certificate.
   */
  cmvpValidated: false;
  /** The cryptographic module providing primitives. */
  module: string;
  /** OpenSSL version string the runtime is linked against. */
  opensslVersion: string;
  /** Keyed-integrity / CRTA algorithm. */
  keyedAlgorithm: typeof KEYED_ALGORITHM;
  /** Post-quantum provider posture (ML-KEM-768 / ML-DSA-65 seam). */
  pqc: PqcProviderAttestation;
  /** Plain-language statement of exactly what the above does and does not mean. */
  note: string;
}

export function cryptoAttestation(): CryptoAttestation {
  const active = fipsModeActive();
  return {
    fipsModeRequested: isFipsRequired(),
    fipsModeActive: active,
    cmvpValidated: false,
    module: "node:crypto (OpenSSL)",
    opensslVersion: process.versions.openssl ?? "unknown",
    keyedAlgorithm: KEYED_ALGORITHM,
    pqc: pqcProviderAttestation(),
    note: active
      ? "OpenSSL is in FIPS mode, but this is NOT a claim of CMVP validation — " +
        "that depends on the host OpenSSL being a FIPS 140-validated module."
      : "FIPS mode is OFF: crypto uses standard OpenSSL via node:crypto. " +
        "HMAC-SHA256 is algorithmically sound but NOT FIPS 140-validated.",
  };
}

export class FipsPolicyError extends Error {
  readonly code = "FIPS_REQUIRED_NOT_ACTIVE";
  constructor() {
    super(
      "ENCLAVE_REQUIRE_FIPS is set but the runtime is not in FIPS mode " +
        "(crypto.getFips() !== 1). Refusing to start. Provide a FIPS-capable " +
        "OpenSSL/Node build, or unset ENCLAVE_REQUIRE_FIPS.",
    );
    this.name = "FipsPolicyError";
  }
}

/**
 * Fail-closed crypto policy gate. When the operator requires FIPS but the
 * runtime is not actually in FIPS mode, throw rather than silently running
 * under non-validated crypto while claiming a FIPS posture.
 */
export function assertCryptoPolicy(): void {
  if (isFipsRequired() && !fipsModeActive()) {
    throw new FipsPolicyError();
  }
  assertPqcFipsPolicy();
}
