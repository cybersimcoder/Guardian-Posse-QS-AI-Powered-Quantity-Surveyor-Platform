import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalHubAccountPanel } from "../LocalHubAccountPanel";
const state = vi.hoisted(() => ({
  user: null, loaded: true, setupComplete: false as boolean | null, error: null,
  refresh: vi.fn(), authenticate: vi.fn(), signOut: vi.fn(),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ localHub: state }) }));
beforeEach(() => { state.setupComplete = false; state.authenticate.mockReset().mockResolvedValue(undefined); });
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
});