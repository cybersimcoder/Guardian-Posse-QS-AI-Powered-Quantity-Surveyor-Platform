import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export type PlatformMfaPolicy = "privileged" | "all" | "optional";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW_STEPS = 1;
const RECOVERY_CODE_COUNT = 8;
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous chars
const MFA_LOCKOUT_THRESHOLD = 5;
const MFA_LOCKOUT_MS = 15 * 60 * 1000;

export const PLATFORM_MFA_LOCKOUT_THRESHOLD = MFA_LOCKOUT_THRESHOLD;
export const PLATFORM_MFA_LOCKOUT_MS = MFA_LOCKOUT_MS;

export function isPrivilegedPlatformRole(role: string): boolean {
  return role === "admin" || role === "superAdmin" || role === "super_admin";
}

/**
 * Resolves the Hub's offline MFA enforcement policy:
 * - "privileged" (default in production): mandatory for admin/superAdmin, optional for operator/viewer
 * - "all": mandatory for every local Hub account
 * - "optional": enforced only for accounts that have enrolled MFA
 */
export function getPlatformMfaPolicy(): PlatformMfaPolicy {
  const raw = (process.env.PLATFORM_MFA_POLICY ?? "").trim().toLowerCase();
  if (raw === "all" || raw === "privileged" || raw === "optional") {
    return raw;
  }
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    return "optional";
  }
  return "privileged";
}

export function requiresPlatformMfaForRole(
  role: string,
  policy: PlatformMfaPolicy = getPlatformMfaPolicy(),
): boolean {
  if (policy === "all") return true;
  if (policy === "privileged") return isPrivilegedPlatformRole(role);
  return false;
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 0x1f];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, "");
  if (!cleaned) throw new Error("Empty Base32 secret");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("Invalid Base32 character");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  // 20 bytes = 160-bit secret per RFC 4226/6238 recommendation for HMAC-SHA1
  return encodeBase32(randomBytes(20));
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountName: string;
  secretBase32: string;
}): string {
  const issuer = params.issuer.trim() || "Guardian Posse Hub";
  const account = params.accountName.trim();
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const qs = new URLSearchParams({
    secret: params.secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${qs.toString()}`;
}

export function generateTotpCodeForCounter(
  secretBytes: Buffer,
  counter: number,
  digits = TOTP_DIGITS,
): string {
  const counterBuf = Buffer.alloc(8);
  const big = BigInt(counter);
  counterBuf.writeBigUInt64BE(big, 0);
  const hmac = createHmac("sha1", secretBytes).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String(codeInt % mod).padStart(digits, "0");
}

export function generateTotpCode(secretBase32: string, nowMs = Date.now()): string {
  const step = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  return generateTotpCodeForCounter(decodeBase32(secretBase32), step);
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code within +/- 1 time step (30s) and rejects
 * any time step <= lastUsedStep to prevent single-code replay.
 */
export function verifyTotpCode(params: {
  secretBase32: string;
  code: string;
  nowMs?: number;
  lastUsedStep?: number | null;
}): { valid: boolean; matchedStep: number | null } {
  const normalized = params.code.replace(/[\s-]+/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, matchedStep: null };
  }
  const secretBytes = decodeBase32(params.secretBase32);
  const currentStep = Math.floor((params.nowMs ?? Date.now()) / 1000 / TOTP_PERIOD_SECONDS);
  const candidateBuf = Buffer.from(normalized, "utf8");

  for (let delta = -TOTP_WINDOW_STEPS; delta <= TOTP_WINDOW_STEPS; delta++) {
    const step = currentStep + delta;
    if (step < 0) continue;
    if (params.lastUsedStep !== null && params.lastUsedStep !== undefined && step <= params.lastUsedStep) {
      continue;
    }
    const expected = generateTotpCodeForCounter(secretBytes, step);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf)) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false, matchedStep: null };
}

function deriveMfaEncryptionKey(): Buffer {
  const master = process.env.PLATFORM_MFA_KEY || process.env.SESSION_SECRET;
  if (!master) {
    throw new Error("PLATFORM_MFA_KEY or SESSION_SECRET must be configured for Hub MFA encryption.");
  }
  return Buffer.from(
    hkdfSync("sha256", Buffer.from(master, "utf8"), Buffer.from("gp-hub-mfa-v1", "utf8"), Buffer.from("totp-secret-aes256gcm", "utf8"), 32),
  );
}

export function encryptMfaSecret(secretBase32: string): string {
  const key = deriveMfaEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secretBase32, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptMfaSecret(encoded: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported MFA secret envelope.");
  }
  const key = deriveMfaEncryptionKey();
  const iv = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const ciphertext = Buffer.from(parts[3], "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function randomRecoveryToken(): string {
  const bytes = randomBytes(8);
  let chars = "";
  for (let i = 0; i < 8; i++) {
    chars += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashRecoveryCode(code: string, salt = randomBytes(12).toString("hex")): string {
  const normalized = normalizeRecoveryCode(code);
  const digest = createHash("sha256").update(`${salt}:${normalized}`).digest("hex");
  return `${salt}:${digest}`;
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): {
  plaintextCodes: string[];
  hashes: string[];
} {
  const plaintextCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const code = randomRecoveryToken();
    plaintextCodes.push(code);
    hashes.push(hashRecoveryCode(code));
  }
  return { plaintextCodes, hashes };
}

export function consumeRecoveryCode(
  inputCode: string,
  storedHashes: string[],
): { matched: boolean; remainingHashes: string[] } {
  const normalized = normalizeRecoveryCode(inputCode);
  if (normalized.length < 8 || !Array.isArray(storedHashes) || storedHashes.length === 0) {
    return { matched: false, remainingHashes: storedHashes ?? [] };
  }
  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    const entry = storedHashes[i];
    if (typeof entry !== "string") continue;
    const [salt, expectedHex] = entry.split(":");
    if (!salt || !expectedHex) continue;
    const actualHex = createHash("sha256").update(`${salt}:${normalized}`).digest("hex");
    const a = Buffer.from(actualHex, "hex");
    const b = Buffer.from(expectedHex, "hex");
    if (a.length === b.length && timingSafeEqual(a, b) && matchedIndex === -1) {
      matchedIndex = i;
    }
  }
  if (matchedIndex === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }
  return {
    matched: true,
    remainingHashes: storedHashes.filter((_, idx) => idx !== matchedIndex),
  };
}
