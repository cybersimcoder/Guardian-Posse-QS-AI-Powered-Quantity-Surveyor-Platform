// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import JillLocalNetworkInventory, { JillLocalNetworkInventoryView } from "../JillLocalNetworkInventory";

const auth = { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", apiSessionIdentity: "s1", apiSessionEpoch: 1, authSource: "platform", userId: "u1" };
const hookState: Record<string, unknown> = {};
const refetch = vi.fn();
const hook = vi.fn();

vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ apiHeaders: () => ({ Authorization: "Bearer t" }) }));
vi.mock("@workspace/api-client-react", () => ({
  getGetLocalNetworkInventoryQueryKey: () => ["/api/local/network-inventory"],
  useGetLocalNetworkInventory: (opts: unknown) => { hook(opts); return { refetch, ...hookState }; },
}));

const src = (id: string, state = "available") => ({ id, state, source: `os-${id}`, detail: state === "available" ? "ok" : "command failed" });
function inv(over: Record<string, unknown> = {}) {
  return {
    capturedAt: "2026-03-04T10:11:12.000Z", platform: "linux", scope: "local-hub", collectionDurationMs: 37, truncated: false,
    interfaces: [{ name: "eth0", mac: "dc:a6:32:01:02:03", addresses: [{ address: "10.20.0.5", netmask: "255.255.255.0", cidr: "10.20.0.5/24", family: "IPv4", internal: false }] }],
    vlans: [{ name: "eth0.30", vlanId: 30, parent: "eth0" }],
    routes: [{ family: "IPv4", destination: "default", gateway: "10.20.0.1", interface: "eth0", flags: "UG", table: "main", type: "unicast" }],
    sources: [src("interfaces"), src("vlans"), src("routes-v4"), src("routes-v6")],
    ...over,
  };
}
function setQuery(s: Record<string, unknown>) {
  for (const k of Object.keys(hookState)) delete hookState[k];
  Object.assign(hookState, { isPending: false, isError: false, isFetching: false, data: undefined }, s);
}

beforeEach(() => { Object.assign(auth, { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" }); hook.mockReset(); refetch.mockReset(); setQuery({}); });
afterEach(cleanup);

it("renders real interfaces, VLANs and routes with capture time and OS read duration", () => {
  setQuery({ data: inv() });
  render(<JillLocalNetworkInventory />);
  expect(screen.getByTestId("text-inventory-captured").textContent).toMatch(/Captured/);
  expect(screen.getByTestId("text-inventory-duration").textContent).toBe("37 ms");
  expect(screen.getByText(/not link latency/)).toBeTruthy();
  expect(screen.getByTestId("row-interface-eth0").textContent).toContain("10.20.0.5/24");
  fireEvent.click(screen.getByTestId("tab-inventory-vlans"));
  expect(screen.getByTestId("row-vlan-eth0.30").textContent).toContain("30");
  fireEvent.click(screen.getByTestId("tab-inventory-routes"));
  expect(screen.getByTestId("row-route-0").textContent).toContain("10.20.0.1");
  const opts = hook.mock.calls[0][0];
  expect(opts.query.enabled).toBe(true);
  expect(opts.query.queryKey).toContain(JSON.stringify(["platform", "u1", "s1", 1]));
  expect(opts.request).toMatchObject({ cache: "no-store", credentials: "omit", redirect: "error" });
});

it("treats an empty VLAN list from an available source as zero configured", () => {
  setQuery({ data: inv({ vlans: [] }) });
  render(<JillLocalNetworkInventory />);
  fireEvent.click(screen.getByTestId("tab-inventory-vlans"));
  expect(screen.getByTestId("text-vlans-empty").textContent).toMatch(/Zero VLAN/);
});

it("shows per-source retry for a failed source while keeping others", () => {
  setQuery({ data: inv({ vlans: [], sources: [src("interfaces"), src("vlans", "unavailable"), src("routes-v4"), src("routes-v6", "unavailable")] }) });
  render(<JillLocalNetworkInventory />);
  expect(screen.getByTestId("row-interface-eth0")).toBeTruthy();
  fireEvent.click(screen.getByTestId("tab-inventory-vlans"));
  expect(screen.queryByTestId("text-vlans-empty")).toBeNull();
  fireEvent.click(screen.getByTestId("button-retry-source-vlans"));
  expect(refetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByTestId("tab-inventory-routes"));
  expect(screen.getByTestId("status-source-unavailable-routes-v6")).toBeTruthy();
  expect(screen.getByTestId("row-route-0")).toBeTruthy();
});

it("hides previous data after a failed refresh and offers retry", () => {
  setQuery({ data: inv(), isError: true });
  render(<JillLocalNetworkInventory />);
  expect(screen.getByTestId("error-inventory")).toBeTruthy();
  expect(screen.queryByTestId("row-interface-eth0")).toBeNull();
  expect(screen.queryByTestId("text-inventory-captured")).toBeNull();
  fireEvent.click(screen.getByTestId("button-retry-inventory"));
  expect(refetch).toHaveBeenCalled();
});

it("keeps cached view visible during background refresh", () => {
  setQuery({ data: inv(), isFetching: true });
  render(<JillLocalNetworkInventory />);
  expect(screen.getByTestId("row-interface-eth0")).toBeTruthy();
  expect(screen.getByTestId("button-refresh-inventory").textContent).toBe("Reading…");
  expect(screen.getByTestId("text-inventory-captured")).toBeTruthy();
});

it("stays disabled and shows no data until the session is ready", () => {
  Object.assign(auth, { apiSessionStatus: "loading" });
  setQuery({ data: inv() });
  render(<JillLocalNetworkInventory />);
  expect(hook.mock.calls[0][0].query.enabled).toBe(false);
  expect(screen.getByTestId("status-inventory-session")).toBeTruthy();
  expect(screen.queryByTestId("row-interface-eth0")).toBeNull();
});

it("renders the presentational view from explicit props and initial tab", () => {
  const onRefresh = vi.fn();
  render(<JillLocalNetworkInventoryView data={inv() as never} ready isError={false} isFetching={false} onRefresh={onRefresh} initialTab="routes" />);
  expect(screen.getByTestId("row-route-0").textContent).toContain("10.20.0.1");
  fireEvent.click(screen.getByTestId("button-refresh-inventory"));
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(hook).not.toHaveBeenCalled();
});
