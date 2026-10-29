import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import UtilityPowerDemo from "./UtilityPowerDemo";

afterEach(cleanup);

describe("UtilityPowerDemo", () => {
  it("shows synthetic disclosures", () => {
    render(<UtilityPowerDemo />);
    expect(screen.getByTestId("banner-synthetic").textContent).toMatch(/Synthetic scenarios only/);
    expect(screen.getByTestId("banner-synthetic").textContent).toMatch(/No live data/);
  });
  it("approve produces local receipt; switching resets", () => {
    render(<UtilityPowerDemo />);
    expect(screen.queryByTestId("button-approve")).toBeNull();
    fireEvent.click(screen.getByTestId("button-examine"));
    fireEvent.click(screen.getByTestId("button-approve"));
    expect(screen.getByTestId("text-outcome").textContent).toMatch(/approved.*No command/);
    fireEvent.click(screen.getByTestId("button-scenario-outage"));
    expect(screen.queryByTestId("panel-receipt")).toBeNull();
    expect(screen.getByTestId("text-scenario-title").textContent).toMatch(/outage/i);
  });
  it("deny and reset", () => {
    render(<UtilityPowerDemo />);
    fireEvent.click(screen.getByTestId("button-examine"));
    fireEvent.click(screen.getByTestId("button-deny"));
    expect(screen.getByTestId("text-outcome").textContent).toMatch(/denied/);
    fireEvent.click(screen.getByTestId("button-reset"));
    expect(screen.queryByTestId("panel-receipt")).toBeNull();
  });
});
