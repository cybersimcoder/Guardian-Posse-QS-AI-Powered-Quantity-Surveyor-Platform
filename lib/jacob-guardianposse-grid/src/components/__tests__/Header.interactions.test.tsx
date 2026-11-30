import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Header } from "../Header";
vi.mock("../BreadcrumbBar", () => ({ default: () => null }));
vi.mock("@clerk/react", () => ({ useUser: () => ({ isSignedIn: false }), useClerk: () => ({ openSignIn: vi.fn(), openSignUp: vi.fn() }) }));
afterEach(cleanup);

describe("Grid navigation interactions", () => {
  it("opens desktop groups by click, closes with Escape and returns focus", () => {
    render(<Header />);
    const install = screen.getByTestId("button-nav-install");
    expect(install.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(install);
    expect(install.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("link-nav-installer-pi").getAttribute("href")).toContain("/installer-pi");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(install.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(install);
  });
  it("traps focus in the mobile drawer, restores focus and unlocks scrolling", () => {
    render(<Header />);
    const trigger = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(trigger);
    const drawer = screen.getByRole("dialog", { name: "Grid navigation" });
    const close = within(drawer).getByRole("button", { name: "Close navigation menu" });
    expect(document.activeElement).toBe(close);
    expect(document.body.style.overflow).toBe("hidden");
    const buttons = within(drawer).getAllByRole("button");
    const last = buttons[buttons.length - 1];
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    expect(within(drawer).getByText("Receipt Ledger").closest("a")?.getAttribute("href")).toContain("/receipts");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe("");
  });
});
