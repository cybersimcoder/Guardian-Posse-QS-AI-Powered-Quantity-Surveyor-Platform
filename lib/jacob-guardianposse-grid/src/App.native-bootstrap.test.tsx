import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
  vi.resetModules();
});

describe("native platform login bootstrap", () => {
  it("opens the real local login without a Clerk provider even when an optional key is present", async () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "disabled");
    vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "deliberately-invalid-optional-key");
    vi.stubEnv("BASE_URL", "/guardianposse-grid/");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ setupComplete: true }), {
      status: 200, headers: { "Content-Type": "application/json" },
    })));
    window.history.replaceState({}, "", "/guardianposse-grid/platform-login");
    const { default: App } = await import("./App");
    render(<App />);
    // This imports the real lazy page. Full-workspace runs contend with hundreds
    // of module transforms; the default 1s DOM timeout is not a routing contract.
    expect(await screen.findByText("Sign in to your local Hub account", {}, { timeout: 15_000 })).toBeTruthy();
    expect(screen.getByPlaceholderText("you@yourorganization.com")).toBeTruthy();
    expect(screen.getByPlaceholderText("Your password")).toBeTruthy();
  });
});
