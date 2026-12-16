import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
const fetchMock = vi.hoisted(() => vi.fn());
vi.mock("@workspace/api-client-react", async importOriginal => ({
  ...await importOriginal<typeof import("@workspace/api-client-react")>(), customFetch: fetchMock,
}));
import { Reader } from "./NucleusBandwidthLive";
import { bandwidthSnapshotSchema } from "../lib/nucleusBandwidthMeasurement";
const now = Date.parse("2026-10-12T12:00:00Z");
const snapshot = () => bandwidthSnapshotSchema.parse({
  schema: "gp.nucleus.bandwidth-observation.v1", status: "recent",
  capturedAt: new Date(now).toISOString(), freshnessMs: 60000, storage: "process-memory",
  authority: "api-observed-roundtrip-not-independent-signature-verification",
  measurement: { observedAt: new Date(now).toISOString(), source: "native-host-telemetry",
    inputBytes: 100, applicationPayloadBytes: 200, elapsedMs: 10,
    inputSha256: "a".repeat(64), payloadSha256: "b".repeat(64),
    encoderReference: "encoder-1", decoderReference: "decoder-1", wireBytes: null, pcmAcceptance: "UNVERIFIED" },
});
const token = async () => null;
afterEach(() => { cleanup(); vi.useRealTimers(); fetchMock.mockReset(); });
describe("live bandwidth input refresh", () => {
  it("polls without POSTs, hides expired inputs, and clears after read failure", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    fetchMock.mockResolvedValue(snapshot());
    render(<Reader getToken={token} identity="owner-a" pricePerMiB={1} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText("-100.00%")).toBeTruthy();
    expect(fetchMock.mock.calls[0][0]).toContain("nucleus/bandwidth-measurement");
    expect(fetchMock.mock.calls[0][1].method).toBeUndefined();
    await act(async () => { await vi.advanceTimersByTimeAsync(75000); });
    expect(screen.queryByText("-100.00%")).toBeNull();
    fetchMock.mockRejectedValue(new Error("fixture denied"));
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(screen.getByText(/feed unavailable or access denied/)).toBeTruthy();
  });
  it("does not request an anonymous owner's observations", () => {
    render(<Reader getToken={token} identity="" pricePerMiB={1} />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Sign in/)).toBeTruthy();
  });
});
