import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ItemView } from "../components/ItemView";
import { useMarsameStore } from "../store";

vi.mock("../store", () => ({
  useMarsameStore: vi.fn(),
}));

describe("MARSAME ItemView - NCR Deduplication", () => {
  it("does not create a duplicate NCR if one of the same breach type is already open", () => {
    let mockNcrs: any[] = [
      {
        id: "ncr-1",
        itemId: "item-1",
        measurementId: "m-old",
        reason: "Fixed max limit exceeded (20000 > 15000)",
        measuredValue: 20000,
        limitValue: 15000,
        status: "open",
        createdAt: new Date().toISOString()
      }
    ];
    let mockMeasurements: any[] = [];
    
    const addMeasurement = vi.fn().mockImplementation((m) => {
      const newM = { ...m, id: "m-new" };
      mockMeasurements.push(newM);
      return newM;
    });
    const addNcr = vi.fn().mockImplementation((n) => {
      mockNcrs.push({ ...n, id: "ncr-new" });
    });

    const storeData = {
      surveys: [{ id: "survey-1", surveyName: "Test", regulatoryFramework: "nrc_rg186", releaseScenario: "unrestricted" }],
      items: [{ id: "item-1", surveyId: "survey-1", itemName: "Test Item", categorization: "impacted_class1", contaminationType: "beta_gamma", fixedLimitMax: 15000, removableLimitMax: 3000 }],
      measurements: mockMeasurements,
      ncrs: mockNcrs
    };

    (useMarsameStore as any).mockReturnValue({
      data: storeData,
      addMeasurement,
      addNcr,
      updateItem: vi.fn(),
      deleteItem: vi.fn(),
      deleteMeasurement: vi.fn(),
      updateNcr: vi.fn()
    });

    render(<ItemView store={(useMarsameStore as any)()} surveyId="survey-1" itemId="item-1" onBack={() => {}} />);

    // Open form
    const addBtn = screen.getByText("Add Reading");
    fireEvent.click(addBtn);

    // Enter a new reading that exceeds limit
    const valueInput = screen.getByLabelText("Gross Value", { selector: "input" });
    fireEvent.change(valueInput, { target: { value: "25000" } });
    
    const saveBtn = screen.getByText("Save Reading");
    fireEvent.click(saveBtn);

    // Expect measurement to be added
    expect(addMeasurement).toHaveBeenCalledTimes(1);

    // Expect NCR to NOT be added, since "Fixed max limit exceeded" is already open
    expect(addNcr).toHaveBeenCalledTimes(0);
  });
});
