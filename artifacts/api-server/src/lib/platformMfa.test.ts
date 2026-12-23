import { afterEach, describe, expect, it } from "vitest";
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  decodeBase32,
  decryptMfaSecret,
  encodeBase32,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpCodeForCounter,
  generateTotpSecret,
  getPlatformMfaPolicy,
  requiresPlatformMfaForRole,
  verifyTotpCode,
} from "./platformMfa.js";

const ORIGINAL_SESSION_SECRET = process.env.SESSION_SECRET;
const ORIGINAL_POLICY = process.env.PLATFORM_MFA_POLICY;

afterEach(() => {
  if (ORIGINAL_SESSION_SECRET === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = ORIGINAL_SESSION_SECRET;
  if (ORIGINAL_POLICY === undefined) delete process.env.PLATFORM_MFA_POLICY;
  else process.env.PLATFORM_MFA_POLICY = ORIGINAL_POLICY;
});

describe("platformMfa (offline RFC 6238 TOTP & recovery codes)", () => {
  it("round-trips Base32 encoding and generates 160-bit secrets", () => {
    const secret = generateTotpSecret();
    const decoded = decodeBase32(secret);
    expect(decoded.length).toBe(20);
    expect(encodeBase32(decoded)).toBe(secret);
  });

  it("matches RFC 6238 SHA-1 test vector for T=59s (counter=1)", () => {
    // RFC 6238 Appendix B: ASCII "12345678901234567890", T0=0, X=30, time=59 -> counter=1 -> 94287082 (6-digit: 287082)
    const rfcSecret = Buffer.from("12345678901234567890", "ascii");
    expect(generateTotpCodeForCounter(rfcSecret, 1, 8)).toBe("94287082");
    expect(generateTotpCodeForCounter(rfcSecret, 1, 6)).toBe("287082");
  });

  it("verifies valid TOTP codes and rejects replayed time-steps", () => {
    const secret = generateTotpSecret();
    const nowMs = 1_766_000_000_000;
    const code = generateTotpCode(secret, nowMs);

    const first = verifyTotpCode({ secretBase32: secret, code, nowMs, lastUsedStep: null });
    expect(first.valid).toBe(true);
    expect(first.matchedStep).toBe(Math.floor(nowMs / 1000 / 30));

    // Replay of the exact same code/step must be rejected
    const replay = verifyTotpCode({ secretBase32: secret, code, nowMs, lastUsedStep: first.matchedStep });
    expect(replay.valid).toBe(false);
    expect(replay.matchedStep).toBeNull();

    // Next 30s step succeeds
    const nextMs = nowMs + 30_000;
    const nextCode = generateTotpCode(secret, nextMs);
    const second = verifyTotpCode({ secretBase32: secret, code: nextCode, nowMs: nextMs, lastUsedStep: first.matchedStep });
    expect(second.valid).toBe(true);
    expect(second.matchedStep).toBe((first.matchedStep ?? 0) + 1);
  });

  it("encrypts and decrypts secrets with AES-256-GCM and rejects tampering", () => {
    process.env.SESSION_SECRET = "test-session-secret-for-mfa-encryption-32bytes";
    const secret = generateTotpSecret();
    const envelope = encryptMfaSecret(secret);
    expect(envelope.startsWith("v1:")).toBe(true);
    expect(envelope).not.toContain(secret);
    expect(decryptMfaSecret(envelope)).toBe(secret);

    const parts = envelope.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3].slice(0, -2)}AA`;
    expect(() => decryptMfaSecret(tampered)).toThrow();
  });

  it("generates and atomically consumes single-use recovery codes", () => {
    const { plaintextCodes, hashes } = generateRecoveryCodes(8);
    expect(plaintextCodes).toHaveLength(8);
    expect(hashes).toHaveLength(8);

    const target = plaintextCodes[3];
    const used = consumeRecoveryCode(target.toLowerCase().replace("-", " "), hashes);
    expect(used.matched).toBe(true);
    expect(used.remainingHashes).toHaveLength(7);

    // Reusing the same recovery code fails
    const reused = consumeRecoveryCode(target, used.remainingHashes);
    expect(reused.matched).toBe(false);
    expect(reused.remainingHashes).toHaveLength(7);
  });

  it("builds valid otpauth:// URIs and enforces role policies accurately", () => {
    const secret = generateTotpSecret();
    const uri = buildOtpAuthUri({
      issuer: "Guardian Posse Hub",
      accountName: "admin@example.test",
      secretBase32: secret,
    });
    expect(uri).toContain("otpauth://totp/Guardian%20Posse%20Hub:admin%40example.test?");
    expect(uri).toContain(`secret=${secret}`);

    expect(requiresPlatformMfaForRole("superAdmin", "privileged")).toBe(true);
    expect(requiresPlatformMfaForRole("admin", "privileged")).toBe(true);
    expect(requiresPlatformMfaForRole("operator", "privileged")).toBe(false);
    expect(requiresPlatformMfaForRole("viewer", "privileged")).toBe(false);
    expect(requiresPlatformMfaForRole("viewer", "all")).toBe(true);
    expect(requiresPlatformMfaForRole("superAdmin", "optional")).toBe(false);

    process.env.PLATFORM_MFA_POLICY = "privileged";
    expect(getPlatformMfaPolicy()).toBe("privileged");
  });
});
