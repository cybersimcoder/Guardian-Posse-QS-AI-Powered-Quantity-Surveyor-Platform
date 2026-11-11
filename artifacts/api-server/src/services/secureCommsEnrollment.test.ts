import { beforeEach, describe, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({
  rows: [] as Array<Record<string, string>>, backup: [] as Array<Record<string, string>>,
  auditFailure: false, active: true,
  admins: [{ email: "owner@alpha.test", role: "superuser", clerk_user_id: "owner-alpha", status: "active" },
    { email: "member@alpha.test", role: "member", clerk_user_id: "member-alpha", status: "active" },
    { email: "invite@alpha.test", role: "superuser", clerk_user_id: null, status: "pending" }],
  query: vi.fn(), release: vi.fn(),
}));
vi.mock("@workspace/admin-emails", () => ({
  ADMIN_EMAILS: ["platform@example.test"], SUPER_ADMINS: ["platform@example.test"],
}));
vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn(async () => ({})), connect: async () => ({ query: fixture.query, release: fixture.release }) },
}));
import { secureCommsEnrollments } from "./secureCommsEnrollment";
const owner = { clerkUserId: "owner-alpha", email: "owner@alpha.test" };
beforeEach(() => {
  fixture.rows = []; fixture.backup = []; fixture.auditFailure = false; fixture.active = true;
  fixture.admins[0].status = "active"; fixture.query.mockReset(); fixture.release.mockClear();
  fixture.query.mockImplementation(async (sql: string, values: string[] = []) => {
    if (sql === "BEGIN") fixture.backup = structuredClone(fixture.rows);
    if (sql === "ROLLBACK") fixture.rows = fixture.backup;
    if (sql.includes("SELECT p.slug")) return { rows: [], rowCount: values[0] === "alpha" ? 1 : 0 };
    if (sql.includes("SELECT id FROM white_label_workspace_members")) {
      return { rows: [], rowCount: values[0] === "alpha" && values[1] === "owner-alpha" &&
        values[2] === owner.email && fixture.active ? 1 : 0 };
    }
    if (sql.includes("SELECT LOWER(email)")) {
      return { rows: fixture.admins.filter(row => row.role === "superuser" && row.status === "active" && row.clerk_user_id) };
    }
    if (sql.includes("INSERT INTO secure_comms_enrollments")) {
      if (fixture.rows.some(row => row.scope_key === values[1] && row.principal_email === values[2])) return { rowCount: 0 };
      fixture.rows.push({ id: values[0], scope_key: values[1], principal_email: values[2], source_role: values[3],
        status: "pending_identity_and_credentials", created_at: "2026-10-24T12:00:00.000Z" });
      return { rowCount: 1 };
    }
    if (sql.includes("INSERT INTO secure_comms_enrollment_events") && fixture.auditFailure) throw Error("store unavailable");
    if (sql.includes("SELECT id,principal_email")) return { rows: fixture.rows.filter(row => row.scope_key === values[0]) };
    return { rows: [], rowCount: 0 };
  });
});
describe("pending-only secure comms enrollment custody", () => {
  it("separates platform records from workspace records", async () => {
    const platform = await secureCommsEnrollments({ kind: "platform" }, { clerkUserId: "platform", email: "platform@example.test" }, true);
    const workspace = await secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, true);
    expect(platform.enrollments.map(row => row.email)).toEqual(["platform@example.test"]);
    expect(workspace.enrollments.map(row => row.email)).toEqual([owner.email]);
    expect(workspace.activation).toBe("requires_verified_enclave_enrollment");
    expect(fixture.rows.every(row => row.status === "pending_identity_and_credentials")).toBe(true);
  });
  it("is idempotent and excludes invitations, members and unbound identities", async () => {
    const first = await secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, true);
    const second = await secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, true);
    expect(first.preparedCount).toBe(1); expect(second.preparedCount).toBe(0);
    expect(second.enrollments).toHaveLength(1);
  });
  it("does not grant a platform admin workspace membership", async () => {
    await expect(secureCommsEnrollments({ kind: "workspace", slug: "alpha" },
      { clerkUserId: "platform", email: "platform@example.test" }, true)).rejects.toMatchObject({ status: 403 });
    expect(fixture.rows).toHaveLength(0);
  });
  it("checks current membership inside the transaction", async () => {
    fixture.active = false;
    await expect(secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, true)).rejects.toMatchObject({ status: 403 });
    expect(fixture.rows).toHaveLength(0);
  });
  it("retains history while reflecting an ineligible source role", async () => {
    await secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, true);
    fixture.admins[0].status = "disabled";
    const result = await secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, false);
    expect(result.enrollments[0].sourceEligible).toBe(false);
    expect(fixture.rows).toHaveLength(1);
  });
  it("rolls back preparation when its audit write fails", async () => {
    fixture.auditFailure = true;
    await expect(secureCommsEnrollments({ kind: "workspace", slug: "alpha" }, owner, true)).rejects.toThrow("store unavailable");
    expect(fixture.rows).toHaveLength(0);
    expect(fixture.release).toHaveBeenCalled();
  });
});
