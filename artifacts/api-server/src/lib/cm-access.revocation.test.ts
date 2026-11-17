import type { Request } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  admins: new Set<string>(),
  native: null as null | { macOwner?: boolean; email: string; userId: string; role: string; name: string },
  localAllowed: false,
}));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: (email: string) => fixture.admins.has(email) }));
vi.mock("../middleware/security.js", () => ({
  verifyPlatformToken: () => fixture.native,
  localOperatorTokenRequestAllowed: () => fixture.localAllowed,
}));
import { hasCmProjectAccess } from "./cm-access.js";

const req = (email: string, admin = true) => ({
  verifiedEmail: email, verifiedIsAdmin: admin, headers: { authorization: "Bearer fixture" },
}) as unknown as Request;
const database = (account?: Record<string, unknown>) => ({
  select: vi.fn(() => ({ from: () => ({ where: () => ({ limit: async () => account ? [account] : [] }) }) })),
});

describe("CM current authority at each boundary", () => {
  beforeEach(() => {
    fixture.admins.clear();
    fixture.native = null;
    fixture.localAllowed = false;
  });
  it("rejects a formerly-admin account despite a true verified token claim", async () => {
    const sql = database();
    expect(await hasCmProjectAccess(req("former@example.invalid"), "owner@example.invalid", sql as any)).toBe(false);
    expect(sql.select).not.toHaveBeenCalled();
  });
  it("rechecks the current allowlist between admission and the transaction", async () => {
    const sql = database();
    const request = req("current@example.invalid");
    fixture.admins.add("current@example.invalid");
    expect(await hasCmProjectAccess(request, "owner@example.invalid", sql as any)).toBe(true);
    fixture.admins.delete("current@example.invalid");
    expect(await hasCmProjectAccess(request, "owner@example.invalid", sql as any)).toBe(false);
  });
  it("normalizes owner identities without granting unrelated projects", async () => {
    const sql = database();
    expect(await hasCmProjectAccess(req(" Owner@Example.Invalid ", false), "owner@example.invalid", sql as any)).toBe(true);
    expect(await hasCmProjectAccess(req("owner@example.invalid", false), "vm-local:another-subject", sql as any)).toBe(false);
  });
  it("does not turn an allowlisted email alone into an administrator", async () => {
    fixture.admins.add("current@example.invalid");
    expect(await hasCmProjectAccess(req("current@example.invalid", false), "other@example.invalid", database() as any)).toBe(false);
  });
  it("keeps the pinned native owner subject to loopback and current account state", async () => {
    fixture.native = { macOwner: true, email: "owner@local.invalid", userId: "installation-owner",
      role: "admin", name: "Installation owner" };
    const request = req(fixture.native.email);
    const active = database({ active: true, ...fixture.native });
    expect(await hasCmProjectAccess(request, "other@example.invalid", active as any)).toBe(false);
    fixture.localAllowed = true;
    expect(await hasCmProjectAccess(request, "other@example.invalid", active as any)).toBe(true);
    expect(await hasCmProjectAccess(request, "other@example.invalid",
      database({ active: false, ...fixture.native }) as any)).toBe(false);
    expect(await hasCmProjectAccess(request, "other@example.invalid",
      database({ active: true, ...fixture.native, role: "viewer" }) as any)).toBe(false);
  });
  it("never grants installation-operator claims native-owner authority", async () => {
    fixture.native = { macOwner: false, email: "device@local.invalid", userId: "device", role: "operator", name: "Device" };
    fixture.localAllowed = true;
    expect(await hasCmProjectAccess(req(fixture.native.email), "other@example.invalid", database() as any)).toBe(false);
  });
});
