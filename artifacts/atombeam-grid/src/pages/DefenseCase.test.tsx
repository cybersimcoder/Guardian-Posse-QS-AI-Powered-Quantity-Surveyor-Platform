// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { BOUNDARIES, PHASES, REPLAY_OFFSETS_SECONDS, simulateBoundary, type BoundaryId, type ProductId } from "./defenseCaseModel";
import DefenseCase from "./DefenseCase";

// The owner-scoped live lane has its own tests; these assertions isolate the
// local replay so its controls cannot accidentally start a network request.
vi.mock("./DefenseLiveSignals", () => ({ default: () => <div data-testid="mock-fleet-telemetry">Signed receipt source</div> }));
vi.mock("./DefenseTelemetry", () => ({ default: ({ view }: { view?: string }) => <div data-testid="mock-source-telemetry">{view}</div> }));
vi.mock("./DefenseRecordedChecks", () => ({ default: () => <div>Recorded checks have separate tests.</div> }));
vi.mock("./VerigateOperationalEvidenceCard", () => ({ default: () => <div>VeriGate retention evidence has separate tests.</div> }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
beforeEach(() => vi.useRealTimers());

describe("Pi Fleet defense-case synthetic replay", () => {
  it("uses deterministic bounded fixtures with relative times and explicit provenance", () => {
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

  it("shows a bounded path, step control, reset on scenario change and fleet evidence pathway", () => {
    render(<DefenseCase />);
    expect(screen.getByTestId("section-synthetic-replay").textContent).toContain("SYNTHETIC REPLAY");
    expect(screen.getByTestId("link-defense-back-fleet").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.getByTestId("link-defense-product-governance").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.queryByTestId("table-control-mapping")).toBeNull();
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Awaiting playback");
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-advance-simulation"));
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Intent");
    expect(screen.getByTestId("text-replay-control").textContent).toMatch(/Capture scripted request/);
    expect(screen.getByTestId("text-requested-authority").textContent).toMatch(/No task-owner approval/);
    expect(screen.getByTestId("text-step-1").textContent).toMatch(/Control:/);
    for (let i = 1; i < PHASES.length; i++) fireEvent.click(screen.getByTestId("button-advance-simulation"));
    expect(screen.getByTestId("status-simulation-outcome").textContent).toMatch(/WITHHOLD \/ simulated decision/);
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("button-boundary-relay"));
    expect(screen.getByTestId("text-selected-boundary").textContent).toMatch(/relay/);
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Awaiting playback");
    expect((screen.getByTestId("button-download-simulation") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("text-step-1").textContent).toBe("Awaiting local step");
  });

  it("plays, pauses, changes speed, and resets without external calls", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<DefenseCase />);
    vi.useFakeTimers();
    fireEvent.click(screen.getByTestId("button-toggle-playback"));
    expect(screen.getByTestId("button-toggle-playback").textContent).toContain("Pause");
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Intent");
    fireEvent.click(screen.getByTestId("button-toggle-playback"));
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Intent");
    fireEvent.change(screen.getByTestId("select-playback-speed"), { target: { value: "2" } });
    fireEvent.click(screen.getByTestId("button-toggle-playback"));
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Requirement / authority");
    fireEvent.click(screen.getByTestId("button-reset-simulation"));
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Awaiting playback");
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByTestId("text-replay-stage").textContent).toBe("Awaiting playback");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("has no document handout, PDF viewer, auth, or external case account references", () => {
    const page = readFileSync("src/pages/DefenseCase.tsx", "utf8");
    const css = readFileSync("src/pages/DefenseCase.css", "utf8");
    expect(page).not.toMatch(/useAuth|API_BASE|fetch\(|handout|\.pdf|user-provided|uploaded documents|iframe/i);
    expect(css).not.toMatch(/handout|viewer/i);
    render(<DefenseCase />);
    expect(screen.queryByRole("iframe")).toBeNull();
    expect(screen.getByText(/actual enforcement, containment, and latency remain unverified/i)).toBeTruthy();
  });

  it("remains registered as an exact route from the fleet", () => {
    expect(readFileSync("src/App.tsx", "utf8")).toContain('<Route path="/pi-fleet/defense-case" component={DefenseCase} />');
    expect(readFileSync("src/pages/PiFleetDashboard.tsx", "utf8")).toContain('<Link href="/pi-fleet/defense-case" data-testid="link-defense-case"');
  });

  it("opens three separate telemetry modals on demand and closes each before mounting another source", async () => {
    render(<DefenseCase />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByTestId("mock-fleet-telemetry")).toBeNull();
    expect(screen.queryByTestId("mock-source-telemetry")).toBeNull();
    for (const source of ["fleet", "alerts", "relay"]) {
      fireEvent.click(screen.getByTestId(`button-telemetry-${source}`));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      expect(screen.getByTestId(`modal-telemetry-${source}`)).toBeTruthy();
      if (source === "fleet") {
        expect(screen.getByTestId("mock-fleet-telemetry")).toBeTruthy();
        expect(screen.queryByTestId("mock-source-telemetry")).toBeNull();
      } else {
        expect(screen.getByTestId("mock-source-telemetry").textContent).toBe(source);
        expect(screen.queryByTestId("mock-fleet-telemetry")).toBeNull();
      }
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(`button-telemetry-${source}`)));
    }
    fireEvent.click(screen.getByTestId("button-telemetry-fleet"));
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("removes passive copy while keeping scenario controls and essential provenance", () => {
    render(<DefenseCase />);
    expect(screen.queryByText("From model to evidence.")).toBeNull();
    expect(screen.queryByText("Prove the stop point")).toBeNull();
    expect(screen.queryByText("Keep provenance separate")).toBeNull();
    expect(screen.getByText(/No live enforcement/)).toBeTruthy();
    expect(screen.getByTestId("button-toggle-playback")).toBeTruthy();
    expect(screen.getByTestId("button-download-simulation")).toBeTruthy();
  });
});