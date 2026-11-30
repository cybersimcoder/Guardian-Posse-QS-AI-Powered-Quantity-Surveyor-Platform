/**
 * Smoke test — Forward Plan Engine Export Center page
 *
 * Covers: loaded state with format cards and export buttons,
 * plus the confidence-level selector.
 */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const mockUseGetFpeProject = vi.fn();
const mockUseGetFpeSimulation = vi.fn();
const mockUseExportFpeProject = vi.fn();
const mockUseGenerateFpeWeeklyReport = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeProject:            () => mockUseGetFpeProject(),
  useGetFpeSimulation:         () => mockUseGetFpeSimulation(),
  useExportFpeProject:         () => mockUseExportFpeProject(),
  useGenerateFpeWeeklyReport:  () => mockUseGenerateFpeWeeklyReport(),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:      ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

let ExportCenter: React.ComponentType;
async function getComponent() {
  if (!ExportCenter) {
    ExportCenter = (await import("../export-center")).default;
  }
  return ExportCenter;
}

const PROJECT = { id: 1, name: "Project Alpha", status: "active", dataDate: "2026-08-01", totalActivities: 30, subprojects: ["Civil"], hasSimulation: true };

function setHooks() {
  mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
  mockUseGetFpeSimulation.mockReturnValue({ data: { runId: "SIM-001" }, isLoading: false, isError: false });
  mockUseExportFpeProject.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
  mockUseGenerateFpeWeeklyReport.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
}

describe("Export Center — loading state", () => {
  it("renders without throwing while loading", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseGetFpeSimulation.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseExportFpeProject.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    mockUseGenerateFpeWeeklyReport.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Export Center — populated state", () => {
  it("renders the confidence level selector", async () => {
    setHooks();
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("select-confidence")).toBeTruthy();
  });

  it("renders export format cards for all standard formats", async () => {
    setHooks();
    const Cmp = await getComponent();
    render(<Cmp />);
    // The export formats known to be in the page
    const formats = ["xer", "p6xml", "excel"];
    for (const fmt of formats) {
      const card = document.querySelector(`[data-testid="card-export-${fmt}"]`);
      expect(card, `card-export-${fmt} should exist`).toBeTruthy();
    }
  });

  it("renders export buttons for each format card", async () => {
    setHooks();
    const Cmp = await getComponent();
    render(<Cmp />);
    const formats = ["xer", "p6xml", "excel"];
    for (const fmt of formats) {
      const btn = document.querySelector(`[data-testid="button-export-${fmt}"]`);
      expect(btn, `button-export-${fmt} should exist`).toBeTruthy();
    }
  });
});
