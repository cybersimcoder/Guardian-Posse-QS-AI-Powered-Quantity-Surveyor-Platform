/**
 * evidenceHubEngine.smoke.test.ts
 *
 * Verifies that:
 * 1. All five framework hub route modules export valid Express Routers
 * 2. The shared evidence hub engine builds non-empty workbooks
 * 3. POAM derivation produces the correct items from synthetic control data
 * 4. Every Excel export produces > 4 KB (non-empty, not a stub)
 */
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import {
  buildPoamWorkbook,
  buildEvidenceWorkbook,
  derivePoamItems,
  type HubControl,
} from "./evidenceHubEngine.js";

// ── Synthetic control fixture ─────────────────────────────────────────────────

const SAMPLE_CONTROLS: HubControl[] = [
  {
    id: "AC-1",
    family: "AC",
    familyFull: "Access Control",
    title: "Policy and Procedures",
    description: "Develop access control policies.",
    status: "MET",
    mechanism: "Policy documented in ARCHITECTURE.md.",
    gpReceipt: "CRTA-CR",
    artifact: "ARCHITECTURE.md + CRTA-CR",
  },
  {
    id: "AC-2",
    family: "AC",
    familyFull: "Access Control",
    title: "Account Management",
    description: "Manage system accounts including lifecycle.",
    status: "PARTIAL",
    mechanism: "Clerk RBAC; lifecycle automation incomplete.",
    gpReceipt: "ACL-CR",
    artifact: "Clerk user record + ACL-CR",
  },
  {
    id: "AC-3",
    family: "AC",
    familyFull: "Access Control",
    title: "Access Enforcement",
    description: "Enforce approved access authorizations.",
    status: "NOT_MET",
    mechanism: "Planned: requireAuth middleware — implementation pending.",
    gpReceipt: "ACL-CR",
    artifact: "Middleware plan + ACL-CR",
  },
  {
    id: "PE-1",
    family: "PE",
    familyFull: "Physical Protection",
    title: "Physical Access",
    description: "Control physical access to facilities.",
    status: "N/A",
    mechanism: "Cloud-hosted; inherited from datacenter operator.",
    gpReceipt: "CRTA-CR",
    artifact: "Cloud operator documentation (inherited)",
  },
];

const SAMPLE_NOTES: Record<string, string[]> = {
  "AC-2": ["2026-08-01T10:00:00Z — Lifecycle automation sprint started"],
  "AC-3": ["2026-08-10T14:00:00Z — Gap assessment complete; implementation scheduled Q4"],
};

// ── 1. Engine: POAM derivation ────────────────────────────────────────────────

describe("evidenceHubEngine — derivePoamItems", () => {
  it("includes only PARTIAL and NOT_MET controls", () => {
    const items = derivePoamItems(SAMPLE_CONTROLS, SAMPLE_NOTES);
    expect(items).toHaveLength(2);
    const ids = items.map(i => i.controlId);
    expect(ids).toContain("AC-2");
    expect(ids).toContain("AC-3");
    expect(ids).not.toContain("AC-1"); // MET
    expect(ids).not.toContain("PE-1"); // N/A
  });

  it("assigns sequential GP-POAM IDs starting at 001", () => {
    const items = derivePoamItems(SAMPLE_CONTROLS, SAMPLE_NOTES);
    expect(items[0].poamId).toBe("GP-POAM-001");
    expect(items[1].poamId).toBe("GP-POAM-002");
  });

  it("attaches stored notes to the correct POAM item", () => {
    const items = derivePoamItems(SAMPLE_CONTROLS, SAMPLE_NOTES);
    const ac2 = items.find(i => i.controlId === "AC-2")!;
    expect(ac2.notes).toHaveLength(1);
    expect(ac2.notes[0]).toContain("Lifecycle automation");
  });

  it("sets scheduled completion 90d out for PARTIAL, 180d for NOT_MET", () => {
    const items = derivePoamItems(SAMPLE_CONTROLS, {});
    const partial = items.find(i => i.status === "PARTIAL")!;
    const notMet  = items.find(i => i.status === "NOT_MET")!;
    const today   = new Date();
    const pDue    = new Date(partial.scheduledCompletion);
    const nDue    = new Date(notMet.scheduledCompletion);
    const diffDaysP = Math.round((pDue.getTime() - today.getTime()) / 86_400_000);
    const diffDaysN = Math.round((nDue.getTime() - today.getTime()) / 86_400_000);
    expect(diffDaysP).toBeGreaterThanOrEqual(89);
    expect(diffDaysP).toBeLessThanOrEqual(91);
    expect(diffDaysN).toBeGreaterThanOrEqual(179);
    expect(diffDaysN).toBeLessThanOrEqual(181);
  });
});

// ── 2. Engine: buildPoamWorkbook ──────────────────────────────────────────────

describe("evidenceHubEngine — buildPoamWorkbook", () => {
  it("returns an ExcelJS.Workbook with guidance, register, legend, and summary worksheets", () => {
    const wb = buildPoamWorkbook({
      frameworkName: "Test Framework",
      frameworkId: "TEST",
      controls: SAMPLE_CONTROLS,
      notes: SAMPLE_NOTES,
    });
    expect(wb).toBeInstanceOf(ExcelJS.Workbook);
    expect(wb.worksheets).toHaveLength(4);
    expect(wb.getWorksheet("📋 How to Use")).toBeTruthy();
    expect(wb.getWorksheet("🔑 GP Receipt Legend")).toBeTruthy();
    expect(wb.getWorksheet("POA&M Register")).toBeTruthy();
    expect(wb.getWorksheet("Domain Summary")).toBeTruthy();
  });

  it("POA&M Register has header row at row 6 with expected columns", () => {
    const wb = buildPoamWorkbook({
      frameworkName: "Test Framework",
      frameworkId: "TEST",
      controls: SAMPLE_CONTROLS,
      notes: SAMPLE_NOTES,
    });
    const ws = wb.getWorksheet("POA&M Register")!;
    const headerRow = ws.getRow(6);
    const values = headerRow.values as string[];
    expect(values).toContain("POA&M ID");
    expect(values).toContain("Control ID");
    expect(values).toContain("Status");
    expect(values).toContain("Sched. Completion ✏");
  });

  it("POAM data rows appear after row 6", () => {
    const wb = buildPoamWorkbook({
      frameworkName: "Test Framework",
      frameworkId: "TEST",
      controls: SAMPLE_CONTROLS,
      notes: SAMPLE_NOTES,
    });
    const ws = wb.getWorksheet("POA&M Register")!;
    // Rows 1-6 are header; row 7+ are data rows
    const row7 = ws.getRow(7);
    const cell = row7.getCell(1).value;
    expect(cell).toMatch(/^GP-POAM-/);
  });

  it("Domain Summary sheet contains family rows", () => {
    const wb = buildPoamWorkbook({
      frameworkName: "Test Framework",
      frameworkId: "TEST",
      controls: SAMPLE_CONTROLS,
      notes: {},
    });
    const ws2 = wb.getWorksheet("Domain Summary")!;
    // Header at row 3, data at row 4+
    const row4 = ws2.getRow(4);
    const familyCell = row4.getCell(1).value;
    expect(["AC", "PE"]).toContain(familyCell);
  });

  it("produces a non-trivially-sized buffer (> 4 KB)", async () => {
    const wb = buildPoamWorkbook({
      frameworkName: "Test Framework",
      frameworkId: "TEST",
      controls: SAMPLE_CONTROLS,
      notes: SAMPLE_NOTES,
    });
    const buf = await wb.xlsx.writeBuffer();
    expect(buf.byteLength).toBeGreaterThan(4096);
  });
});

// ── 3. Engine: buildEvidenceWorkbook ─────────────────────────────────────────

describe("evidenceHubEngine — buildEvidenceWorkbook", () => {
  it("returns a workbook with an Evidence Collection worksheet", () => {
    const wb = buildEvidenceWorkbook({
      frameworkName: "Test Framework",
      controls: SAMPLE_CONTROLS,
    });
    expect(wb.getWorksheet("Evidence Collection")).toBeTruthy();
  });

  it("Evidence Collection has all four sample controls as data rows", () => {
    const wb = buildEvidenceWorkbook({
      frameworkName: "Test Framework",
      controls: SAMPLE_CONTROLS,
    });
    const ws = wb.getWorksheet("Evidence Collection")!;
    // Row 1-4 header; data from row 5
    let dataRows = 0;
    ws.eachRow((row, rowNum) => { if (rowNum >= 5) dataRows++; });
    expect(dataRows).toBe(SAMPLE_CONTROLS.length);
  });

  it("N/A controls render with status 'N/A' in column 4", () => {
    const wb = buildEvidenceWorkbook({
      frameworkName: "Test Framework",
      controls: SAMPLE_CONTROLS,
    });
    const ws = wb.getWorksheet("Evidence Collection")!;
    let foundNA = false;
    ws.eachRow((row, rowNum) => {
      if (rowNum >= 5 && row.getCell(4).value === "N/A") foundNA = true;
    });
    expect(foundNA).toBe(true);
  });

  it("produces a non-trivially-sized buffer (> 4 KB)", async () => {
    const wb = buildEvidenceWorkbook({
      frameworkName: "Test Framework",
      controls: SAMPLE_CONTROLS,
    });
    const buf = await wb.xlsx.writeBuffer();
    expect(buf.byteLength).toBeGreaterThan(4096);
  });
});

// ── 4. All five route modules export valid Express Routers ────────────────────

describe("framework hub routes — module integrity", () => {
  const hubs = [
    { name: "CMMC",     path: "../routes/cmmc-evidence-hub.js" },
    { name: "FedRAMP",  path: "../routes/fedramp-evidence-hub.js" },
    { name: "HIPAA",    path: "../routes/hipaa-evidence-hub.js" },
    { name: "NERC CIP", path: "../routes/nerc-evidence-hub.js" },
    { name: "SOC 2",    path: "../routes/soc2-evidence-hub.js" },
  ];

  for (const hub of hubs) {
    it(`${hub.name} hub exports a callable Router`, async () => {
      const mod = await import(hub.path);
      expect(typeof mod.default).toBe("function");
    });
  }
});
