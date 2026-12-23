import jwt from "jsonwebtoken";
import type { Request } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
const verify = vi.hoisted(() => vi.fn());
vi.mock("../middleware/security.js", () => ({ verifyToken: verify, verifyPlatformToken: () => null }));
import { spiderclawInferenceActor } from "./spiderclawIdentity.js";
const email = "synthetic@example.invalid";
const request = (claims: object) => ({ headers: { authorization: `Bearer ${jwt.sign(claims, "synthetic-unit-test-key")}` } }) as Request;
beforeEach(() => { verify.mockReset().mockReturnValue({ email, isAdmin: false }); });

describe("inference principal custody", () => {
  it("does not accept email headers or unsigned identity assertions", () => {
    expect(spiderclawInferenceActor({ headers: { "x-user-email": email } } as unknown as Request)).toBeNull();
    verify.mockReturnValue(null);
    expect(spiderclawInferenceActor(request({ email }))).toBeNull();
  });
  it("keeps the same email in distinct identity domains", () => {
    const legacy = spiderclawInferenceActor(request({ email }));
    const platform = spiderclawInferenceActor(request({ email, source: "platform", userId: 27 }));
    verify.mockReturnValue({ email, isAdmin: false, verifiedClerkUserId: "user_Synthetic" });
    const clerk = spiderclawInferenceActor(request({ email, source: "clerk" }));
    expect(new Set([legacy, platform, clerk]).size).toBe(3);
    expect(clerk).toBe("clerk:user_Synthetic");
  });
  it("uses the actual local-operator subject contract, not a missing installation field", () => {
    expect(spiderclawInferenceActor(request({ source: "platform", localOperator: true,
      sub: "00000000-0000-4000-8000-000000000001" }))).toBe("hub-operator:00000000-0000-4000-8000-000000000001");
  });
  it("uses the actual platform-account sub claim issued by generatePlatformToken", () => {
    expect(spiderclawInferenceActor(request({ source: "platform", email,
      sub: "00000000-0000-4000-8000-000000000099" }))).toBe("platform:00000000-0000-4000-8000-000000000099");
  });
  it("does not join installation owners with operators or silently adopt unknown issuers", () => {
    expect(spiderclawInferenceActor(request({ source: "platform", macOwner: true,
      sub: "owner-one", installationId: "installation-one" }))).toBe("hub-owner:installation-one:owner-one");
    expect(spiderclawInferenceActor(request({ source: "unknown", email }))).toBeNull();
    expect(spiderclawInferenceActor(request({ source: "platform", email }))).toBeNull();
    expect(spiderclawInferenceActor(request({ source: "clerk", email }))).toBeNull();
  });
});
