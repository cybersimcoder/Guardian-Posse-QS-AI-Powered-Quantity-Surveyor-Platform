import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import DesktopConnect, { normalizeDesktopHubUrl } from "../DesktopConnect";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

describe("desktop Hub address validation", () => {
  it.each([
    [" http://127.0.0.1:18080/ ", "http://127.0.0.1:18080/api"],
    ["http://[::1]:18080/api/", "http://[::1]:18080/api"],
    ["http://localhost:8080/api", "http://localhost:8080/api"],
    ["https://localhost/api", "https://localhost/api"],
    ["https://hub.example/prefix/api/", "https://hub.example/prefix/api"],
    ["https://hub.example", "https://hub.example/api"],
  ])("normalizes %s", (input, url) => {
    expect(normalizeDesktopHubUrl(input)).toEqual({ ok: true, url });
  });

  it.each(["", "localhost", "file:///etc/passwd", "http://10.0.0.2:8080/api",
    "https://user:secret@hub.example/api", "https://hub.example/api?token=private",
    "https://hub.example/api#private", "http://localhost:5173/api", "http://localhost:5176/api",
    "https://hub.example/api/api", "https://hub.example/workspace", "https://hub.example/api?", "x".repeat(1001),
  ])("rejects unsafe or non-API input %s", input => {
    expect(normalizeDesktopHubUrl(input).ok).toBe(false);
  });
});

describe("guided desktop setup", () => {
  it("prepares an address-only native handoff without probing or granting approval", () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    render(<DesktopConnect />);
    expect(screen.queryByRole("link", { name: "Open installed Jacob" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Hub API address"), { target: { value: "https://hub.example/api" } });
    fireEvent.click(screen.getByRole("button", { name: "Prepare address" }));
    const link = screen.getByRole("link", { name: "Open installed Jacob" });
    const handoff = new URL(link.getAttribute("href")!);
    expect(handoff.protocol).toBe("jacob-agent:");
    expect(handoff.hostname).toBe("connect-hub");
    expect([...handoff.searchParams]).toEqual([["hub", "https://hub.example/api"]]);
    expect(screen.getByText("Pending, not connected")).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
    // Editing a prepared target must remove the old actionable handoff.
    fireEvent.change(screen.getByLabelText("Hub API address"), { target: { value: "http://remote.example/api" } });
    expect(screen.queryByRole("link", { name: "Open installed Jacob" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Prepare address" }));
    expect(screen.getByTestId("text-hub-error").textContent).toContain("HTTPS");
    expect(request).not.toHaveBeenCalled();
  });

  it("distinguishes optional owner-approved remote reading from loopback pairing and live acceptance", () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    render(<DesktopConnect />);
    expect(screen.getByText(/A two-minute single-use challenge/).textContent).toContain("one-hour reader");
    expect(screen.getByText(/live readback requires separate approval/).textContent).toContain("does not enroll devices");
    expect(screen.getByText(/Remote SpiderClaw reading is optional/).textContent).toContain("disabled by default");
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps advanced Fabric and evidence links within the router deployment prefix", () => {
    window.history.replaceState(null, "", "/guardian-qs/desktop-connect");
    render(<Router base="/guardian-qs"><DesktopConnect /></Router>);
    expect(screen.getByTestId("link-connection-fabric").getAttribute("href")).toBe("/guardian-qs/connection-fabric");
    expect(screen.getByTestId("link-audit-evidence").getAttribute("href")).toBe("/guardian-qs/audit-evidence");
    expect(screen.getByTestId("link-desktop-setup").getAttribute("href")).toBe("/guardian-qs/lsoa-desktop-agent/");
  });

  it("gives a manual fallback when copying is blocked", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error("blocked")) } });
    render(<DesktopConnect />);
    fireEvent.click(screen.getByRole("button", { name: "Prepare address" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy Hub address" }));
    expect(await screen.findByText(/Copy was blocked/)).toBeTruthy();
  });

  it("connects to a Hub via POST /lsoa/session when the user explicitly clicks Connect to Hub", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body ?? "{}")) as { sessionId?: string };
      return new Response(JSON.stringify({
        ok: true,
        session: { session_id: payload.sessionId },
        relayCredential: "A".repeat(43),
      }), { status: 200 });
    }));
    render(<DesktopConnect />);
    fireEvent.click(screen.getByTestId("button-use-this-hub"));
    fireEvent.click(screen.getByTestId("button-connect-hub"));
    expect(await screen.findByText("Connected to Hub")).toBeTruthy();
    expect(screen.getByTestId("text-connected-details").textContent).toContain("Relay credential issued");
    expect(screen.getByTestId("link-open-monitor").getAttribute("href")).toBe("/lsoa-dashboard");
    fireEvent.click(screen.getByTestId("button-disconnect-hub"));
    expect(screen.getByText("Pending, not connected")).toBeTruthy();
  });
});
