import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlatformLogin, { safeHubReturnPath } from "./PlatformLogin";

vi.mock("wouter", () => ({
  useLocation: () => ["/platform-login", vi.fn()],
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Shared Hub Sign-In Portal (PlatformLogin)", () => {
  it("accepts safe same-origin returnTo paths and rejects external URLs", () => {
    expect(safeHubReturnPath("/ai-governance-evidence/jacob")).toBe("/ai-governance-evidence/jacob");
    expect(safeHubReturnPath("/guardianposse-grid/")).toBe("/guardianposse-grid/");
    expect(safeHubReturnPath("//evil.example/phish")).toBeNull();
    expect(safeHubReturnPath("https://evil.example/phish")).toBeNull();
    expect(safeHubReturnPath("")).toBeNull();
  });

  it("verifies via /api/platform/me before committing shared Hub tokens and displays Hub app links", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("platform/setup-status")) {
        return { ok: true, json: async () => ({ setupComplete: true, deploymentName: "Kojie Mac Hub" }) };
      }
      if (url.endsWith("platform/login")) {
        return { ok: true, json: async () => ({ token: "verified-hub-jwt", user: { id: "u1", email: "op@hub.local", name: "Op", role: "admin" } }) };
      }
      if (url.endsWith("platform/me")) {
        return { ok: true, json: async () => ({ user: { id: "u1", email: "op@hub.local", name: "Op", role: "admin" } }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<PlatformLogin />);
    await screen.findByTestId("hub-portal-login");

    fireEvent.change(screen.getByPlaceholderText("you@yourorganization.com"), { target: { value: "op@hub.local" } });
    fireEvent.change(screen.getByPlaceholderText("Your password"), { target: { value: "offline-pass-123" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign In to Hub/i }));

    await waitFor(() => expect(screen.getByTestId("hub-portal-signed-in")).toBeInTheDocument());
    expect(localStorage.getItem("platform_token")).toBe("verified-hub-jwt");
    expect(localStorage.getItem("gp_token")).toBe("verified-hub-jwt");
    expect(localStorage.getItem("gp_session_token")).toBe("verified-hub-jwt");
    expect(screen.getByTestId("hub-portal-open-grid")).toHaveAttribute("href", expect.stringContaining("/"));
    expect(screen.getByTestId("hub-portal-open-evidence")).toHaveAttribute("href", "/ai-governance-evidence/");
    expect(screen.getByTestId("hub-portal-open-qs")).toHaveAttribute("href", "/local-access");

    fireEvent.click(screen.getByTestId("hub-portal-sign-out"));
    await waitFor(() => expect(screen.getByTestId("hub-portal-login")).toBeInTheDocument());
    expect(localStorage.getItem("platform_token")).toBeNull();
    expect(localStorage.getItem("gp_session_token")).toBeNull();
  });
});
