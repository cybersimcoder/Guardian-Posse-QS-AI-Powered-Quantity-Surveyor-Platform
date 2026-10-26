import { describe, expect, it } from "vitest";
import { ADMIN_EMAILS } from "@workspace/admin-emails";
import { canSeeCommandMenu, verifiedLocalNavigationRole } from "./command-menu-access";

const local = (role = "admin") => ({
  authSource: "platform" as const, userEmail: "local-admin@example.org", userId: "local-1",
  isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" as const,
  localHub: { loaded: true, error: null, user: { id: "local-1", role } },
});

describe("Command menu identity boundaries", () => {
  it.each([
    { isLoaded: false }, { isSignedIn: false },
    { apiSessionStatus: "loading" as const }, { apiSessionStatus: "error" as const },
  ])("does not show hosted administrator controls before verification: %j", patch => {
    expect(canSeeCommandMenu({
      ...local(), authSource: "clerk", userEmail: ADMIN_EMAILS[0], ...patch,
    }, false)).toBe(false);
  });
  it.each(["admin", "superAdmin"])("shows verified native %s without a hosted admin email", role => {
    expect(canSeeCommandMenu(local(role), true)).toBe(true);
    expect(verifiedLocalNavigationRole(local(role))).toBe(role);
  });
  it.each(["viewer", "operator"])("does not promote native %s through a hosted email", role => {
    const auth = { ...local(role), userEmail: ADMIN_EMAILS[0] };
    expect(canSeeCommandMenu(auth, true)).toBe(false);
    expect(verifiedLocalNavigationRole(auth)).toBe(role);
  });
  it.each([
    { isLoaded: false },
    { isSignedIn: false },
    { apiSessionStatus: "loading" as const },
    { apiSessionStatus: "error" as const },
    { userId: "different-owner" },
    { localHub: { ...local().localHub, loaded: false } },
    { localHub: { ...local().localHub, error: "Session verification failed" } },
    { localHub: { ...local().localHub, user: null } },
    { localHub: undefined },
    { localHub: { ...local().localHub, user: { id: "local-1", role: "owner" } } },
    { authSource: undefined },
  ])("hides native Command without complete verified identity: %j", patch => {
    const auth = { ...local(), ...patch, userEmail: ADMIN_EMAILS[0] };
    expect(canSeeCommandMenu(auth, true)).toBe(false);
    expect(verifiedLocalNavigationRole(auth)).toBeNull();
  });
  it("preserves hosted email policy and ignores local role claims in a Clerk session", () => {
    const cloud = { ...local(), authSource: "clerk" as const };
    expect(canSeeCommandMenu(cloud, false)).toBe(false);
    expect(canSeeCommandMenu({ ...cloud, userEmail: ADMIN_EMAILS[0] }, false)).toBe(true);
    expect(verifiedLocalNavigationRole(cloud)).toBeNull();
  });
  it("never treats a platform session as a hosted administrator", () => {
    expect(canSeeCommandMenu(local("viewer"), false)).toBe(false);
    expect(canSeeCommandMenu(local(), false)).toBe(true);
  });
});
