import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const json = (status: number, value: unknown) => ({
  ok: status >= 200 && status < 300, status, json: async () => value, body: null,
});

describe("Pi2 lifecycle operator evidence", () => {
  it("requests only the selected campaign with cookies and distinguishes device, bearer and Hub evidence", async () => {
    const capturedAt = new Date().toISOString();
    const request = vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = String(input);
      if (url.includes("/command-lifecycle")) {
        expect(url).toContain("campaignId=run%2Falpha");
        expect(url).toContain("limit=50");
        expect(options?.credentials).toBe("include");
        return json(200, {
          ok: true, campaignId: "run/alpha", capturedAt,
          ledger: { valid: true, verificationScope: "bounded_tail", verifiedThrough: 3, latestEventAt: capturedAt, returnedCount: 3, hasMore: true },
          events: [
            { campaignId: "run/alpha", eventType: "device_ack", cmdId: "a", nodeId: "pi2", createdAt: capturedAt, verificationStrength: "enrolled-device-signature-verified", status: "received", reasonCode: null },
            { campaignId: "run/alpha", eventType: "bearer_ack", cmdId: "b", nodeId: "pi2", createdAt: capturedAt, verificationStrength: "bearer-reported-unverified", status: "reported", reasonCode: null },
            { campaignId: "run/alpha", eventType: "queued", cmdId: "c", nodeId: "pi2", createdAt: capturedAt, verificationStrength: "hub-lifecycle-integrity-checked", status: "queued", reasonCode: null },
          ],
        });
      }
      if (url.includes("/api/telemetry/nodes")) return json(200, { nodes: [] });
      if (url.includes("/api/telemetry/packets")) return json(200, { packets: [] });
      return json(401, {});
    });
    vi.stubGlobal("fetch", request);
    const Page = (await import("../PiTelemetry")).default;
    render(<Page />);
    expect(request.mock.calls.some(([url]) => String(url).includes("/command-lifecycle"))).toBe(false);
    fireEvent.change(screen.getByTestId("input-pi2-campaign"), { target: { value: "run/alpha" } });
    fireEvent.click(screen.getByTestId("button-read-pi2-lifecycle"));
    await waitFor(() => expect(screen.getByTestId("status-pi2-ledger").textContent).toContain("valid"));
    expect(screen.getByTestId("status-pi2-ledger").textContent).toContain("bounded tail only");
    expect(screen.getByText("Enrolled device signature verified")).toBeTruthy();
    expect(screen.getByText("Bearer reported · device signature unverified")).toBeTruthy();
    expect(screen.getByText("Hub lifecycle integrity checked · not device-signed")).toBeTruthy();
    expect(screen.getAllByText(/Physical execution: unknown/).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByTestId("input-pi2-campaign"), { target: { value: "other" } });
    expect(screen.getByTestId("status-pi2-no-campaign")).toBeTruthy();
  });

  it("shows 403 as unknown without retaining stale campaign evidence", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/command-lifecycle")) return json(403, {});
      if (url.includes("/api/telemetry/nodes")) return json(200, { nodes: [] });
      if (url.includes("/api/telemetry/packets")) return json(200, { packets: [] });
      return json(401, {});
    }));
    const Page = (await import("../PiTelemetry")).default;
    render(<Page />);
    fireEvent.change(screen.getByTestId("input-pi2-campaign"), { target: { value: "restricted" } });
    fireEvent.click(screen.getByTestId("button-read-pi2-lifecycle"));
    await waitFor(() => expect(screen.getByTestId("status-pi2-error").textContent).toContain("403"));
    expect(screen.queryByTestId("status-pi2-ledger")).toBeNull();
  });

  it("suppresses device verification claims when ledger integrity is invalid", async () => {
    const capturedAt = new Date().toISOString();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/command-lifecycle")) return json(200, {
        ok: true, campaignId: "broken", capturedAt,
        ledger: { valid: false, verifiedThrough: null, latestEventAt: capturedAt, returnedCount: 1, hasMore: false },
        events: [{ campaignId: "broken", eventType: "ack", cmdId: "c", nodeId: "pi2", createdAt: capturedAt, verificationStrength: "enrolled-device-signature-verified", status: "reported", reasonCode: null }],
      });
      if (url.includes("/api/telemetry/nodes")) return json(200, { nodes: [] });
      if (url.includes("/api/telemetry/packets")) return json(200, { packets: [] });
      return json(401, {});
    }));
    const Page = (await import("../PiTelemetry")).default;
    render(<Page />);
    fireEvent.change(screen.getByTestId("input-pi2-campaign"), { target: { value: "broken" } });
    fireEvent.click(screen.getByTestId("button-read-pi2-lifecycle"));
    await waitFor(() => expect(screen.getByTestId("status-pi2-ledger").textContent).toContain("invalid"));
    expect(screen.getByText("Ledger invalid · verification unknown")).toBeTruthy();
    expect(screen.queryByText("Enrolled device signature verified")).toBeNull();
  });
});