/**
 * Smoke tests — Simulation page at 768 px tablet viewport  (task #488)
 *
 * Guards that the Monte Carlo Simulation page renders correctly at a 768 px
 * tablet viewport — the layout breakpoint where flex-wrap columns switch and
 * mobile-nav transitions to a stacked layout.
 *
 * Tests:
 *   1. Run Simulation button is rendered and enabled on cold mount.
 *   2. Distribution-type selector is present at tablet width.
 *   3. Empty state ("No simulation results yet") shows when the API returns
 *      no prior simulation.
 *   4. Loading skeleton is shown while the simulation mutation is pending.
 *
 * All API hooks are stubbed at the module level; no real HTTP calls are made.
 */

import React from "react";
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

// ── jsdom stubs ─────────────────────────────────────────────────────────────

beforeAll(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  }
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
  // Set tablet viewport width (768 px)
  Object.defineProperty(window, "innerWidth", { value: 768, writable: true, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 1024, writable: true, configurable: true });
});

afterEach(() => {
  cleanup();
  mockMutate.mockClear();
  vi.restoreAllMocks();
});

// ── Module mocks ─────────────────────────────────────────────────────────────

// Persistent mutate spy — shared so click tests can assert it was called
const mockMutate = vi.fn();
const mockRunFpeSimulation = vi.fn(() => ({
  mutate: mockMutate,
  isPending: false,
}));
const mockGetFpeSimulation = vi.fn(() => ({
  data: undefined as unknown,
  isLoading: false,
  refetch: vi.fn(),
}));
const mockGetFpeProject = vi.fn(() => ({
  data: { id: 1, name: "Tablet Test Project" },
}));

beforeEach(() => {
  mockRunFpeSimulation.mockReturnValue({ mutate: mockMutate, isPending: false });
  mockGetFpeSimulation.mockReturnValue({ data: undefined, isLoading: false, refetch: vi.fn() });
});

vi.mock("@/lib/api", () => ({
  useRunFpeSimulation: () => mockRunFpeSimulation(),
  useGetFpeSimulation: () => mockGetFpeSimulation(),
  useGetFpeProject: () => mockGetFpeProject(),
}));

// wouter useParams returns the route params
vi.mock("wouter", () => ({
  useParams: () => ({ id: "1" }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

// tanstack-query is not used in render path — stub invalidateQueries
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

// Toast
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

// ── Lazy component loader ────────────────────────────────────────────────────

let SimulationPage: React.ComponentType;
async function getComponent() {
  if (!SimulationPage) {
    const mod = await import("../simulation");
    SimulationPage = mod.default;
  }
  return SimulationPage;
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("Simulation page — tablet layout (768 × 1024)", () => {
  it("renders 'Monte Carlo Simulation' heading at tablet viewport", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText("Monte Carlo Simulation")).toBeTruthy();
  });

  it("renders the Run Simulation button at tablet viewport", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const btn = screen.getByTestId("button-run-simulation");
    expect(btn).toBeTruthy();
    // Button must not be disabled on cold mount (mutation idle)
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it("renders the distribution-type selector at tablet viewport", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("select-dist-type")).toBeTruthy();
  });

  it("shows the empty state when no simulation has been run yet", async () => {
    // API returns undefined for simulation data (no prior run)
    mockGetFpeSimulation.mockReturnValue({ data: undefined, isLoading: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("empty-simulation")).toBeTruthy();
    expect(screen.getByText(/No simulation results yet/i)).toBeTruthy();
  });

  it("shows the loading spinner while the simulation mutation is pending", async () => {
    // Simulate isPending=true (mutation in-flight)
    mockRunFpeSimulation.mockReturnValue({ mutate: mockMutate, isPending: true });
    // No simulation data yet (pending result)
    mockGetFpeSimulation.mockReturnValue({ data: undefined, isLoading: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // The loading spinner must be shown
    expect(screen.getByTestId("sim-pending-spinner")).toBeTruthy();
    // The empty-state must NOT be shown while pending
    expect(screen.queryByTestId("empty-simulation")).toBeNull();
    // The button must be disabled while the mutation is in-flight
    const btn = screen.getByTestId("button-run-simulation");
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });

  it("clicking Run Simulation fires the mutation with correct payload (#488)", async () => {
    // Cold mount — no prior simulation
    mockGetFpeSimulation.mockReturnValue({ data: undefined, isLoading: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    const btn = screen.getByTestId("button-run-simulation");
    // Simulate user click at 768 px tablet viewport
    fireEvent.click(btn);
    // mutation.mutate must have been called exactly once
    expect(mockMutate).toHaveBeenCalledTimes(1);
    // First arg: { id, data: { runCount, distributionType } }
    const [callArg] = mockMutate.mock.calls[0];
    expect(callArg).toMatchObject({
      id: 1,
      data: expect.objectContaining({
        runCount: expect.any(Number),
        distributionType: expect.any(String),
      }),
    });
    // runCount must be a positive integer
    expect(callArg.data.runCount).toBeGreaterThan(0);
  });

  it("results tiles are visible after simulation completes (#488)", async () => {
    // Pre-populate with mock simulation result so the results section renders
    const mockSim = {
      id: 42,
      runCount: 10000,
      distributionType: "pert_beta",
      runDurationMs: 1234,
      p10FinishDate: "2027-01-10",
      p50FinishDate: "2027-03-15",
      p80FinishDate: "2027-05-20",
      p90FinishDate: "2027-07-01",
      meanDurationDays: 300,
      stdDevDays: 30,
      p50TotalCost: 1000000,
      p80TotalCost: 1200000,
      p90TotalCost: 1400000,
      p10TotalCost: 800000,
      sCurveData: [],
      completionDistribution: [],
    };
    mockGetFpeSimulation.mockReturnValue({ data: mockSim, isLoading: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // Empty state must not be shown when results are present
    expect(screen.queryByTestId("empty-simulation")).toBeNull();
    // The median (P50) finish tile must be rendered
    expect(screen.getByTestId("tile-p50")).toBeTruthy();
    // The P80 finish tile (recommended) must be rendered
    expect(screen.getByTestId("tile-p80")).toBeTruthy();
    // The spinner must not be shown
    expect(screen.queryByTestId("sim-pending-spinner")).toBeNull();
  });
});
