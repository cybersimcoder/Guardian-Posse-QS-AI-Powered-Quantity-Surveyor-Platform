import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HubGovernanceCompatibility from "../HubGovernanceCompatibility";

const state = vi.hoisted(() => ({
  local: true,
  auth: { isLoaded: true, isSignedIn: false, authSource: "platform" },
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { get local() { return state.local; } } }));
vi.mock("@/components/MacHubEvidencePanel", () => ({
  MacHubEvidencePanel: () => <div data-testid="existing-mac-evidence">Existing protected evidence</div>,
}));
describe("older native Hub compatibility view", () => {
  afterEach(cleanup);
  beforeEach(() => {
    state.local = true;
    state.auth = { isLoaded: true, isSignedIn: false, authSource: "platform" };
  });
  it("requires the existing local account and exposes no project-registration controls", () => {
    render(<HubGovernanceCompatibility />);
    expect(screen.getByRole("link", { name: /Sign in with your existing local Hub account/ })
      .getAttribute("href")).toBe("/local-account");
    expect(screen.queryByTestId("existing-mac-evidence")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/does not install the newer local-project Governor adapter/)).toBeTruthy();
  });
  it("shows only existing evidence for a verified platform session", () => {
    state.auth.isSignedIn = true;
    render(<HubGovernanceCompatibility />);
    expect(screen.getByTestId("existing-mac-evidence")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("does not adopt hosted identity as Mac authority", () => {
    state.auth = { isLoaded: true, isSignedIn: true, authSource: "clerk" };
    render(<HubGovernanceCompatibility />);
    expect(screen.queryByTestId("existing-mac-evidence")).toBeNull();
  });
  it("labels hosted builds and pending local identity without reading evidence", () => {
    state.local = false;
    const view = render(<HubGovernanceCompatibility />);
    expect(screen.getByText(/Hosted identity does not authorize Mac evidence/)).toBeTruthy();
    view.unmount();
    state.local = true; state.auth.isLoaded = false;
    render(<HubGovernanceCompatibility />);
    expect(screen.getByRole("status").textContent).toContain("Checking the existing local account");
    expect(screen.queryByTestId("existing-mac-evidence")).toBeNull();
  });
});
