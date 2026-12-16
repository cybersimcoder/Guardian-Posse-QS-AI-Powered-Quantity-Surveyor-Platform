import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.resetModules(); window.history.pushState({}, "", "/"); });

async function load(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.resetModules();
  return (await import("./App")).default;
}
const device = { VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback", VITE_CLERK_PUBLISHABLE_KEY: "" };

describe("Talent Scout on the Hub computer", () => {
  describe("account-bound routes", () => {
    let App: Awaited<ReturnType<typeof load>>;

    beforeEach(async () => {
      // Cold App imports compete with other validation suites. Keep setup on
      // its own bounded deadline: a failed import hook must never render after
      // test teardown and leave a duplicate notice in the following test.
      App = await load(device);
    }, 60_000);

    it.each(["/app/scouts", "/app/morning-brief", "/sign-in"])("%s is an account-bound notice, not a sign-in", async (path) => {
      window.history.pushState({}, "", path);
      render(<App />);
      expect(await screen.findByTestId("device-account-notice")).toBeTruthy();
      expect(screen.getAllByTestId("device-account-notice")).toHaveLength(1);
      expect(screen.queryByText(/needs cloud login/i)).toBeNull();
    }, 20_000);
  });

  it("hosted and non-loopback builds never enter device mode", async () => {
    for (const env of [
      { VITE_GP_AUTH_MODE: "clerk", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback" },
      { VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "" },
    ]) {
      vi.unstubAllEnvs();
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      vi.resetModules();
      expect((await import("./lib/device-mode")).deviceOperator).toBe(false);
    }
  });
});
