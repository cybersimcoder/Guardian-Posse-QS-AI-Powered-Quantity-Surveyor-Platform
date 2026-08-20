import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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
});