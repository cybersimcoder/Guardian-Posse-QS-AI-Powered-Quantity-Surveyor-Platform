import type { Workbook } from "exceljs";

/** Keep historical workbook cells/notes intact, but open on their interpretation limits. */
export function markFedrampReferenceWorkbook(workbook: Workbook): void {
  workbook.subject = "Retained FedRAMP reference mappings — not accepted customer evidence";
  workbook.description = "Recorded statuses and mechanism claims require offering-specific independent review. No automatic 2026 conversion or program decision.";
  const limits = workbook.addWorksheet("Reference limits");
  limits.columns = [{ width: 32 }, { width: 110 }];
  limits.addRows([
    ["RETAINED REFERENCE ONLY", "Not an assessment finding, certification, authorization, or FedRAMP program decision."],
    ["Status labels", "MET, PARTIAL and other recorded labels are historical mapping values, not verified customer implementation."],
    ["Preservation", "Original mapping cells, schedule and retained notes remain unchanged. No automatic 2026 rule conversion was performed."],
    ["Required human review", "Confirm the cloud offering, boundary, pathway, current rule IDs/definitions, effective dates, responsible roles and actual evidence."],
    ["Current publisher entry", "https://www.fedramp.gov/2026/"],
    ["Legacy material", "https://www.fedramp.gov/legacy/"],
    ["Export time", "Generation is not a new assessment or source review."],
  ]);
  limits.getRow(1).font = { bold: true, color: { argb: "FF9A3412" } };
  limits.eachRow(row => { row.alignment = { wrapText: true, vertical: "top" }; row.height = 42; });
  workbook.views = [{ x: 0, y: 0, width: 1200, height: 900, visibility: "visible", activeTab: workbook.worksheets.length - 1, firstSheet: 0 }];
}
