import { afterAll, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

const previousSessionSecret = process.env.SESSION_SECRET;
const testSessionSecret = "optional-auth-test-secret-only";
process.env.SESSION_SECRET = testSessionSecret;

vi.mock("@workspace/db", () => ({
  db: {},
  auditLogsTable: {},
}));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false,
  isSuperAdminEmail: () => false,
}));

const { generateClerkExchangeToken, optionalAuth } = await import("./security.js");

afterAll(() => {
  if (previousSessionSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = previousSessionSecret;
});

function invokeOptionalAuth(authorization?: string, existing: Record<string, unknown> = {}) {
  const req = {
    headers: authorization ? { authorization } : {},
    ...existing,
  } as any;
  const next = vi.fn();
  optionalAuth(req, {} as any, next);
  return { req, next };
}

function signedSession(claims: Record<string, unknown>) {
  return jwt.sign(claims, testSessionSecret, { expiresIn: "5m" });
}

describe("optionalAuth Clerk subject claim propagation", () => {
  it("propagates the canonical Clerk subject from a signed Clerk-exchange API JWT", () => {
    const token = generateClerkExchangeToken("recruiter@example.test", false, "user_verified_123");
    const { req, next } = invokeOptionalAuth(`Bearer ${token}`);

    expect(req.verifiedEmail).toBe("recruiter@example.test");
    expect(req.verifiedIsAdmin).toBe(false);
    expect(req.verifiedClerkUserId).toBe("user_verified_123");
    expect(next).toHaveBeenCalledOnce();
  });

  it("keeps valid legacy session JWTs email-scoped and clears any preexisting Clerk subject", () => {
    const token = signedSession({ email: "legacy@example.test", isAdmin: true });
    const { req } = invokeOptionalAuth(`Bearer ${token}`, {
      verifiedEmail: "untrusted@example.test",
      verifiedIsAdmin: false,
      verifiedClerkUserId: "user_untrusted",
    });

    expect(req.verifiedEmail).toBe("legacy@example.test");
    expect(req.verifiedIsAdmin).toBe(true);
    expect(req.verifiedClerkUserId).toBeUndefined();
  });

  it.each([
    ["missing source", { clerkUserId: "user_untrusted" }],
    ["source mismatch", { source: "legacy", clerkUserId: "user_untrusted" }],
    ["missing subject", { source: "clerk" }],
    ["empty subject", { source: "clerk", clerkUserId: "" }],
    ["prefix only", { source: "clerk", clerkUserId: "user_" }],
    ["invalid subject", { source: "clerk", clerkUserId: "user_not valid" }],
  ])("ignores a Clerk subject with %s while preserving the verified legacy email", (_case, extra) => {
    const token = signedSession({
      email: "legacy@example.test",
      isAdmin: false,
      ...extra,
    });
    const { req } = invokeOptionalAuth(`Bearer ${token}`, {
      verifiedClerkUserId: "user_untrusted",
    });

    expect(req.verifiedEmail).toBe("legacy@example.test");
    expect(req.verifiedClerkUserId).toBeUndefined();
  });

  it("clears all untrusted identity properties when no valid API JWT is supplied", () => {
    const { req: missing } = invokeOptionalAuth(undefined, {
      verifiedEmail: "spoofed@example.test",
      verifiedIsAdmin: true,
      verifiedClerkUserId: "user_spoofed",
    });
    const { req: invalid } = invokeOptionalAuth("Bearer not-a-valid-jwt", {
      verifiedEmail: "spoofed@example.test",
      verifiedIsAdmin: true,
      verifiedClerkUserId: "user_spoofed",
    });

    for (const req of [missing, invalid]) {
      expect(req.verifiedEmail).toBeUndefined();
      expect(req.verifiedIsAdmin).toBeUndefined();
      expect(req.verifiedClerkUserId).toBeUndefined();
    }
  });
});