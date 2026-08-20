import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SignEvidencePanel, WrsEvidencePanel } from "../MarssimEvidence";
import { calculateMarssimWrs } from "@/lib/marssimWrs";

describe("MARSSIM evidence panels", () => {
  it("renders WRS transformations, pooled ranks, and the intentional non-spatial state", () => {
    const result = calculateMarssimWrs({ reference: [1, 2, 3], survey: [2, 3, 6], dcglW: 1 });
    render(
      <WrsEvidencePanel
        result={result!}
        rawReference="1 2 3"
        rawSurvey="2 3 6"
        unit="dpm/100cm²"
      />,
    );

    expect(screen.getByTestId("wrs-evidence-panel")).toBeTruthy();
    expect(screen.getByText("Adjusted-reference transformation")).toBeTruthy();
    expect(screen.getByText("Pooled ranks and ties")).toBeTruthy();
    expect(screen.getAllByText(/No map is shown unless actual coordinate columns are imported/)).toHaveLength(2);
  });

  it("renders tied Sign Test observations as excluded from the effective sample", () => {
    render(
      <SignEvidencePanel
        measurements={[0, 5, 9]}
        dcglW={5}
        pValue={0.125}
        pass={false}
        criticalValue={0}
        method="Exact binomial upper-tail"
        rawInput="0 5 9"
      />,
    );

    expect(screen.getByTestId("sign-evidence-panel")).toBeTruthy();
    expect(screen.getByText((_, element) => element?.textContent === "● tied: 1")).toBeTruthy();
    expect(screen.getByText("excluded")).toBeTruthy();
    expect(screen.getByText(/Exact binomial upper-tail/)).toBeTruthy();
  });

  it("shows WRS spatial coverage only after a complete validated coordinate import", async () => {
    const result = calculateMarssimWrs({ reference: [1, 2], survey: [2, 6], dcglW: 1 });
    const { container } = render(
      <WrsEvidencePanel
        result={result!}
        rawReference="1 2"
        rawSurvey="2 6"
        unit="dpm/100cm²"
      />,
    );

    expect(screen.queryByTestId("marssim-spatial-coverage")).toBeNull();
    const input = container.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    const file = {
      name: "validated-coordinates.csv",
      text: async () => "id,latitude,longitude\nR1,35.221,-92.428\nR2,35.222,-92.429\nS1,35.223,-92.430\nS2,35.224,-92.431",
    };
    fireEvent.change(input!, { target: { files: [file] } });

    await waitFor(() => expect(screen.getByTestId("marssim-spatial-coverage")).toBeTruthy());
    expect(screen.getByText(/Validated spatial coverage/)).toBeTruthy();
    expect(screen.getAllByText(/Coordinates supplied; spatial review is available/)).toHaveLength(2);
  });
});