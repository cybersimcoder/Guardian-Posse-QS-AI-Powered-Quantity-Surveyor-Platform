import { describe, expect, it } from "vitest";
import { crmClerkConfig } from "../clerk-config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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
  it("preserves an explicitly configured live key in preview rather than inventing a preview Clerk host", () => {
    const config = crmClerkConfig({ ...base, hostname: "synthetic.replit.dev", development: true });
    expect(config.publishableKey).toBe(liveKey);
    expect(config.proxyUrl).toBeUndefined();
    expect(config.publishableKey).not.toBe(`pk_live_${btoa("clerk.synthetic.replit.dev$")}`);
  });
  it("keeps direct-key preview apps and the API aligned without replacing baseline auth resolvers", () => {
    for (const app of ["ai-governance-evidence", "guardianposse-grid", "kojie-tools", "kojie-talent-scout"]) {
      const source = readFileSync(resolve("..", app, "src/App.tsx"), "utf8");
      expect(source, app).toMatch(/import\.meta\.env\.DEV \? (?:configured(?:Clerk(?:Pub)?Key|Key)|import\.meta\.env\.VITE_CLERK_PUBLISHABLE_KEY) : publishableKeyFromHost/);
    }
    const api = readFileSync(resolve("../api-server/src/app.ts"), "utf8");
    expect(api.match(/publishableKey: process\.env\.NODE_ENV === "development" \? process\.env\.CLERK_PUBLISHABLE_KEY : publishableKeyFromHost/g)).toHaveLength(2);
    // Current master deliberately gives QS managed/direct transport selection
    // and Composer strict multi-app issuer/origin validation. Do not require
    // their older inline ternary or change those policies to satisfy a fixture.
    const qs = readFileSync(resolve("../guardian-qs/src/App.tsx"), "utf8");
    expect(qs).toContain("resolveHostedClerkConfig({");
    expect(qs).toContain("development: import.meta.env.DEV");
    expect(qs).toContain("key => publishableKeyFromHost(window.location.hostname, key)");
    const composer = readFileSync(resolve("../sovereign-wl-composer/src/App.tsx"), "utf8");
    expect(composer).toContain("resolveComposerPublishableKey({");
    expect(composer).toContain("multiAppIssuer: env.VITE_GP_MULTI_APP_CLERK_ISSUER");
    expect(composer).toContain("}, publishableKeyFromHost, window.location.hostname)");
  });
  it("preserves native local-operator mode and does not manufacture a Clerk configuration", () => {
    expect(crmClerkConfig({ ...base, localOperator: true })).toEqual({ publishableKey: undefined, proxyUrl: undefined });
    expect(crmClerkConfig({ ...base, configuredKey: undefined })).toEqual({ publishableKey: undefined, proxyUrl: undefined });
  });
});
