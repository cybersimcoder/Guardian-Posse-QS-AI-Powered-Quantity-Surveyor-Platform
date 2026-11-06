import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PqcEvidenceFreshness } from "./PqcEvidenceFreshness";
// getApiBase is an artifact prefix, not the /api endpoint prefix.
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "X-Fixture": "test" }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Read-only PQCB freshness controls", () => {
  it("does not read or manufacture evidence until the operator checks", () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    render(<PqcEvidenceFreshness />);
    expect(screen.getByText("Freshness: NOT CHECKED")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("sends the selected age policy and displays stale evidence without changing its date", async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({
      status: "intact", current: { count: 1 },
      freshness: { status: "stale", satisfiesPolicy: false, anchoredAt: "2000-01-01T00:00:00Z", checkedAt: "2026-11-06T00:00:00Z", reason: "Observation too old." },
    }) }));
    vi.stubGlobal("fetch", fetch);
    render(<PqcEvidenceFreshness />);
    fireEvent.change(screen.getByLabelText("Maximum observation age in hours"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check evidence freshness" }));
    expect(await screen.findByText("Anchor freshness: STALE")).toBeInTheDocument();
    expect(screen.getByText("Anchor observation: 2000-01-01T00:00:00Z")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/pqc-compliance-bundle/chain/anchor?maxAnchorAgeSeconds=3600",
      { headers: { "X-Fixture": "test" } });
    fireEvent.change(screen.getByLabelText("Maximum observation age in hours"), { target: { value: "2" } });
    expect(screen.getByText("Freshness: NOT CHECKED")).toBeInTheDocument();
  });
  it("does not promote an older API's intact-only response into fresh evidence", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ status: "intact" }) })));
    render(<PqcEvidenceFreshness />);
    fireEvent.click(screen.getByRole("button", { name: "Check evidence freshness" }));
    expect(await screen.findByText("Anchor freshness: UNAVAILABLE")).toBeInTheDocument();
  });
  it("shows missing operational receipts explicitly", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({
      status: "indeterminate", current: { count: 0 },
      freshness: { status: "indeterminate", satisfiesPolicy: false, anchoredAt: null, checkedAt: "", reason: "Chain empty." },
    }) })));
    render(<PqcEvidenceFreshness />);
    fireEvent.click(screen.getByRole("button", { name: "Check evidence freshness" }));
    expect(await screen.findByText(/Operational evidence is missing/)).toBeInTheDocument();
  });
  it("does not treat denied access as a successful freshness check", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403 })));
    render(<PqcEvidenceFreshness />);
    fireEvent.click(screen.getByRole("button", { name: "Check evidence freshness" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Administrator access is required");
  });
  it("fails explicitly on malformed freshness data instead of crashing or showing fresh", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({
      status: "intact", freshness: { status: "fresh" },
    }) })));
    render(<PqcEvidenceFreshness />);
    fireEvent.click(screen.getByRole("button", { name: "Check evidence freshness" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid freshness assessment");
    expect(screen.queryByText("Anchor freshness: FRESH")).not.toBeInTheDocument();
  });
});
