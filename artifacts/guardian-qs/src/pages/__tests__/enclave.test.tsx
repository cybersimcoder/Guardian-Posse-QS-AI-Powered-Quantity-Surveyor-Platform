import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import ProjectEnclave from "../project/enclave";
beforeEach(() => {
  // This is a control-layout test, not a live project read. Keep the explicit
  // unavailable API response local instead of issuing Node relative-URL fetches.
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: false, status: 503, json: async () => ({ error: "fixture_unavailable" }),
  })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

vi.mock("wouter", () => ({
  useRoute: () => [true, { id: "1" }],
}));

describe("ProjectEnclave UI accessibility and structure", () => {
  it("renders with properly labeled refresh button", async () => {
    render(<ProjectEnclave />);
    const refreshBtn = await screen.findByRole("button", { name: /Refresh status/i });
    expect(refreshBtn).toBeInTheDocument();
    expect(refreshBtn.className).toContain("min-h-[44px]");
    expect(screen.getByRole("note")).toHaveTextContent(/Metadata-only controls/);
    expect(screen.getByText("NOT VERIFIED")).toBeInTheDocument();
  });
  it("does not turn a historical sealed flag into operational encryption or dispatch readiness", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true, json: async () => ({
        initialized: true, sealed: true, keyId: "historical-public-key",
        fingerprint: "old-fingerprint", policy: {}, assetSummary: [], recentEvents: [],
        regulations: [], photoTotal: 0, siemTarget: "not-configured",
        pcmRtosChannel: "legacy asserted encrypted channel",
      }),
    })));
    render(<ProjectEnclave />);
    expect(await screen.findByText("METADATA SEALED")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/do not verify ML-DSA signatures/);
    expect(screen.getByRole("button", { name: "Record C2 intent without dispatch" })).toBeInTheDocument();
    expect(screen.queryByText("legacy asserted encrypted channel")).not.toBeInTheDocument();
    expect(screen.queryByText(/^LIVE$|^SEALED$/)).not.toBeInTheDocument();
  });
});
