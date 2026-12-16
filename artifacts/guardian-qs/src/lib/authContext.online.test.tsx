import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const identity = vi.hoisted(() => ({ userId: "user-a", sessionUserId: "user-a", sessionId: "session-a", signOut: vi.fn() }));
vi.mock("@clerk/react", () => ({
  useClerk: () => ({ signOut: identity.signOut, openSignIn: vi.fn() }),
  // Deliberately return a new getter each render: it must not cause an exchange loop.
  useAuth: () => ({ getToken: async () => "fixture-provider-token", sessionId: identity.sessionId,
    userId: identity.sessionUserId, isLoaded: true }),
  useUser: () => ({ isLoaded: true, user: { id: identity.userId, primaryEmailAddress: { emailAddress: "fixture@invalid.test" } } }),
}));
vi.mock("./hub-auth-mode", () => ({ hubAuth: { local: false, error: null } }));
vi.mock("./localHubSession", () => ({ useLocalHubSession: vi.fn() }));
import { AuthProvider, useAuth } from "./authContext";
import { clearHostedApiToken, getStoredToken, selectHostedApiIdentity } from "./api";
function Reader() {
  const auth = useAuth();
  return <><span data-testid="session-state">{auth.apiSessionStatus}</span>
    <button onClick={() => void Promise.all([auth.getApiToken?.(), auth.getApiToken?.()])}>Read twice</button>
    <button onClick={auth.signOut}>Sign out fixture</button></>;
}
const ui = () => <AuthProvider><Reader /></AuthProvider>;
const reply = (token: string, clerkUserId = identity.userId, clerkSessionId = identity.sessionId) =>
  new Response(JSON.stringify({ token, clerkUserId, clerkSessionId }));
beforeEach(() => {
  identity.userId = "user-a"; identity.sessionUserId = "user-a"; identity.sessionId = "session-a";
  identity.signOut.mockClear(); selectHostedApiIdentity(null); clearHostedApiToken();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); selectHostedApiIdentity(null); clearHostedApiToken(); });
describe("hosted API session coordinator", () => {
  it("coalesces polling without a rerender exchange loop and blocks cached access after sign-out", async () => {
    const send = vi.fn(async () => reply("fixture-api-a")); vi.stubGlobal("fetch", send);
    const view = render(ui());
    await waitFor(() => expect(screen.getByTestId("session-state").textContent).toBe("ready"));
    view.rerender(ui());
    fireEvent.click(screen.getByText("Read twice"));
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    expect(getStoredToken()).toBe("fixture-api-a");
    fireEvent.click(screen.getByText("Sign out fixture"));
    expect(getStoredToken()).toBeNull();
    fireEvent.click(screen.getByText("Read twice"));
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("never publishes an old exchange after an account switch", async () => {
    let resolve!: (value: Response) => void;
    const send = vi.fn().mockImplementationOnce(() => new Promise<Response>(done => { resolve = done; }))
      .mockImplementation(async () => reply("fixture-api-b"));
    vi.stubGlobal("fetch", send);
    const view = render(ui()); await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    identity.userId = identity.sessionUserId = "user-b"; identity.sessionId = "session-b";
    view.rerender(ui());
    await waitFor(() => expect(getStoredToken()).toBe("fixture-api-b"));
    resolve(reply("late-fixture-a"));
    await Promise.resolve(); await Promise.resolve();
    expect(getStoredToken()).toBe("fixture-api-b");
  });
  it("does not exchange while the SDK's user and session identity disagree", async () => {
    identity.sessionUserId = "another-user";
    const send = vi.fn(); vi.stubGlobal("fetch", send);
    render(ui());
    await waitFor(() => expect(screen.getByTestId("session-state").textContent).toBe("error"));
    expect(send).not.toHaveBeenCalled();
    expect(getStoredToken()).toBeNull();
  });
});
