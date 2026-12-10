/**
 * Smoke test — Forward Plan Engine Action Queue page
 *
 * The page has no data-testid attributes on its content, but the
 * header controls and loading skeleton are always present.
 * Smoke tests confirm the page mounts without throwing in all data states.
 */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const mockUseGetFpeProject = vi.fn();
const mockUseGetFpeVariance = vi.fn();
const mockUseGetFpeSimulation = vi.fn();
const mockUseListFpeActivities = vi.fn();
const mockUseGetFpeForwardPlan = vi.fn();
const mockUseGetFpeForensics = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  // deriveActionItems is pure logic — use the real implementation
  const real = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...real,
    useGetFpeProject:     () => mockUseGetFpeProject(),
    useGetFpeVariance:    () => mockUseGetFpeVariance(),
    useGetFpeSimulation:  () => mockUseGetFpeSimulation(),
    useListFpeActivities: () => mockUseListFpeActivities(),
    useGetFpeForwardPlan: () => mockUseGetFpeForwardPlan(),
    useGetFpeForensics:   () => mockUseGetFpeForensics(),
  };
});

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:      ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

let ActionQueue: React.ComponentType;
async function getComponent() {
  if (!ActionQueue) {
    ActionQueue = (await import("../action-queue")).default;
  }
  return ActionQueue;
}

const PROJECT = { id: 1, name: "Project Alpha", status: "active", dataDate: "2026-08-01", totalActivities: 30, subprojects: ["Civil"], hasSimulation: true };

function setAllLoading() {
  const loading = { data: undefined, isLoading: true, isError: false };
  mockUseGetFpeProject.mockReturnValue(loading);
  mockUseGetFpeVariance.mockReturnValue(loading);
  mockUseGetFpeSimulation.mockReturnValue(loading);
  mockUseListFpeActivities.mockReturnValue(loading);
  mockUseGetFpeForwardPlan.mockReturnValue(loading);
  mockUseGetFpeForensics.mockReturnValue(loading);
}

function setAllEmpty() {
  const ok = (data: unknown) => ({ data, isLoading: false, isError: false });
  mockUseGetFpeProject.mockReturnValue(ok(PROJECT));
  mockUseGetFpeVariance.mockReturnValue(ok({ overallSpi: 1.0, overallCpi: 1.0, overallBac: 0, overallEac: 0, overallEtc: 0, bySubproject: [] }));
  mockUseGetFpeSimulation.mockReturnValue(ok(null));
  mockUseListFpeActivities.mockReturnValue(ok([]));
  mockUseGetFpeForwardPlan.mockReturnValue(ok(null));
  mockUseGetFpeForensics.mockReturnValue(ok(null));
}

describe("Action Queue — loading state", () => {
  it("renders without throwing while all data is loading", async () => {
    setAllLoading();
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Action Queue — empty state (all clear)", () => {
  it("renders without throwing when no action items are derived", async () => {
    setAllEmpty();
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
    // Page text should mention some variant of the queue
    const body = document.body.textContent ?? "";
    expect(body.length).toBeGreaterThan(0);
  });
});

describe("Action Queue — with derived actions", () => {
  it("renders without throwing when variance data produces action items", async () => {
    const ok = (data: unknown) => ({ data, isLoading: false, isError: false });
    mockUseGetFpeProject.mockReturnValue(ok(PROJECT));
    // SPI < 0.95 should trigger a schedule-risk action
    mockUseGetFpeVariance.mockReturnValue(ok({
      overallSpi: 0.78, overallCpi: 0.91, overallBac: 100000,
      overallEac: 115000, overallEtc: 30000,
      bySubproject: [
        { subproject: "Civil", activityCount: 10, sv: -5000, spi: 0.78,
          cv: -3000, cpi: 0.91, bac: 60000, eac: 68000,
          percentComplete: 40, criticalCount: 5, healthStatus: "red" as const },
      ],
    }));
    mockUseGetFpeSimulation.mockReturnValue(ok(null));
    mockUseListFpeActivities.mockReturnValue(ok([
      { id: 1, activityId: "A-001", activityName: "Excavation",
        wbsCode: "1.1", subproject: "Civil", plannedStart: "2026-07-01",
        plannedFinish: "2026-07-31", originalDuration: 30, remainingDuration: 18,
        percentComplete: 40, budgetedCost: 10000, earnedValue: 4000,
        actualCost: 5000, optimisticDuration: 25, mostLikelyDuration: 30,
        pessimisticDuration: 40, riskLevel: "high", criticalPath: true,
        totalFloat: 0, source: "p6" },
    ]));
    mockUseGetFpeForwardPlan.mockReturnValue(ok(null));
    mockUseGetFpeForensics.mockReturnValue(ok(null));
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});
