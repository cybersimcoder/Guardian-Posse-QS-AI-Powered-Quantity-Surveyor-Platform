import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { TelemetryWaveform } from "./TelemetryWaveform";
import { telemetryWaveform } from "@/lib/telemetryWaveform";

vi.mock("recharts", async importOriginal => {
  const actual = await importOriginal<typeof import("recharts")>();
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
    React.cloneElement(children as React.ReactElement<{ width: number; height: number }>, { width: 640, height: 180 }) };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const now = Date.parse("2026-11-24T21:10:00Z");
const sample = (id: number, age = 10_000) => ({ id, nodeId: "pi-test", receivedAt: new Date(now - age).toISOString() });

describe("observed telemetry waveform", () => {
  it("counts real receipt timestamps and deduplicates snapshot/SSE overlap", () => {
    const wave = telemetryWaveform([sample(1), sample(1), sample(2, 9_000), sample(3, 25_000)], now);
    expect(wave.observations).toHaveLength(3);
    expect(wave.points.reduce((sum, point) => sum + point.count, 0)).toBe(3);
    expect(wave.points.find(point => point.time === now - 10_000)?.count).toBe(2);
    expect(wave.recent).toBe(true);
  });
  it("does not turn invalid, future, stale or missing observations into a live signal", () => {
    const wave = telemetryWaveform([sample(1, 400_000), sample(2, -1000),
      { ...sample(3), receivedAt: "invalid" }], now);
    expect(wave.observations).toEqual([]);
    expect(wave.points.every(point => point.count === 0)).toBe(true);
    expect(wave.recent).toBe(false);
    expect(telemetryWaveform([sample(1, 60_000)], now).recent).toBe(false);
  });
  it("bounds the graph to the 50 newest distinct observations", () => {
    const wave = telemetryWaveform(Array.from({ length: 80 }, (_, id) => sample(id, id * 1000)), now);
    expect(wave.observations).toHaveLength(50);
    expect(wave.observations.at(-1)?.id).toBe(49);
    expect(wave.points.reduce((sum, point) => sum + point.count, 0)).toBe(50);
  });
  it("renders a real SVG wave, then changes status as samples age or transport fails", async () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const view = render(<TelemetryWaveform samples={[sample(1)]} transport="connected" />);
    expect(document.querySelector(".recharts-area-curve")?.getAttribute("d")).toBeTruthy();
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("receiving samples");
    await act(async () => { vi.advanceTimersByTime(40_000); });
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("waiting for recent samples");
    view.rerender(<TelemetryWaveform samples={[sample(1)]} transport="disconnected" />);
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("retained observations only");
    expect(screen.getByText(/1 observed receipts/)).toBeTruthy();
  });
  it("renders no fake wave for an open connection without samples, and clears on scope change", () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const view = render(<TelemetryWaveform samples={[sample(1)]} transport="polling" sampled />);
    expect(screen.getByText(/Snapshot polling can omit/)).toBeTruthy();
    view.rerender(<TelemetryWaveform samples={[]} transport="connected" />);
    expect(screen.getByTestId("telemetry-wave-empty")).toBeTruthy();
    expect(document.querySelector(".recharts-area-curve")).toBeNull();
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("waiting for recent samples");
  });
});
