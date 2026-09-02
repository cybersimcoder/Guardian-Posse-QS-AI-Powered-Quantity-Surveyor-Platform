import { describe, expect, it } from "vitest";
import {
  deriveLocalKey,
  encryptLocal,
  decryptLocal,
  hashLocal,
  generateLocalSigningKeypair,
  signLocal,
  verifyLocal,
  sealLocal,
  openLocal,
} from "./localCryptographicSafetySuite.js";

describe("deriveLocalKey", () => {
  it("derives a 32-byte key deterministically from the same passphrase + salt", () => {
    const first = deriveLocalKey("correct horse battery staple");
    const second = deriveLocalKey("correct horse battery staple", first.saltHex);
    expect(first.key.length).toBe(32);
    expect(second.key.equals(first.key)).toBe(true);
  });

  it("derives a different key for a different passphrase under the same salt", () => {
    const first = deriveLocalKey("passphrase-one");
    const second = deriveLocalKey("passphrase-two", first.saltHex);
    expect(second.key.equals(first.key)).toBe(false);
  });

  it("rejects an empty passphrase", () => {
    expect(() => deriveLocalKey("")).toThrow();
  });
});

describe("encryptLocal / decryptLocal", () => {
  it("round-trips plaintext bit-exactly", () => {
    const { key } = deriveLocalKey("email-store-passphrase");
    const payload = encryptLocal("Subject: quarterly review\nBody: see attached.", key);
    const decrypted = decryptLocal(payload, key);
    expect(decrypted).toBe("Subject: quarterly review\nBody: see attached.");
  });

  it("produces a different ciphertext and IV on every call (no IV reuse)", () => {
    const { key } = deriveLocalKey("same-key-every-time");
    const a = encryptLocal("same plaintext", key);
    const b = encryptLocal("same plaintext", key);
    expect(a.ivHex).not.toBe(b.ivHex);
    expect(a.ciphertextBase64).not.toBe(b.ciphertextBase64);
  });

  it("throws on decryption with the wrong key", () => {
    const { key: key1 } = deriveLocalKey("key-one");
    const { key: key2 } = deriveLocalKey("key-two");
    const payload = encryptLocal("secret content", key1);
    expect(() => decryptLocal(payload, key2)).toThrow();
  });

  it("throws when ciphertext has been tampered with (GCM auth failure)", () => {
    const { key } = deriveLocalKey("tamper-test");
    const payload = encryptLocal("do not alter me", key);
    const tampered = {
      ...payload,
      ciphertextBase64: Buffer.from("tampered bytes here").toString("base64"),
    };
    expect(() => decryptLocal(tampered, key)).toThrow();
  });

  it("throws when associatedData does not match between encrypt and decrypt", () => {
    const { key } = deriveLocalKey("aad-test");
    const payload = encryptLocal("bound content", key, "record-123");
    expect(() => decryptLocal(payload, key, "record-999")).toThrow();
    expect(decryptLocal(payload, key, "record-123")).toBe("bound content");
  });

  it("rejects a key of the wrong length", () => {
    expect(() => encryptLocal("x", Buffer.alloc(16))).toThrow();
  });
});

describe("hashLocal", () => {
  it("is deterministic and content-sensitive", () => {
    expect(hashLocal("hello")).toBe(hashLocal("hello"));
    expect(hashLocal("hello")).not.toBe(hashLocal("hello!"));
    expect(hashLocal("hello")).toHaveLength(64);
  });
});

describe("generateLocalSigningKeypair / signLocal / verifyLocal", () => {
  it("verifies a signature produced by the matching private key", () => {
    const { privateKeyPem, publicKeyPem } = generateLocalSigningKeypair();
    const signature = signLocal("verify me", privateKeyPem);
    expect(verifyLocal("verify me", signature, publicKeyPem)).toBe(true);
  });

  it("rejects a signature over altered content", () => {
    const { privateKeyPem, publicKeyPem } = generateLocalSigningKeypair();
    const signature = signLocal("original content", privateKeyPem);
    expect(verifyLocal("altered content", signature, publicKeyPem)).toBe(false);
  });

  it("rejects a signature verified against the wrong public key", () => {
    const pair1 = generateLocalSigningKeypair();
    const pair2 = generateLocalSigningKeypair();
    const signature = signLocal("content", pair1.privateKeyPem);
    expect(verifyLocal("content", signature, pair2.publicKeyPem)).toBe(false);
  });

  it("returns false (not throw) on a malformed signature", () => {
    const { publicKeyPem } = generateLocalSigningKeypair();
    expect(verifyLocal("content", "not-base64-!!!", publicKeyPem)).toBe(false);
  });
});

describe("sealLocal / openLocal (composed encrypt+sign envelope)", () => {
  it("round-trips a sealed envelope end-to-end", () => {
    const { privateKeyPem, publicKeyPem } = generateLocalSigningKeypair();
    const envelope = sealLocal("From: alice@example.com\nBody: local safety works.", "envelope-passphrase", privateKeyPem);
    const opened = openLocal(envelope, "envelope-passphrase", publicKeyPem);
    expect(opened).toBe("From: alice@example.com\nBody: local safety works.");
  });

  it("rejects an envelope whose signature was forged/altered before decrypting", () => {
    const { privateKeyPem, publicKeyPem } = generateLocalSigningKeypair();
    const envelope = sealLocal("sensitive body", "pw", privateKeyPem);
    const forged = { ...envelope, signatureBase64: Buffer.from("forged").toString("base64") };
    expect(() => openLocal(forged, "pw", publicKeyPem)).toThrow(/signature verification failed/);
  });

  it("rejects an envelope re-signed by a different keypair (impersonation)", () => {
    const legit = generateLocalSigningKeypair();
    const attacker = generateLocalSigningKeypair();
    const envelope = sealLocal("body", "pw", legit.privateKeyPem);
    const impersonated = { ...envelope, signatureBase64: signLocal(envelope.encrypted.ciphertextBase64, attacker.privateKeyPem) };
    expect(() => openLocal(impersonated, "pw", legit.publicKeyPem)).toThrow();
  });

  it("carries associatedData through the sealed envelope", () => {
    const { privateKeyPem, publicKeyPem } = generateLocalSigningKeypair();
    const envelope = sealLocal("bound body", "pw", privateKeyPem, "thread-42");
    expect(openLocal(envelope, "pw", publicKeyPem, "thread-42")).toBe("bound body");
    expect(() => openLocal(envelope, "pw", publicKeyPem, "thread-99")).toThrow();
  });
});
