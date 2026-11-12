import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import type { Request } from "express";
import { SUPER_ADMINS } from "@workspace/admin-emails";

const sessions = vi.hoisted(() => new Map<string, { email: string; isAdmin: boolean }>());
vi.mock("../middleware/security.js", () => ({
  verifyToken: (token: string) => sessions.get(token) ?? null,
}));
import { canApproveAs, governanceApprovers, governanceApproverEmail } from "./governance-approvers.js";

function session(email: string, flags: Record<string, unknown> = {}): Request {
  const token = jwt.sign({ email, isAdmin: false, ...flags }, "unit-test-only-not-a-runtime-key");
  sessions.set(token, { email, isAdmin: false });
  return { headers: { authorization: `Bearer ${token}` } } as Request;
}

describe("governance super-admin authority", () => {
  beforeEach(() => sessions.clear());
  it("uses the canonical server roster rather than user-entered roles", () => {
    expect(governanceApprovers().map(row => row.email)).toEqual(SUPER_ADMINS.map(email => email.toLowerCase()));
    expect(canApproveAs(session("ordinary@example.test", { isAdmin: true, role: "superAdmin" }))).toBe(false);
  });
  it("permits every canonical super admin without impersonating another", () => {
    for (const email of SUPER_ADMINS) {
      const req = session(email, { source: "clerk", clerkUserId: "user_test" });
      expect(canApproveAs(req, email)).toBe(true);
      expect(canApproveAs(req, "someone-else@example.test")).toBe(false);
    }
  });
  it("preserves authenticated mailbox-OTP super-admin approval", () => {
    expect(governanceApproverEmail(session(SUPER_ADMINS[0]))).toBe(SUPER_ADMINS[0].toLowerCase());
  });
  it.each([
    { source: "platform", role: "superAdmin" },
    { localOperator: true },
    { macOwner: true },
  ])("never adopts local or installation identity as cloud human authority: %j", flags => {
    expect(canApproveAs(session(SUPER_ADMINS[0], flags))).toBe(false);
  });
  it("rejects anonymous and invalid sessions regardless of requested approver", () => {
    expect(canApproveAs({ headers: {} } as Request, SUPER_ADMINS[0])).toBe(false);
    expect(canApproveAs({ headers: { authorization: "Bearer invalid" } } as Request)).toBe(false);
  });
});
