import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import MacHubReadinessPanel from "../MacHubReadinessPanel";
vi.mock("@/components/NucleusOperatorTelemetry", () => ({
  NucleusOperatorTelemetry: () => <section>Owner-bound compression receipts</section>,
}));
vi.mock("@/components/EdgeFleetTelemetry", () => ({ EdgeFleetTelemetry: () => <section>Reported fleet telemetry</section> }));
vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (path: string) => path }));
afterEach(cleanup);
it("presents observations and current actions instead of synthetic cloud readiness ceremonies", () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<MacHubReadinessPanel />);
  expect(screen.getByText("Reported fleet telemetry")).toBeTruthy();
  expect(screen.getByText("Owner-bound compression receipts")).toBeTruthy();
  expect(screen.getByText(/collect-mac-hub-live-preflight/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /run|seal|lock|clear/i })).toBeNull();
  expect(screen.queryByText("MacBook Pro M3 Max")).toBeNull();
  expect(screen.getByRole("link", { name: "Installation & receipts" }).getAttribute("href")).toBe("/sovereign-wl-composer/setup");
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockRestore();
});
