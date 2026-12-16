import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ActivityLogView, type ActivityFeed } from "../ActivityLog";

vi.mock("wouter", () => ({
  Link: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement("a", { href, ...props }, children),
}));
afterEach(cleanup);

const feed: ActivityFeed = {
  generatedAt: "2026-12-05T00:00:00.000Z",
  routineCount24h: 12,
  limitation: "Read-only. Each line is a stored record.",
  entries: [
    { id: "audit:8", occurredAt: "2026-12-04T10:00:00.000Z", actor: "Agent", sentence: "Agent asked for approval to run an action. It was recorded.",
      result: "recorded", approval: "requested", record: { label: "Audit event #8", app: "qs", path: "/audit-evidence" } },
    { id: "spiderclaw:3", occurredAt: "2026-12-04T09:00:00.000Z", actor: "SpiderClaw", sentence: "SpiderClaw recorded a “heartbeat” receipt for Pi 1.",
      result: "recorded", approval: "not-shown", record: { label: "SpiderClaw receipt on Pi 1", app: "grid", path: "/spiderclaw-compliance" } },
  ],
  sources: [
    { id: "account-audit", label: "Your audit events", scope: "Your account only", state: "connected", detail: "1 recent record shown.", count: 1 },
    { id: "jacob-evidence", label: "Jacob evidence answers", scope: "Your account only", state: "not_connected", detail: "Not connected.", count: 0 },
  ],
};

describe("ActivityLog wording", () => {
  it("shows actor, plain-English sentence, approval wording and a link to the record", () => {
    render(<ActivityLogView state={{ kind: "ready", feed }} />);
    const row = screen.getByTestId("row-activity-audit:8");
    expect(within(row).getByText("Agent")).toBeTruthy();
    expect(within(row).getByText("Agent asked for approval to run an action. It was recorded.")).toBeTruthy();
    expect(within(row).getByText("Approval was requested")).toBeTruthy();
    const sc = screen.getByTestId("row-activity-spiderclaw:3");
    expect(within(sc).getByText("No approval step shown in this record")).toBeTruthy();
    expect(within(sc).getByRole("link", { name: "SpiderClaw receipt on Pi 1" }).getAttribute("href")).toBe("/spiderclaw-compliance");
    expect(screen.getByTestId("text-activity-routine").textContent).toContain("12 routine page views");
  });

  it("shows disconnected sources as not connected instead of hiding them", () => {
    render(<ActivityLogView state={{ kind: "ready", feed }} />);
    expect(within(screen.getByTestId("source-jacob-evidence")).getByText("Not connected")).toBeTruthy();
    expect(within(screen.getByTestId("source-account-audit")).getByText("Connected")).toBeTruthy();
  });

  it("does not claim nothing happened when only some sources could be read", () => {
    render(<ActivityLogView state={{ kind: "ready", feed: { ...feed, entries: [], routineCount24h: 0 } }} />);
    const empty = screen.getByTestId("text-activity-empty").textContent ?? "";
    expect(empty).toContain("may be incomplete");
    expect(empty).not.toMatch(/Jacob/);
    expect(screen.getByTestId("text-activity-coverage").textContent).toContain("1 of 2 sources");
    expect(screen.queryByTestId("text-activity-routine")).toBeNull();
  });

  it("says no activity can be shown when every source failed", () => {
    const sources = feed.sources.map(s => ({ ...s, state: "unavailable" as const }));
    render(<ActivityLogView state={{ kind: "ready", feed: { ...feed, entries: [], sources } }} />);
    expect(screen.getByTestId("text-activity-empty").textContent).toContain("none of the record sources could be read");
  });

  it("states an empty feed plainly when every source is connected", () => {
    const sources = feed.sources.map(s => ({ ...s, state: "connected" as const }));
    render(<ActivityLogView state={{ kind: "ready", feed: { ...feed, entries: [], sources } }} />);
    expect(screen.getByTestId("text-activity-empty").textContent).toBe("No records yet in the connected sources.");
    expect(screen.queryByTestId("text-activity-coverage")).toBeNull();
  });
});
