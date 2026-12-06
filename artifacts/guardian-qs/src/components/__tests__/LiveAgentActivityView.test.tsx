import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentActivityFeed } from "@workspace/api-client-react";
import { LiveAgentActivityView, type LiveAgentActivityViewProps } from "../LiveAgentActivityView";

afterEach(cleanup);
function fixture(): AgentActivityFeed {
  return {
    checkedAt: "2026-12-06T01:30:00Z", from: "2026-12-05T01:30:00Z",
    scope: "Your verified session on this API host", hasMore: true,
    entries: (["Jacob", "Jill", "SpiderClaw"] as const).map((agent, i) => ({
      id: `inference:${i}`, source: "inference", agent, title: `${agent}: recorded workflow`,
      summary: "A recorded output is not execution proof.", occurredAt: "2026-12-06T01:29:00Z",
      recordedAt: "2026-12-06T01:29:01Z", outcome: "output-recorded",
      evidenceRef: `inference-audit:${i}`, verification: "not-checked", durationMs: 15, governanceLinked: true,
    })),
    sources: [
      { id: "api-request", label: "Agent requests", state: "available", detail: "Scoped request records." },
      { id: "inference", label: "Retained execution", state: "unavailable", detail: "Readback temporarily unavailable." },
    ],
    limitations: ["Not every AI action is observable."],
  };
}
function mount(overrides: Partial<LiveAgentActivityViewProps> = {}) {
  const props: LiveAgentActivityViewProps = { feed: fixture(), state: "current", paused: false,
    isRefreshing: false, onTogglePause: vi.fn(), onRefresh: vi.fn(), onReconnect: vi.fn(), ...overrides };
  return { ...render(<LiveAgentActivityView {...props} />), props };
}
function expand() { fireEvent.click(screen.getByRole("button", { name: "Show records" })); }

describe("readable live activity panel", () => {
  it("keeps the activity summary and refresh controls visible without expanding", () => {
    const { props } = mount();
    expect(screen.getByRole("heading", { name: "Recorded agent activity" })).toBeTruthy();
    expect(screen.getByTestId("text-activity-latest").textContent).toBe("Jacob: recorded workflow");
    expect(screen.getByRole("status").textContent).toContain("5 seconds");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(props.onRefresh).toHaveBeenCalledOnce();
    expect(props.onTogglePause).toHaveBeenCalledOnce();
  });
  it("shows all three agents with bounds, gaps, timezone-bearing times and unverified references", () => {
    mount({ state: "stale" }); expand();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/latest 100 records within 24 hours/)).toBeTruthy();
    expect(screen.getByText(/Local Desktop and Pi records are not bridged/)).toBeTruthy();
    expect(screen.getByText(/Readback temporarily unavailable/)).toBeTruthy();
    expect(screen.getAllByText("Reference present, not verified")).toHaveLength(3);
    expect(screen.getAllByText("Not checked")).toHaveLength(3);
    expect(screen.getAllByText("Output recorded (execution not confirmed)")).toHaveLength(3);
    expect(screen.getByText(/More records exist beyond/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/checked .*(?:UTC|GMT|CST|EST|PST)/);
  });
  it("filters locally without inventing records for another agent", () => {
    mount(); expand();
    fireEvent.click(screen.getByRole("button", { name: "Jill" }));
    expect(screen.getByTestId("row-activity-inference:1")).toBeTruthy();
    expect(screen.queryByTestId("row-activity-inference:0")).toBeNull();
    expect(screen.queryByTestId("row-activity-inference:2")).toBeNull();
  });
  it.each(["loading", "unavailable", "session-error"] as const)("does not render old entries or an empty success for %s", state => {
    mount({ state }); expand();
    expect(screen.queryByTestId("row-activity-inference:0")).toBeNull();
    expect(screen.queryByText(/No records in this window/)).toBeNull();
  });
  it("keeps paused errors distinct and offers reconnect", () => {
    const { props } = mount({ state: "session-error", paused: true, feed: undefined });
    expect(screen.getByRole("status").textContent).toContain("Updates paused · Session needs reconnecting");
    fireEvent.click(screen.getByRole("button", { name: "Reconnect" }));
    expect(props.onReconnect).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(props.onTogglePause).toHaveBeenCalledOnce();
  });
  it("escapes report text rather than executing injected markup", () => {
    const feed = fixture();
    feed.entries[0].summary = "<img src=x onerror=alert(1)>";
    const { container } = mount({ feed }); expand();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });
});
