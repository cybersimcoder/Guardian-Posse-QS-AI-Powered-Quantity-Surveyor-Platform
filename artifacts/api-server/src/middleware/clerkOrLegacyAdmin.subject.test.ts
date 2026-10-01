import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";

const mocks = vi.hoisted(() => ({
  auth: { userId: null as string | null, sessionClaims: {} as Record<string, unknown> },
  getUser: vi.fn(),
  requireLegacy: vi.fn(),
}));
vi.mock("@clerk/express", () => ({
  getAuth: () => mocks.auth,
  clerkClient: { users: { getUser: mocks.getUser } },
}));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => true }));
vi.mock("./security.js", () => ({ requireAuth: mocks.requireLegacy }));
import { requireClerkAdminOrLegacyAuth } from "./clerkOrLegacyAdmin.js";

describe("Clerk administrator canonical subject", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { userId: null, sessionClaims: {} };
  });

  it("does not substitute a custom userId claim for the verified subject", async () => {
    mocks.auth.sessionClaims = { userId: "claimed-admin-subject" };
    const next = vi.fn();
    await requireClerkAdminOrLegacyAuth({} as Request, {} as Response, next);
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.requireLegacy).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("resolves only the canonical subject and a verified administrator address", async () => {
    mocks.auth = { userId: "canonical-subject", sessionClaims: { userId: "different-claim" } };
    mocks.getUser.mockResolvedValue({
      primaryEmailAddressId: "verified",
      emailAddresses: [{ id: "verified", emailAddress: "admin@example.test", verification: { status: "verified" } }],
    });
    const request = {} as Request;
    const next = vi.fn();
    await requireClerkAdminOrLegacyAuth(request, {} as Response, next);
    expect(mocks.getUser).toHaveBeenCalledWith("canonical-subject");
    expect((request as any).clerkUserId).toBe("canonical-subject");
    expect(mocks.requireLegacy).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });
});