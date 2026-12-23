import type { Request } from "express";
import { afterAll, describe, expect, it } from "vitest";

const prevSecret = process.env.SESSION_SECRET;
process.env.SESSION_SECRET = "platform-actor-real-token-test-secret";

const { generatePlatformToken, getApiAuditActor, verifyToken } = await import("../middleware/security.js");
const { spiderclawInferenceActor } = await import("./spiderclawIdentity.js");

afterAll(() => {
  if (prevSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = prevSecret;
});

describe("spiderclawInferenceActor with real generatePlatformToken JWTs", () => {
  it("authenticates a human local Hub superAdmin JWT even though verifyToken rejects sub-bearing tokens", () => {
    const userId = "00000000-0000-4000-8000-000000000042";
    const token = generatePlatformToken(userId, "admin@hub.local", "Hub Admin", "superAdmin", {
      verified: true,
      method: "TOTP",
      verifiedAt: new Date().toISOString(),
    });
    // Confirm the underlying security invariant: verifyToken does not accept human platform JWTs.
    expect(verifyToken(token)).toBeNull();
    const req = {
      headers: { authorization: `Bearer ${token}` },
      socket: { remoteAddress: "127.0.0.1" },
    } as unknown as Request;
    expect(spiderclawInferenceActor(req)).toBe(`platform:${userId}`);
    const apiActor = getApiAuditActor(req, "admin@hub.local");
    expect(apiActor).toMatchObject({
      kind: "authenticated-account",
      subject: userId,
      source: "platform-session",
    });
  });
});
