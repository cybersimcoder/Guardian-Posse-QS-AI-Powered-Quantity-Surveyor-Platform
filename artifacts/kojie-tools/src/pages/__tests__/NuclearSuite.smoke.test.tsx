import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NUCLEAR_SUITE_TOOLS } from "../../lib/nuclearSuiteCatalog";

const state = vi.hoisted(() => ({
  provider: false,
  signedIn: false,
  active: false,
  checkout: vi.fn(),
  portal: vi.fn(),
  authCalls: vi.fn(),
}));

vi.mock("@clerk/react", () => ({
  useUser: () => {
    state.authCalls();
    if (!state.provider) throw new Error("Missing ClerkProvider");
    return { user: { primaryEmailAddress: { emailAddress: "fixture@example.invalid" } } };
  },
  SignInButton: ({ children, fallbackRedirectUrl }: any) =>
    <div data-testid="signin" data-return-url={fallbackRedirectUrl}>{children}</div>,
  SignUpButton: ({ children, fallbackRedirectUrl }: any) =>
    <div data-testid="signup" data-return-url={fallbackRedirectUrl}>{children}</div>,
}));
vi.mock("../../hooks/useNuclearBilling", () => ({
  useNuclearBilling: () => {
    state.authCalls();
    if (!state.provider) throw new Error("Missing ClerkProvider");
    return {
      isLoaded: true, isSignedIn: state.signedIn,
      entitlement: { status: state.active ? "active" : "inactive", plan: "monthly" },
      checkout: state.checkout, openPortal: state.portal,
      checkoutLoading: null, portalLoading: false, plans: [], actionError: null,
    };
  },
}));

import NuclearSuite from "../NuclearSuite";

afterEach(() => {
  cleanup();
  state.provider = false;
  state.signedIn = false;
  state.active = false;
  vi.clearAllMocks();
});

describe("Nuclear Suite account boundary", () => {
  it("renders the public catalogue without invoking provider-dependent hooks", () => {
    render(<NuclearSuite />);
    expect(screen.getByRole("heading", { name: "Kojie Nuclear Calculator Suite" })).toBeTruthy();
    expect(screen.getByText(/sign-in and billing are not configured/)).toBeTruthy();
    expect(state.authCalls).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Sign In" })).toBeNull();
    expect(state.checkout).not.toHaveBeenCalled();
    expect(state.portal).not.toHaveBeenCalled();
  });

  it("keeps every curated calculator link available without an account", () => {
    render(<NuclearSuite hostedAccountAvailable={false} />);
    for (const tool of NUCLEAR_SUITE_TOOLS) {
      const heading = screen.getByRole("heading", { name: tool.label });
      expect(heading.closest("a")?.getAttribute("href")).toContain(tool.path);
    }
    expect(screen.getByRole("link", { name: "Guardian QS sign-in settings" }).getAttribute("href"))
      .toBe("/account/email");
  });

  it("retains configured hosted sign-in with a calculator-mount return path", () => {
    state.provider = true;
    render(<NuclearSuite hostedAccountAvailable />);
    expect(screen.getByRole("button", { name: "Sign In" })).toBeTruthy();
    expect(screen.getByTestId("signin").getAttribute("data-return-url"))
      .toBe(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/nuclear-suite`);
    expect(screen.getByTestId("signup").getAttribute("data-return-url"))
      .toBe(screen.getByTestId("signin").getAttribute("data-return-url"));
    expect(state.checkout).not.toHaveBeenCalled();
  });

  it("does not enable checkout without configured plans for a hosted account", () => {
    state.provider = true;
    state.signedIn = true;
    render(<NuclearSuite hostedAccountAvailable />);
    expect((screen.getByRole("button", { name: /Monthly/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /Annual/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(state.checkout).not.toHaveBeenCalled();
  });

  it("preserves the hosted active-plan billing view without opening the portal", () => {
    state.provider = true;
    state.signedIn = true;
    state.active = true;
    render(<NuclearSuite hostedAccountAvailable />);
    expect(screen.getByRole("button", { name: "Manage Billing & Receipts" })).toBeTruthy();
    expect(screen.getByText("fixture@example.invalid")).toBeTruthy();
    expect(state.portal).not.toHaveBeenCalled();
  });
});
