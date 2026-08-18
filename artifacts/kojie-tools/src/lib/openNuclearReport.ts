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
  return `<div style="padding:8px 12px;border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">
    <div style="font-size:9px;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:2px;font-family:Arial,sans-serif">${esc(label)}</div>
    <div style="font-size:12px;color:#0f172a;font-weight:600;font-family:Arial,sans-serif">${esc(value || "—")}</div>
  </div>`;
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
    <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:16px">
      <tr>
        ${headerFields.slice(0,4).map(([l,v]) => field(l,v)).join("")}
      </tr>
      <tr>
        ${headerFields.slice(4,8).map(([l,v]) => field(l,v)).join("")}
      </tr>
      ${cfg.purpose ? `<tr><td colspan="4" style="padding:8px 12px;border-top:1px solid #e2e8f0"><span style="font-size:9px;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;font-family:Arial,sans-serif">Purpose / Scope: </span><span style="font-size:12px;color:#0f172a;font-family:Arial,sans-serif">${esc(cfg.purpose)}</span></td></tr>` : ""}
    </table>`;

  // ── Inputs table ────────────────────────────────────────────────────────────
  const inputsHtml = cfg.inputs.length > 0 ? `
    <div style="margin-bottom:16px">
      <div style="font-size:10px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px;border-bottom:2px solid #0f172a;padding-bottom:4px;font-family:Arial,sans-serif">
        INPUT PARAMETERS
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;font-family:Arial,sans-serif">
        <thead>
          <tr style="background:#f1f5f9">
            <th style="text-align:left;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em;width:40%">Parameter</th>
            <th style="text-align:right;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em;width:30%">Value</th>
            <th style="text-align:left;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em;width:15%">Unit</th>
            <th style="text-align:left;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em">Note</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.inputs.map((inp, i) => `
          <tr style="background:${i%2===0?"#ffffff":"#f8fafc"}">
            <td style="padding:6px 10px;border:1px solid #e2e8f0;color:#374151">${esc(inp.label)}</td>
            <td style="padding:6px 10px;border:1px solid #e2e8f0;text-align:right;font-family:'Courier New',monospace;font-weight:700;color:#0f172a">${esc(inp.value)}</td>
            <td style="padding:6px 10px;border:1px solid #e2e8f0;color:#64748b;font-family:'Courier New',monospace">${esc(inp.unit ?? "")}</td>
            <td style="padding:6px 10px;border:1px solid #e2e8f0;color:#64748b;font-size:11px">${esc(inp.note ?? "")}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Calculation chain ───────────────────────────────────────────────────────
  const chainHtml = (cfg.calcChain && cfg.calcChain.length > 0) ? `
    <div style="margin-bottom:16px">
      <div style="font-size:10px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px;border-bottom:2px solid #0f172a;padding-bottom:4px;font-family:Arial,sans-serif">
        CALCULATION CHAIN
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;font-family:Arial,sans-serif">
        <thead>
          <tr style="background:#f1f5f9">
            <th style="text-align:left;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em;width:25%">Step</th>
            <th style="text-align:left;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em;width:45%">Formula / Basis</th>
            <th style="text-align:left;padding:6px 10px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em">Result</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.calcChain.map((c, i) => `
          <tr style="background:${i%2===0?"#ffffff":"#f8fafc"}">
            <td style="padding:6px 10px;border:1px solid #e2e8f0;font-weight:600;color:#374151">${esc(c.step)}</td>
            <td style="padding:6px 10px;border:1px solid #e2e8f0;font-family:'Courier New',monospace;font-size:11px;color:#1e293b">${esc(c.formula)}</td>
            <td style="padding:6px 10px;border:1px solid #e2e8f0;font-family:'Courier New',monospace;font-weight:700;color:#0f172a">${esc(c.result)}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Point table (smear / multi-location) ────────────────────────────────────
  const pointHtml = cfg.pointTable ? `
    <div style="margin-bottom:16px">
      <div style="font-size:10px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px;border-bottom:2px solid #0f172a;padding-bottom:4px;font-family:Arial,sans-serif">
        SURVEY POINT RESULTS
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11px;font-family:Arial,sans-serif">
        <thead>
          <tr style="background:#f1f5f9">
            ${cfg.pointTable.headers.map(h => `<th style="text-align:center;padding:5px 8px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em">${esc(h)}</th>`).join("")}
            <th style="text-align:center;padding:5px 8px;border:1px solid #e2e8f0;font-size:9px;color:#475569;text-transform:uppercase;letter-spacing:0.06em;width:60px">Status</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.pointTable.rows.map((r2, i) => `
          <tr style="background:${r2.status ? rowBg(r2.status) : i%2===0?"#ffffff":"#f8fafc"}">
            ${r2.cells.map(c2 => `<td style="padding:5px 8px;border:1px solid #e2e8f0;text-align:center;font-family:'Courier New',monospace;color:#0f172a">${esc(c2)}</td>`).join("")}
            <td style="padding:5px 8px;border:1px solid #e2e8f0;text-align:center">${statusChip(r2.status)}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Results table ───────────────────────────────────────────────────────────
  const resultsHtml = cfg.results.length > 0 ? `
    <div style="margin-bottom:16px">
      <div style="font-size:10px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px;border-bottom:2px solid #0f172a;padding-bottom:4px;font-family:Arial,sans-serif">
        RESULTS &amp; COMPLIANCE DETERMINATION
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;font-family:Arial,sans-serif">
        <thead>
          <tr style="background:#0f172a">
            <th style="text-align:left;padding:8px 10px;border:1px solid #1e293b;font-size:9px;color:#e2e8f0;text-transform:uppercase;letter-spacing:0.06em;width:35%">Parameter</th>
            <th style="text-align:right;padding:8px 10px;border:1px solid #1e293b;font-size:9px;color:#e2e8f0;text-transform:uppercase;letter-spacing:0.06em;width:25%">Value</th>
            <th style="text-align:left;padding:8px 10px;border:1px solid #1e293b;font-size:9px;color:#e2e8f0;text-transform:uppercase;letter-spacing:0.06em;width:15%">Unit</th>
            <th style="text-align:center;padding:8px 10px;border:1px solid #1e293b;font-size:9px;color:#e2e8f0;text-transform:uppercase;letter-spacing:0.06em;width:10%">Status</th>
            <th style="text-align:left;padding:8px 10px;border:1px solid #1e293b;font-size:9px;color:#e2e8f0;text-transform:uppercase;letter-spacing:0.06em">Note</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.results.map(res => `
          <tr style="background:${rowBg(res.status)}">
            <td style="padding:8px 10px;border:1px solid #e2e8f0;font-weight:700;color:#0f172a">${esc(res.label)}</td>
            <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:right;font-family:'Courier New',monospace;font-size:14px;font-weight:800;color:#0f172a">${esc(res.value)}</td>
            <td style="padding:8px 10px;border:1px solid #e2e8f0;color:#64748b;font-family:'Courier New',monospace;font-size:11px">${esc(res.unit ?? "")}</td>
            <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center">${statusChip(res.status)}</td>
            <td style="padding:8px 10px;border:1px solid #e2e8f0;font-size:11px;color:#374151">${esc(res.note ?? "")}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>` : "";

  // ── Findings ─────────────────────────────────────────────────────────────────
  const findingsHtml = (cfg.findings && cfg.findings.length > 0) ? `
    <div style="margin-bottom:16px;border:2px solid #e2e8f0;border-radius:4px;padding:10px 14px">
      <div style="font-size:10px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px;font-family:Arial,sans-serif">
        COMPLIANCE FINDINGS &amp; REQUIRED ACTIONS
      </div>
      <ul style="margin:0;padding-left:20px">
        ${cfg.findings.map(f => `<li style="font-size:12px;color:#374151;margin-bottom:4px;font-family:Arial,sans-serif">${esc(f)}</li>`).join("")}
      </ul>
    </div>` : "";

  // ── Notes ────────────────────────────────────────────────────────────────────
  const notesHtml = cfg.notes ? `
    <div style="margin-bottom:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:10px 14px">
      <div style="font-size:9px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:4px;font-family:Arial,sans-serif">Notes</div>
      <p style="margin:0;font-size:12px;color:#374151;font-family:Arial,sans-serif">${esc(cfg.notes)}</p>
    </div>` : "";

  // ── References ───────────────────────────────────────────────────────────────
  const refsHtml = (cfg.references && cfg.references.length > 0) ? `
    <div style="margin-bottom:16px">
      <div style="font-size:9px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:4px;font-family:Arial,sans-serif">Regulatory References</div>
      <ul style="margin:0;padding-left:16px;columns:2">
        ${cfg.references.map(r3 => `<li style="font-size:10px;color:#475569;margin-bottom:2px;font-family:'Courier New',monospace">${esc(r3)}</li>`).join("")}
      </ul>
    </div>` : "";

  // ── Signature block ───────────────────────────────────────────────────────────
  const sigHtml = `
    <table style="width:100%;border-collapse:collapse;margin-top:8px;border:1px solid #e2e8f0">
      <tr>
        <td style="padding:14px 16px;border-right:1px solid #e2e8f0;width:50%">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:12px;font-family:Arial,sans-serif">Prepared By</div>
          <div style="border-bottom:1px solid #0f172a;margin-bottom:4px;height:24px;color:#374151;font-size:12px;font-family:Arial,sans-serif">${esc(cfg.preparedBy ?? "")}</div>
          <div style="font-size:9px;color:#94a3b8;font-family:Arial,sans-serif">Name / Title / Signature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date: ${esc(cfg.date ?? "_____________")}</div>
        </td>
        <td style="padding:14px 16px;width:50%">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:12px;font-family:Arial,sans-serif">Reviewed By</div>
          <div style="border-bottom:1px solid #0f172a;margin-bottom:4px;height:24px;color:#374151;font-size:12px;font-family:Arial,sans-serif">${esc(cfg.reviewedBy ?? "")}</div>
          <div style="font-size:9px;color:#94a3b8;font-family:Arial,sans-serif">Name / Title / Signature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date: _______________</div>
        </td>
      </tr>
    </table>`;

  // ── Full HTML document ────────────────────────────────────────────────────────
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${esc(docNum)} · ${esc(cfg.title)}</title>
  <style>
    @page { size: letter portrait; margin: 0.75in 0.75in 0.75in 0.75in; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #fff; color: #0f172a; }
    .no-print { display: block; }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff !important; }
      table { page-break-inside: avoid; }
    }
  </style>
</head>
<body>

  <!-- Print action bar (no-print) -->
  <div class="no-print" style="position:fixed;top:0;left:0;right:0;background:#0f172a;padding:10px 20px;display:flex;align-items:center;justify-content:space-between;z-index:100;box-shadow:0 2px 12px rgba(0,0,0,0.4)">
    <div style="display:flex;align-items:center;gap:12px">
      <span style="font-size:11px;font-weight:800;color:#f1f5f9;letter-spacing:0.1em;text-transform:uppercase;font-family:Arial,sans-serif">Guardian Posse® Kojie Nuclear Tools</span>
      <span style="font-size:10px;color:#64748b;font-family:Arial,sans-serif">— ${esc(docNum)}</span>
    </div>
    <button onclick="window.print()"
      style="background:#c9a227;color:#0f172a;border:none;border-radius:6px;padding:7px 20px;font-size:12px;font-weight:800;cursor:pointer;letter-spacing:0.05em;font-family:Arial,sans-serif">
      🖨 Print / Save PDF
    </button>
  </div>

  <!-- Page content -->
  <div style="max-width:8.5in;margin:0 auto;padding:56px 0 24px">

    <!-- ── Document Header ──────────────────────────────────────────────── -->
    <div style="margin-bottom:18px">
      <!-- Top band -->
      <div style="background:#0f172a;color:#f1f5f9;padding:14px 18px;border-radius:4px 4px 0 0;display:flex;align-items:center;justify-content:space-between">
        <div>
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.12em;margin-bottom:4px;font-family:Arial,sans-serif">
            Guardian Posse® Kojie Nuclear Tools · ${esc(docNum)}
          </div>
          <div style="font-size:18px;font-weight:800;font-family:Arial,sans-serif;line-height:1.2">${esc(cfg.title)}</div>
          ${cfg.subtitle ? `<div style="font-size:12px;color:#94a3b8;margin-top:3px;font-family:Arial,sans-serif">${esc(cfg.subtitle)}</div>` : ""}
        </div>
        <div style="text-align:right;flex-shrink:0;margin-left:20px">
          <div style="font-size:9px;color:#64748b;font-family:Arial,sans-serif">REGULATORY STANDARD</div>
          <div style="font-size:10px;color:#c9a227;font-weight:700;font-family:'Courier New',monospace;white-space:nowrap">${esc(cfg.standard)}</div>
          <div style="font-size:9px;color:#475569;margin-top:6px;font-family:Arial,sans-serif">Generated: ${esc(now)} · ${esc(time)}</div>
        </div>
      </div>
      <!-- Survey header fields -->
      ${headerHtml}
    </div>

    ${inputsHtml}
    ${chainHtml}
    ${pointHtml}
    ${resultsHtml}
    ${findingsHtml}
    ${notesHtml}
    ${refsHtml}

    <!-- ── Signature Block ──────────────────────────────────────────────── -->
    <div style="margin-bottom:16px">
      <div style="font-size:10px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px;border-bottom:2px solid #0f172a;padding-bottom:4px;font-family:Arial,sans-serif">
        VERIFICATION &amp; SIGNATURE
      </div>
      ${sigHtml}
    </div>

    <!-- ── Footer ──────────────────────────────────────────────────────── -->
    <div style="border-top:1px solid #e2e8f0;padding-top:10px;text-align:center">
      <p style="font-size:9px;color:#94a3b8;margin:0 0 2px;font-family:Arial,sans-serif;letter-spacing:0.05em">
        Guardian Posse® AI Governance &amp; Nuclear D&amp;D Tools — Kojie Platform — gpcybersecurity.com — VOSB
      </p>
      <p style="font-size:9px;color:#94a3b8;margin:0;font-family:Arial,sans-serif">
        ⚠ This document is machine-generated from user-entered inputs. The preparer is responsible for verifying all inputs, results, and regulatory applicability before use in any official capacity.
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
