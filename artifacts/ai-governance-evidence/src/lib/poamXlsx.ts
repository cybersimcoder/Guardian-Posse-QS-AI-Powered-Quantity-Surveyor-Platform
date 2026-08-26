/**
 * poamXlsx.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared POA&M XLSX builder — produces a workbook that matches the auditor
 * template (POAM_v2_*.xlsx) exactly:
 *   Sheet 1  "Open POA&M's"
 *   Sheet 2  "Closed POA&M's"
 *   Sheet 3  "Completed POA&M items"
 *   Sheet 4  "False Positives"
 *   Sheet 5  "Baseline Accepted"
 *   Sheet 6  "Column Desc"
 *
 * Column order (13 columns, matches template row 11):
 *   Item Identifier | Weakness or Deficiency | Security Control | POC |
 *   Resources Required | Scheduled Completion Date |
 *   Milestones with Completion Dates | Changes to Milestones |
 *   Weakness/Deficiency Identified by | Risk Level (Low/Med/High) |
 *   Estimated Cost | Status | Comments
 */
import ExcelJS from "exceljs";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PoamRow {
  /** Unique weakness ID, e.g. "POAM-001" */
  itemIdentifier: string | number;
  /** Brief description of the weakness or deficiency */
  weaknessOrDeficiency: string;
  /** Associated security control, e.g. "AC.L2-3.1.20" or "NIST AC-1" */
  securityControl: string;
  /** Point of contact name / role */
  poc: string;
  /** Funding, personnel, or equipment required */
  resourcesRequired: string;
  /** ISO date string, e.g. "2026-09-30".  Must not be blank unless risk accepted (N/A). */
  scheduledCompletionDate: string;
  /** High-level milestone steps with target dates.  Never edited once set. */
  milestonesWithDates: string;
  /** New milestone date + reason if original date slipped */
  changesToMilestones: string;
  /** Source of the weakness: assessment type, reviewing body, and date */
  identifiedBy: string;
  /** "High" | "Medium" | "Low" */
  riskLevel: string;
  /** Dollar amount or "N/A" */
  estimatedCost: string;
  /** "Ongoing" | "Planned" | "Completed" | "Delayed" | "Risk Accepted" */
  status: string;
  /** Amplifying remarks, mitigating factors, obstacles */
  comments: string;
}

export interface PoamWorkbookOptions {
  systemName?: string;
  organizationName?: string;
  /** ISO date, defaults to today */
  dateOfPoam?: string;
  /** ISO date, defaults to today */
  dateOfLastUpdate?: string;
  /** ISO date of the very first POA&M for this system */
  dateOfOriginalPoam?: string;
  issmName?: string;
  issmPhone?: string;
  issmEmail?: string;
  /** e.g. "Cloud / SaaS" */
  isType?: string;
  /** System UID */
  uid?: string;
  openPoams?: PoamRow[];
  closedPoams?: PoamRow[];
  completedPoams?: PoamRow[];
  falsePositives?: PoamRow[];
  baselineAccepted?: PoamRow[];
}

// ── Internal constants ────────────────────────────────────────────────────────

const COL_HEADERS = [
  "Item Identifier",
  "Weakness or Deficiency",
  "Security Control",
  "POC",
  "Resources Required",
  "Scheduled Completion Date",
  "Milestones with Completion Dates",
  "Changes to Milestones",
  "Weakness/ Deficiency Identified by",
  "Risk Level\r\n(Low/Med/High)",
  "Estimated Cost",
  "Status ",
  "Comments",
] as const;

const COL_WIDTHS = [16, 38, 18, 24, 30, 24, 44, 32, 36, 18, 16, 16, 44];

const COLUMN_DESC_ROWS = [
  [1, "Item Identifier",
    "A unique weakness identifier used to track and correlate weaknesses that are ongoing throughout quarterly submissions within the Organization.  The numbering schema for the weakness identifier will be determined by the organization."],
  [2, "Weaknesses or Deficiency",
    "A weakness or deficiency represents any program or system-level information security vulnerability that poses an unacceptable risk of compromising confidentiality, integrity, or availability of information.  Describe weakness or deficiency identified by certification/validation testing, annual program review, IG independent evaluation, or any other work done by or on behalf of the Service/Agency."],
  [3, "IT Security Control Mapping",
    "The Security Controls are listed in the NIST SP 800-53 and shall directly relate to the weakness identified in Column 2.  For a security weakness found by means other than a security controls assessment (e.g., vulnerability test), map the deficient function into the applicable security control."],
  [4, "Point of Contact (POC)",
    "A POC is the organization or title of the position within the Organization that is responsible for the mitigation of the weakness.  Assigned responsible individuals shall be identified by name as well as organization/title."],
  [5, "Resources Required",
    "Estimated funding and/or manpower resources required for mitigating a weakness. The source and type of funding (current, new, or reallocated) and any funding obstacles should be noted.  Note: Be sure to include the total funding requirements in the Security Costs field in Column 13 of the POA&M."],
  [6, "Scheduled Completion Date",
    "Completion dates shall be determined based on a realistic estimate of the amount of time it will take to procure/allocate the resources required for the corrective action and implement/test the corrective action.  Once assigned, this date shall not be changed.  If a security weakness is resolved before or after the originally scheduled completion date, the actual completion date shall be placed in the Status field.  Note: This column should never be left blank, or marked TBD or Unknown.  A date must be provided unless the risk is accepted.  If risk is accepted, enter N/A."],
  [7, "Milestones with Completion Dates",
    "Milestones with completion dates outline the specific high-level steps to be executed in mitigating the weakness and the estimated completion date for each step.  Initial milestones and completion dates should not be changed.  Changes to milestones should be placed in the Changes to Milestones field."],
  [8, "Changes to Milestones",
    "Changes to milestones indicate the new estimated date of a milestone's completion if the original date is not met.  The new date and reason for the change in milestone completion should be recorded. No changes should be made to the original data recorded in columns 6 and 7."],
  [9, "Weakness or Deficiency Identified By",
    "This column indicates the source of the weakness (e.g., security controls assessment, penetration test, IG audit, certification testing), the reviewing agency/organization, and the date that the weakness was identified.  For example:  Quarterly internal security controls review on December 10, 2011"],
  [10, "Status",
    "The status field indicates the stage or state of the weakness in the corrective process cycle. The terms available for specifying the Status are: Completed, Ongoing, Delayed, or Planned. The Completed status should be used only when a weakness has been fully resolved and the corrective action has been tested. When listing items as \"Completed,\" also include the date of completion in this column."],
  [11, "Comments",
    "Include any amplifying or explanatory remarks that will assist in understanding other entries relative to the identified weakness(es).  Also include mitigating factors that will lessen the risks to the system and the network.  Recommendations to downgrade a finding based on implemented/inherited mitigations should be listed here as well.  The 'Comments' column shall also be used if there is a delay or change in a Milestone or Scheduled Completion Date."],
  [12, "Risk Level",
    "The risk level is a ranking (HIGH, MEDIUM, LOW) that determines the impact of a vulnerability, if exploited, to the system, data, and/or program."],
  [13, "Estimated Cost",
    "The estimated cost of correcting the weakness or deficiency.  The total estimated cost (arrived at by adding up the individual estimated costs of correcting each weakness or deficiency) is entered in the Security Costs box in Section 1."],
];

// ── Sheet builders ────────────────────────────────────────────────────────────

function rowToArray(r: PoamRow): (string | number)[] {
  return [
    r.itemIdentifier,
    r.weaknessOrDeficiency,
    r.securityControl,
    r.poc,
    r.resourcesRequired,
    r.scheduledCompletionDate,
    r.milestonesWithDates,
    r.changesToMilestones,
    r.identifiedBy,
    r.riskLevel,
    r.estimatedCost,
    r.status,
    r.comments,
  ];
}

function buildPoamSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  rows: PoamRow[],
  opts: PoamWorkbookOptions,
): void {
  const today = new Date().toISOString().slice(0, 10);
  const aoa: (string | number | null)[][] = [
    // Row 0 — title
    ["", "", "", " Plan of Action and Milestones (POA&M)", "", "", "", "", "", "", "", "", ""],
    // Row 1 — system name / date of this POA&M
    ["", "System Name", opts.systemName ?? "Guardian Posse Platform", "", "", "Date of this POA&M", opts.dateOfPoam ?? today, "", "", "", "", "", ""],
    // Row 2 — org name / date of last update
    ["", "Company/Organization Name", opts.organizationName ?? "Guardian Posse, LLC", "", "", "Date of Last Update", opts.dateOfLastUpdate ?? today, "", "", "", "", "", ""],
    // Row 3 — date of original POA&M
    ["", "", "", "", "", "Date of Original POA&M", opts.dateOfOriginalPoam ?? today, "", "", "", "", "", ""],
    // Row 4 — blank
    Array(13).fill(""),
    // Row 5 — ISSM section header
    ["ISSM Information", "", "", "", "", "", "", "", "", "", "", "", ""],
    // Row 6 — ISSM name + IS type
    ["", "Name", opts.issmName ?? "", "", "", "IS Type", opts.isType ?? "Cloud / SaaS Platform", "", "", "", "", "", ""],
    // Row 7 — ISSM phone + UID
    ["", "Phone", opts.issmPhone ?? "", "", "", "UID", opts.uid ?? "", "", "", "", "", "", ""],
    // Row 8 — ISSM email
    ["", " Email", opts.issmEmail ?? "", "", "", "", "", "", "", "", "", "", ""],
    // Row 9-10 — blank
    Array(13).fill(""),
    Array(13).fill(""),
    // Row 11 — column headers
    [...COL_HEADERS],
    // Row 12+ — data
    ...rows.map(rowToArray),
  ];

  const ws = workbook.addWorksheet(name);
  aoa.forEach((row) => ws.addRow(row));
  ws.columns = COL_WIDTHS.map((width) => ({ width }));
}

function buildColumnDescSheet(workbook: ExcelJS.Workbook): void {
  const aoa = [
    ["Column", "Heading", "Contents—How to Complete"],
    ...COLUMN_DESC_ROWS,
  ];
  const ws = workbook.addWorksheet("Column Desc");
  aoa.forEach((row) => ws.addRow(row));
  ws.columns = [{ width: 8 }, { width: 36 }, { width: 100 }];
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Build a complete 6-sheet POA&M workbook matching the auditor template.
 *
 * @example
 * const wb = buildPoamWorkbook({ openPoams, closedPoams, systemName: "My System" });
 * XLSX.writeFile(wb, `poam-${new Date().toISOString().slice(0,10)}.xlsx`);
 */
export function buildPoamWorkbook(opts: PoamWorkbookOptions): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  buildPoamSheet(wb, "Open POA&M's", opts.openPoams ?? [], opts);
  buildPoamSheet(wb, "Closed POA&M's", opts.closedPoams ?? [], opts);
  buildPoamSheet(wb, "Completed POA&M items", opts.completedPoams ?? [], opts);
  buildPoamSheet(wb, "False Positives", opts.falsePositives ?? [], opts);
  buildPoamSheet(wb, "Baseline Accepted", opts.baselineAccepted ?? [], opts);
  buildColumnDescSheet(wb);
  return wb;
}

export async function downloadPoamWorkbook(workbook: ExcelJS.Workbook, filename: string): Promise<void> {
  const bytes = await workbook.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(bytes)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
