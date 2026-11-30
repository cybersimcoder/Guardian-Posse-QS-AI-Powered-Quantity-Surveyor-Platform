import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/lib/calcTrack", () => ({ trackCalcUse: vi.fn() }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }) }));

afterEach(cleanup);

describe("RealityCaptureCapacity", () => {
  it("renders an honest hardware recommendation and recalculates", async () => {
    const { default: RealityCaptureCapacity } = await import("../RealityCaptureCapacity");
    render(<RealityCaptureCapacity />);

    expect(screen.getByTestId("recommendation-mac").textContent).toMatch(/Mac/);
    expect(screen.getByTestId("metric-raw").textContent).toMatch(/TB|GB/);
    expect(screen.getByText(/not an NQA-1 certification/i)).toBeTruthy();
    expect(screen.getByText(/controlled report restricted to administrators/i)).toBeTruthy();
    expect(screen.getByTestId("text-p0-coverage").textContent).toContain("P0 baseline included");
    expect(screen.getByTestId("checkbox-segmentation")).toBeTruthy();
    expect(screen.getByTestId("checkbox-controlled-reports")).toBeTruthy();

    fireEvent.change(screen.getByTestId("input-scans"), { target: { value: "120" } });
    fireEvent.change(screen.getByTestId("input-points-per-scan"), { target: { value: "500" } });

    expect(screen.getByTestId("recommendation-mac").textContent).toContain("Mac Studio");
  });
});