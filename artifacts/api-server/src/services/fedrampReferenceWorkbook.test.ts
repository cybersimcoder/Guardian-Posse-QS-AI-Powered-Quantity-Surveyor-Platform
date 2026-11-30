import { describe, expect, it } from "vitest";
import { Workbook } from "exceljs";
import { markFedrampReferenceWorkbook } from "./fedrampReferenceWorkbook.js";
describe("retained FedRAMP workbook interpretation", () => {
  it("keeps every original mapping cell and opens on explicit reference limits", () => {
    const workbook = new Workbook();
    const original = workbook.addWorksheet("Mappings");
    original.addRows([["Control", "Status", "Note"], ["AC-2", "MET", "Retained owner note"]]);
    markFedrampReferenceWorkbook(workbook);
    expect(original.getRow(2).values).toEqual([, "AC-2", "MET", "Retained owner note"]);
    expect(workbook.getWorksheet("Reference limits")?.getCell("B2").value).toContain("not verified customer implementation");
    expect(workbook.views[0]?.activeTab).toBe(1);
    expect(workbook.subject).toContain("not accepted customer evidence");
  });
});
