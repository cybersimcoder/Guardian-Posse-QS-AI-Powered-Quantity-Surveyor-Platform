import React from "react";
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, waitFor, fireEvent } from "@testing-library/react";

vi.mock("@/lib/api", () => ({ API_BASE: "http://localhost:8080/api/" }));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useLocation: () => ["/loot-viewer", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

let platformRole = "superAdmin";
let platformStatus = 200;
let includePcap = false;
let downloadStatus = 200;
const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.endsWith("/platform/me")) {
    return {
      ok: platformStatus === 200,
      status: platformStatus,
      json: async () => ({ user: { role: platformRole } }),
    };
  }
  if (url.includes("/pcap/download/")) {
    return { ok: downloadStatus === 200, status: downloadStatus, blob: async () => new Blob(["fixture"]) };
  }
  if (url.endsWith("/loot/pcap/list")) {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        pcaps: includePcap
          ? [{ filename: "fixture.pcap", sizeBytes: 24, sha256: "a".repeat(64), capturedAt: "2026-01-01T00:00:00Z" }]
          : [],
      }),
    };
  }
  return {
    ok: true,
    status: 200,
    json: async () => ({ artifacts: [] }),
  };
});

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as unknown as Record<string, unknown>).IntersectionObserver =
      class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as unknown as Record<string, unknown>).ResizeObserver =
      class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView)
    Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  localStorage.clear();
  platformRole = "superAdmin";
  platformStatus = 200;
  includePcap = false;
  downloadStatus = 200;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("guardianposse-grid LootViewer — GP superadmin access", () => {
  it("renders a sign-in state without loading global records when no platform token exists", async () => {
    const { default: C } = await import("../LootViewer");
    render(React.createElement(C));
    expect(await screen.findByText("GP superadmin sign-in required")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in to the local Hub" }).getAttribute("href")).toBe("/platform-login");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads the global PCAP view only after platform/me confirms superadmin", async () => {
    localStorage.setItem("platform_token", "fixture-platform-token");
    const { default: C } = await import("../LootViewer");
    render(React.createElement(C));
    expect((await screen.findAllByText("PCAP Files")).length).toBeGreaterThan(0);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/api/loot/pcap/list",
      { headers: { Authorization: "Bearer fixture-platform-token" } },
    ));
    expect(screen.getByText(/Hub-local filesystem only/)).toBeTruthy();
  });

  it("shows forbidden state for a platform admin who is not a superadmin", async () => {
    localStorage.setItem("platform_token", "fixture-platform-token");
    platformRole = "admin";
    const { default: C } = await import("../LootViewer");
    render(React.createElement(C));
    expect(await screen.findByText("GP superadmin access required")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns to sign-in state when the platform session is unauthorized", async () => {
    localStorage.setItem("platform_token", "expired-platform-token");
    platformStatus = 401;
    const { default: C } = await import("../LootViewer");
    render(React.createElement(C));
    expect(await screen.findByText("GP superadmin sign-in required")).toBeTruthy();
    expect(localStorage.getItem("platform_token")).toBeNull();
  });

  it("returns to sign-in state when a PCAP byte request is unauthorized", async () => {
    localStorage.setItem("platform_token", "expired-platform-token");
    includePcap = true;
    downloadStatus = 401;
    const { default: C } = await import("../LootViewer");
    render(React.createElement(C));
    await screen.findByRole("button", { name: ".pcap" });
    fireEvent.click(screen.getByRole("button", { name: ".pcap" }));
    expect(await screen.findByText("GP superadmin sign-in required")).toBeTruthy();
    expect(localStorage.getItem("platform_token")).toBeNull();
  });
});