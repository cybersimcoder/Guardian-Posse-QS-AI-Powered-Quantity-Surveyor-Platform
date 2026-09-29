import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchReceiptAlerts, fetchRelayTransport, parseReceiptAlerts, parseRelayTransport } from "./defenseTelemetryApi";

const stamp = "2026-09-29T00:00:00.000Z";
const alerts = {
  ok: true, source: "hub_verified_signed_receipts", capturedAt: stamp, evaluatedAt: stamp,
  freshnessSeconds: 150, total: 0, openTotal: 0, truncated: false, alerts: [],
};

afterEach(() => vi.unstubAllGlobals());

describe("Defense Case telemetry response contract", () => {
  it("rejects HTML-shaped, global-scope and malformed alert responses", () => {
    expect(parseReceiptAlerts(alerts).total).toBe(0);
    expect(() => parseReceiptAlerts({ ...alerts, source: "global" })).toThrow();
    expect(() => parseReceiptAlerts({ ...alerts, evaluatedAt: "yesterday" })).toThrow();
    expect(() => parseReceiptAlerts({ ...alerts, alerts: [{ nodeId: "unbound" }] })).toThrow();
    expect(() => parseReceiptAlerts("<html>")).toThrow();
  });
  it("accepts only the relay's reported transport shape", () => {
    expect(parseRelayTransport({ online: true, registered: true, lastCheckin: stamp }, stamp))
      .toMatchObject({ online: true, lastCheckin: stamp });
    expect(() => parseRelayTransport({ online: "yes", registered: true, lastCheckin: stamp }, stamp)).toThrow();
  });
  it("uses authenticated API routes and rejects non-JSON or HTTP failure", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(alerts), { headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ online: true, registered: true, lastCheckin: stamp }), { headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response("<html>", { headers: { "Content-Type": "text/html" } }))
      .mockResolvedValueOnce(new Response("denied", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const token = vi.fn().mockResolvedValue("clerk-test-token");
    await fetchReceiptAlerts(token);
    await fetchRelayTransport(token);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/telemetry\/alerts\/mine$/);
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/relay\/status$/);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      credentials: "include", headers: { Authorization: "Bearer clerk-test-token" },
    });
    await expect(fetchReceiptAlerts(token)).rejects.toThrow(/did not return JSON/);
    await expect(fetchRelayTransport(token)).rejects.toThrow(/HTTP 403/);
  });
});