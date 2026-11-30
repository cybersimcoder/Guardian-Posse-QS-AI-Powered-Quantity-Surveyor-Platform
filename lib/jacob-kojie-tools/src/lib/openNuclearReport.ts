/**
 * openNuclearReport — Professional Nuclear / Radiological Calculation Sheet
 *
 * Generates a self-contained, print-ready HTML calculation sheet and opens it
 * in a new browser tab. Suitable for regulatory submittals, RWP packages,
 * work authorizations, and audit documentation.
 *
 * No runtime dependencies — pure DOM/string generation.
 *
 * Exports:
 *   generateDocNumber()        — sequential CALC-YYYY-MM-DD-NNN using localStorage
 *   buildNuclearReportHtml()   — pure HTML string builder (use for email delivery)
 *   openNuclearReport()        — build + open in new browser tab
 */

export type ReportStatus = "PASS" | "FAIL" | "WARN" | "INFO" | "ND";

export interface ReportInput {
  label: string;
  value: string;
  unit?: string;
  note?: string;
}

export interface CalcStep {
  step:    string;
  formula: string;
  result:  string;
}

export interface ReportResult {
  label:   string;
  value:   string;
  unit?:   string;
  status?: ReportStatus;
  note?:   string;
}

export interface NuclearReportConfig {
  // ── Document identity ───────────────────────────────────────────────────────
  title:      string;            // e.g. "RAM Transport Index Calculation Sheet"
  subtitle?:  string;            // e.g. "DOT Radioactive Material Shipping Determination"
  standard:   string;            // e.g. "49 CFR 173.403 / 173.416"
  docNumber?: string;            // optional calc sheet number (auto-generated if omitted)

  // ── Survey / job header ─────────────────────────────────────────────────────
  surveyId?:   string;
  date?:       string;
  facility?:   string;
  location?:   string;
  preparedBy?: string;
  reviewedBy?: string;
  rwpNumber?:  string;
  instrument?: string;
  instrSn?:    string;
  calDue?:     string;
  purpose?:    string;

  // ── Calculation content ─────────────────────────────────────────────────────
  inputs:       ReportInput[];
  calcChain?:   CalcStep[];
  results:      ReportResult[];
  findings?:    string[];         // compliance findings / required actions
  notes?:       string;
  references?:  string[];

  // ── Point-level survey data (smear analysis, multi-location, etc.) ──────────
  pointTable?: {
    headers: string[];
    rows:     Array<{ cells: string[]; status?: ReportStatus }>;
  };
}

// ── Document control number ────────────────────────────────────────────────────
/**
 * Generates a sequential document control number for the current calendar day.
 * Format: CALC-YYYY-MM-DD-NNN (NNN resets each day, persisted in localStorage).
 */
export function generateDocNumber(): string {
  const today   = new Date().toISOString().slice(0, 10); // "2026-08-18"
  const key     = `gp-calc-docnum-${today}`;
  const counter = parseInt(localStorage.getItem(key) ?? "0", 10) + 1;
  localStorage.setItem(key, String(counter));
  return `CALC-${today}-${String(counter).padStart(3, "0")}`;
}

// ── Status chip styling ────────────────────────────────────────────────────────
function statusChip(s?: ReportStatus): string {
  if (!s) return "";
  const MAP: Record<ReportStatus, { bg: string; color: string }> = {
    PASS: { bg: "#d1fae5", color: "#065f46" },
    FAIL: { bg: "#fee2e2", color: "#991b1b" },
    WARN: { bg: "#fef3c7", color: "#92400e" },
    INFO: { bg: "#dbeafe", color: "#1e40af" },
    ND:   { bg: "#f1f5f9", color: "#475569" },
  };
  const m = MAP[s];
  return `<span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:700;letter-spacing:0.05em;background:${m.bg};color:${m.color}">${s}</span>`;
}

function rowBg(status?: ReportStatus): string {
  if (!status) return "#ffffff";
  return status === "PASS" ? "#f0fdf4" : status === "FAIL" ? "#fff5f5" : status === "WARN" ? "#fffbeb" : "#eff6ff";
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function field(label: string, value: string): string {
  return `<td style="padding:10px 12px;border-right:1px solid #e2e8f0;width:25%;">
    <div style="font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-weight:600;">${esc(label)}</div>
    <div style="font-size:12px;color:#0f172a;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;">${esc(value || "—")}</div>
  </td>`;
}

// ── Pure HTML builder ──────────────────────────────────────────────────────────
/**
 * Builds the full HTML string for a nuclear calculation sheet.
 * Pure function — no DOM side effects. Use this to get the HTML for email delivery.
 * If cfg.docNumber is not set a new sequential number is generated automatically.
 */
export function buildNuclearReportHtml(cfg: NuclearReportConfig): string {
  const now     = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const time    = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const docNum  = cfg.docNumber || generateDocNumber();

  // ── Header block ────────────────────────────────────────────────────────────
  const headerFields = [
    ["Survey / Job No.", cfg.surveyId ?? ""],
    ["Date",             cfg.date ?? now],
    ["Facility / Site",  cfg.facility ?? ""],
    ["Location",         cfg.location ?? ""],
    ["Prepared By",      cfg.preparedBy ?? ""],
    ["RWP / WP Number",  cfg.rwpNumber ?? ""],
    ["Instrument",       cfg.instrument ? `${cfg.instrument}${cfg.instrSn ? ` · S/N ${cfg.instrSn}` : ""}` : ""],
    ["Cal. Due",         cfg.calDue ?? ""],
  ];

  const headerHtml = `
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;border-top:2px solid #0f172a;border-bottom:1px solid #cbd5e1;">
      <tr style="border-bottom:1px solid #e2e8f0;">
        ${headerFields.slice(0,4).map(([l,v]) => field(l,v)).join("")}
      </tr>
      <tr>
        ${headerFields.slice(4,8).map(([l,v]) => field(l,v)).join("")}
      </tr>
      ${cfg.purpose ? `<tr><td colspan="4" style="padding:10px 12px;border-top:1px solid #e2e8f0"><span style="font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.08em;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">Purpose / Scope: </span><span style="font-size:12px;color:#0f172a;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-weight:500;">${esc(cfg.purpose)}</span></td></tr>` : ""}
    </table>`;

  // ── Inputs table ────────────────────────────────────────────────────────────
  const inputsHtml = cfg.inputs.length > 0 ? `
    <div style="margin-bottom:24px">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        1.0 Input Parameters
      </h3>
      <table style="width:100%;border-collapse:collapse;font-size:12px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
        <thead>
          <tr style="border-bottom:1px solid #94a3b8">
            <th style="text-align:left;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:40%;font-weight:600;">Parameter</th>
            <th style="text-align:right;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:30%;font-weight:600;">Value</th>
            <th style="text-align:left;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:15%;font-weight:600;">Unit</th>
            <th style="text-align:left;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Note</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.inputs.map((inp, i) => `
          <tr style="border-bottom:1px solid #e2e8f0;background:${i%2===0?"#ffffff":"#f8fafc"}">
            <td style="padding:6px 8px;color:#334155;font-weight:500;">${esc(inp.label)}</td>
            <td style="padding:6px 8px;text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;font-weight:400;color:#0f172a">${esc(inp.value)}</td>
            <td style="padding:6px 8px;color:#64748b;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;font-size:11px;">${esc(inp.unit ?? "")}</td>
            <td style="padding:6px 8px;color:#64748b;font-size:11px">${esc(inp.note ?? "")}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Calculation chain ───────────────────────────────────────────────────────
  const chainHtml = (cfg.calcChain && cfg.calcChain.length > 0) ? `
    <div style="margin-bottom:24px">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        2.0 Calculation Chain
      </h3>
      <table style="width:100%;border-collapse:collapse;font-size:12px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
        <thead>
          <tr style="border-bottom:1px solid #94a3b8">
            <th style="text-align:left;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:25%;font-weight:600;">Step</th>
            <th style="text-align:left;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:45%;font-weight:600;">Formula / Basis</th>
            <th style="text-align:left;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Result</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.calcChain.map((c, i) => `
          <tr style="border-bottom:1px solid #e2e8f0;background:${i%2===0?"#ffffff":"#f8fafc"}">
            <td style="padding:6px 8px;font-weight:600;color:#334155">${esc(c.step)}</td>
            <td style="padding:6px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;font-size:11px;color:#1e293b">${esc(c.formula)}</td>
            <td style="padding:6px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;font-weight:700;color:#0f172a;font-size:11px;">${esc(c.result)}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Point table (smear / multi-location) ────────────────────────────────────
  const pointHtml = cfg.pointTable ? `
    <div style="margin-bottom:24px">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        3.0 Survey Point Results
      </h3>
      <table style="width:100%;border-collapse:collapse;font-size:11px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
        <thead>
          <tr style="border-bottom:1px solid #94a3b8">
            ${cfg.pointTable.headers.map(h => `<th style="text-align:center;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">${esc(h)}</th>`).join("")}
            <th style="text-align:center;padding:6px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:70px;font-weight:600;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.pointTable.rows.map((r2, i) => `
          <tr style="border-bottom:1px solid #e2e8f0;background:${r2.status ? rowBg(r2.status) : i%2===0?"#ffffff":"#f8fafc"}">
            ${r2.cells.map(c2 => `<td style="padding:6px 8px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;color:#0f172a">${esc(c2)}</td>`).join("")}
            <td style="padding:6px 8px;text-align:center">${statusChip(r2.status)}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Results table ───────────────────────────────────────────────────────────
  const resultsSectionIndex = (cfg.pointTable ? 4 : 3).toString();
  const resultsHtml = cfg.results.length > 0 ? `
    <div style="margin-bottom:24px">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        ${resultsSectionIndex}.0 Results &amp; Compliance Determination
      </h3>
      <table style="width:100%;border-collapse:collapse;font-size:12px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
        <thead>
          <tr style="border-bottom:1px solid #94a3b8">
            <th style="text-align:left;padding:8px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:35%;font-weight:600;">Parameter</th>
            <th style="text-align:right;padding:8px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:25%;font-weight:600;">Value</th>
            <th style="text-align:left;padding:8px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:15%;font-weight:600;">Unit</th>
            <th style="text-align:center;padding:8px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;width:10%;font-weight:600;">Status</th>
            <th style="text-align:left;padding:8px 8px;font-size:10px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">Note</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.results.map(res => `
          <tr style="border-bottom:1px solid #e2e8f0;background:${rowBg(res.status)}">
            <td style="padding:8px 8px;font-weight:700;color:#0f172a">${esc(res.label)}</td>
            <td style="padding:8px 8px;text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;font-size:13px;font-weight:700;color:#0f172a">${esc(res.value)}</td>
            <td style="padding:8px 8px;color:#64748b;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;font-size:11px">${esc(res.unit ?? "")}</td>
            <td style="padding:8px 8px;text-align:center">${statusChip(res.status)}</td>
            <td style="padding:8px 8px;font-size:11px;color:#374151">${esc(res.note ?? "")}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Findings ─────────────────────────────────────────────────────────────────
  const findingsSectionIndex = (parseInt(resultsSectionIndex) + 1).toString();
  const findingsHtml = (cfg.findings && cfg.findings.length > 0) ? `
    <div style="margin-bottom:24px;">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        ${findingsSectionIndex}.0 Findings &amp; Required Actions
      </h3>
      <ul style="margin:0;padding-left:24px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
        ${cfg.findings.map(f => `<li style="font-size:13px;color:#334155;margin-bottom:6px;line-height:1.4">${esc(f)}</li>`).join("")}
      </ul>
    </div>` : "";

  // ── Notes ────────────────────────────────────────────────────────────────────
  const notesSectionIndex = (parseInt(findingsSectionIndex) + 1).toString();
  const notesHtml = cfg.notes ? `
    <div style="margin-bottom:24px;">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        ${notesSectionIndex}.0 Notes
      </h3>
      <p style="margin:0;font-size:12px;color:#334155;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.5;">${esc(cfg.notes)}</p>
    </div>` : "";

  // ── References ───────────────────────────────────────────────────────────────
  const refsSectionIndex = (parseInt(notesSectionIndex) + (cfg.notes ? 1 : 0)).toString();
  const refsHtml = (cfg.references && cfg.references.length > 0) ? `
    <div style="margin-bottom:24px">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        ${refsSectionIndex}.0 Regulatory References
      </h3>
      <ul style="margin:0;padding-left:16px;columns:1;list-style-type:square;">
        ${cfg.references.map(r3 => `<li style="font-size:11px;color:#475569;margin-bottom:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;line-height:1.3;">${esc(r3)}</li>`).join("")}
      </ul>
    </div>` : "";

  // ── Signature block ───────────────────────────────────────────────────────────
  const sigSectionIndex = (parseInt(refsSectionIndex) + (cfg.references && cfg.references.length > 0 ? 1 : 0)).toString();
  const sigHtml = `
    <div style="page-break-inside:avoid;margin-top:32px;">
      <h3 style="font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-size:16px;font-weight:700;color:#0f172a;margin:0 0 16px 0;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
        ${sigSectionIndex}.0 Verification &amp; Signatures
      </h3>
      <table style="width:100%;border-collapse:collapse;margin-top:8px;">
        <tr>
          <td style="padding:0 24px 0 0;width:50%;vertical-align:bottom;">
            <div style="border-bottom:1px solid #0f172a;margin-bottom:6px;height:28px;color:#334155;font-size:14px;font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-style:italic;">${esc(cfg.preparedBy ?? "")}</div>
            <div style="font-size:10px;color:#64748b;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;justify-content:space-between;">
              <span>Prepared By (Signature / Name)</span>
              <span>Date: ${esc(cfg.date ?? "_____________")}</span>
            </div>
          </td>
          <td style="padding:0 0 0 24px;width:50%;vertical-align:bottom;">
            <div style="border-bottom:1px solid #0f172a;margin-bottom:6px;height:28px;color:#334155;font-size:14px;font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-style:italic;">${esc(cfg.reviewedBy ?? "")}</div>
            <div style="font-size:10px;color:#64748b;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;justify-content:space-between;">
              <span>Reviewed By (Signature / Name)</span>
              <span>Date: _______________</span>
            </div>
          </td>
        </tr>
      </table>
    </div>`;

  // ── Full HTML document ────────────────────────────────────────────────────────
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${esc(docNum)} · ${esc(cfg.title)}</title>
  <style>
    @page { size: letter portrait; margin: 0.8in 0.8in 0.8in 0.8in; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #f8fafc; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: block; }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff !important; }
      table, tr { page-break-inside: avoid; }
      .page-break { page-break-before: always; }
    }
    ::selection { background: #00E5FF; color: #020e1f; }
  </style>
</head>
<body>

  <!-- Print action bar (no-print) -->
  <div class="no-print" style="position:fixed;top:0;left:0;right:0;background:#020e1f;border-bottom:1px solid #1e293b;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;z-index:100;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
    <div style="display:flex;align-items:center;gap:16px">
      <span style="font-size:12px;font-weight:600;color:#00E5FF;letter-spacing:0.05em;text-transform:uppercase;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">Guardian Posse® Kojie Nuclear Tools</span>
      <span style="font-size:12px;color:#94a3b8;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace">${esc(docNum)}</span>
    </div>
    <button onclick="window.print()"
      style="background:#f8fafc;color:#020e1f;border:1px solid #cbd5e1;border-radius:6px;padding:8px 24px;font-size:12px;font-weight:600;cursor:pointer;letter-spacing:0.02em;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;transition:all 0.15s ease;"
      onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='#f8fafc'">
      Print / Save PDF
    </button>
  </div>

  <!-- Page content -->
  <div style="max-width:8.5in;margin:0 auto;padding:72px 0 32px;background:#fff;box-shadow:0 0 0 1px #e2e8f0;min-height:11in;" class="print-container">
    <div style="padding:48px 48px;">
      <!-- ── Document Header ──────────────────────────────────────────────── -->
      <div style="margin-bottom:32px;border-bottom:3px solid #0f172a;padding-bottom:16px;display:flex;align-items:flex-end;justify-content:space-between;">
        <div>
          <div style="font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:8px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-weight:600;">
            Calculation Sheet · ${esc(docNum)}
          </div>
          <h1 style="font-size:28px;font-weight:700;font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;line-height:1.1;margin:0;color:#0f172a;letter-spacing:-0.01em;">${esc(cfg.title)}</h1>
          ${cfg.subtitle ? `<div style="font-size:15px;color:#475569;margin-top:6px;font-family:ui-serif,Georgia,Cambria,'Times New Roman',Times,serif;font-style:italic;">${esc(cfg.subtitle)}</div>` : ""}
        </div>
        <div style="text-align:right;flex-shrink:0;margin-left:24px">
          <div style="font-size:9px;color:#64748b;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;">Regulatory Standard</div>
          <div style="font-size:11px;color:#0f172a;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Courier New',monospace;white-space:nowrap;margin-top:4px;">${esc(cfg.standard)}</div>
          <div style="font-size:10px;color:#64748b;margin-top:12px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">Generated: ${esc(now)} · ${esc(time)}</div>
        </div>
      </div>
      <!-- Survey header fields -->
      ${headerHtml}

      ${inputsHtml}
      ${chainHtml}
      ${pointHtml}
      ${resultsHtml}
      ${findingsHtml}
      ${notesHtml}
      ${refsHtml}

      ${sigHtml}
    </div>

    <!-- ── Footer ──────────────────────────────────────────────────────── -->
    <div style="border-top:1px solid #e2e8f0;margin:0 48px;padding-top:12px;text-align:center;">
      <p style="font-size:9px;color:#94a3b8;margin:0 0 4px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;letter-spacing:0.05em;text-transform:uppercase;font-weight:500;">
        Guardian Posse® AI Governance &amp; Nuclear D&amp;D Tools — Kojie Platform — gpcybersecurity.com — VOSB
      </p>
      <p style="font-size:9px;color:#94a3b8;margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.4;">
        Notice: This document is machine-generated from user-entered inputs. The preparer is responsible for verifying all inputs, results, and regulatory applicability before use in any official capacity.
      </p>
    </div>

  </div>
</body>
</html>`;
}


// ── Tab opener (browser-only) ──────────────────────────────────────────────────
/**
 * Builds the calc sheet HTML and opens it in a new browser tab.
 * Automatically generates a document control number if cfg.docNumber is not set.
 */
export function openNuclearReport(cfg: NuclearReportConfig): void {
  const docNum = cfg.docNumber || generateDocNumber();
  const html   = buildNuclearReportHtml({ ...cfg, docNumber: docNum });
  const win    = window.open("", "_blank");
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}
