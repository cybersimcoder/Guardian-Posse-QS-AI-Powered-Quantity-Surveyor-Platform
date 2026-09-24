import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route, Router as WouterRouter } from "wouter";
import { LocalHubAuthGate } from "./App";
import PlatformLogin from "./pages/PlatformLogin";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: false }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("local Hub protected page", () => {
  it("does not authorize a token merely because it is present", async () => {
    window.history.replaceState({}, "", "/pi-fleet");
    localStorage.setItem("platform_token", "unverified-token");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 }),
    );

    render(
      <WouterRouter>
        <LocalHubAuthGate><div>Protected Pi Fleet page</div></LocalHubAuthGate>
      </WouterRouter>,
    );

    expect(await screen.findByRole("link", { name: "Sign in to the local Hub" })).toBeInTheDocument();
    expect(screen.queryByText("Protected Pi Fleet page")).not.toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledWith("/api/platform/me", {
      headers: { Authorization: "Bearer unverified-token" },
    });
  });

  it("renders the protected page after the Hub validates the session", async () => {
    window.history.replaceState({}, "", "/pi-fleet");
    localStorage.setItem("platform_token", "valid-token");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ user: { id: "operator-1", role: "operator" } }), { status: 200 }),
    );

    render(
      <WouterRouter>
        <LocalHubAuthGate><div>Protected Pi Fleet page</div></LocalHubAuthGate>
      </WouterRouter>,
    );

    expect(await screen.findByText("Protected Pi Fleet page")).toBeInTheDocument();
  });
});

it("returns to Pi Fleet after local Hub sign-in", async () => {
  window.history.replaceState({}, "", "/platform-login");
  sessionStorage.setItem("local-hub-return-path", "/pi-fleet");
  localStorage.setItem("platform_token", "valid-token");
  vi.spyOn(globalThis, "fetch").mockImplementation(async input => {
    const path = String(input);
    return new Response(JSON.stringify(
      path.endsWith("/platform/me")
        ? { user: { id: "operator-1", role: "admin" } }
        : { setupComplete: true, deploymentName: "Local Hub" },
    ), { status: 200 });
  });

  render(
    <WouterRouter>
      <Route path="/platform-login" component={PlatformLogin} />
      <Route path="/pi-fleet"><div>Returned to Pi Fleet</div></Route>
    </WouterRouter>,
  );
  expect(await screen.findByText("Returned to Pi Fleet")).toBeInTheDocument();
  expect(sessionStorage.getItem("local-hub-return-path")).toBeNull();
});