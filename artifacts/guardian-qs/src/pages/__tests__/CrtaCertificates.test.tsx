import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CrtaCertificates from "../CrtaCertificates";

const mode = vi.hoisted(() => ({ offline: false }));
vi.mock("@/lib/authContext", () => ({ get isOfflineMode() { return mode.offline; } }));
vi.mock("@/components/HubGovernanceTelemetry", () => ({
  HubGovernanceTelemetry: () => <div data-testid="governor-live-feed" />,
}));
vi.mock("@/components/GpRelayTelemetry", () => ({
  GpRelayTelemetry: () => <div data-testid="gp-live-feed" />,
}));
vi.mock("@/components/LocalHubOperatorSession", () => ({
  LocalHubOperatorSession: ({ children }: { children: React.ReactNode }) =>
    <div data-testid="local-session-boundary">{children}</div>,
}));
afterEach(() => { cleanup(); mode.offline = false; });

describe("CRTA certificate navigation", () => {
  it("mounts both maintained feeds and never auto-selects a demo certificate", () => {
    render(<CrtaCertificates />);
    expect(screen.getByTestId("governor-live-feed")).toBeTruthy();
    expect(screen.getByTestId("gp-live-feed")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Verify issued certificate" })).toBeNull();
    expect(screen.getByText(/Opening this page issues no certificate/)).toBeTruthy();
  });
  it("opens the existing verifier only for a bounded issued receipt ID", () => {
    render(<CrtaCertificates />);
    const input = screen.getByLabelText("Issued receipt ID");
    fireEvent.change(input, { target: { value: "receipt:abc-123" } });
    expect(screen.getByRole("link", { name: "Verify issued certificate" }).getAttribute("href")).toBe("/attest/receipt%3Aabc-123");
    for (const value of ["demo", "DEMO", "../../demo", "<script>", ""]) {
      fireEvent.change(input, { target: { value } });
      expect(screen.queryByRole("link", { name: "Verify issued certificate" })).toBeNull();
    }
  });
  it("retains the native local-session boundary", () => {
    mode.offline = true;
    render(<CrtaCertificates />);
    expect(screen.getByTestId("local-session-boundary")).toBeTruthy();
    expect(screen.getByText(/configured local Hub API/)).toBeTruthy();
  });
  it("does not present hosted feeds as physical Mac evidence", () => {
    render(<CrtaCertificates />);
    expect(screen.queryByTestId("local-session-boundary")).toBeNull();
    expect(screen.getByText(/not physical Mac\/Pi evidence/)).toBeTruthy();
  });
});
