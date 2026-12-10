import type { Request, Response } from "express";
import { afterAll, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => {
  vi.stubEnv("SESSION_SECRET", "synthetic-cm-revocation-session-fixture-not-a-deployment-key");
  return { current: new Set(["revocable@example.invalid"]) };
});
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => fixture.current.has(email),
  isSuperAdminEmail: () => false,
}));
import { generateToken, requireAuth } from "../middleware/security.js";
import { hasCmProjectAccess } from "./cm-access.js";

afterAll(() => vi.unstubAllEnvs());
describe("CM formerly-admin session regression", () => {
  it("authenticates an unexpired token but removes its cross-project authority immediately", async () => {
    const token = generateToken("revocable@example.invalid", true);
    const request = { headers: { authorization: `Bearer ${token}` } } as Request;
    const response = { status: vi.fn(), json: vi.fn() } as unknown as Response;
    const next = vi.fn();
    requireAuth(request, response, next);
    expect(next).toHaveBeenCalledOnce();
    expect((request as any).verifiedIsAdmin).toBe(true);
    const neverQuery = { select: vi.fn(() => { throw Error("unexpected account lookup"); }) };
    expect(await hasCmProjectAccess(request, "another-owner@example.invalid", neverQuery as any)).toBe(true);
    fixture.current.delete("revocable@example.invalid");
    expect(await hasCmProjectAccess(request, "another-owner@example.invalid", neverQuery as any)).toBe(false);
    expect(await hasCmProjectAccess(request, "revocable@example.invalid", neverQuery as any)).toBe(true);
    expect(neverQuery.select).not.toHaveBeenCalled();
  });
});
