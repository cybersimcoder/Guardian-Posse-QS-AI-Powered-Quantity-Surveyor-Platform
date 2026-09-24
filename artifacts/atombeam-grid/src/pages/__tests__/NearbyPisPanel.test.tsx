import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NearbyPisPanel } from "../NearbyPisPanel";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: true }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const getToken = vi.fn(async () => "local-admin-token");

describe("local Mac Pi discovery", () => {
  it("labels Bonjour candidates unverified and opens the existing enrollment steps only on click", async () => {
    const begin = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        ok: true,
        source: "macos-bonjour",
        scannedAt: "2026-09-24T23:00:00.000Z",
        candidates: [{ instance: "Guardian Posse Pi", hostname: "pi-kitchen.local", port: 22, roleHint: "sovereign" }],
      }), { status: 200 }),
    );
    render(<NearbyPisPanel getToken={getToken} onBeginEnrollment={begin} />);
    expect(await screen.findByText("Guardian Posse Pi")).toBeInTheDocument();
    expect(screen.getByText(/advertised as sovereign \(unverified\)/)).toBeInTheDocument();
    expect(screen.getByText(/not proof of identity, enrollment, or online status/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/pi2/nearby", expect.objectContaining({
      headers: { Authorization: "Bearer local-admin-token" },
      cache: "no-store",
    }));
    expect(begin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /open enrollment steps/i }));
    expect(begin).toHaveBeenCalledTimes(1);
  });

  it("treats an empty local scan as no announcements, not an empty signed fleet", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      ok: true, source: "macos-bonjour", scannedAt: "2026-09-24T23:00:00.000Z", candidates: [],
    }), { status: 200 }));
    render(<NearbyPisPanel getToken={getToken} onBeginEnrollment={vi.fn()} />);
    expect(await screen.findByText(/No Pi announcements found/)).toBeInTheDocument();
    expect(screen.getByText(/You can still use Add a Pi/)).toBeInTheDocument();
  });

  it("reports a Mac-only scan denial instead of inventing local devices", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 409 }));
    render(<NearbyPisPanel getToken={getToken} onBeginEnrollment={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("installed Mac Hub");
    expect(screen.queryByRole("button", { name: /open enrollment steps/i })).not.toBeInTheDocument();
  });
});