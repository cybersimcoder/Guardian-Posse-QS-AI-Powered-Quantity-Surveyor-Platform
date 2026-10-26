import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { PcmGovernanceSchematic } from "./PcmGovernanceSchematic";

describe("PcmGovernanceSchematic", () => {
  it("labels itself illustrative and avoids live claims", () => {
    render(<PcmGovernanceSchematic />);
    expect(screen.getByText(/Illustrative schematic only/)).toBeTruthy();
    expect(screen.getByText("Receipt")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/codec|compress/i);
  });
});
