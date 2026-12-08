import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalHubAccountPanel } from "../LocalHubAccountPanel";
const state = vi.hoisted(() => ({
  user: null as { email: string; role: string } | null, loaded: true, setupComplete: false as boolean | null, error: null,
  refresh: vi.fn(), authenticate: vi.fn(), signOut: vi.fn(),
}));
const operatorMode = vi.hoisted(() => ({ enabled: false }));
vi.mock("@workspace/api-client-react", () => ({
  isLocalOperatorAccessEnabled: () => operatorMode.enabled,
  LocalAccountRecovery: () => <form aria-label="Local account recovery" />,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ localHub: state }) }));
beforeEach(() => { operatorMode.enabled = false; state.user = null; state.setupComplete = false; state.authenticate.mockReset().mockResolvedValue(undefined); });
afterEach(cleanup);
describe("explicit local administrator setup", () => {
  it("never creates an account merely by opening the page", () => {
    render(<LocalHubAccountPanel />);
    expect(screen.getByText(/Confirm this is the intended Hub/)).toBeTruthy();
    expect(state.authenticate).not.toHaveBeenCalled();
  });
  it("requires password confirmation before setup", () => {
    render(<LocalHubAccountPanel />);
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "TestPassword123" } });
    fireEvent.submit(screen.getByText("Create first local administrator").closest("form")!);
    expect(screen.getByRole("alert").textContent).toContain("Passwords do not match");
    expect(state.authenticate).not.toHaveBeenCalled();
  });
  it("submits setup only on explicit approval and clears password inputs", async () => {
    render(<LocalHubAccountPanel />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Operator" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "operator@example.test" } });
    for (const label of ["Password", "Confirm password"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: "TestPassword123" } });
    }
    fireEvent.submit(screen.getByText("Create first local administrator").closest("form")!);
    await waitFor(() => expect(state.authenticate).toHaveBeenCalledWith("setup", {
      name: "Operator", email: "operator@example.test", password: "TestPassword123",
    }));
    await waitFor(() => expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe(""));
  });
  it("uses the existing-account login when setup is complete", async () => {
    state.setupComplete = true;
    render(<LocalHubAccountPanel />);
    expect(screen.queryByLabelText("Name")).toBeNull();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "operator@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "TestPassword123" } });
    fireEvent.submit(screen.getByText("Sign in locally").closest("form")!);
    await waitFor(() => expect(state.authenticate).toHaveBeenCalledWith("login", {
      email: "operator@example.test", password: "TestPassword123",
    }));
  });
  it("does not offer setup if its status is unavailable", () => {
    state.setupComplete = null;
    render(<LocalHubAccountPanel />);
    expect(screen.queryByText("Create first local administrator")).toBeNull();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in locally" })).toBeTruthy();
    expect(state.authenticate).not.toHaveBeenCalled();
  });
  it("keeps fleet account verification optional when the local session is verified", () => {
    operatorMode.enabled = true;
    state.setupComplete = true;
    state.user = { email: "operator@example.test", role: "operator" };
    render(<LocalHubAccountPanel collapseVerifiedRecovery />);
    const toggle = screen.getByText("Verify or switch local account");
    const details = toggle.closest("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("form")).not.toBeNull();
    fireEvent.click(toggle);
    expect(details.open).toBe(true);
  });
  it("keeps first-administrator setup expanded when no local accounts exist even in operator mode", () => {
    operatorMode.enabled = true;
    state.setupComplete = false;
    state.user = { email: "operator@example.test", role: "operator" };
    render(<LocalHubAccountPanel collapseVerifiedRecovery />);
    expect(screen.getByText(/No local Hub administrator is set up yet/)).toBeTruthy();
    expect(screen.getByRole("form", { name: "Local account recovery" }).closest("details")).toBeNull();
  });
  it("keeps recovery visible when there is no verified operator session", () => {
    operatorMode.enabled = true;
    render(<LocalHubAccountPanel collapseVerifiedRecovery />);
    expect(screen.getByRole("form", { name: "Local account recovery" }).closest("details")).toBeNull();
  });
});