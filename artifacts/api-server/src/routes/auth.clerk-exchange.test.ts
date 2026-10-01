import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

const mocks = vi.hoisted(() => ({
  getClerkUser: vi.fn(),
  resolveClerkEmailIdentity: vi.fn(),
}));

const previousSessionSecret = process.env.SESSION_SECRET;
const testSessionSecret = "clerk-exchange-test-secret-only";
process.env.SESSION_SECRET = testSessionSecret;

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => req.clerkAuth ?? {},
  clerkClient: { users: { getUser: mocks.getClerkUser } },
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
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false }));
vi.mock("../services/clerkEmailIdentity.js", () => ({
  resolveClerkEmailIdentity: mocks.resolveClerkEmailIdentity,
}));

const { default: authRouter } = await import("./auth.js");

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
  it("mints a subject-bound API JWT from the canonical server-verified Clerk user ID", async () => {
    mocks.getClerkUser.mockResolvedValue({ id: "user_canonical" });
    mocks.resolveClerkEmailIdentity.mockReturnValue({
      email: "verified@example.test",
      isAdmin: false,
    });

    const result = await withAuthServer({
      userId: "user_canonical",
      sessionClaims: { userId: "user_claim_must_not_override" },
    }, async baseUrl => {
      const response = await fetch(`${baseUrl}/auth/clerk-exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user_client_supplied" }),
      });
      return { status: response.status, body: await response.json() as Record<string, unknown> };
    });

    expect(result.status).toBe(200);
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
});