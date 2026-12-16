import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { HubPentestPi, HubPiEnclave, HubPiCalculatorBridge } from "../HubPiTools";
const mode = vi.hoisted(() => ({ local: false }));
const auth = vi.hoisted(() => ({
  authSource: "clerk", userId: "account-a", userEmail: "", apiSessionEpoch: 1,
  isLoaded: true, isSignedIn: true, apiSessionStatus: "ready",
  getApiToken: vi.fn(async () => "verified-session-fixture"),
}));
const pentest = vi.hoisted(() => vi.fn((_props: any) => <div>Pentest operational page</div>));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: mode }));
vi.mock("@workspace/kojie-tools/pi-pages", () => ({
  PentestPi: pentest,
  PiEnclave: ({ localHub }: { localHub: boolean }) => <div>Enclave {localHub ? "native" : "hosted"}</div>,
  PiCalculatorBridge: () => <div>Owner-scoped bridge</div>,
}));
afterEach(() => {
  cleanup(); mode.local = false; pentest.mockClear();
  Object.assign(auth, { authSource: "clerk", userId: "account-a", apiSessionEpoch: 1,
    isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" });
});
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
it("passes the verified hosted session and routed API base to the pentest page", async () => {
  render(<HubPentestPi />);
  const props = pentest.mock.calls.at(-1)![0];
  expect(props.fleetApiBase).toBe("/api-server");
  expect(props.fleetSession.identity).toBe("clerk:account-a:1");
  expect(props.fleetSession.ready).toBe(true);
  expect(await props.fleetSession.getToken()).toBe("verified-session-fixture");
});
it("preserves same-account token renewal but not an account change or sign-out", () => {
  const view = render(<HubPentestPi />);
  auth.apiSessionStatus = "loading";
  view.rerender(<HubPentestPi />);
  expect(pentest.mock.calls.at(-1)![0].fleetSession.ready).toBe(true);
  auth.userId = "account-b";
  view.rerender(<HubPentestPi />);
  expect(pentest.mock.calls.at(-1)![0].fleetSession.ready).toBe(false);
  auth.apiSessionStatus = "ready";
  view.rerender(<HubPentestPi />);
  expect(pentest.mock.calls.at(-1)![0].fleetSession.ready).toBe(true);
  auth.isSignedIn = false;
  view.rerender(<HubPentestPi />);
  expect(pentest.mock.calls.at(-1)![0].fleetSession.ready).toBe(false);
});
it("keeps native platform identity explicit rather than replacing it with a stored hosted token", () => {
  mode.local = true;
  auth.authSource = "platform";
  render(<HubPentestPi />);
  expect(pentest.mock.calls.at(-1)![0].fleetSession.identity).toBe("platform:account-a:1");
});
