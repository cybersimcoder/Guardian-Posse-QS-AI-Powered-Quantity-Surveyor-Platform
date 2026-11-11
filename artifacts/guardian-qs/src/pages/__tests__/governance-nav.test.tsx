// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
afterEach(cleanup);
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { ChainDirectory, filterEntries, PAGE_SIZE, type CatalogueEntry } from "../GovernanceChains";
import { AdmissionView, CandidateReview, ADMISSION_ROW_LIMIT } from "../VeriGateAdmission";
import type { NativeResultsState, NativeBridgeJob } from "@/hooks/use-native-bridge-results";

const e = (id: string, cat: CatalogueEntry["category"]): CatalogueEntry => ({ id, name: `Chain ${id}`, path: `/p-${id}`, aliases: [`al-${id}`], component: "C", source: "s", category: cat, evidenceBasis: "source-reference" });
const cat = { schema: "x", evidenceBasis: "y", entries: [e("a", "governance"), e("b", "verigate")], excludedDynamicRoutes: 2 };

describe("directory", () => {
  it("links, filters, empty", () => {
    render(<ChainDirectory catalogue={cat} />);
    expect(screen.getByTestId("gc-link-a").getAttribute("href")).toBe("/p-a");
    fireEvent.click(screen.getByTestId("gc-filter-verigate"));
    expect(screen.queryByTestId("gc-card-a")).toBeNull();
    fireEvent.change(screen.getByTestId("gc-search"), { target: { value: "zzz" } });
    expect(screen.getByTestId("gc-empty")).toBeTruthy();
    expect(filterEntries(cat.entries, "al-a", "all")).toHaveLength(1);
  });
});
const job = (n: number): NativeBridgeJob => ({ jobId: `j${n}`, action: "nc2.roundtrip", phase: "queued", timestamp: `2025-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`, inputSha256: null, inputBytes: null, encodedBytes: null, encodedSha256: null, ticketHash: "x", receiptHash: null, signatureVerified: false, processTerminationVerified: null, reason: null });
const st = (o: Partial<NativeResultsState>): NativeResultsState => ({ source: "local", data: null, loading: false, error: null, stale: false, lastFetchedAt: null, refresh: () => {}, ...o });
const data = (n: number, state: "available" | "integrity_error" | "quarantined" = "available") => ({ schema: "gp.rtos.hub.live-results.v1" as const, identityDomain: "platform" as const, capturedAt: "t", status: "available" as const, productionReady: false as const, reason: null,
  bridges: [{ projectId: 1, nodeId: "n", state: state as "available", reason: state === "available" ? null : "bad", capturedAt: "t", jobs: Array.from({ length: n }, (_, i) => job(i)) }] });
describe("admission", () => {
  it("shows boundary labels and stages without buttons", () => {
    render(<AdmissionView />);
    expect(screen.getByTestId("admission-not-ready")).toBeTruthy();
    expect(screen.getByTestId("admission-boundaries").textContent).toMatch(/not an accepted receiver admission/);
    expect(screen.getByTestId("admission-no-accept")).toBeTruthy();
    expect(screen.getByTestId("admission-item-source")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("hosted/signed-out/no-data/unavailable states", () => {
    const { unmount } = render(<CandidateReview s={st({ source: "hosted" })} />);
    expect(screen.getByTestId("admission-hosted")).toBeTruthy(); unmount();
    const r2 = render(<CandidateReview s={st({ source: "signed-out" })} />);
    expect(screen.getByTestId("admission-signed-out")).toBeTruthy(); r2.unmount();
    const r3 = render(<CandidateReview s={st({})} />);
    expect(screen.getByTestId("admission-no-data")).toBeTruthy(); r3.unmount();
    render(<CandidateReview s={st({ error: "boom" })} />);
    expect(screen.getByTestId("admission-unavailable")).toBeTruthy();
  });
  it("bounds rows, shows stale and never accepts", () => {
    render(<CandidateReview s={st({ data: data(ADMISSION_ROW_LIMIT + 3), stale: true })} />);
    expect(screen.getByTestId("admission-limit").textContent).toMatch(/newest 10 of 13/);
    expect(screen.getByTestId("admission-freshness").textContent).toMatch(/STALE/);
    expect(screen.getByTestId("admission-status-j12").textContent).toBe("pending_revalidation");
    expect(screen.getByTestId("admission-accepted-j12").textContent).toMatch(/^no/);
    expect(screen.queryByTestId("admission-row-j0")).toBeNull();
  });
});
describe("broken bridge", () => {
  it("shows quarantined bridge and pending_revalidation", () => {
    render(<CandidateReview s={st({ data: data(2, "quarantined"), lastFetchedAt: Date.now() })} />);
    expect(screen.getByTestId("admission-bridge-1-n").textContent).toMatch(/quarantined \(bad\)/);
    expect(screen.getByTestId("admission-bridge-warning")).toBeTruthy();
    expect(screen.getByTestId("admission-status-j1").textContent).toBe("pending_revalidation");
  });
  it("old read is stale and errors keep data stale", () => {
    render(<CandidateReview s={st({ data: data(1), lastFetchedAt: Date.now() - 61000 })} />);
    expect(screen.getByTestId("admission-status-j0").textContent).toBe("pending_revalidation");
    expect(screen.getByTestId("admission-freshness").textContent).toMatch(/STALE READ/);
  });
  it("sorts globally by timestamp", () => {
    const d = data(3); d.bridges[0].jobs[0].timestamp = "2030-01-01T00:00:00Z";
    render(<CandidateReview s={st({ data: d })} />);
    const ids = screen.getAllByTestId(/^admission-row-/).map(r => r.getAttribute("data-testid"));
    expect(ids[0]).toBe("admission-row-j0");
  });
});
describe("pagination", () => {
  it("bounds cards to page size", () => {
    const many = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => e(`m${i}`, "domain"));
    render(<ChainDirectory catalogue={{ ...cat, entries: many }} />);
    expect(screen.getAllByTestId(/^gc-card-/)).toHaveLength(PAGE_SIZE);
    fireEvent.click(screen.getByTestId("gc-next"));
    expect(screen.getAllByTestId(/^gc-card-/)).toHaveLength(5);
    expect(screen.getByTestId("gc-skip-live")).toBeTruthy();
  });
});
describe("external and context links", () => {
  it("external uses installed sibling port; context goes to /dashboard", () => {
    const ext = { ...e("x", "domain"), external: true, path: "/guardianposse-grid/x" };
    const ctx = { ...e("c", "domain"), requiresContext: true, path: "/projects/:id/foo", routeTemplates: ["/projects/:id/foo"] };
    render(<ChainDirectory catalogue={{ ...cat, entries: [ext, ctx] }} />);
    expect(screen.getByTestId("gc-link-x").getAttribute("href")).toBe("http://localhost:5176/guardianposse-grid/x");
    expect(screen.getByTestId("gc-external-x")).toBeTruthy();
    expect(screen.getByTestId("gc-link-c").getAttribute("href")).toBe("/dashboard");
    expect(screen.getByTestId("gc-context-c")).toBeTruthy();
  });
});
describe("navigation reachability", () => {
  it("routes and nav entries exist", () => {
    const app = readFileSync("src/App.tsx", "utf8"), nav = readFileSync("src/components/layout/GlobalNav.tsx", "utf8");
    for (const p of ["/governance-chains", "/verigate-admission"]) {
      expect(app).toContain(`path="${p}"`); expect(nav).toContain(`path: "${p}"`);
    }
  });
});
