import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AgentActivityFeed } from "@workspace/api-client-react";
const s = vi.hoisted(() => ({
  session: { userEmail: "account@example.test", userId: "user_one", authSource: "clerk", apiSessionStatus: "ready",
    isSignedIn: true, apiSessionIdentity: "session_one" },
  hook: vi.fn(), refetch: vi.fn(),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => s.session }));
vi.mock("@/lib/api", () => ({ apiHeaders: () => ({ Authorization: "Bearer synthetic" }) }));
vi.mock("@workspace/api-client-react", () => ({
  useGetAgentActivityFeed: s.hook, getGetAgentActivityFeedQueryKey: (params: unknown) => ["activity", params],
}));
import HubActivityPage from "../HubActivityPage";
const feed: AgentActivityFeed = {
  checkedAt: "2026-12-04T12:00:00Z", from: "2026-12-03T12:00:00Z", scope: "Your verified session on this API host",
  entries: [{ id: "request:1", source: "api-request", agent: "Jacob", occurredAt: "2026-12-04T11:59:00Z",
    recordedAt: "2026-12-04T11:59:02Z", title: "Jacob: desktop conversation",
    summary: "The API responded. This is not proof of a device change.", outcome: "response-recorded",
    evidenceRef: "api-audit:1", verification: "not-checked", durationMs: 0, governanceLinked: false }],
  sources: [
    { id: "api-request", label: "Agent requests", state: "available", detail: "Retained request observations" },
    { id: "inference", label: "Agent results", state: "available", detail: "Retained execution observations" },
  ],
  hasMore: false, limitations: ["Not proof of complete capture."],
};
beforeEach(() => {
  s.session.apiSessionStatus = "ready";
  s.hook.mockReset().mockReturnValue({ data: feed, isFetching: false, isError: false, refetch: s.refetch });
  s.refetch.mockReset();
});
afterEach(cleanup);
it("renders real timestamps, readable records and evidence boundaries without a date-format exception", () => {
  render(<HubActivityPage />);
  expect(screen.getByText("Jacob: desktop conversation")).toBeTruthy();
  expect(screen.getByText("api-audit:1")).toBeTruthy();
  expect(screen.getAllByText(/not checked/i).length).toBeGreaterThan(0);
  expect(screen.getByText(/not a count of executions/)).toBeTruthy();
});
it("sends window changes, refresh and polling through the scoped real query contract", () => {
  render(<HubActivityPage />);
  fireEvent.click(screen.getByTestId("button-window-168"));
  expect(s.hook.mock.lastCall?.[0]).toEqual({ hours: 168, limit: 200 });
  const options = s.hook.mock.lastCall?.[1];
  expect(options.query).toMatchObject({ enabled: true, gcTime: 0, retry: false, refetchInterval: 5_000 });
  expect(options.query.queryKey).toContain(JSON.stringify(["clerk", "user_one", "session_one", undefined]));
  expect((screen.getByTestId("checkbox-poll") as HTMLInputElement).checked).toBe(true);
  expect(screen.queryByText("What this page cannot tell you")).toBeNull();
  fireEvent.click(screen.getByTestId("button-refresh"));
  expect(s.refetch).toHaveBeenCalledTimes(1);
});
it("distinguishes no filter matches from no retained records", () => {
  render(<HubActivityPage />);
  fireEvent.change(screen.getByTestId("input-search"), { target: { value: "does not match" } });
  expect(screen.getByText("No records match your filters.")).toBeTruthy();
  fireEvent.click(screen.getByTestId("button-clear-filters"));
  expect(screen.getByText("Jacob: desktop conversation")).toBeTruthy();
});
it("does not show stale records when the API session fails", () => {
  const view = render(<HubActivityPage />);
  s.session.apiSessionStatus = "error";
  view.rerender(<HubActivityPage />);
  expect(screen.queryByText("Jacob: desktop conversation")).toBeNull();
  expect(s.hook.mock.lastCall?.[1].query.enabled).toBe(false);
});
it("shows source outages as unknown history, not a healthy empty result", () => {
  s.hook.mockReturnValue({ data: { ...feed, entries: [],
    sources: feed.sources.map(source => ({ ...source, state: "unavailable" })) }, isFetching: false, isError: false });
  render(<HubActivityPage />);
  expect(screen.getByText(/history below is unknown/i)).toBeTruthy();
  expect(screen.queryByText(/No retained records in this window/)).toBeNull();
});
it("does not call reference answers or tool results model inferences", () => {
  s.hook.mockReturnValue({ data: { ...feed, entries: [{ ...feed.entries[0], source: "inference", outcome: "output-recorded",
    summary: "A deterministic reference answer was recorded. No model inference is claimed for this entry." }] },
    isFetching: false, isError: false });
  render(<HubActivityPage />);
  expect(screen.getAllByText("Result recorded").length).toBeGreaterThan(0);
  expect(screen.queryByText("Model output recorded")).toBeNull();
});
