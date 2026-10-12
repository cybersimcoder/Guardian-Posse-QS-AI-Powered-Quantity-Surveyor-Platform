import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GpRelayTelemetry } from "./GpRelayTelemetry";
import { gpGovernanceSchema, gpReadFresh, gpTelemetrySchema } from "@/lib/gp-relay-telemetry";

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
  it("shows current counters without treating overall boot as PCM coverage or CRTA acceptance", () => {
    render(<GpRelayTelemetry />);
    expect(screen.getByText("0 / 0")).toBeTruthy();
    expect(screen.getByText(/PCM registry is incomplete/)).toBeTruthy();
    expect(screen.getByText(/End-to-end CRTA acceptance remains unverified/)).toBeTruthy();
    expect(screen.getByText("100 / 120")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Refresh GP reads" }));
    expect(state.refresh).toHaveBeenCalledOnce();
  });
  it("hides retained counters when a read fails", () => {
    state.value.telemetry.isError = true;
    render(<GpRelayTelemetry />);
    expect(screen.queryByText("100 / 120")).toBeNull();
    expect(screen.getByText(/PCM feed: Read failed/)).toBeTruthy();
  });
  it("hides previous-account data when signed out", () => {
    state.value.enabled = false;
    render(<GpRelayTelemetry />);
    expect(screen.queryByText("100 / 120")).toBeNull();
    expect(screen.getByRole("button", { name: "Refresh GP reads" }).hasAttribute("disabled")).toBe(true);
  });
  it("hides stale and future-dated snapshots", () => {
    state.value.telemetry.data.relay_generated_at = new Date(time - 61_000).toISOString();
    render(<GpRelayTelemetry />);
    expect(screen.queryByText("100 / 120")).toBeNull();
    expect(gpReadFresh(query({}), new Date(time + 6_000).toISOString(), time)).toBe(false);
    expect(gpReadFresh({ ...query({}), fetchStatus: "paused" }, new Date(time).toISOString(), time)).toBe(false);
  });
  it("rejects false success, invalid times and non-finite or negative counters", () => {
    expect(gpTelemetrySchema.safeParse({ ok: false, relay_generated_at: new Date(time).toISOString() }).success).toBe(false);
    expect(gpGovernanceSchema.safeParse({ ok: true, generated_at: "invalid" }).success).toBe(false);
    expect(gpTelemetrySchema.safeParse({
      ok: true, relay_generated_at: new Date(time).toISOString(), telemetry: { raw_bytes: -1 },
    }).success).toBe(false);
  });
});
