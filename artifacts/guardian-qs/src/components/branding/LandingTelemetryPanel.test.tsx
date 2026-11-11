import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { getGetLandingTelemetryQueryKey } from "@workspace/api-client-react";
import * as snapshotExport from "@/lib/cybersecurity-snapshot-export";
import { bindSnapshot, snapshotFixture } from "@/lib/__fixtures__/cybersecurity-snapshot";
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
  return { ...render(<QueryClientProvider client={client}><LandingTelemetryPanel /></QueryClientProvider>), client };
}
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("LandingTelemetryPanel", () => {
  it("shows the cybersecurity policy mapping without claiming a known enforcing rule or signed receipt", async () => {
    const snapshot = snapshotFixture();
    snapshot.events[0] = { ...snapshot.events[0],
      policy: "CYBER-OBS-AUTH-1 · Authentication-required response", decision: "HTTP 401",
      receipt: "Timestamped HTTP response evidence · unsigned",
    };
    bindSnapshot(snapshot);
    renderWith((async () => json(snapshot)) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("CYBER-OBS-AUTH-1 · Authentication-required response")).toBeTruthy();
    expect(within(dialog).getByText(/not the endpoint's enforcing rule/)).toBeTruthy();
    expect(within(dialog).getByText("Timestamped HTTP response evidence · unsigned")).toBeTruthy();
  });
  it("keeps one reserved scroll window across empty, populated and replaced polls", async () => {
    const view = renderWith((async () => json({ ...base, events: [] })) as unknown as typeof fetch);
    await screen.findByTestId("telemetry-empty");
    const viewport = screen.getByRole("region", { name: "Recent observations window" });
    expect(viewport.className).toContain("h-[188px]");
    expect(viewport.className).toContain("overflow-y-auto");
    expect(viewport.className).toContain("[scrollbar-gutter:stable]");
    expect(viewport.tabIndex).toBe(0);
    act(() => view.client.setQueryData(getGetLandingTelemetryQueryKey(), base));
    expect(await screen.findByTestId("telemetry-event-evt-1")).toBeTruthy();
    const replacement = { ...base, events: [{ ...base.events[0], id: "replacement" }] };
    act(() => view.client.setQueryData(getGetLandingTelemetryQueryKey(), replacement));
    await screen.findByTestId("telemetry-event-replacement");
    expect(screen.queryByTestId("telemetry-event-evt-1")).toBeNull();
    expect(screen.getAllByRole("listitem", { hidden: true }).filter(el => el.dataset.testid?.startsWith("telemetry-event-"))).toHaveLength(1);
    act(() => view.client.setQueryData(getGetLandingTelemetryQueryKey(), { ...base, events: [] }));
    expect(await screen.findByTestId("telemetry-empty")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Recent observations window" })).toBe(viewport);
    expect(screen.queryByTestId("telemetry-event-replacement")).toBeNull();
  });

  it("retains visible data and the scroll window during a background refresh", async () => {
    let finishRefresh!: (response: Response) => void;
    const fetcher = vi.fn().mockResolvedValueOnce(json(base)).mockImplementationOnce(() =>
      new Promise<Response>(resolve => { finishRefresh = resolve; }));
    const view = renderWith(fetcher as unknown as typeof fetch);
    await screen.findByTestId("telemetry-event-evt-1");
    const viewport = screen.getByTestId("telemetry-observations-window");
    let refresh!: Promise<unknown>;
    act(() => { refresh = view.client.refetchQueries({ queryKey: getGetLandingTelemetryQueryKey() }); });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("telemetry-loading")).toBeNull();
    expect(screen.getByTestId("telemetry-event-evt-1")).toBeTruthy();
    expect(screen.getByTestId("telemetry-observations-window")).toBe(viewport);
    await act(async () => { finishRefresh(json({ ...base, events: [] })); await refresh; });
    expect(await screen.findByTestId("telemetry-empty")).toBeTruthy();
    expect(screen.getByTestId("telemetry-observations-window")).toBe(viewport);
  });

  it("downloads the original complete snapshot even after refresh removes the selected event", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const download = vi.spyOn(snapshotExport, "downloadPublicFile").mockImplementation(() => {});
    const original = snapshotFixture();
    const view = renderWith((async () => json(original)) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const latest = snapshotFixture(); latest.events = [];
    latest.sources[0] = { ...latest.sources[0], count: 0, lastObservedAt: null, state: "awaiting_events" };
    bindSnapshot(latest);
    act(() => view.client.setQueryData(getGetLandingTelemetryQueryKey(), latest));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Download snapshot JSON" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    const [contents, filename] = download.mock.calls[0];
    expect(JSON.parse(contents).snapshot).toEqual(original);
    expect(JSON.parse(contents).selectedEventId).toBe(original.events[0].id);
    expect(filename).toBe("gp-cybersecurity-fixture-event-1.json");
    expect(screen.getByRole("dialog").textContent).toContain("not a later refresh");
  });

  it("blocks an altered snapshot rather than silently downloading different evidence", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const download = vi.spyOn(snapshotExport, "downloadPublicFile").mockImplementation(() => {});
    const altered = snapshotFixture(); altered.events[0].decision = "HTTP 200";
    renderWith((async () => json(altered)) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Download snapshot JSON" }));
    expect((await screen.findByRole("alert")).textContent).toContain("checksum mismatch");
    expect(download).not.toHaveBeenCalled();
  });

  it("offers the exact standalone verifier and permits historical snapshot export", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const download = vi.spyOn(snapshotExport, "downloadPublicFile").mockImplementation(() => {});
    const historical = snapshotFixture("2020-01-01T00:00:00.000Z");
    renderWith((async () => json(historical)) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Download offline verifier" }));
    expect(download.mock.calls[0][0]).toBe(snapshotExport.offlineSnapshotVerifier);
    expect(download.mock.calls[0][1]).toBe("verify-cybersecurity-snapshot.mjs");
    fireEvent.click(within(dialog).getByRole("button", { name: "Download snapshot JSON" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(2));
    expect(JSON.parse(download.mock.calls[1][0]).snapshot.generatedAt).toBe(historical.generatedAt);
    expect(dialog.textContent).toContain("Historical snapshots can still verify");
  });

  it.each([
    ["unverified", "Mitigation unverified"],
    ["action_approved", "Action approved; mitigation unverified"],
    ["evidence_pending_review", "Evidence awaits independent review"],
    ["verified_mitigated", "Independently reviewed mitigation evidence"],
    ["verified_not_mitigated", "Independently reviewed: not mitigated"],
    ["rejected", "Evidence rejected; mitigation unverified"],
    ["revoked", "Evidence revoked; mitigation unverified"],
    ["stale", "Evidence stale; current mitigation unverified"],
  ] as const)("shows linked %s response state without equating HTTP rejection to closure", async (state, label) => {
    const actionAt = new Date(Date.now() - 30_000).toISOString();
    const mitigationAt = new Date(Date.now() - 20_000).toISOString();
    renderWith((async () => json({ ...base, events: [{
      ...base.events[0], decision: "HTTP 403",
      response: { id: "response-id", action: "access_revoked", state,
        proposedAt: actionAt, approvedAt: actionAt, actionAt, mitigationAt,
        reviewedAt: now, evidenceId: "evidence-ref", validUntil: new Date(Date.now() + 60_000).toISOString(),
        assurance: "Human review; no public evidence bytes" },
    }] })) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(label)).toBeTruthy();
    expect(within(dialog).getByText(/not confirmation that a security incident was mitigated/)).toBeTruthy();
    expect(within(dialog).getByText("evidence-ref")).toBeTruthy();
    expect(within(dialog).getByText(/selected snapshot, not a current incident-closure/)).toBeTruthy();
    if (state === "verified_mitigated") expect(within(dialog).getByText(mitigationAt)).toBeTruthy();
    else expect(within(dialog).queryByText(mitigationAt)).toBeNull();
  });
  it("downgrades expired verified evidence instead of presenting a current mitigation time", async () => {
    renderWith((async () => json({ ...base, events: [{ ...base.events[0],
      response: { id: "response-id", action: "access_revoked", state: "verified_mitigated", proposedAt: now,
        validUntil: new Date(Date.now() - 1000).toISOString(), mitigationAt: now, assurance: "Human review" },
    }] })) as unknown as typeof fetch);
    fireEvent.click(await screen.findByRole("button", { name: /Inspect cybersecurity event/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Evidence stale; current mitigation unverified")).toBeTruthy();
    expect(within(dialog).getByText("Not verified")).toBeTruthy();
  });
  it("opens cybersecurity evidence with its exact time and closes it", async () => {
    const f = vi.fn(async () => json(base));
    renderWith(f as unknown as typeof fetch);
    const trigger = await screen.findByRole("button", { name: "Inspect cybersecurity event: Rejected request" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("No mitigation evidence recorded")).toBeTruthy();
    expect(within(dialog).getByText("deny")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Manage response evidence in the private workspace" }).getAttribute("href"))
      .toBe("/cybersecurity-responses?observationId=evt-1");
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
