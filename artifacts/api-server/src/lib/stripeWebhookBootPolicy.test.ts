import { describe, expect, it } from "vitest";
import { mayReconcileStripeWebhookOnBoot } from "./stripeWebhookBootPolicy";
import { readFileSync } from "node:fs";

describe("shared Stripe webhook startup ownership", () => {
  it.each([undefined, "", "development", "test", "staging"])("does not let %s startup replace managed endpoints", environment => {
    expect(mayReconcileStripeWebhookOnBoot(environment)).toBe(false);
  });
  it("retains production reconciliation", () => {
    expect(mayReconcileStripeWebhookOnBoot("production")).toBe(true);
  });
  it("guards registration without removing migrations or read backfill", () => {
    const source = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
    expect(source).toContain("domains && mayReconcileStripeWebhookOnBoot(process.env.NODE_ENV)");
    expect(source).toContain("await runMigrations({ databaseUrl })");
    expect(source).toContain("stripeSync.syncBackfill()");
  });
});
