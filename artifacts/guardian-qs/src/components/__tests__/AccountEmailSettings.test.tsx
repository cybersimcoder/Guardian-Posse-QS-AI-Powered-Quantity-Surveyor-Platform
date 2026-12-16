import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { AccountEmailSettings } from "../AccountEmailSettings";

const state = vi.hoisted(() => ({
  authSource: "clerk" as string | undefined,
  isLoaded: true, isSignedIn: true,
  openAccountSettings: vi.fn() as (() => void) | undefined,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => state }));
afterEach(() => {
  cleanup();
  state.authSource = "clerk"; state.isLoaded = true; state.isSignedIn = true;
  state.openAccountSettings = vi.fn();
});
describe("self-service cloud email settings", () => {
  it("opens only the provider profile after a signed-in user's explicit click", () => {
    render(<AccountEmailSettings />);
    expect(state.openAccountSettings).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Manage sign-in email" }));
    expect(state.openAccountSettings).toHaveBeenCalledOnce();
    expect(screen.getByText(/does not migrate local Hub accounts or grant/)).toBeTruthy();
  });
  it.each(["platform", undefined])("does not adopt a local or unspecified authority: %s", authSource => {
    state.authSource = authSource;
    render(<AccountEmailSettings />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.openAccountSettings).not.toHaveBeenCalled();
    expect(screen.getByText(/Local Hub accounts are separate/)).toBeTruthy();
  });
  it("does not expose a callback while identity is loading", () => {
    state.isLoaded = false;
    render(<AccountEmailSettings />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.openAccountSettings).not.toHaveBeenCalled();
  });
  it.each(["", "/guardian-qs"])("preserves the mount in the signed-out sign-in link: %s", base => {
    state.isSignedIn = false;
    const location = memoryLocation({ path: `${base}/local-account` });
    render(<Router base={base} hook={location.hook}><AccountEmailSettings /></Router>);
    expect(screen.getByRole("link").getAttribute("href")).toBe(`${base}/sign-in`);
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.openAccountSettings).not.toHaveBeenCalled();
  });
  it("fails closed when a signed-in context has no provider opener", () => {
    state.openAccountSettings = undefined;
    render(<AccountEmailSettings />);
    expect(screen.getByRole("alert").textContent).toMatch(/unavailable/);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("reports a generic failure without exposing provider error details", () => {
    state.openAccountSettings = vi.fn(() => { throw Error("private provider details"); });
    render(<AccountEmailSettings />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("alert").textContent).toMatch(/could not open/);
    expect(screen.queryByText(/private provider details/)).toBeNull();
  });
  it("hides compact controls unless signed in with the hosted authority", () => {
    state.authSource = "platform";
    const { container } = render(<AccountEmailSettings compact />);
    expect(container.textContent).toBe("");
    expect(state.openAccountSettings).not.toHaveBeenCalled();
  });
});
