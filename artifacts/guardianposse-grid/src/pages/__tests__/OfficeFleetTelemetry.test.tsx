import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfficeFleetTelemetry, effectiveOfficeStatus, parseOfficePi } from "../OfficeFleetTelemetry";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/" }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const getToken = async () => "owner-token";

describe("Pi Fleet home-bound telemetry", () => {
  const fresh = {
    nodeId: "pi1-sovereign", status: "reporting", lastVerifiedAt: new Date().toISOString(),
    receiptHash: "receipt-hash", capturedAt: new Date().toISOString(), freshnessSeconds: 150,
  };

  it("requires an owned Home ID and displays exact-home-bound signed reporting", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async input => {
      const url = String(input);
      return new Response(JSON.stringify(url.endsWith("hns/office-homes")
        ? { ok: true, homeIds: ["HOME-1"] } : { ok: true, pi: fresh, candidates: ["pi1-sovereign"] }), { status: 200 });
    });
    render(<OfficeFleetTelemetry getToken={getToken} enabled />);
    fireEvent.change(await screen.findByLabelText("Home ID"), { target: { value: "HOME-1" } });
    expect(await screen.findByText("Fresh signed Home ID claim")).toBeInTheDocument();
    expect(screen.getByText(/Router\/AP clients, Wi-Fi signal, traffic and enforcement/)).toHaveTextContent("not measured");
    expect(fetchMock).toHaveBeenCalledWith("/api/hns/office/HOME-1/pi", expect.objectContaining({
      credentials: "include", cache: "no-store", headers: { Authorization: "Bearer owner-token" },
    }));
  });

  it("downgrades a once-reporting snapshot when its evidence ages out", () => {
    const pi = parseOfficePi({ ...fresh, capturedAt: "2020-01-01T00:00:00.000Z", lastVerifiedAt: "2020-01-01T00:00:00.000Z" });
    expect(pi && effectiveOfficeStatus(pi, Date.now())).toBe("stale");
  });

  it("rejects malformed reporting rather than claiming a signed receipt", () => {
    expect(() => parseOfficePi({ ...fresh, receiptHash: null })).toThrow("Invalid office Pi evidence");
  });

  it("fails closed when the owner lookup is unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 403 }));
    render(<OfficeFleetTelemetry getToken={getToken} enabled />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Home reporting is unknown");
    expect(screen.queryByText("Fresh signed Home ID claim")).not.toBeInTheDocument();
  });
});