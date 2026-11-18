import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { HubPiEnclave, HubPiCalculatorBridge } from "../HubPiTools";
const mode = vi.hoisted(() => ({ local: false }));
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: mode }));
vi.mock("@workspace/kojie-tools/pi-pages", () => ({
  PiEnclave: ({ localHub }: { localHub: boolean }) => <div>Enclave {localHub ? "native" : "hosted"}</div>,
  PiCalculatorBridge: () => <div>Owner-scoped bridge</div>,
}));
afterEach(() => { cleanup(); mode.local = false; });
it("reuses the original hosted operational implementations", () => {
  render(<><HubPiEnclave /><HubPiCalculatorBridge /></>);
  expect(screen.getByText("Enclave hosted")).toBeTruthy();
  expect(screen.getByText("Owner-scoped bridge")).toBeTruthy();
});
it("keeps local platform identity out of Clerk fleet ownership without a provider crash", () => {
  mode.local = true;
  render(<><HubPiEnclave /><HubPiCalculatorBridge /></>);
  expect(screen.getByText("Enclave native")).toBeTruthy();
  expect(screen.queryByText("Owner-scoped bridge")).toBeNull();
  expect(screen.getByText(/does not authorize that fleet/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Local Pi telemetry" }).getAttribute("href")).toBe("/pi-telemetry");
});
