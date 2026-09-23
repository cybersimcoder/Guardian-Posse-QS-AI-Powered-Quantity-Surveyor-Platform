import { describe, expect, it } from "vitest";
import { isValidLocalTime, isValidTimeZone, localDateTime } from "./recruitingDailyBrief.js";

describe("recruiting daily brief scheduling", () => {
  it("uses the correct New York business date across midnight", () => {
    expect(localDateTime(new Date("2025-01-02T04:59:00.000Z")).date).toBe("2025-01-01");
    expect(localDateTime(new Date("2025-01-02T05:01:00.000Z")).date).toBe("2025-01-02");
  });

  it("handles a DST boundary without treating an adjacent day as due", () => {
    expect(localDateTime(new Date("2025-03-09T06:59:00.000Z")).time).toBe("01:59");
    expect(localDateTime(new Date("2025-03-09T07:01:00.000Z")).time).toBe("03:01");
  });

  it("validates configured times and IANA zones", () => {
    expect(isValidLocalTime("08:00")).toBe(true);
    expect(isValidLocalTime("8:00")).toBe(false);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("not/a-zone")).toBe(false);
  });

  it("treats a delayed tick after the configured minute as due", () => {
    const due = localDateTime(new Date("2025-01-02T15:45:00.000Z"), "America/New_York");
    expect(due.date).toBe("2025-01-02");
    expect(due.time >= "08:00").toBe(true);
  });

  it("uses the configured timezone rather than New York for calendar boundaries", () => {
    const instant = new Date("2025-01-02T04:30:00.000Z");
    expect(localDateTime(instant, "America/New_York").date).toBe("2025-01-01");
    expect(localDateTime(instant, "Europe/Berlin").date).toBe("2025-01-02");
  });
});