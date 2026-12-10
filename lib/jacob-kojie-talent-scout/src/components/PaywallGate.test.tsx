import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PaywallGate } from "./PaywallGate";
import { API_BASE } from "../lib/api";

const clerk = vi.hoisted(() => ({
  isLoaded: true,
  session: {} as object | null,
  getToken: vi.fn().mockResolvedValue("raw-clerk-session-token"),
}));
vi.mock("@clerk/react", () => ({
  useSession: () => clerk,
}));
vi.mock("../lib/auth", () => ({
  authHeaders: () => ({ Authorization: "Bearer exchanged-api-jwt" }),
}));

const response = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

beforeEach(() => {
  clerk.isLoaded = true;
  clerk.session = { getToken: clerk.getToken };
  clerk.getToken.mockClear();
});

describe("workspace access verification", () => {
  it("uses the exchanged API JWT for subscription access, not a raw Clerk token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({
      hasAccess: true,
      isSubscribed: true,
      trialUsesRemaining: null,
      plans: [],
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(<PaywallGate productKey="talent-scout" incrementOnMount><div>Private workspace</div></PaywallGate>);

    expect(await screen.findByText("Private workspace")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${API_BASE}whop/access?productKey=talent-scout`);
    expect(init.credentials).toBe("include");
    expect(init.headers.Authorization).toBe("Bearer exchanged-api-jwt");
    expect(init.headers.Authorization).not.toContain("raw-clerk-session-token");
    expect(clerk.getToken).not.toHaveBeenCalled();
  });

  it("checks trial balance and consumes one use only after a valid access response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({
        hasAccess: true,
        isSubscribed: false,
        trialUsesRemaining: 5,
        plans: [],
      }))
      .mockResolvedValueOnce(response({
        hasAccess: true,
        isSubscribed: false,
        trialUsesRemaining: 4,
        plans: [],
      }));
    vi.stubGlobal("fetch", fetchMock);

    render(<PaywallGate productKey="talent-scout" incrementOnMount><div>Trial workspace</div></PaywallGate>);

    expect(await screen.findByText("Trial workspace")).toBeTruthy();
    expect(screen.getByText(/4 free uses remaining/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${API_BASE}whop/access?productKey=talent-scout`);
    expect(String(fetchMock.mock.calls[1][0])).toBe(`${API_BASE}whop/trial/use`);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: "POST",
      credentials: "include",
      body: JSON.stringify({ productKey: "talent-scout" }),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer exchanged-api-jwt",
      },
    });
    expect(clerk.getToken).not.toHaveBeenCalled();
  });

  it("keeps a real denial separate from an unavailable access check", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({
      hasAccess: false,
      isSubscribed: false,
      trialUsesRemaining: 0,
      plans: [],
    })));

    render(<PaywallGate productKey="talent-scout"><div>Private workspace</div></PaywallGate>);

    expect(await screen.findByText("Trial Complete")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Private workspace")).toBeNull();
  });

  it("stays loading until Clerk is ready, then shows retry on an auth/API failure", async () => {
    clerk.isLoaded = false;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ error: "auth_required" }, 401))
      .mockResolvedValueOnce(response({
        hasAccess: true,
        isSubscribed: true,
        trialUsesRemaining: null,
        plans: [],
      }));
    vi.stubGlobal("fetch", fetchMock);

    const view = render(<PaywallGate productKey="talent-scout"><div>Private workspace</div></PaywallGate>);
    expect(screen.getByRole("status", { name: "Checking workspace access" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    clerk.isLoaded = true;
    view.rerender(<PaywallGate productKey="talent-scout"><div>Private workspace</div></PaywallGate>);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Could not verify workspace access"));
    expect(screen.queryByText("Private workspace")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Retry access check" }));
    expect(await screen.findByText("Private workspace")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});