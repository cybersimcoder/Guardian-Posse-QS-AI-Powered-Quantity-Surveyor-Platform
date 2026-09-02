/**
 * PCM-XXXIX: Local Cryptographic Safety Suite (LCSS, GP-#59).
 *
 * A local-only encrypt / hash / sign-and-verify primitive for content that a
 * caller wants protected AT REST and IN TRANSIT-TO-STORAGE on the caller's
 * own machine or server — before it is written to disk, a database, or sent
 * onward — using nothing but Node's built-in `node:crypto` (OpenSSL-backed).
 * No key material, ciphertext, or plaintext ever leaves this process: there
 * is no network call anywhere in this module.
 *
 * Three primitives, composable:
 *   1. `deriveLocalKey`      — scrypt a passphrase + per-record salt into a
 *                              256-bit symmetric key. The passphrase/key
 *                              never has to be transmitted to use it again;
 *                              only the salt needs to be stored alongside
 *                              the ciphertext.
 *   2. `encryptLocal` / `decryptLocal` — AES-256-GCM authenticated
 *                              encryption. GCM's tag makes ciphertext
 *                              tamper-evident: `decryptLocal` throws (does
 *                              not silently return corrupted plaintext) if
 *                              the tag, IV, or AAD do not match.
 *   3. `hashLocal`           — sha256 content hash for integrity
 *                              fingerprinting (e.g. "this is the exact body
 *                              we encrypted / sent").
 *   4. `generateLocalSigningKeypair` / `signLocal` / `verifyLocal` —
 *                              Ed25519 detached signatures so a recipient
 *                              (or the same caller, later) can verify that a
 *                              given payload was produced by the holder of a
 *                              specific private key and has not been altered.
 *
 * Composed use case this was built for: an email/document store that wants
 * to keep a message body encrypted at rest, keep a hash + signature so any
 * tampering or corruption is detectable, and be able to verify authenticity
 * before treating a stored or replayed message as trustworthy — entirely on
 * infrastructure the caller controls, with no PCM/Nucleus server round trip.
 *
 * SCOPE (honest):
 *  - This is a local encrypt/hash/sign toolkit, NOT an email protocol. It
 *    does not implement S/MIME, PGP, or any interoperable secure-email
 *    standard — a message encrypted here is only decryptable by code that
 *    imports this same module and holds the same key/passphrase. It is
 *    intended to protect stored content, not to be a drop-in replacement
 *    for end-to-end email encryption between two different mail clients.
 *  - `node:crypto` here is OpenSSL as bundled with the Node runtime. This is
 *    NOT a FIPS-140-3-validated cryptographic module and is not claimed as
 *    one; see the CRTA/audit-origin modules' equivalent caveats.
 *  - Key custody is the caller's responsibility. `deriveLocalKey` removes
 *    the need to store a raw symmetric key (only a salt + passphrase are
 *    needed to regenerate it), but the passphrase itself must be supplied
 *    by the caller (env var / secret manager) — this module generates no
 *    passphrase and does not manage passphrase secrecy.
 *  - GCM authentication detects tampering/corruption of the exact ciphertext
 *    it was computed over; it is not a replay-prevention mechanism by
 *    itself (pair with a sequence/nonce field in the plaintext if replay
 *    matters, as the CRTA modules do for codewords).
 *
 * Conceived 2026-07-09. No formal (Isabelle/Z3) proof written for this
 * module — AES-GCM and Ed25519 are used as-is from `node:crypto`, not
 * reimplemented, so there is no novel algebraic property of ours to prove;
 * the invention is the local-only, three-primitive composition + honesty
 * contract, tested against RFC/NIST-style known-answer expectations
 * (round-trip correctness, tamper detection, signature forgery rejection).
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  generateKeyPairSync,
  randomBytes,
  scryptSync,
  sign as edSign,
  verify as edVerify,
  type KeyObject,
} from "node:crypto";

const AES_ALGORITHM = "aes-256-gcm" as const;
const AES_KEY_BYTES = 32;
const AES_IV_BYTES = 12;
const AES_AUTH_TAG_BYTES = 16;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_KEY_LEN = 32;

export interface LocalKeyMaterial {
  /** Raw 256-bit symmetric key, held only in memory by the caller. */
  key: Buffer;
  /** Salt used to derive `key`; store this (not the key) alongside ciphertext. */
  saltHex: string;
}

/**
 * Derive a 256-bit AES key from a passphrase + salt via scrypt (N=2^15,
 * r=8, p=1 — Node's scrypt defaults, tuned for interactive use). If `saltHex`
 * is omitted, a fresh random salt is generated (first-time encryption); pass
 * the salt back in to re-derive the same key later (decryption).
 */
export function deriveLocalKey(passphrase: string, saltHex?: string): LocalKeyMaterial {
  if (passphrase.length === 0) {
    throw new Error("deriveLocalKey: passphrase must be non-empty");
  }
  const salt = saltHex ? Buffer.from(saltHex, "hex") : randomBytes(SCRYPT_SALT_BYTES);
  const key = scryptSync(passphrase, salt, SCRYPT_KEY_LEN);
  return { key, saltHex: salt.toString("hex") };
}

export interface LocalEncryptedPayload {
  /** Base64 ciphertext (excludes the auth tag, which is carried separately). */
  ciphertextBase64: string;
  /** Hex-encoded random IV used for this encryption (unique per call). */
  ivHex: string;
  /** Hex-encoded GCM authentication tag. */
  authTagHex: string;
  /** sha256 of the ORIGINAL plaintext, for integrity fingerprinting independent of decryption. */
  plaintextSha256Hex: string;
}

/**
 * Encrypt `plaintext` with AES-256-GCM under `key` (32 bytes — from
 * `deriveLocalKey` or any 32-byte key the caller manages). A fresh random IV
 * is generated per call (never reuse an IV with the same key). Optional
 * `associatedData` (AAD) is authenticated but not encrypted — useful for
 * binding non-secret context (e.g. a record id) into the tamper check.
 */
export function encryptLocal(
  plaintext: string,
  key: Buffer,
  associatedData?: string,
): LocalEncryptedPayload {
  if (key.length !== AES_KEY_BYTES) {
    throw new Error(`encryptLocal: key must be ${AES_KEY_BYTES} bytes, got ${key.length}`);
  }
  const iv = randomBytes(AES_IV_BYTES);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv, { authTagLength: AES_AUTH_TAG_BYTES });
  if (associatedData !== undefined) {
    cipher.setAAD(Buffer.from(associatedData, "utf8"));
  }
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertextBase64: ciphertext.toString("base64"),
    ivHex: iv.toString("hex"),
    authTagHex: authTag.toString("hex"),
    plaintextSha256Hex: hashLocal(plaintext),
  };
}

/**
 * Decrypt a payload produced by `encryptLocal`. Throws (never silently
 * returns corrupted or attacker-controlled plaintext) if the key, IV,
 * associatedData, or ciphertext/tag do not all match exactly — GCM
 * authentication failure is a hard error, not a soft-caveat.
 */
export function decryptLocal(
  payload: LocalEncryptedPayload,
  key: Buffer,
  associatedData?: string,
): string {
  if (key.length !== AES_KEY_BYTES) {
    throw new Error(`decryptLocal: key must be ${AES_KEY_BYTES} bytes, got ${key.length}`);
  }
  const iv = Buffer.from(payload.ivHex, "hex");
  const authTag = Buffer.from(payload.authTagHex, "hex");
  const ciphertext = Buffer.from(payload.ciphertextBase64, "base64");
  const decipher = createDecipheriv(AES_ALGORITHM, key, iv, { authTagLength: AES_AUTH_TAG_BYTES });
  if (associatedData !== undefined) {
    decipher.setAAD(Buffer.from(associatedData, "utf8"));
  }
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  if (hashLocal(plaintext) !== payload.plaintextSha256Hex) {
    throw new Error("decryptLocal: decrypted content does not match recorded plaintext hash");
  }
  return plaintext;
}

/** sha256 hex digest of arbitrary UTF-8 content, for integrity fingerprinting. */
export function hashLocal(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

export interface LocalSigningKeypair {
  /** PEM-encoded Ed25519 private key. Caller-held; never transmitted by this module. */
  privateKeyPem: string;
  /** PEM-encoded Ed25519 public key. Safe to share/publish for verification. */
  publicKeyPem: string;
}

/** Generate a fresh Ed25519 keypair for local signing/verification. */
export function generateLocalSigningKeypair(): LocalSigningKeypair {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

/** Ed25519-sign `content`, returning a base64 detached signature. */
export function signLocal(content: string, privateKeyPem: string): string {
  const signature = edSign(null, Buffer.from(content, "utf8"), privateKeyPem as unknown as KeyObject);
  return signature.toString("base64");
}

/**
 * Verify an Ed25519 detached signature over `content`. Returns `false` on
 * any mismatch (wrong key, altered content, corrupted signature) rather than
 * throwing, so callers can treat verification as a plain boolean gate.
 */
export function verifyLocal(content: string, signatureBase64: string, publicKeyPem: string): boolean {
  try {
    return edVerify(
      null,
      Buffer.from(content, "utf8"),
      publicKeyPem as unknown as KeyObject,
      Buffer.from(signatureBase64, "base64"),
    );
  } catch {
    return false;
  }
}

export interface LocalSafetyEnvelope {
  encrypted: LocalEncryptedPayload;
  saltHex: string;
  signatureBase64: string;
}

/**
 * Composed convenience: encrypt `plaintext` under a passphrase-derived key,
 * then sign the CIPHERTEXT (not the plaintext) with the given Ed25519
 * private key — so a recipient holding only the public key can verify the
 * envelope was produced by the key holder and has not been altered in
 * storage/transit, without needing to decrypt it first.
 */
export function sealLocal(
  plaintext: string,
  passphrase: string,
  privateKeyPem: string,
  associatedData?: string,
): LocalSafetyEnvelope {
  const { key, saltHex } = deriveLocalKey(passphrase);
  const encrypted = encryptLocal(plaintext, key, associatedData);
  const signatureBase64 = signLocal(encrypted.ciphertextBase64, privateKeyPem);
  return { encrypted, saltHex, signatureBase64 };
}

/**
 * Composed convenience: verify the envelope's signature over its ciphertext,
 * then decrypt it. Throws if either the signature or the GCM tag fails —
 * a failed signature check short-circuits before attempting decryption.
 */
export function openLocal(
  envelope: LocalSafetyEnvelope,
  passphrase: string,
  publicKeyPem: string,
  associatedData?: string,
): string {
  const signatureOk = verifyLocal(envelope.encrypted.ciphertextBase64, envelope.signatureBase64, publicKeyPem);
  if (!signatureOk) {
    throw new Error("openLocal: signature verification failed — envelope rejected before decryption");
  }
  const { key } = deriveLocalKey(passphrase, envelope.saltHex);
  return decryptLocal(envelope.encrypted, key, associatedData);
}
