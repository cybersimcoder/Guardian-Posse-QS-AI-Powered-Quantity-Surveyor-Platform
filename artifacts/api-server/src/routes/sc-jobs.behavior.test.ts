import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", () => ({ pool: { query: vi.fn() } }));
import { nextRunAt } from "./sc-jobs.js";

afterEach(() => vi.useRealTimers());
describe("local job schedule calculations", () => {
  it("keeps a weekly run later today rather than skipping it for a week", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 24, 8, 0, 0));
    const next = nextRunAt("weekly", { weekday: 6, hour: 10, minute: 15 });
    expect(next.getDate()).toBe(24); expect(next.getHours()).toBe(10); expect(next.getMinutes()).toBe(15);
  });
  it("moves an elapsed weekly run to next week", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 24, 11, 0, 0));
    expect(nextRunAt("weekly", { weekday: 6, hour: 10, minute: 15 }).getDate()).toBe(31);
  });
  it("preserves the configured daily and interval schedules", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 24, 11, 0, 0));
    expect(nextRunAt("daily", { hour: 9, minute: 0 }).getDate()).toBe(25);
    expect(nextRunAt("interval_minutes", { minutes: 15 }).getTime() - Date.now()).toBe(900_000);
  });
});
