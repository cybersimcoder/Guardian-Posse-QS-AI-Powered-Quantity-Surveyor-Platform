import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LocalHubAccess from "../LocalHubAccess";
import { AuthContext } from "@/lib/authContext";
import type { LocalHubSession } from "@/lib/localHubSession";

afterEach(cleanup);
describe("dedicated local account access", () => {
  const session = (setupComplete: boolean): LocalHubSession => ({
    user: null, loaded: true, setupComplete, error: null,
    refresh: vi.fn(), authenticate: vi.fn(), signOut: vi.fn(),
  });
  function show(localHub?: LocalHubSession) {
    render(<AuthContext.Provider value={{
      localHub, userEmail: "", signOut: vi.fn(), isLoaded: true,
      isSignedIn: false, apiSessionStatus: "error",
    }}><LocalHubAccess /></AuthContext.Provider>);
  }
  it("offers first administrator setup only for a server-confirmed empty Hub", () => {
    show(session(false));
    expect(screen.getByRole("button", { name: "Create first local administrator" })).toBeTruthy();
    expect(screen.getByText(/Cloud projects, recruiting, CRM and legal evidence/)).toBeTruthy();
  });
  it("offers existing-account login and a retry without recreating accounts", () => {
    const local = session(true);
    show(local);
    expect(screen.getByRole("button", { name: "Sign in locally" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Create first local administrator" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry local account check" }));
    expect(local.refresh).toHaveBeenCalledOnce();
  });
  it("does not offer a local account form in the cloud authority context", () => {
    show();
    expect(screen.getByText(/This build uses cloud Clerk identity/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign in locally" })).toBeNull();
  });
});