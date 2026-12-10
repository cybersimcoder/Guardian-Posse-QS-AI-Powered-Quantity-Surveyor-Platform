/**
 * Smoke test — Forward Plan Engine Variance Analysis page
 *
 * Covers: loading / empty / populated / error states.
 * API calls are fully stubbed.
 */

import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// jsdom doesn't ship ResizeObserver; stub it so recharts/layout hooks don't throw
beforeAll(() => {
  if (typeof window !== "undefined" && !window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const mockUseGetFpeVariance = vi.fn();
const mockUseGetFpeProject = vi.fn();
const mockUseGetFpePatternIntelligence = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeVariance:            () => mockUseGetFpeVariance(),
  useGetFpeProject:             () => mockUseGetFpeProject(),
  useGetFpePatternIntelligence: () => mockUseGetFpePatternIntelligence(),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:      ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

vi.mock("@/components/fpe/shell", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  PageHeader: ({ eyebrow, title, actions }: any) => (
    <header><div>{eyebrow}</div><h1>{title}</h1>{actions}</header>
  ),
}));

let VarianceAnalysis: React.ComponentType;
async function getComponent() {
  if (!VarianceAnalysis) {
    VarianceAnalysis = (await import("../variance-analysis")).default;
  }
  return VarianceAnalysis;
}

const PROJECT = { id: 1, name: "Project Alpha", status: "active", dataDate: "2026-08-01", totalActivities: 50, subprojects: [], hasSimulation: false };

const VARIANCE = {
  overallSpi: 0.92,
  overallCpi: 1.03,
  overallBac: 100000,
  overallEac: 102000,
  overallEtc: 25000,
  bySubproject: [
    { subproject: "Civil", activityCount: 12, sv: -4, spi: 0.92, cv: 1000, cpi: 1.03,
      bac: 60000, eac: 62000, percentComplete: 45.5, criticalCount: 2, healthStatus: "yellow" as const },
  ],
};

const PATTERN_INTEL = {
  spih: { receipt: "SPIH-RECEIPT-001", overallRisk: "MEDIUM", summary: "Schedule pressure detected.", recommendations: ["Review critical path."] },
  spif: { zeroFloatCount: 2, avgFloat: 4 },
};

function setHooks(variance: unknown, overrides: Record<string, unknown> = {}) {
  mockUseGetFpeProject.mockReturnValue({
    data: PROJECT, isLoading: false, isError: false, ...overrides,
  });
  mockUseGetFpeVariance.mockReturnValue({
    data: variance, isLoading: false, isError: false, ...overrides,
  });
  mockUseGetFpePatternIntelligence.mockReturnValue({
    data: PATTERN_INTEL, isLoading: false, isError: false,
  });
}

describe("Variance Analysis — loading state", () => {
  it("renders without throwing while data is loading", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseGetFpeVariance.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseGetFpePatternIntelligence.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Variance Analysis — populated state", () => {
  it("renders all four metric tiles (SPI, CPI, BAC, EAC)", async () => {
    setHooks(VARIANCE);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("tile-spi")).toBeTruthy();
    expect(screen.getByTestId("tile-cpi")).toBeTruthy();
    expect(screen.getByTestId("tile-bac")).toBeTruthy();
    expect(screen.getByTestId("tile-eac")).toBeTruthy();
  });

  it("renders a row for each subproject", async () => {
    setHooks(VARIANCE);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("row-variance-Civil")).toBeTruthy();
    expect(screen.getByTestId("badge-health-Civil")).toBeTruthy();
  });
});

describe("Variance Analysis — empty state", () => {
  it("shows the empty state when bySubproject is empty", async () => {
    setHooks({ ...VARIANCE, bySubproject: [] });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("empty-variance")).toBeTruthy();
  });
});

describe("Variance Analysis — error state", () => {
  it("renders the error state when the API fails", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    mockUseGetFpeVariance.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    mockUseGetFpePatternIntelligence.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-variance")).toBeTruthy();
  });
});
