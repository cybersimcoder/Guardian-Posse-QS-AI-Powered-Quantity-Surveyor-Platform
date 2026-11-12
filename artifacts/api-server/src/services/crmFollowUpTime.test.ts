import { describe, expect, it } from "vitest";
import { followUpDueAt } from "./crmFollowUpTime.js";
import { crmFollowUpCreateInput, crmFollowUpPlanInput } from "./crmFollowUpInput.js";

describe("follow-up calendar and confirmation boundary", () => {
  it("skips weekends and preserves local time across DST", () => {
    expect(followUpDueAt(new Date("2026-10-30T17:00:00Z"), 1, "America/Chicago", "09:00").toISOString())
      .toBe("2026-11-02T15:00:00.000Z");
  });
  it("uses an explicit weekday-only calendar, not an implied holiday calendar", () => {
    expect(followUpDueAt(new Date("2026-11-10T17:00:00Z"), 1, "America/Chicago", "09:00").toISOString())
      .toBe("2026-11-11T15:00:00.000Z");
    expect(followUpDueAt(new Date("2026-11-06T12:00:00Z"), 1, "Pacific/Kiritimati", "09:00").toISOString())
      .toBe("2026-11-08T19:00:00.000Z");
  });
  it("rejects invalid zones, nonexistent local times and ambiguous local times", () => {
    expect(() => followUpDueAt(new Date("2026-11-03Z"), 1, "Not/AZone", "09:00")).toThrow();
    expect(() => followUpDueAt(new Date("2027-03-14T16:00:00Z"), 0, "America/Chicago", "02:30")).toThrow(/does not exist/);
    expect(() => followUpDueAt(new Date("2026-11-01T16:00:00Z"), 0, "America/Chicago", "01:30")).toThrow(/ambiguous/);
  });
  it("retains plan refinements when adding create idempotency and preview fields", () => {
    const plan = {
      contactId: 1, title: "Follow up", notes: "", anchorType: "confirmed_start", anchorId: null,
      anchorAt: "2026-11-03T12:00:00Z", confirmed: true, delayBusinessDays: 3,
      timezone: "America/Chicago", localTime: "09:00", companyHold: null,
    };
    expect(crmFollowUpPlanInput.safeParse(plan).success).toBe(true);
    expect(crmFollowUpCreateInput.safeParse({ ...plan, idempotencyKey: "4d18b795-fbb3-4651-a345-9cc43644fc8a", previewVersion: "a".repeat(64) }).success).toBe(true);
    expect(crmFollowUpCreateInput.safeParse({ ...plan, anchorId: 123, idempotencyKey: "4d18b795-fbb3-4651-a345-9cc43644fc8a", previewVersion: "a".repeat(64) }).success).toBe(false);
    expect(crmFollowUpPlanInput.safeParse({ ...plan, confirmed: false }).success).toBe(false);
    expect(crmFollowUpPlanInput.safeParse({ ...plan, localTime: "25:00" }).success).toBe(false);
  });
});
