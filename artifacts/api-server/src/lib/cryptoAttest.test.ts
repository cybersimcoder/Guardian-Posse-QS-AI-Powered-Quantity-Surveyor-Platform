import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  cryptoAttestation,
  isFipsRequired,
  fipsModeActive,
  assertCryptoPolicy,
  FipsPolicyError,
  KEYED_ALGORITHM,
} from "./cryptoAttest.js";

describe("crypto attestation", () => {
  const prev = process.env.ENCLAVE_REQUIRE_FIPS;
  const prevPqc = process.env.ENCLAVE_REQUIRE_FIPS_PQC;
  beforeEach(() => {
    delete process.env.ENCLAVE_REQUIRE_FIPS;
    delete process.env.ENCLAVE_REQUIRE_FIPS_PQC;
  });
  afterEach(() => {
    if (prev === undefined) delete process.env.ENCLAVE_REQUIRE_FIPS;
    else process.env.ENCLAVE_REQUIRE_FIPS = prev;
    if (prevPqc === undefined) delete process.env.ENCLAVE_REQUIRE_FIPS_PQC;
    else process.env.ENCLAVE_REQUIRE_FIPS_PQC = prevPqc;
  });

  it("reports an honest, non-overclaiming attestation", () => {
    const a = cryptoAttestation();
    // cmvpValidated must NEVER be asserted true by software.
    expect(a.cmvpValidated).toBe(false);
    expect(a.keyedAlgorithm).toBe(KEYED_ALGORITHM);
    expect(a.module).toContain("OpenSSL");
    expect(typeof a.fipsModeActive).toBe("boolean");
    // The active flag must match the runtime probe (not a hard-coded claim).
    expect(a.fipsModeActive).toBe(fipsModeActive());
    expect(a.pqc.providerId).toBe("noble-js");
    expect(a.pqc.cmvpValidated).toBe(false);
    expect(a.pqc.algorithms).toEqual(["ML-KEM-768", "ML-DSA-65"]);
    expect(a.note.length).toBeGreaterThan(0);
  });

  it("treats ENCLAVE_REQUIRE_FIPS as a truthy flag", () => {
    expect(isFipsRequired()).toBe(false);
    process.env.ENCLAVE_REQUIRE_FIPS = "1";
    expect(isFipsRequired()).toBe(true);
    process.env.ENCLAVE_REQUIRE_FIPS = "yes";
    expect(isFipsRequired()).toBe(true);
    process.env.ENCLAVE_REQUIRE_FIPS = "0";
    expect(isFipsRequired()).toBe(false);
  });

  it("does NOT throw when FIPS is not required", () => {
    expect(() => assertCryptoPolicy()).not.toThrow();
  });

  it("fails closed when FIPS is required but the runtime is not in FIPS mode", () => {
    process.env.ENCLAVE_REQUIRE_FIPS = "1";
    if (fipsModeActive()) {
      // On a genuine FIPS build the policy is satisfied; nothing to assert here.
      expect(() => assertCryptoPolicy()).not.toThrow();
    } else {
      expect(() => assertCryptoPolicy()).toThrow(FipsPolicyError);
    }
  });
});
