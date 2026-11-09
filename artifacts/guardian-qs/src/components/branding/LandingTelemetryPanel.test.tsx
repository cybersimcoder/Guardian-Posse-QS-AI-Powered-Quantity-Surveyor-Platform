import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LandingTelemetryPanel } from "./LandingTelemetryPanel";
import { deriveLinkState, LANDING_TELEMETRY_STALE_MS } from "@/hooks/use-landing-telemetry";

vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));

const now = new Date().toISOString();
const base = {
  schemaVersion: "1", generatedAt: now, startedAt: now, refreshAfterMs: 5000, windowSeconds: 300,
  environment: "development", scope: "Process-local approved metadata since startup.",
  runtime: { uptimeSeconds: 42, memoryMiB: 81.3, observedEvents: 1 },
  sources: [
    { id: "cybersecurity", label: "HTTP boundary", state: "active", count: 1, lastObservedAt: now, scope: "Boundary outcomes" },
    { id: "governance", label: "Governance receipts", state: "awaiting_events", count: 0, lastObservedAt: null, scope: "Committed receipts" },
    { id: "rtos", label: "RTOS task context", state: "awaiting_events", count: 0, lastObservedAt: null, scope: "Recorded receipts" },
  ],
  events: [{ id: "evt-1", kind: "cybersecurity", occurredAt: now, label: "Rejected request", policy: "boundary", decision: "deny", receipt: "abc123", assurance: "HTTP outcome only" }],
  projection: { policyId: "public-metadata/v1", policy: "Publish approved metadata", decision: "Published", receiptKind: "sha256-snapshot", digest: "f".repeat(64), assurance: "Checksum, not a signature" },
};

function renderWith(fetcher: typeof fetch) {
  vi.stubGlobal("fetch", fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><LandingTelemetryPanel /></QueryClientProvider>);
}
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("LandingTelemetryPanel", () => {
  it("opens cybersecurity evidence with its exact time and closes it", async () => {
    const f = vi.fn(async () => json(base));
    renderWith(f as unknown as typeof fetch);
    const trigger = await screen.findByRole("button", { name: "Inspect cybersecurity event: Rejected request" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("No mitigation evidence recorded")).toBeTruthy();
    expect(within(dialog).getByText("deny")).toBeTruthy();
    expect(dialog.querySelector("time")?.getAttribute("datetime")).toBe(now);
    expect(within(dialog).getByText("Not recorded")).toBeTruthy();
    expect(within(dialog).getByText("development")).toBeTruthy();
    expect(f.mock.calls.length).toBe(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it.each(["HTTP 401", "HTTP 403", "HTTP 429"])("reports %s as request rejection, never incident closure", async decision => {
    renderWith((async () => json({ ...base, events: [{ ...base.events[0], decision }] })) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/API boundary rejected this request/)).toBeTruthy();
    expect(within(dialog).getByText("No mitigation evidence recorded")).toBeTruthy();
    expect(within(dialog).queryByText(/^Mitigated$/)).toBeNull();
  });

  it.each(["HTTP 200", "HTTP 500"])("does not invent corrective action for %s", async decision => {
    renderWith((async () => json({ ...base, events: [{ ...base.events[0], decision }] })) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(decision)).toBeTruthy();
    expect(within(dialog).getByText("No mitigation evidence recorded")).toBeTruthy();
    expect(within(dialog).getByText(/not a signed incident receipt/)).toBeTruthy();
  });

  it("does not offer cybersecurity interpretation for governance or RTOS events", async () => {
    renderWith((async () => json({ ...base, events: [
      { ...base.events[0], id: "gov", kind: "governance" },
      { ...base.events[0], id: "rtos", kind: "rtos" },
    ] })) as unknown as typeof fetch);
    await screen.findByTestId("telemetry-event-gov");
    expect(screen.queryByRole("button", { name: /Inspect cybersecurity event/ })).toBeNull();
  });

  it("discloses that a selected event from an aging snapshot is not current", async () => {
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    renderWith((async () => json({ ...base, generatedAt: old })) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("status").textContent).toContain("retained details");
  });

  it("renders a real response from the endpoint", async () => {
    const f = vi.fn(async (_u: string) => json(base));
    renderWith(f as unknown as typeof fetch);
    expect(await screen.findByTestId("telemetry-event-evt-1")).toBeTruthy();
    expect(f.mock.calls[0][0]).toBe("/api/public/landing-telemetry");
    expect(screen.getByTestId("text-projection-digest").textContent).toBe("f".repeat(64));
    expect(screen.getByTestId("telemetry-link-state").getAttribute("data-state")).toBe("current");
  });

  it("shows awaiting state and invents no events when empty", async () => {
    renderWith((async () => json({ ...base, events: [] })) as unknown as typeof fetch);
    expect((await screen.findByTestId("telemetry-empty")).textContent).toContain("No qualifying observations in this retained window.");
    expect(document.querySelectorAll("[data-testid^='telemetry-event-']").length).toBe(0);
  });

  it("shows offline without live status or fabricated content on failure", async () => {
    renderWith((async () => json({ error: "down" }, 503)) as unknown as typeof fetch);
    await waitFor(() => expect(screen.getByTestId("telemetry-link-state").getAttribute("data-state")).toBe("offline"), { timeout: 4000 });
    expect(screen.getByTestId("telemetry-error")).toBeTruthy();
    expect(screen.queryByText("Live refresh")).toBeNull();
    expect(document.querySelectorAll("[data-testid^='telemetry-event-']").length).toBe(0);
  });

  it("does not show live for a fresh HTTP 200 carrying an old snapshot", async () => {
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    renderWith((async () => json({ ...base, generatedAt: old })) as unknown as typeof fetch);
    expect(await screen.findByTestId("telemetry-aging")).toBeTruthy();
    expect(screen.getByTestId("telemetry-link-state").getAttribute("data-state")).toBe("aging");
    expect(screen.queryByText("Live refresh")).toBeNull();
  });

  it("marks aging data as not current", () => {
    expect(deriveLinkState({ hasData: true, isError: false, dataUpdatedAt: 0, now: LANDING_TELEMETRY_STALE_MS + 1 })).toBe("aging");
    expect(deriveLinkState({ hasData: true, isError: true, dataUpdatedAt: 0, now: 1 })).toBe("offline");
    const t = Date.parse("2026-01-01T00:00:00Z");
    expect(deriveLinkState({ hasData: true, isError: false, dataUpdatedAt: t, now: t, generatedAt: "2026-01-01T00:00:00Z" })).toBe("current");
    expect(deriveLinkState({ hasData: true, isError: false, dataUpdatedAt: t, now: t, generatedAt: "2026-01-01T01:00:00Z" })).toBe("aging");
    expect(deriveLinkState({ hasData: true, isError: false, dataUpdatedAt: t, now: t, generatedAt: "not-a-date" })).toBe("aging");
  });
});
