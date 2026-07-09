import { describe, it, expect } from "vitest";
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
