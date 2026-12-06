import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ signedIn: true, loaded: true, read: vi.fn() }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  isLoaded: state.loaded, isSignedIn: state.signedIn, authSource: "clerk", userId: "synthetic",
}) }));
vi.mock("@/hooks/use-live-agent-activity", () => ({ useLiveAgentActivity: state.read }));
import { LiveAgentActivity } from "../LiveAgentActivity";

beforeEach(() => {
  state.signedIn = true; state.loaded = true;
  state.read.mockReset().mockReturnValue({ state: "loading", paused: false, isRefreshing: false,
    onTogglePause: vi.fn(), onRefresh: vi.fn() });
});
afterEach(cleanup);
it("does not mount activity transport for a signed-out user", () => {
  state.signedIn = false;
  render(<LiveAgentActivity />);
  expect(state.read).not.toHaveBeenCalled();
  expect(screen.queryByTestId("panel-agent-activity")).toBeNull();
});
it("waits for the authentication authority before mounting", () => {
  state.loaded = false;
  render(<LiveAgentActivity />);
  expect(state.read).not.toHaveBeenCalled();
});
it("shows the panel only inside a verified signed-in workspace", () => {
  render(<LiveAgentActivity />);
  expect(screen.getByTestId("panel-agent-activity")).toBeTruthy();
  expect(state.read).toHaveBeenCalled();
});
