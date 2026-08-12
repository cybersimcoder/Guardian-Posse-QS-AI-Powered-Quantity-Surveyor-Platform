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
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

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
  vi.restoreAllMocks();
});

// ── Module mocks ─────────────────────────────────────────────────────────────

const mockRunFpeSimulation = vi.fn(() => ({
  mutate: vi.fn(),
  isPending: false,
}));
const mockGetFpeSimulation = vi.fn(() => ({
  data: undefined,
  isLoading: false,
  refetch: vi.fn(),
}));
const mockGetFpeProject = vi.fn(() => ({
  data: { id: 1, name: "Tablet Test Project" },
}));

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
    mockRunFpeSimulation.mockReturnValue({ mutate: vi.fn(), isPending: true });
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
});
