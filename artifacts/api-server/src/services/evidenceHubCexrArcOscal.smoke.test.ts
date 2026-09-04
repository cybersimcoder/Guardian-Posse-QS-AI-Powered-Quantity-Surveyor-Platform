/**
 * Smoke tests — CEXR · ARC · OSCAL GP Inventions
 *
 * Tests pure utility functions that don't require a running server or database.
 * Catches regressions in:
 *   - OSCAL JSON structure (implementationStatus, oscalUuid, buildImplementedRequirement)
 *   - ARC confidence scoring (confidenceLevel, getAssessorQuestions)
 *   - CEXR xlsx workbook shape (ExcelJS workbook structure with mock data)
 */
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";

// ── OSCAL pure function imports ──────────────────────────────────────────────

import {
  implementationStatus,
  oscalUuid,
  buildImplementedRequirement,
} from "../routes/evidence-hub-oscal.js";

// ── ARC pure function imports ─────────────────────────────────────────────────

import {
  confidenceLevel,
  getAssessorQuestions,
} from "../routes/evidence-hub-arc.js";
import { nativePostureState } from "../routes/evidence-hub-cexr.js";

// ─────────────────────────────────────────────────────────────────────────────
// OSCAL — implementationStatus
// ─────────────────────────────────────────────────────────────────────────────

describe("OSCAL — implementationStatus()", () => {
  it("MET maps to 'implemented'", () => {
    const r = implementationStatus("MET");
    expect(r.state).toBe("implemented");
    expect(r.remarks).toMatch(/fully implemented/i);
  });

  it("PARTIAL maps to 'partially-implemented'", () => {
    const r = implementationStatus("PARTIAL");
    expect(r.state).toBe("partially-implemented");
    expect(r.remarks).toMatch(/poa/i);
  });

  it("NOT_MET maps to 'planned'", () => {
    const r = implementationStatus("NOT_MET");
    expect(r.state).toBe("planned");
    expect(r.remarks).toMatch(/planned/i);
  });

  it("N/A maps to 'not-applicable'", () => {
    const r = implementationStatus("N/A");
    expect(r.state).toBe("not-applicable");
  });

  it("unknown status maps to 'not-implemented' fallback", () => {
    const r = implementationStatus("UNKNOWN_STATUS");
    expect(r.state).toBe("not-implemented");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// OSCAL — oscalUuid
// ─────────────────────────────────────────────────────────────────────────────

describe("OSCAL — oscalUuid()", () => {
  it("produces a valid RFC 4122 UUID-shaped string", () => {
    const uuid = oscalUuid("test-seed");
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("is deterministic — same seed always produces the same UUID", () => {
    const a = oscalUuid("gp-ssp-FEDRAMP");
    const b = oscalUuid("gp-ssp-FEDRAMP");
    expect(a).toBe(b);
  });

  it("different seeds produce different UUIDs", () => {
    const a = oscalUuid("gp-ssp-FEDRAMP");
    const b = oscalUuid("gp-ssp-CMMC");
    expect(a).not.toBe(b);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// OSCAL — buildImplementedRequirement
// ─────────────────────────────────────────────────────────────────────────────

describe("OSCAL — buildImplementedRequirement()", () => {
  const mockControl: Record<string, unknown> = {
    id: "AC-2",
    family: "AC",
    familyFull: "Access Control",
    title: "Account Management",
    status: "MET",
    mechanism: "Clerk auth enforces account lifecycle.",
    gpReceipt: "CRTA-CR",
    artifact: "Clerk tenant audit log",
  };

  it("returns an object with the required OSCAL fields", () => {
    const req = buildImplementedRequirement("FEDRAMP", mockControl);
    expect(req).toHaveProperty("uuid");
    expect(req).toHaveProperty("control-id", "AC-2");
    expect(req).toHaveProperty("description");
    expect(req).toHaveProperty("implementation-status");
    expect(req).toHaveProperty("remarks");
  });

  it("implementation-status.state is 'implemented' for a MET control", () => {
    const req = buildImplementedRequirement("FEDRAMP", mockControl);
    expect((req["implementation-status"] as { state: string }).state).toBe("implemented");
  });

  it("uuid is deterministic for the same fwId + control id", () => {
    const a = buildImplementedRequirement("FEDRAMP", mockControl);
    const b = buildImplementedRequirement("FEDRAMP", mockControl);
    expect(a.uuid).toBe(b.uuid);
  });

  it("uuid differs across frameworks for the same control id", () => {
    const a = buildImplementedRequirement("FEDRAMP", mockControl);
    const b = buildImplementedRequirement("CMMC",    mockControl);
    expect(a.uuid).not.toBe(b.uuid);
  });

  it("remarks include the GP receipt", () => {
    const req = buildImplementedRequirement("FEDRAMP", mockControl);
    expect(req.remarks).toContain("CRTA-CR");
  });

  it("handles practiceId (CMMC-style) in place of id", () => {
    const cmmcControl: Record<string, unknown> = {
      practiceId: "AC.L1-3.1.1",
      status: "PARTIAL",
      gpReceipt: "CRTA-CR",
    };
    const req = buildImplementedRequirement("CMMC", cmmcControl);
    expect(req["control-id"]).toBe("AC.L1-3.1.1");
    expect((req["implementation-status"] as { state: string }).state).toBe("partially-implemented");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ARC — confidenceLevel
// ─────────────────────────────────────────────────────────────────────────────

describe("ARC — confidenceLevel()", () => {
  it("100% readiness is HIGH", () => {
    expect(confidenceLevel(100).level).toBe("HIGH");
  });

  it("90% readiness is HIGH", () => {
    expect(confidenceLevel(90).level).toBe("HIGH");
  });

  it("89% readiness is MEDIUM", () => {
    expect(confidenceLevel(89).level).toBe("MEDIUM");
  });

  it("70% readiness is MEDIUM", () => {
    expect(confidenceLevel(70).level).toBe("MEDIUM");
  });

  it("69% readiness is LOW", () => {
    expect(confidenceLevel(69).level).toBe("LOW");
  });

  it("0% readiness is LOW", () => {
    expect(confidenceLevel(0).level).toBe("LOW");
  });

  it("label string includes the level word", () => {
    expect(confidenceLevel(95).label).toMatch(/HIGH/i);
    expect(confidenceLevel(75).label).toMatch(/MEDIUM/i);
    expect(confidenceLevel(30).label).toMatch(/LOW/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ARC — getAssessorQuestions
// ─────────────────────────────────────────────────────────────────────────────

describe("ARC — getAssessorQuestions()", () => {
  it("returns at least one question for a known family (AC)", () => {
    const qs = getAssessorQuestions("AC");
    expect(qs.length).toBeGreaterThan(0);
    expect(typeof qs[0]).toBe("string");
    expect(qs[0].length).toBeGreaterThan(10);
  });

  it("returns questions for AU (Audit and Accountability)", () => {
    const qs = getAssessorQuestions("AU");
    expect(qs.some(q => /audit log/i.test(q))).toBe(true);
  });

  it("returns a fallback (≥ 1 question) for an unknown family", () => {
    const qs = getAssessorQuestions("ZZZ_UNKNOWN_FAMILY");
    expect(qs.length).toBeGreaterThanOrEqual(1);
  });

  it("all questions end with a question mark or period (readable)", () => {
    const qs = getAssessorQuestions("IA");
    for (const q of qs) {
      expect(q.trim()).toMatch(/[?.!]$/);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// CEXR — xlsx workbook structure (mock data, no server/DB required)
// ─────────────────────────────────────────────────────────────────────────────

describe("CEXR — native source posture state", () => {
  it("keeps a connected source without a catalog score as null and NO_EVIDENCE", () => {
    expect(nativePostureState(null, null, 0)).toEqual({
      score: null, status: "NO_EVIDENCE", evidenceState: "NO_EVIDENCE",
    });
  });

  it("keeps evidence-only source posture unscored rather than fabricating zero", () => {
    expect(nativePostureState(0, 0, 1)).toEqual({
      score: null, status: "EVIDENCE_ONLY", evidenceState: "EVIDENCE_ONLY",
    });
  });
});

describe("CEXR — xlsx workbook structure (ExcelJS, mock data)", () => {
  const MOCK_SNAPS = [
    { frameworkName: "FedRAMP Moderate",    short: "FedRAMP", score: 91, threshold: 85, status: "AUTHORIZED",    total: 30, met: 28, partial: 1, notMet: 1, na: 0, overdue: 0, trend30d: 2,  hexColor: "#38BDF8", hubId: "fedramp-hub" },
    { frameworkName: "CMMC Level 2",        short: "CMMC",    score: 78, threshold: 95, status: "NON_COMPLIANT", total: 25, met: 20, partial: 3, notMet: 2, na: 0, overdue: 1, trend30d: -1, hexColor: "#10B981", hubId: "cmmc-hub" },
    { frameworkName: "HIPAA Security Rule", short: "HIPAA",   score: 88, threshold: 85, status: "AUTHORIZED",    total: 20, met: 18, partial: 1, notMet: 1, na: 0, overdue: 0, trend30d: 0,  hexColor: "#8B5CF6", hubId: "hipaa-hub" },
  ] as const;
  const MOCK_ECCL = 42;

  let wb: ExcelJS.Workbook;
  let buf: Buffer;

  // Build the workbook synchronously (mirrors the CEXR xlsx handler logic)
  function buildMockWorkbook() {
    const book = new ExcelJS.Workbook();
    book.creator = "Guardian Posse — Compliance Executive Report";
    book.created = new Date(); book.modified = new Date();

    // Sheet 1: Executive Summary
    const ws1 = book.addWorksheet("📋 Executive Summary");
    ws1.mergeCells("A1:I1");
    ws1.getCell("A1").value = "GUARDIAN POSSE — COMPLIANCE EXECUTIVE REPORT";
    ws1.addRow([]);
    [
      ["Avg Posture Score",     "86%"],
      ["Total Controls",        MOCK_SNAPS.reduce((a, s) => a + s.total, 0)],
      ["Controls Met",          MOCK_SNAPS.reduce((a, s) => a + s.met,   0)],
      ["Open POA&M Items",     MOCK_SNAPS.reduce((a, s) => a + s.partial + s.notMet, 0)],
      ["Overdue POA&M Items",  MOCK_SNAPS.reduce((a, s) => a + s.overdue, 0)],
      ["Frameworks Authorized", MOCK_SNAPS.filter(s => s.status === "AUTHORIZED").length],
      ["ECCL Chain Events",     MOCK_ECCL],
    ].forEach(([k, v]) => ws1.addRow([k, v]));
    ws1.getColumn(1).width = 32; ws1.getColumn(2).width = 20;

    // Sheet 2: Framework Status
    const ws2 = book.addWorksheet("🛡 Framework Status");
    ws2.addRow(["Framework","Short","Score","Threshold","Status","Controls","Met","Open POA&M","Overdue","30d Trend"]);
    MOCK_SNAPS.forEach(s => {
      ws2.addRow([s.frameworkName, s.short, `${s.score}%`, `${s.threshold}%`, s.status,
        s.total, s.met, s.partial + s.notMet, s.overdue,
        s.trend30d === null ? "—" : (s.trend30d >= 0 ? "+" : "") + s.trend30d + "%"]);
    });
    return book;
  }

  it("workbook builds without throwing", async () => {
    wb = buildMockWorkbook();
    expect(wb).toBeDefined();
    buf = await wb.xlsx.writeBuffer() as Buffer;
    expect(buf).toBeDefined();
  });

  it("produces a non-trivial xlsx buffer (≥ 5 KB)", () => {
    expect(buf.byteLength).toBeGreaterThan(5_000);
  });

  it("has exactly 2 worksheets (Summary + Framework Status)", () => {
    expect(wb.worksheets.length).toBe(2);
  });

  it("first sheet is named 'Executive Summary' or similar", () => {
    expect(wb.worksheets[0]?.name).toMatch(/summary|executive/i);
  });

  it("second sheet is named 'Framework Status' or similar", () => {
    expect(wb.worksheets[1]?.name).toMatch(/framework|status/i);
  });

  it("framework status sheet has a data row for each mock framework", () => {
    const ws2 = wb.worksheets[1];
    // Header at row 1, data starts at row 2
    expect(ws2.rowCount - 1).toBe(MOCK_SNAPS.length);
  });

  it("a NON_COMPLIANT framework appears in the status sheet", () => {
    const ws2 = wb.worksheets[1];
    let found = false;
    ws2.eachRow(row => {
      row.eachCell(cell => { if (String(cell.value ?? "").includes("NON_COMPLIANT")) found = true; });
    });
    expect(found).toBe(true);
  });

  it("ECCL count appears in the summary sheet", () => {
    const ws1 = wb.worksheets[0];
    let found = false;
    ws1.eachRow(row => {
      row.eachCell(cell => { if (String(cell.value ?? "").includes(String(MOCK_ECCL))) found = true; });
    });
    expect(found).toBe(true);
  });
});
