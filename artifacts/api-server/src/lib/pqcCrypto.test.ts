import { describe, it, expect, afterEach } from "vitest";
import {
  PQC_KEM_ALG,
  PQC_SIG_ALG,
  kemGenerateKeyPair,
  kemEncapsulate,
  kemDecapsulate,
  sigGenerateKeyPair,
  sigSign,
  sigVerify,
  toHex,
  fromHex,
  getActivePqcProvider,
  registerPqcProvider,
  resetPqcProviderForTests,
  assertPqcFipsPolicy,
  pqcProviderAttestation,
  PqcProviderPolicyError,
  type PqcProvider,
} from "./pqcCrypto.js";

describe("pqcCrypto — ML-KEM-768 / ML-DSA-65 (FIPS 203/204)", () => {
  it("reports the standardized algorithm names", () => {
    expect(PQC_KEM_ALG).toBe("ML-KEM-768");
    expect(PQC_SIG_ALG).toBe("ML-DSA-65");
  });

  it("ML-KEM-768: encapsulate/decapsulate round-trips to the same shared secret", () => {
    const { publicKey, secretKey } = kemGenerateKeyPair();
    const { cipherText, sharedSecret } = kemEncapsulate(publicKey);
    const recovered = kemDecapsulate(cipherText, secretKey);
    expect(toHex(recovered)).toBe(toHex(sharedSecret));
    // FIPS 203 ML-KEM-768 fixed sizes.
    expect(publicKey.length).toBe(1184);
    expect(secretKey.length).toBe(2400);
    expect(cipherText.length).toBe(1088);
    expect(sharedSecret.length).toBe(32);
  });

  it("ML-KEM-768: decapsulating with the wrong secret key does not recover the same secret", () => {
    const alice = kemGenerateKeyPair();
    const mallory = kemGenerateKeyPair();
    const { cipherText, sharedSecret } = kemEncapsulate(alice.publicKey);
    const wrong = kemDecapsulate(cipherText, mallory.secretKey);
    expect(toHex(wrong)).not.toBe(toHex(sharedSecret));
  });

  it("ML-DSA-65: sign/verify round-trips", () => {
    const { publicKey, secretKey } = sigGenerateKeyPair();
    const message = new TextEncoder().encode("audit-record-integrity-test");
    const signature = sigSign(message, secretKey);
    expect(sigVerify(message, signature, publicKey)).toBe(true);
    // FIPS 204 ML-DSA-65 fixed sizes.
    expect(publicKey.length).toBe(1952);
    expect(secretKey.length).toBe(4032);
    expect(signature.length).toBe(3309);
  });

  it("ML-DSA-65: verification fails for a tampered message", () => {
    const { publicKey, secretKey } = sigGenerateKeyPair();
    const message = new TextEncoder().encode("original");
    const signature = sigSign(message, secretKey);
    const tampered = new TextEncoder().encode("original-but-altered");
    expect(sigVerify(tampered, signature, publicKey)).toBe(false);
  });

  it("ML-DSA-65: verification fails for the wrong public key", () => {
    const a = sigGenerateKeyPair();
    const b = sigGenerateKeyPair();
    const message = new TextEncoder().encode("audit-record");
    const signature = sigSign(message, a.secretKey);
    expect(sigVerify(message, signature, b.publicKey)).toBe(false);
  });

  it("ML-DSA-65: malformed signature bytes never throw, just return false", () => {
    const { publicKey } = sigGenerateKeyPair();
    const message = new TextEncoder().encode("audit-record");
    const garbage = new Uint8Array(10);
    expect(sigVerify(message, garbage, publicKey)).toBe(false);
  });

  it("toHex/fromHex round-trip", () => {
    const bytes = new Uint8Array([0, 1, 2, 254, 255]);
    expect(fromHex(toHex(bytes))).toEqual(bytes);
  });
});

describe("pqcCrypto FIPS-module provider seam", () => {
  const prevProvider = process.env.PQC_PROVIDER;
  const prevRequire = process.env.ENCLAVE_REQUIRE_FIPS_PQC;

  afterEach(() => {
    if (prevProvider === undefined) delete process.env.PQC_PROVIDER;
    else process.env.PQC_PROVIDER = prevProvider;
    if (prevRequire === undefined) delete process.env.ENCLAVE_REQUIRE_FIPS_PQC;
    else process.env.ENCLAVE_REQUIRE_FIPS_PQC = prevRequire;
    resetPqcProviderForTests();
  });

  it("defaults to noble-js with honest non-FIPS attestation (cmvpValidated=false)", () => {
    delete process.env.PQC_PROVIDER;
    delete process.env.ENCLAVE_REQUIRE_FIPS_PQC;
    const att = pqcProviderAttestation();
    expect(att.providerId).toBe("noble-js");
    expect(att.fipsValidatedCapable).toBe(false);
    expect(att.cmvpValidated).toBe(false);
    expect(att.algorithms).toEqual(["ML-KEM-768", "ML-DSA-65"]);
  });

  it("fails closed when ENCLAVE_REQUIRE_FIPS_PQC=1 on non-FIPS noble-js", () => {
    delete process.env.PQC_PROVIDER;
    process.env.ENCLAVE_REQUIRE_FIPS_PQC = "1";
    expect(() => assertPqcFipsPolicy()).toThrow(PqcProviderPolicyError);
  });

  it("fails closed on unknown PQC_PROVIDER (never silently downgrades to noble-js)", () => {
    process.env.PQC_PROVIDER = "missing-hsm-provider";
    expect(() => getActivePqcProvider()).toThrow(PqcProviderPolicyError);
  });

  it("routes signing & satisfies ENCLAVE_REQUIRE_FIPS_PQC when a FIPS-capable provider is registered", () => {
    const base = getActivePqcProvider();
    let signCalls = 0;
    const mockHsm: PqcProvider = {
      id: "test-fips-hsm",
      label: "Test FIPS 140-3 HSM adapter",
      fipsValidatedCapable: true,
      kemGenerateKeyPair: (s) => base.kemGenerateKeyPair(s),
      kemEncapsulate: (pk) => base.kemEncapsulate(pk),
      kemDecapsulate: (ct, sk) => base.kemDecapsulate(ct, sk),
      sigGenerateKeyPair: (s) => base.sigGenerateKeyPair(s),
      sigSign: (m, sk) => { signCalls++; return base.sigSign(m, sk); },
      sigVerify: (m, sig, pk) => base.sigVerify(m, sig, pk),
    };
    registerPqcProvider(mockHsm, true);
    process.env.ENCLAVE_REQUIRE_FIPS_PQC = "1";
    expect(() => assertPqcFipsPolicy()).not.toThrow();
    const att = pqcProviderAttestation();
    expect(att.providerId).toBe("test-fips-hsm");
    expect(att.fipsValidatedCapable).toBe(true);
    expect(att.cmvpValidated).toBe(false);

    const kp = sigGenerateKeyPair();
    const msg = new TextEncoder().encode("hsm-routed-pqcb");
    const sig = sigSign(msg, kp.secretKey);
    expect(signCalls).toBe(1);
    expect(sigVerify(msg, sig, kp.publicKey)).toBe(true);
  });
});
