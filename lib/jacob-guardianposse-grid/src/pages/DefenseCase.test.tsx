// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { BOUNDARIES, PHASES, REPLAY_OFFSETS_SECONDS, simulateBoundary, type BoundaryId, type ProductId } from "./defenseCaseModel";
import DefenseCase from "./DefenseCase";

vi.mock("@/components/PageMeta", () => ({ PageMeta: () => null }));
vi.mock("./DefenseLiveSignals", () => ({ default: () => <div data-testid="mock-fleet-telemetry">Signed receipt source</div> }));
vi.mock("./DefenseTelemetry", () => ({ default: ({ view }: { view?: string }) => <div data-testid="mock-source-telemetry">{view}</div> }));
vi.mock("./DefenseRecordedChecks", () => ({ default: () => <div>Recorded checks have separate tests.</div> }));
vi.mock("./DefenseTestProcedure", () => ({ default: () => <div>Source-comparison procedure has separate tests.</div> }));
vi.mock("./VerigateOperationalEvidenceCard", () => ({ default: () => <div>VeriGate retention evidence has separate tests.</div> }));
afterEach(cleanup);

describe("Fleet verification retains real tools without a scripted replay", () => {
  // Historical fixture semantics remain tested even though their UI was removed.
  it("preserves the deterministic model's provenance and lack of external effects", () => {
    expect(BOUNDARIES).toHaveLength(5);
    const expectedOwners: Record<BoundaryId, ProductId[]> = {
      scope: ["ai-governor"], "shared-tool": ["ai-governor", "spiderclaw"],
      relay: ["spiderclaw"], upload: ["spiderclaw"], enrollment: ["sovereign-pi"],
    };
    for (const boundary of BOUNDARIES) {
      const record = simulateBoundary(boundary.id);
      expect(record).toEqual(simulateBoundary(boundary.id));
      expect(record.fixture).toMatch(/\.invalid$/);
      expect(record.externalCalls).toBe(false);
      expect(record.incidentProof).toBe(false);
      expect(record.outcome).toBe("WITHHOLD");
      expect(record.chain.map(step => step.phase)).toEqual(PHASES);
      expect(record.chain.map(step => step.offsetSeconds)).toEqual(REPLAY_OFFSETS_SECONDS);
      expect(record.chain.map(step => step.provenance)).toEqual([
        "SCRIPTED INPUT", "SCRIPTED INPUT", "SIMULATED EVALUATION",
        "SIMULATED EVALUATION", "SIMULATED OUTPUT", "SIMULATED OUTPUT",
      ]);
      expect(record.chain[3].control).toMatch(/WITHHOLD \+ ALERT/);
      expect(record.chain[4].value).toMatch(/^No /);
      expect(boundary.ownerProductIds).toEqual(expectedOwners[boundary.id]);
      expect(boundary.preconditions.length).toBeGreaterThan(0);
      expect(boundary.evidenceRequired.length).toBeGreaterThan(0);
      expect(boundary.controlStatus).toMatch(/unverified/);
    }
  });
  it("keeps checks, procedure, evidence and explicit authority caveats", () => {
    render(<DefenseCase />);
    expect(screen.getByRole("heading", { name: "Fleet verification" })).toBeTruthy();
    expect(screen.getByText("Recorded checks have separate tests.")).toBeTruthy();
    expect(screen.getByText("Source-comparison procedure has separate tests.")).toBeTruthy();
    expect(screen.getByText("VeriGate retention evidence has separate tests.")).toBeTruthy();
    expect(screen.getByText(/does not authorize active security operations/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Pi Fleet" }).getAttribute("href")).toBe("/pi-fleet");
    expect(screen.queryByTestId("section-synthetic-replay")).toBeNull();
    expect(screen.queryByTestId("button-toggle-playback")).toBeNull();
    expect(screen.queryByTestId("button-download-simulation")).toBeNull();
  });
  it("retains its exact bookmarked route and fleet launcher", () => {
    expect(readFileSync("src/App.tsx", "utf8")).toContain('<Route path="/pi-fleet/defense-case" component={DefenseCase} />');
    expect(readFileSync("src/pages/PiFleetDashboard.tsx", "utf8")).toContain('<Link href="/pi-fleet/defense-case" data-testid="link-defense-case"');
  });
  it("opens real telemetry sources only on demand and restores focus", async () => {
    render(<DefenseCase />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByTestId("mock-fleet-telemetry")).toBeNull();
    for (const source of ["fleet", "alerts", "relay"]) {
      fireEvent.click(screen.getByTestId(`button-telemetry-${source}`));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      if (source === "fleet") {
        expect(screen.getByTestId("mock-fleet-telemetry")).toBeTruthy();
        expect(screen.queryByTestId("mock-source-telemetry")).toBeNull();
      } else {
        expect(screen.getByTestId("mock-source-telemetry").textContent).toBe(source);
        expect(screen.queryByTestId("mock-fleet-telemetry")).toBeNull();
      }
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(document.activeElement).toBe(screen.getByTestId(`button-telemetry-${source}`));
    }
    fireEvent.click(screen.getByTestId("button-telemetry-fleet"));
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
