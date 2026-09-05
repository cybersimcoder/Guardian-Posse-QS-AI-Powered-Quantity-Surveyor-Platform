import { describe, expect, it } from "vitest";
import { canMutateFpeProject, fpeTenantScope } from "./fpeProjectAccess.js";

describe("FPE project mutation access", () => {
  it("rejects a signed-in actor from another tenant", () => {
    expect(canMutateFpeProject("other@example.test", false, "owner@example.test")).toBe(false);
  });

  it("allows the resource owner and a verified administrator", () => {
    expect(canMutateFpeProject("owner@example.test", false, "owner@example.test")).toBe(true);
    expect(canMutateFpeProject("admin@example.test", true, "owner@example.test")).toBe(true);
  });

  it("keeps unowned legacy projects admin-only and scopes tenants from ownership", () => {
    expect(canMutateFpeProject("owner@example.test", false, null)).toBe(false);
    expect(fpeTenantScope(17, "owner@example.test")).toBe("owner@example.test");
  });
});