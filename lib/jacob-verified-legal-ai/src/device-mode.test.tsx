import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.resetModules(); window.history.pushState({}, "", "/"); });

async function load(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.resetModules();
  return (await import("./App")).default;
}
const device = { VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback", VITE_CLERK_PUBLISHABLE_KEY: "" };

describe("Verified Legal AI on the Hub computer", () => {
  it.each(["/demo", "/corpus", "/sign-in"])("%s is an account-bound notice, not a sign-in", async (path) => {
    window.history.pushState({}, "", path);
    const App = await load(device);
    render(<App />);
    expect(await screen.findByTestId("device-account-notice")).toBeTruthy();
    expect(screen.queryByText(/sign in to/i)).toBeNull();
    expect(screen.queryByText(/needs cloud login/i)).toBeNull();
    expect(screen.queryByTestId("link-sign-in")).toBeNull();
  });

  it("renders public pages without Clerk and without a sign-in link", async () => {
    window.history.pushState({}, "", "/process");
    const App = await load(device);
    render(<App />);
    expect((await screen.findAllByText(/Verified Legal AI/i)).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("link-sign-in")).toBeNull();
  });

  it("hosted build without Clerk config is unchanged", async () => {
    const App = await load({ VITE_GP_AUTH_MODE: "clerk", VITE_CLERK_PUBLISHABLE_KEY: "" });
    render(<App />);
    expect(screen.getByText(/needs cloud login/i)).toBeTruthy();
  });
});
