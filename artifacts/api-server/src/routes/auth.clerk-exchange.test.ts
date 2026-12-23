import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

const mocks = vi.hoisted(() => ({
  getClerkUser: vi.fn(),
  authenticateBearer: vi.fn(),
}));

const previousSessionSecret = process.env.SESSION_SECRET;
const testSessionSecret = "clerk-exchange-test-secret-only";
process.env.SESSION_SECRET = testSessionSecret;

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => req.clerkAuth ?? {},
  clerkClient: { users: { getUser: mocks.getClerkUser }, authenticateRequest: mocks.authenticateBearer },
}));
vi.mock("@workspace/db", () => ({
  db: {},
  leadsTable: {},
  userSessionsTable: {},
  otpCodesTable: {},
}));
vi.mock("../stripeStorage", () => ({ stripeStorage: {} }));
vi.mock("../emailService", () => ({
  sendWelcomeEmail: vi.fn(),
  sendOtpEmail: vi.fn(),
}));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email.toLowerCase() === "admin@example.test",
}));

const { default: authRouter } = await import("./auth.js");

beforeEach(() => {
  mocks.authenticateBearer.mockResolvedValue({
    toAuth: () => ({ userId: "user_canonical", sessionId: "sess_fixture" }),
  });
});
afterEach(() => {
  vi.clearAllMocks();
});

afterAll(() => {
  if (previousSessionSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = previousSessionSecret;
});

async function withAuthServer<T>(
  clerkAuth: Record<string, unknown>,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).clerkAuth = clerkAuth;
    next();
  });
  app.use("/", authRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const address = server.address() as AddressInfo;
    return await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

describe("POST /auth/clerk-exchange", () => {
  it.each([
    [500, 503, "clerk_identity_unavailable"],
    [undefined, 503, "clerk_identity_unavailable"],
    [429, 429, "clerk_identity_rate_limited"],
    [404, 401, "clerk_verification_failed"],
  ])("does not turn provider status %s into a successful or falsely rejected session", async (providerStatus, expectedStatus, code) => {
    mocks.getClerkUser.mockRejectedValueOnce(Object.assign(new Error("provider error"), { status: providerStatus }));
    await withAuthServer({ userId: "user_canonical" }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST", headers: { Authorization: "Bearer fixture-provider-token" },
      });
      const body = await response.json() as Record<string, unknown>;
      expect(response.status).toBe(expectedStatus);
      expect(body.error).toBe(code);
      expect(body.token).toBeUndefined();
      if (providerStatus === 429) expect(response.headers.get("retry-after")).toBe("60");
    });
  });
  it("mints a subject-bound API JWT from a server-verified Clerk subject and email", async () => {
    mocks.getClerkUser.mockResolvedValue({
      id: "user_canonical",
      primaryEmailAddressId: "primary",
      emailAddresses: [
        { id: "primary", emailAddress: "verified@example.test", verification: { status: "verified" } },
        { id: "secondary", emailAddress: "unverified@example.test", verification: { status: "unverified" } },
      ],
    });

    const result = await withAuthServer({
      userId: "user_canonical",
      sessionClaims: { userId: "user_claim_must_not_override" },
    }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-provider-token" },
        body: JSON.stringify({ userId: "user_client_supplied" }),
      });
      return { status: response.status, body: await response.json() as Record<string, unknown> };
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ clerkUserId: "user_canonical", clerkSessionId: "sess_fixture" });
    const bearerRequest = mocks.authenticateBearer.mock.calls[0][0] as Request;
    expect(bearerRequest.headers.get("cookie")).toBeNull();
    expect(bearerRequest.headers.get("authorization")).toBe("Bearer fixture-provider-token");
    expect(mocks.getClerkUser).toHaveBeenCalledWith("user_canonical");
    const claims = jwt.verify(result.body.token as string, testSessionSecret) as Record<string, unknown>;
    expect(claims).toMatchObject({
      email: "verified@example.test",
      isAdmin: false,
      source: "clerk",
      clerkUserId: "user_canonical",
    });
    expect(claims.clerkUserId).not.toBe("user_client_supplied");
    expect(claims.clerkUserId).not.toBe("user_claim_must_not_override");
  });

  it("does not issue an API JWT when the Clerk user has no verified email", async () => {
    mocks.getClerkUser.mockResolvedValue({
      id: "user_canonical",
      primaryEmailAddressId: "primary",
      emailAddresses: [
        { id: "primary", emailAddress: "unverified@example.test", verification: { status: "unverified" } },
      ],
    });

    const result = await withAuthServer({
      userId: "user_canonical",
      sessionClaims: { userId: "user_claim_must_not_override" },
    }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-provider-token" },
        body: JSON.stringify({ userId: "user_client_supplied", email: "attacker@example.test" }),
      });
      return { status: response.status, body: await response.json() as Record<string, unknown> };
    });

    expect(result.status).toBe(403);
    expect(result.body).toEqual({ error: "verified_email_required" });
    expect(mocks.getClerkUser).toHaveBeenCalledWith("user_canonical");
  });

  it("does not exchange a client-supplied or session-claim-only user ID", async () => {
    const result = await withAuthServer({
      userId: null,
      sessionClaims: { userId: "user_claim_only" },
    }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user_client_supplied" }),
      });
      return { status: response.status, body: await response.json() as Record<string, unknown> };
    });

    expect(result.status).toBe(401);
    expect(result.body).toEqual({ error: "clerk_session_required" });
    expect(mocks.getClerkUser).not.toHaveBeenCalled();
  });
  it("denies cookie-only exchange even with a decorated valid subject", async () => {
    await withAuthServer({ userId: "user_canonical" }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST", headers: { Cookie: "__session=fixture-cookie" },
      });
      expect(response.status).toBe(401);
    });
    expect(mocks.authenticateBearer).not.toHaveBeenCalled();
    expect(mocks.getClerkUser).not.toHaveBeenCalled();
  });
  it.each([
    { userId: "another_subject", sessionId: "sess_fixture" },
    { userId: "user_canonical", sessionId: "another_session" },
    { userId: null, sessionId: null },
    null,
  ])("denies an invalid bearer or an ambient identity mismatch: %j", async bearer => {
    mocks.authenticateBearer.mockResolvedValue({ toAuth: () => bearer });
    await withAuthServer({ userId: "user_canonical", sessionId: "sess_fixture" }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST", headers: { Authorization: "Bearer fixture-provider-token", Cookie: "__session=fixture-cookie" },
      });
      expect(response.status).toBe(bearer?.userId ? 403 : 401);
      expect((await response.json() as any).token).toBeUndefined();
    });
    expect(mocks.getClerkUser).not.toHaveBeenCalled();
  });

  it("blocks privileged cloud admins without Clerk MFA when CLOUD_REQUIRE_ADMIN_MFA=true and allows verified MFA admins", async () => {
    const prev = process.env.CLOUD_REQUIRE_ADMIN_MFA;
    process.env.CLOUD_REQUIRE_ADMIN_MFA = "true";
    try {
      // 1. Admin without twoFactorEnabled -> 403 admin_mfa_required
      mocks.getClerkUser.mockResolvedValueOnce({
        id: "user_canonical",
        primaryEmailAddressId: "primary",
        twoFactorEnabled: false,
        emailAddresses: [
          { id: "primary", emailAddress: "admin@example.test", verification: { status: "verified" } },
        ],
      });
      await withAuthServer({ userId: "user_canonical", sessionId: "sess_fixture" }, async baseUrl => {
        const res = await fetch(`${baseUrl}/auth/clerk-exchange`, {
          method: "POST", headers: { Authorization: "Bearer fixture-provider-token" },
        });
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ error: "admin_mfa_required" });
      });

      // 2. Admin with twoFactorEnabled=true but Clerk v2 fva[1]===-1 (second factor not verified) -> 403
      mocks.authenticateBearer.mockResolvedValueOnce({
        toAuth: () => ({ userId: "user_canonical", sessionId: "sess_fixture", sessionClaims: { fva: [1, -1] } }),
      });
      mocks.getClerkUser.mockResolvedValueOnce({
        id: "user_canonical",
        primaryEmailAddressId: "primary",
        twoFactorEnabled: true,
        emailAddresses: [
          { id: "primary", emailAddress: "admin@example.test", verification: { status: "verified" } },
        ],
      });
      await withAuthServer({ userId: "user_canonical", sessionId: "sess_fixture" }, async baseUrl => {
        const res = await fetch(`${baseUrl}/auth/clerk-exchange`, {
          method: "POST", headers: { Authorization: "Bearer fixture-provider-token" },
        });
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ error: "admin_mfa_required" });
      });

      // 3. Admin with twoFactorEnabled=true and fva[1]>=0 -> 200 with mfaVerified=true
      mocks.authenticateBearer.mockResolvedValueOnce({
        toAuth: () => ({ userId: "user_canonical", sessionId: "sess_fixture", sessionClaims: { fva: [2, 2] } }),
      });
      mocks.getClerkUser.mockResolvedValueOnce({
        id: "user_canonical",
        primaryEmailAddressId: "primary",
        twoFactorEnabled: true,
        emailAddresses: [
          { id: "primary", emailAddress: "admin@example.test", verification: { status: "verified" } },
        ],
      });
      await withAuthServer({ userId: "user_canonical", sessionId: "sess_fixture" }, async baseUrl => {
        const res = await fetch(`${baseUrl}/auth/clerk-exchange`, {
          method: "POST", headers: { Authorization: "Bearer fixture-provider-token" },
        });
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ isAdmin: true, mfaVerified: true });
      });
    } finally {
      if (prev === undefined) delete process.env.CLOUD_REQUIRE_ADMIN_MFA;
      else process.env.CLOUD_REQUIRE_ADMIN_MFA = prev;
    }
  });

  it("allows cloud admin exchange when CLOUD_REQUIRE_ADMIN_MFA is unset (opt-in)", async () => {
    const prev = process.env.CLOUD_REQUIRE_ADMIN_MFA;
    const prevNodeEnv = process.env.NODE_ENV;
    delete process.env.CLOUD_REQUIRE_ADMIN_MFA;
    process.env.NODE_ENV = "production";
    try {
      mocks.getClerkUser.mockResolvedValueOnce({
        id: "user_canonical",
        primaryEmailAddressId: "primary",
        twoFactorEnabled: false,
        emailAddresses: [
          { id: "primary", emailAddress: "admin@example.test", verification: { status: "verified" } },
        ],
      });
      await withAuthServer({ userId: "user_canonical", sessionId: "sess_fixture" }, async baseUrl => {
        const res = await fetch(`${baseUrl}/auth/clerk-exchange`, {
          method: "POST", headers: { Authorization: "Bearer fixture-provider-token" },
        });
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ isAdmin: true, mfaVerified: false });
      });
    } finally {
      if (prev === undefined) delete process.env.CLOUD_REQUIRE_ADMIN_MFA;
      else process.env.CLOUD_REQUIRE_ADMIN_MFA = prev;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
    }
  });
});