import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "../authContext";

const state = vi.hoisted(() => ({
  local: false, loaded: true, signedIn: true, sessionUserId: "synthetic-cloud",
  openProfile: vi.fn(), getToken: vi.fn().mockResolvedValue(null),
  clerkHook: vi.fn(), localUser: { id: "synthetic-local", email: "local@example.test", role: "viewer" },
}));
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { get local() { return state.local; } } }));
vi.mock("@/lib/localHubSession", () => ({
  useLocalHubSession: () => ({
    user: state.localUser, loaded: true, error: null, signOut: vi.fn(),
  }),
}));
vi.mock("@clerk/react", () => ({
  useClerk: () => {
    state.clerkHook();
    return { signOut: vi.fn(), openUserProfile: state.openProfile };
  },
  useAuth: () => ({
    getToken: state.getToken, isLoaded: state.loaded,
    userId: state.signedIn ? state.sessionUserId : null,
    sessionId: state.signedIn ? "synthetic-session" : null,
  }),
  useUser: () => ({
    isLoaded: state.loaded,
    user: state.signedIn ? { id: "synthetic-cloud", primaryEmailAddress: { emailAddress: "cloud@example.test" } } : null,
  }),
}));
function Consumer() {
  const auth = useAuth();
  return <div>
    <span>{auth.authSource}</span>
    {auth.openAccountSettings && <button onClick={auth.openAccountSettings}>Open profile fixture</button>}
  </div>;
}
afterEach(() => {
  cleanup(); vi.clearAllMocks();
  state.local = false; state.loaded = true; state.signedIn = true; state.sessionUserId = "synthetic-cloud";
});
describe("account settings authority bridge", () => {
  it("delegates an explicit signed-in click to Clerk without an email or role payload", () => {
    render(<AuthProvider><Consumer /></AuthProvider>);
    expect(state.openProfile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open profile fixture" }));
    expect(state.openProfile).toHaveBeenCalledExactlyOnceWith();
  });
  it("has no profile opener before sign-in", () => {
    state.signedIn = false;
    render(<AuthProvider><Consumer /></AuthProvider>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.openProfile).not.toHaveBeenCalled();
  });
  it("has no profile opener before identity is loaded", () => {
    state.loaded = false;
    render(<AuthProvider><Consumer /></AuthProvider>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.openProfile).not.toHaveBeenCalled();
  });
  it("has no profile opener while the SDK user and session identities disagree", () => {
    state.sessionUserId = "another-synthetic-cloud";
    render(<AuthProvider><Consumer /></AuthProvider>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.openProfile).not.toHaveBeenCalled();
  });
  it("does not call Clerk or expose cloud management to a local Hub account", async () => {
    state.local = true;
    // Auth mode is captured at module initialization, just as it is in a build.
    // Reload both the provider and its consumer context after selecting local.
    vi.resetModules();
    const { AuthProvider: LocalProvider, useAuth: useLocalAuth } = await import("../authContext");
    function LocalConsumer() {
      const auth = useLocalAuth();
      return <div>
        <span>{auth.authSource}</span>
        {auth.openAccountSettings && <button onClick={auth.openAccountSettings}>Open profile fixture</button>}
      </div>;
    }
    render(<LocalProvider><LocalConsumer /></LocalProvider>);
    expect(screen.getByText("platform")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.clerkHook).not.toHaveBeenCalled();
    expect(state.openProfile).not.toHaveBeenCalled();
  });
});
