// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import JillCloudTelemetry from "../JillCloudTelemetry";

vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
const request = vi.fn();
const clients: QueryClient[] = [];
function fixture() {
  const now = Date.now();
  return {
    schemaVersion: "gp.public-telemetry.v1", generatedAt: new Date(now).toISOString(),
    startedAt: new Date(now - 120_000).toISOString(), windowSeconds: 900,
    environment: "Sandbox API host",
    scope: "Approved metadata from the shared durable 15-minute publication window.",
    runtime: { uptimeSeconds: 120 },
    sources: [{ id: "cybersecurity", count: 12, state: "active", lastObservedAt: new Date(now - 1000).toISOString() }],
    events: [401, 403, 429, 200].map((status, index) => ({
      kind: "cybersecurity", decision: `HTTP ${status}`, occurredAt: new Date(now - 1000 * (index + 1)).toISOString(),
      label: "PRIVATE-SENTINEL", accountEmail: "PRIVATE-SENTINEL", receipt: "PRIVATE-SENTINEL",
    })),
    privateIp: "PRIVATE-SENTINEL", mac: "PRIVATE-SENTINEL", prompt: "PRIVATE-SENTINEL",
  };
}
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><JillCloudTelemetry /></QueryClientProvider>);
}
beforeEach(() => {
  request.mockReset().mockImplementation(async () => new Response(JSON.stringify(fixture())));
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  cleanup(); clients.splice(0).forEach(client => client.clear()); vi.unstubAllGlobals();
});

it("renders real fields with window/sample/source distinctions and no private fields", async () => {
  mount();
  expect(screen.getByTestId("cloud-telemetry-state").getAttribute("data-state")).toBe("loading");
  expect((screen.getByTestId("button-refresh-cloud-telemetry") as HTMLButtonElement).disabled).toBe(true);
  await waitFor(() => expect(screen.getByTestId("cloud-telemetry-state").getAttribute("data-state")).toBe("current"));
  expect(screen.getByTestId("text-cloud-observation-count").textContent).toBe("12");
  expect(screen.getByTestId("text-cloud-denied-count").textContent).toBe("3");
  expect(screen.getByTestId("text-cloud-source").textContent).toContain("15-minute window");
  expect(screen.getByTestId("text-cloud-source").textContent).toContain("Sandbox host, not production");
  expect(screen.getByTestId("text-cloud-unsigned").textContent).toContain("not owner-scoped signed Pi receipts or legacy heartbeat claims");
  expect(screen.getByText("HTTP 401")).toBeTruthy();
  expect(screen.getByText("Authentication-required response observed")).toBeTruthy();
  expect(screen.getByTestId("text-cloud-unavailable").textContent).toMatch(/L2.*MAC.*L3.*firewall.*Timing.*latency/);
  expect(document.body.textContent).toContain("counts describe this sample only");
  expect(document.body.textContent).not.toContain("PRIVATE-SENTINEL");
});

it("renders a real empty window without a healthy or failed claim", async () => {
  const value = fixture();
  request.mockImplementation(async () => new Response(JSON.stringify({ ...value, events: [],
    sources: [{ ...value.sources[0], count: 0, state: "awaiting_events", lastObservedAt: null }] })));
  mount();
  await waitFor(() => expect(screen.getByTestId("cloud-telemetry-state").getAttribute("data-state")).toBe("empty"));
  expect(screen.getByTestId("text-cloud-empty").textContent).toContain("No API response observations are published");
  expect(screen.queryByTestId("list-cloud-responses")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("does not mistake a mixed-source sample without cyber rows for an empty window", async () => {
  request.mockImplementation(async () => new Response(JSON.stringify({ ...fixture(), events: [] })));
  mount();
  expect(await screen.findByText("No API responses in this sample")).toBeTruthy();
  expect(screen.getByTestId("text-cloud-observation-count").textContent).toBe("12");
  expect(screen.getByTestId("cloud-telemetry-state").getAttribute("data-state")).toBe("current");
});

it("shows stale values as historical and hides them on a failed refresh until retry succeeds", async () => {
  request.mockImplementation(async () => new Response(JSON.stringify({ ...fixture(), generatedAt: new Date(Date.now() - 60_000).toISOString() })));
  mount();
  expect(await screen.findByTestId("text-cloud-stale")).toBeTruthy();
  expect(screen.getByTestId("cloud-telemetry-state").getAttribute("data-state")).toBe("stale");
  request.mockImplementation(async () => new Response("PRIVATE-ERROR-BODY", { status: 503 }));
  fireEvent.click(screen.getByTestId("button-refresh-cloud-telemetry"));
  expect(await screen.findByTestId("error-cloud-telemetry")).toBeTruthy();
  expect(screen.queryByTestId("text-cloud-observation-count")).toBeNull();
  expect(screen.queryByTestId("list-cloud-responses")).toBeNull();
  expect(document.body.textContent).not.toContain("PRIVATE-ERROR-BODY");
  request.mockImplementation(async () => new Response(JSON.stringify(fixture())));
  fireEvent.click(screen.getByTestId("button-retry-cloud-telemetry"));
  await screen.findByTestId("text-cloud-observation-count");
  expect(screen.getByTestId("cloud-telemetry-state").getAttribute("data-state")).toBe("current");
});
