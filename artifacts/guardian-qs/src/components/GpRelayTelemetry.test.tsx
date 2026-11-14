import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GpRelayTelemetry } from "./GpRelayTelemetry";
import { gpPcmReadiness } from "@/lib/gp-relay-telemetry";
import { gpGovernanceSchema, gpPcmRegistryIssues, gpReadFresh, gpTelemetrySchema } from "@/lib/gp-relay-telemetry";
import { HubOperatorReadError } from "@/lib/hub-operator-read";

const state = vi.hoisted(() => ({ value: {} as any, refresh: vi.fn() }));
vi.mock("@/hooks/use-gp-relay-telemetry", () => ({ useGpRelayTelemetry: () => state.value }));
const time = Date.parse("2026-10-12T13:00:00Z");
const query = (data?: unknown) => ({
  data, isError: false, isPending: !data, dataUpdatedAt: data ? time : 0, fetchStatus: "idle",
});
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(time); state.refresh.mockClear();
  state.value = {
    enabled: true, refresh: state.refresh,
    telemetry: query(gpTelemetrySchema.parse({
      ok: true, relay_generated_at: new Date(time).toISOString(), boot_complete: true,
      pcm: { boot_complete: false, total_loaded: 0, total_registered: 0, total_failed: 0 },
      governor: { enabled: true }, telemetry: { raw_bytes: 100, compressed_bytes: 120 },
    })),
    governance: query(gpGovernanceSchema.parse({
      ok: true, generated_at: new Date(time).toISOString(),
      govround_chain: { integrity_status: "reported" },
    })),
  };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe("GP receiver telemetry boundaries", () => {
  it("blocks empty PCM inventory even when the receiver Governor flag is enabled", () => {
    render(<GpRelayTelemetry />);
    expect(screen.getByTestId("gp-receiver-assurance").getAttribute("role")).toBe("alert");
    expect(screen.getByTestId("gp-receiver-assurance").textContent).toContain("BLOCKED");
    expect(screen.getByTestId("gp-receiver-assurance").textContent).toContain("NOT VERIFIED");
    expect(screen.getByTestId("gp-chain-marker-scope").textContent).toContain("not an exhaustive search");
    expect(screen.getByTestId("gp-registry-provenance").textContent).toContain("Not reported");
  });
  it("never promotes reconciled counts or stale snapshots to verified readiness", () => {
    const snapshot = gpTelemetrySchema.parse({
      ok: true, relay_generated_at: new Date(time).toISOString(), governor: { enabled: true },
      pcm: { boot_complete: true, total_registered: 2, total_loaded: 2, total_failed: 0,
        registry_scope: "observed_registrations_and_declared_loaders" },
    });
    expect(gpPcmReadiness(snapshot, true)).toBe("COUNTS_RECONCILE_COVERAGE_UNVERIFIED");
    expect(gpPcmReadiness(snapshot, false)).toBe("UNKNOWN");
    expect(gpPcmReadiness(undefined, true)).toBe("UNKNOWN");
  });
  it("shows current counters without treating overall boot as PCM coverage or CRTA acceptance", () => {
    render(<GpRelayTelemetry />);
    expect(screen.getByText("0 / 0")).toBeTruthy();
    expect(screen.getByText(/Registry is empty \(0 registered\)/)).toBeTruthy();
    expect(screen.queryByText(/PCM load failure\(s\)/)).toBeNull();
    expect(screen.getByText(/End-to-end CRTA acceptance remains unverified/)).toBeTruthy();
    expect(screen.getByText("100 / 120")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Refresh GP reads" }));
    expect(state.refresh).toHaveBeenCalledOnce();
  });
  it("retains and explicitly labels historical counters after a transient read failure", () => {
    state.value.telemetry.isError = true;
    state.value.telemetry.error = new HubOperatorReadError("Operator source failed (HTTP 504)", 504, "source");
    render(<GpRelayTelemetry />);
    expect(screen.getByText("100 / 120")).toBeTruthy();
    expect(screen.getByTestId("pcm-historical-snapshot")).toBeTruthy();
    expect(screen.getByText(/HTTP 504.*last-known snapshot only, not current/)).toBeTruthy();
    expect(screen.getByText(/requires review in the last-known snapshot/)).toBeTruthy();
  });
  it.each([401, 403])("hides retained counters after browser identity denial HTTP %s", status => {
    state.value.telemetry.isError = true;
    state.value.telemetry.error = new HubOperatorReadError("Identity denied", status, "identity");
    render(<GpRelayTelemetry />);
    expect(screen.queryByText("100 / 120")).toBeNull();
    expect(screen.queryByTestId("pcm-historical-snapshot")).toBeNull();
  });
  it("separates receiver authentication loss from browser identity loss", () => {
    state.value.telemetry.isError = true;
    state.value.telemetry.error = new HubOperatorReadError("GP receiver rejected authentication", 401, "upstream");
    render(<GpRelayTelemetry />);
    expect(screen.getByText("100 / 120")).toBeTruthy();
    expect(screen.getByTestId("pcm-historical-snapshot")).toBeTruthy();
  });
  it("does not blank a newly refreshed snapshot between the five-second clock ticks", () => {
    const { rerender } = render(<GpRelayTelemetry />);
    vi.setSystemTime(time + 1000);
    state.value.telemetry = query(gpTelemetrySchema.parse({
      ok: true, relay_generated_at: new Date(time + 1000).toISOString(),
      pcm: { boot_complete: true, total_loaded: 3, total_registered: 3, total_failed: 0 },
      telemetry: { raw_bytes: 200, compressed_bytes: 100 },
    }));
    state.value.telemetry.dataUpdatedAt = time + 1000;
    rerender(<GpRelayTelemetry />);
    expect(screen.getByText("200 / 100")).toBeTruthy();
    expect(screen.getByText(/PCM feed: Recent receiver snapshot/)).toBeTruthy();
    expect(screen.queryByTestId("pcm-historical-snapshot")).toBeNull();
    expect(screen.getByText(/Reported registry counts reconcile/)).toBeTruthy();
  });
  it("recovers from an errored poll to current values without remounting", () => {
    const { rerender } = render(<GpRelayTelemetry />);
    state.value.telemetry.isError = true;
    state.value.telemetry.error = new HubOperatorReadError("Read timeout", 504, "source");
    rerender(<GpRelayTelemetry />);
    expect(screen.getByTestId("pcm-historical-snapshot")).toBeTruthy();
    state.value.telemetry.isError = false;
    state.value.telemetry.error = undefined;
    rerender(<GpRelayTelemetry />);
    expect(screen.queryByTestId("pcm-historical-snapshot")).toBeNull();
    expect(screen.getByText(/PCM feed: Recent receiver snapshot/)).toBeTruthy();
  });
  it("hides previous-account data when signed out", () => {
    state.value.enabled = false;
    render(<GpRelayTelemetry />);
    expect(screen.queryByText("100 / 120")).toBeNull();
    expect(screen.getByRole("button", { name: "Refresh GP reads" }).hasAttribute("disabled")).toBe(true);
  });
  it("labels stale and paused data as historical rather than erasing it", () => {
    state.value.telemetry.data.relay_generated_at = new Date(time - 61_000).toISOString();
    const { rerender } = render(<GpRelayTelemetry />);
    expect(screen.getByText("100 / 120")).toBeTruthy();
    expect(screen.getByTestId("pcm-historical-snapshot")).toBeTruthy();
    state.value.telemetry.fetchStatus = "paused";
    rerender(<GpRelayTelemetry />);
    expect(screen.getByText(/PCM feed: Polling paused/)).toBeTruthy();
    expect(screen.getByTestId("pcm-historical-snapshot")).toBeTruthy();
  });
  it("does not display genuinely future-dated snapshots", () => {
    state.value.telemetry.data.relay_generated_at = new Date(time + 6_000).toISOString();
    render(<GpRelayTelemetry />);
    expect(screen.queryByText("100 / 120")).toBeNull();
    expect(gpReadFresh(query({}), new Date(time + 6_000).toISOString(), time)).toBe(false);
    expect(gpReadFresh({ ...query({}), fetchStatus: "paused" }, new Date(time).toISOString(), time)).toBe(false);
  });
  it("reports partially loaded and missing registry fields separately from failures", () => {
    expect(gpPcmRegistryIssues({
      boot_complete: true, total_registered: 4, total_loaded: 2, total_failed: 0,
    })).toEqual(["Loaded/registered mismatch (2/4)"]);
    expect(gpPcmRegistryIssues({
      boot_complete: true, total_registered: 4, total_loaded: 4, total_failed: 1,
    })).toEqual(["1 PCM load failure(s)"]);
    expect(gpPcmRegistryIssues({})).toContain("Registered count not reported");
    expect(gpTelemetrySchema.safeParse({
      ok: true, relay_generated_at: new Date(time).toISOString(), pcm: { total_registered: 0.5 },
    }).success).toBe(false);
  });
  it("rejects false success, invalid times and non-finite or negative counters", () => {
    expect(gpTelemetrySchema.safeParse({ ok: false, relay_generated_at: new Date(time).toISOString() }).success).toBe(false);
    expect(gpGovernanceSchema.safeParse({ ok: true, generated_at: "invalid" }).success).toBe(false);
    expect(gpTelemetrySchema.safeParse({
      ok: true, relay_generated_at: new Date(time).toISOString(), telemetry: { raw_bytes: -1 },
    }).success).toBe(false);
  });
});
