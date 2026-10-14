import { describe, expect, it } from "vitest";
import { crmClerkConfig } from "../clerk-config";

const testKey = `pk_test_${btoa("synthetic.clerk.accounts.dev$")}`;
const liveKey = `pk_live_${btoa("clerk.synthetic.example$")}`;
const base = { hostname: "kojie.works", configuredKey: liveKey, configuredProxy: "/api/__clerk", development: false, localOperator: false };

describe("CRM Clerk bootstrap matches the main platform", () => {
  it("selects the current production hostname and retains the managed same-origin proxy", () => {
    const config = crmClerkConfig(base);
    expect(config.publishableKey).toBe(`pk_live_${btoa("clerk.kojie.works$")}`);
    expect(config.proxyUrl).toBe("/api/__clerk");
  });
  it("does not direct preview script loading into the production-only proxy", () => {
    const config = crmClerkConfig({ ...base, hostname: "synthetic.replit.dev", configuredKey: testKey, development: true });
    expect(config.publishableKey).toBe(testKey);
    expect(config.proxyUrl).toBeUndefined();
  });
  it("preserves native local-operator mode and does not manufacture a Clerk configuration", () => {
    expect(crmClerkConfig({ ...base, localOperator: true })).toEqual({ publishableKey: undefined, proxyUrl: undefined });
    expect(crmClerkConfig({ ...base, configuredKey: undefined })).toEqual({ publishableKey: undefined, proxyUrl: undefined });
  });
});
