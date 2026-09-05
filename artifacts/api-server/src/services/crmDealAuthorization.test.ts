import { describe, expect, it } from "vitest";
import { authorizeCrmDealMutation } from "./crmDealAuthorization.js";

describe("CRM deal resource authorization", () => {
  it("rejects a signed-in user from another tenant", () => {
    expect(authorizeCrmDealMutation({
      actorEmail: "other-tenant@example.test",
      isAdmin: false,
      dealOwnerEmail: "owner-tenant@example.test",
    })).toEqual({ allowed: false });
  });

  it("uses the persisted deal owner for tenant scope and permits admins", () => {
    expect(authorizeCrmDealMutation({
      actorEmail: "admin@example.test",
      isAdmin: true,
      dealOwnerEmail: "owner-tenant@example.test",
    })).toEqual({ allowed: true, tenantId: "guardian-crm/tenant/owner-tenant@example.test" });
  });
});