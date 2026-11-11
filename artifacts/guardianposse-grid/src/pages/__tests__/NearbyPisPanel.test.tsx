import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NearbyPisPanel } from "../NearbyPisPanel";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: true }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const getToken = vi.fn(async () => "local-admin-token");

describe("local Mac Pi discovery", () => {
  it("shows a pre-enrollment candidate and a safe detail drawer before explicit Begin Add Pi", async () => {
    const begin = vi.fn();
    const scannedAt = new Date().toISOString();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        ok: true,
        source: "macos-bonjour",
        scannedAt,
        candidates: [{ instance: "Guardian Posse Pi", hostname: "pi-kitchen.local", port: 22, roleHint: "sovereign" }],
      }), { status: 200 }),
    );
    render(<NearbyPisPanel ownerSubject="owner-a" getToken={getToken} onBeginEnrollment={begin} />);
    expect(await screen.findByTestId("button-nearby-candidate-0")).toBeInTheDocument();
    expect(screen.getByText(/advertised as sovereign \(unverified\)/)).toBeInTheDocument();
    expect(screen.getByText(/not proof of identity, enrollment, or online status/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/nearby", expect.objectContaining({
      headers: { Authorization: "Bearer local-admin-token" },
      cache: "no-store",
    }));
    expect(begin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("button-nearby-candidate-0"));
    const drawer = screen.getByTestId("drawer-nearby-pi");
    expect(within(drawer).getByText("pi-kitchen.local")).toBeVisible();
    expect(within(drawer).getByText("22")).toBeVisible();
    expect(within(drawer).getByText(/http:\/\/IP\//)).toBeVisible();
    expect(within(drawer).getByText(/ssh -L 8765/)).toBeVisible();
    expect(drawer.querySelector('a[href*="pi-kitchen"]')).toBeNull();
    expect(begin).not.toHaveBeenCalled();
    fireEvent.click(within(drawer).getByRole("button", { name: /begin add pi/i }));
    expect(begin).toHaveBeenCalledWith(expect.objectContaining({ instance: "Guardian Posse Pi", roleHint: "sovereign" }), scannedAt);
  });

  it("treats an empty local scan as no announcements, not an empty signed fleet", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      ok: true, source: "macos-bonjour", scannedAt: new Date().toISOString(), candidates: [],
    }), { status: 200 }));
    render(<NearbyPisPanel ownerSubject="owner-a" getToken={getToken} onBeginEnrollment={vi.fn()} />);
    expect(await screen.findByText(/No Pi announcements found/)).toBeInTheDocument();
    expect(screen.getByText(/not required to use Add a Pi/)).toBeInTheDocument();
  });

  it("reports a Mac-only scan denial instead of inventing local devices", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 409 }));
    render(<NearbyPisPanel ownerSubject="owner-a" getToken={getToken} onBeginEnrollment={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("installed Mac Hub");
    expect(screen.queryByTestId("button-nearby-candidate-0")).not.toBeInTheDocument();
  });

  it("does not expose stale discovery as actionable, and clears candidates after auth failure", async () => {
    const begin = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true, source: "macos-bonjour", scannedAt: new Date(Date.now() - 180_000).toISOString(),
        candidates: [{ instance: "Old Pi", hostname: "untrusted.local", port: 8765, roleHint: null }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 403 }));
    render(<NearbyPisPanel ownerSubject="owner-a" getToken={getToken} onBeginEnrollment={begin} />);
    fireEvent.click(await screen.findByTestId("button-nearby-candidate-0"));
    expect(screen.getByTestId("status-nearby-stale")).toBeVisible();
    expect(screen.getByTestId("button-begin-add-nearby")).toBeDisabled();
    fireEvent.click(screen.getByTestId("button-close-nearby-details"));
    fireEvent.click(screen.getByTestId("button-scan-nearby"));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("admin Hub session"));
    expect(screen.queryByTestId("button-nearby-candidate-0")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(begin).not.toHaveBeenCalled();
  });

  it("drops the previous owner's nearby data during owner switch", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true, source: "macos-bonjour", scannedAt: new Date().toISOString(),
        candidates: [{ instance: "Owner A Pi", hostname: null, port: null, roleHint: null }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: true, source: "macos-bonjour", scannedAt: new Date().toISOString(), candidates: [],
      }), { status: 200 }));
    const begin = vi.fn();
    const { rerender } = render(<NearbyPisPanel ownerSubject="owner-a" getToken={getToken} onBeginEnrollment={begin} />);
    expect(await screen.findByText(/Owner A Pi/)).toBeVisible();
    rerender(<NearbyPisPanel ownerSubject="owner-b" getToken={getToken} onBeginEnrollment={begin} />);
    await waitFor(() => expect(screen.queryByText(/Owner A Pi/)).toBeNull());
    await screen.findByText(/No Pi announcements found/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});