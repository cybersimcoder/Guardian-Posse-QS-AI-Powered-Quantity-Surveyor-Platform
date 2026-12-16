import { afterEach, expect, it, vi } from "vitest";
import { apiAuditJournalEnabled } from "./auditCaptureConfig.js";
afterEach(() => vi.unstubAllEnvs());
it.each([undefined, "", "1"])("activates durable capture by default: %s", value => {
  vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", value);
  expect(apiAuditJournalEnabled()).toBe(true);
});
it("retains the explicit legacy direct-delivery override", () => {
  vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "0");
  expect(apiAuditJournalEnabled()).toBe(false);
});
