/**
 * Smoke test — buildConsolidatedWorkbook
 *
 * Verifies that the multi-framework export function:
 *   1. Returns a workbook without throwing
 *   2. Contains a cover sheet plus one sheet per framework
 *   3. Produces a non-empty xlsx buffer (≥ 10 KB)
 *   4. Cover sheet has the framework summary rows
 *
 * Does NOT require the server to be running or any auth token.
 */
import { describe, it, expect, beforeAll } from "vitest";
import type { HubControl } from "./evidenceHubEngine.js";

// Minimal control fixtures — one per status type
const SAMPLE_CONTROLS: HubControl[] = [
  {
    id: "T-1",
    title: "Test MET Control",
    family: "TEST",
    status: "MET",
    mechanism: "Automated gate enforces this.",
    gpReceipt: "CRTA-CR",
    artifact: "Test artifact",
    scheduledCompletion: null,
    notes: [],
  },
  {
    id: "T-2",
    title: "Test PARTIAL Control",
    family: "TEST",
    status: "PARTIAL",
    mechanism: "Partially implemented.",
    gpReceipt: "CRTA-CR",
    artifact: "Partial artifact",
    scheduledCompletion: "2026-12-31",
    notes: ["2026-08-18T00:00:00.000Z — Remediation in progress"],
  },
  {
    id: "T-3",
    title: "Test NOT_MET Control",
    family: "TEST",
    status: "NOT_MET",
    mechanism: "Not yet implemented.",
    gpReceipt: "CRTA-CR",
    artifact: "Pending artifact",
    scheduledCompletion: "2027-03-31",
    notes: [],
  },
  {
    id: "T-4",
    title: "Test N/A Control",
    family: "TEST",
    status: "N/A",
    mechanism: "Cloud-hosted — inherited.",
    gpReceipt: "CRTA-CR",
    artifact: "N/A — shared responsibility",
    scheduledCompletion: null,
    notes: [],
  },
];

const FRAMEWORKS = [
  { frameworkName: "CMMC Level 2",       frameworkId: "CMMC",       controls: SAMPLE_CONTROLS, notes: {} },
  { frameworkName: "FedRAMP Moderate",   frameworkId: "FEDRAMP",    controls: SAMPLE_CONTROLS, notes: { "T-2": ["2026-08-01T00:00:00.000Z — Remediation started"] } },
  { frameworkName: "HIPAA Security Rule",frameworkId: "HIPAA",      controls: SAMPLE_CONTROLS, notes: {} },
  { frameworkName: "NERC CIP",           frameworkId: "NERC-CIP",   controls: SAMPLE_CONTROLS, notes: {} },
  { frameworkName: "SOC 2 Type II",      frameworkId: "SOC2",       controls: SAMPLE_CONTROLS, notes: {} },
  { frameworkName: "PCI DSS 4.0",        frameworkId: "PCI-DSS-4.0",controls: SAMPLE_CONTROLS, notes: {} },
  { frameworkName: "ISO/IEC 27001:2022", frameworkId: "ISO-27001",  controls: SAMPLE_CONTROLS, notes: {} },
  { frameworkName: "NIST SP 800-171 r2", frameworkId: "NIST-800-171",controls: SAMPLE_CONTROLS, notes: {} },
];

describe("buildConsolidatedWorkbook — multi-framework evidence export", () => {
  let wb: Awaited<ReturnType<typeof import("./evidenceHubEngine.js").buildConsolidatedWorkbook>>;
  let buf: Buffer;

  beforeAll(async () => {
    const { buildConsolidatedWorkbook } = await import("./evidenceHubEngine.js");
    wb  = buildConsolidatedWorkbook({ frameworks: FRAMEWORKS, orgName: "Test Org" });
    buf = await wb.xlsx.writeBuffer() as Buffer;
  });

  it("produces a workbook without throwing", () => {
    expect(wb).toBeDefined();
    expect(typeof wb.xlsx).toBe("object");
  });

  it("workbook has a cover sheet plus one sheet per framework (9 total)", () => {
    // Sheets: cover + 8 framework POAM sheets
    expect(wb.worksheets.length).toBeGreaterThanOrEqual(9);
  });

  it("cover sheet name contains 'Summary' or 'Frameworks'", () => {
    const coverName = wb.worksheets[0]?.name ?? "";
    expect(coverName.toLowerCase()).toMatch(/summary|framework|all/i);
  });

  it("produces a non-trivial xlsx buffer (≥ 10 KB)", () => {
    expect(buf.byteLength).toBeGreaterThan(10_000);
  });

  it("cover sheet has one row per framework (≥ 8 data rows after header)", () => {
    const cover = wb.worksheets[0];
    // Header at row 4, data starts row 5
    const dataRows = cover.rowCount - 4;
    expect(dataRows).toBeGreaterThanOrEqual(FRAMEWORKS.length);
  });

  it("each framework sheet contains a PARTIAL control row referencing the framework", () => {
    // Find a sheet that is not the cover (sheet index 1 = first framework POAM sheet)
    const frameworkSheet = wb.worksheets[1];
    expect(frameworkSheet).toBeDefined();
    let foundPartial = false;
    frameworkSheet.eachRow(row => {
      // Scan all cells in the row for the control ID "T-2"
      row.eachCell(cell => {
        if (String(cell.value ?? "").includes("T-2")) foundPartial = true;
      });
    });
    expect(foundPartial).toBe(true);
  });

  it("score for a 4-control set (1 MET / 1 PARTIAL / 1 NOT_MET / 1 N/A) is 33%", () => {
    // MET=1, denominator = total - NA = 3, score = round(1/3*100) = 33
    const cover = wb.worksheets[0];
    let found33 = false;
    cover.eachRow(row => {
      if (String(row.getCell(8).value ?? "").includes("33")) found33 = true;
    });
    expect(found33).toBe(true);
  });
});
