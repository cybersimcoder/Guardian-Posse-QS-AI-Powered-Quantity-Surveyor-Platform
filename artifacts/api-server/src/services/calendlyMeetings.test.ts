import { describe, expect, it, vi } from "vitest";
import { listCalendlyMeetings } from "./calendlyMeetings.js";

const user = { uri: "https://api.calendly.com/users/test-owner", timezone: "America/New_York", scheduling_url: "https://calendly.com/test-operator" };
const event = { uri: "https://api.calendly.com/scheduled_events/test-event", name: "Power demonstration",
  start_time: "2026-10-28T14:00:00Z", end_time: "2026-10-28T14:30:00Z", status: "active",
  location: { type: "zoom", join_url: "https://zoom.us/j/example" } };
const query = { from: "2026-10-01T00:00:00Z", to: "2026-12-01T00:00:00Z" };
const now = new Date("2026-10-28T10:00:00Z");
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

function provider(overrides: { event?: Record<string, unknown>; invitees?: unknown; events?: unknown } = {}) {
  return vi.fn(async (path: string, _init?: RequestInit) => {
    if (path === "/users/me") return json({ resource: user });
    if (path.startsWith("/scheduled_events?")) return json(overrides.events ?? { collection: [overrides.event ?? event], pagination: { next_page_token: "next-opaque-page" } });
    if (path === "/scheduled_events/test-event/invitees?count=100")
      return json(overrides.invitees ?? { collection: [{ name: "Test Invitee", email: "invitee@example.com", status: "active", rescheduled: false }] });
    throw new Error("Unexpected request");
  });
}

describe("read-only Calendly meeting tracking", () => {
  it("resolves the connected owner, preserves invitees and page cursor, and only issues GET requests", async () => {
    const request = provider();
    const result = await listCalendlyMeetings({ ...query, pageToken: "opaque+token", user: "https://api.calendly.com/users/other-owner" }, { request, now });
    expect(result.meetings[0]).toMatchObject({ title: event.name, startTime: event.start_time, status: "active", invitees: [{ name: "Test Invitee", email: "invitee@example.com" }] });
    expect(result.nextPageToken).toBe("next-opaque-page");
    const params = new URL(request.mock.calls[1][0], "https://api.calendly.com").searchParams;
    expect(params.get("user")).toBe(user.uri);
    expect(params.get("page_token")).toBe("opaque+token");
    expect(params.get("status")).toBe("active");
    for (const [, init] of request.mock.calls) expect(init?.method).toBe("GET");
  });
  it("preserves explicit cancellations and rescheduled invitees without asserting attendance", async () => {
    const request = provider({ event: { ...event, status: "canceled", cancellation: { reason: "Rescheduled" } },
      invitees: { collection: [{ name: "Test", email: "test@example.com", status: "canceled", rescheduled: true }], pagination: { next_page_token: "more-invitees" } } });
    const result = await listCalendlyMeetings({ ...query, status: "canceled" }, { request, now });
    expect(result.meetings[0]).toMatchObject({ status: "canceled", cancellationReason: "Rescheduled", inviteesTruncated: true, invitees: [{ rescheduled: true, status: "canceled" }] });
  });
  it("rejects malformed or oversized windows before making provider requests", async () => {
    const request = provider();
    for (const bad of [{ from: "not-a-date" }, { ...query, to: query.from }, { from: "2020-01-01T00:00:00Z", to: query.to }, { status: "all" }])
      await expect(listCalendlyMeetings(bad, { request, now })).rejects.toMatchObject({ status: 400 });
    expect(request).not.toHaveBeenCalled();
  });
  it("does not follow a hostile upstream resource or render executable meeting links", async () => {
    const request = provider({ event: { ...event, uri: "https://attacker.example/secret" } });
    await expect(listCalendlyMeetings(query, { request, now })).rejects.toMatchObject({ status: 502 });
    expect(request).toHaveBeenCalledTimes(2);
    const safe = await listCalendlyMeetings(query, { request: provider({ event: { ...event, location: { join_url: "javascript:alert(1)" } } }), now });
    expect(safe.meetings[0].joinUrl).toBeNull();
  });
  it("does not turn failed invitee reads or malformed pages into an authoritative empty list", async () => {
    const request = provider({ invitees: { error: "bad data" } });
    await expect(listCalendlyMeetings(query, { request, now })).rejects.toMatchObject({ status: 502 });
    await expect(listCalendlyMeetings(query, { request: provider({ events: { collection: "invalid" } }), now })).rejects.toMatchObject({ status: 502 });
  });
  it("returns actionable authorization, rate-limit and offline failures without exposing provider bodies", async () => {
    for (const [status, expected] of [[401, 503], [403, 503], [429, 502], [500, 502]])
      await expect(listCalendlyMeetings(query, { request: async () => json({ private: "never expose" }, status), now }))
        .rejects.toMatchObject({ status: expected, message: expect.not.stringContaining("never expose") });
    await expect(listCalendlyMeetings(query, { request: async () => { throw new Error("private transport details"); }, now }))
      .rejects.toMatchObject({ status: 503, message: expect.not.stringContaining("private transport") });
  });
});
