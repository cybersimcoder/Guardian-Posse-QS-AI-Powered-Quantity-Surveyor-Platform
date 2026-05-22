/**
 * Project Controls — Schedule Snapshot intelligence briefing exporter.
 *
 * Renders the parsed schedule into a print-optimized HTML report (cover page,
 * executive summary, KPI grid, status breakdown bar, SVG Gantt chart, critical
 * path table, milestones, AI findings) in a new window and triggers the
 * browser's native print dialog. Users can Save as PDF or send to a printer.
 *
 * Self-contained: no external runtime deps, no image rasterization, no popup
 * dependency on the host page. Works offline.
 */

type Activity = {
  name?: string;
  code?: string;
  start?: string | null;
  end?: string | null;
  pct?: string | number;
  float?: string | number;
  status?: string;
};

type Milestone = { name?: string; date?: string | null; status?: string };

type Agent = { agentName?: string; model?: string; confidence?: number; findings?: string[] };

export type ScheduleResult = {
  filename?: string;
  fileType?: string;
  project?: { planStart?: string | null; planEnd?: string | null; name?: string };
  summary?: {
    totalActivities?: number;
    criticalActivities?: number;
    milestones?: number;
    avgCompletion?: number;
    healthScore?: number;
  };
  allActivities?: Activity[];
  criticalActivities?: Activity[];
  milestoneList?: Milestone[];
  agents?: Agent[];
  context?: { keyFindings?: string[] };
};

function parseDate(s?: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function fmtDate(s?: string | null): string {
  const d = parseDate(s);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
}
function fmtDateShort(s?: string | null): string {
  const d = parseDate(s);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" }) : "—";
}
function dayDiff(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}
function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function healthMeta(score: number): { label: string; color: string } {
  if (score >= 80) return { label: "Healthy",  color: "#10b981" };
  if (score >= 60) return { label: "At Risk",  color: "#f59e0b" };
  return                 { label: "Critical", color: "#ef4444" };
}

function statusMeta(status: string, end: Date | null, today: Date): { label: string; color: string } {
  if (status === "TK_Complete")                       return { label: "Complete",    color: "#10b981" };
  if (status !== "TK_Complete" && end && end < today) return { label: "Late",        color: "#ef4444" };
  if (status === "TK_Active")                         return { label: "In Progress", color: "#0ea5e9" };
  return                                                     { label: "Not Started", color: "#94a3b8" };
}

/** Build inline SVG Gantt — print-crisp, no canvas/raster. */
function ganttSvg(activities: Activity[]): string {
  const today = new Date();
  const dated = activities.filter(a => parseDate(a.start) && parseDate(a.end));
  const sorted = [...dated]
    .sort((a, b) => (parseFloat(String(a.float ?? "9999")) - parseFloat(String(b.float ?? "9999"))))
    .slice(0, 40);

  if (sorted.length === 0) {
    return `<p class="muted">No dated activities to plot.</p>`;
  }

  const allDates = sorted.flatMap(a => [parseDate(a.start)!, parseDate(a.end)!]);
  const minDate = allDates.reduce((m, d) => d < m ? d : m, allDates[0]);
  const maxDate = allDates.reduce((m, d) => d > m ? d : m, allDates[0]);
  const span = Math.max(1, dayDiff(minDate, maxDate));

  const rowH = 18;
  const padL = 240;
  const padR = 50;
  const padT = 36;
  const padB = 24;
  const chartW = 760;
  const chartH = sorted.length * rowH;
  const svgW = padL + chartW + padR;
  const svgH = padT + chartH + padB;

  const xOf = (d: Date) => padL + (dayDiff(minDate, d) / span) * chartW;
  const todayX = xOf(today);

  // Month gridlines
  const gridLines: string[] = [];
  const cursor = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  while (cursor <= maxDate) {
    const x = xOf(cursor);
    if (x >= padL && x <= padL + chartW) {
      gridLines.push(`<line x1="${x.toFixed(1)}" y1="${padT - 12}" x2="${x.toFixed(1)}" y2="${padT + chartH}" stroke="#e5e7eb" stroke-width="0.5"/>`);
      gridLines.push(`<text x="${x.toFixed(1)}" y="${padT - 16}" font-size="9" fill="#6b7280" font-family="ui-monospace,monospace">${cursor.toLocaleDateString("en-US", { month: "short", year: "2-digit" })}</text>`);
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }

  const bars = sorted.map((a, i) => {
    const s = parseDate(a.start)!;
    const e = parseDate(a.end)!;
    const x = xOf(s);
    const w = Math.max(2, xOf(e) - x);
    const y = padT + i * rowH + 3;
    const floatDays = parseFloat(String(a.float ?? "9999")) / 8;
    const isCrit = isFinite(floatDays) && floatDays <= 0;
    const isLate = a.status !== "TK_Complete" && e < today;
    let fill = "#cbd5e1", stroke = "#94a3b8";
    if (isLate)                       { fill = "#fecaca"; stroke = "#ef4444"; }
    else if (a.status === "TK_Complete"){fill = "#a7f3d0"; stroke = "#10b981"; }
    else if (a.status === "TK_Active"){ fill = "#bae6fd"; stroke = "#0ea5e9"; }
    else if (isCrit)                  { fill = "#fed7aa"; stroke = "#f97316"; }
    const label = (a.name ?? "—").length > 38 ? (a.name ?? "").slice(0, 37) + "…" : (a.name ?? "—");
    const pct = parseFloat(String(a.pct ?? "0"));
    const progW = isFinite(pct) ? (w * Math.min(100, Math.max(0, pct)) / 100) : 0;
    return `
      <text x="${padL - 8}" y="${y + 9}" font-size="9" fill="${isCrit ? "#c2410c" : "#374151"}" text-anchor="end" font-family="ui-sans-serif,system-ui">${esc(label)}</text>
      <rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="12" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="0.75"/>
      ${progW > 0 ? `<rect x="${x.toFixed(1)}" y="${y + 3}" width="${progW.toFixed(1)}" height="6" rx="1.5" fill="${stroke}" opacity="0.55"/>` : ""}
      <text x="${(x + w + 4).toFixed(1)}" y="${y + 9}" font-size="8" fill="#6b7280" font-family="ui-monospace,monospace">${isFinite(floatDays) ? floatDays.toFixed(0) + "d" : ""}</text>
    `;
  }).join("");

  const todayLine = (todayX >= padL && todayX <= padL + chartW)
    ? `<line x1="${todayX.toFixed(1)}" y1="${padT - 6}" x2="${todayX.toFixed(1)}" y2="${padT + chartH}" stroke="#0ea5e9" stroke-width="1" stroke-dasharray="3,2"/>
       <text x="${todayX.toFixed(1)}" y="${padT - 8}" font-size="8" fill="#0ea5e9" text-anchor="middle" font-family="ui-monospace,monospace">TODAY</text>`
    : "";

  return `
    <svg viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;max-height:none;">
      ${gridLines.join("")}
      ${todayLine}
      ${bars}
    </svg>
  `;
}

function statusBreakdown(activities: Activity[]): string {
  const today = new Date();
  const counts = { Complete: 0, "In Progress": 0, Late: 0, "Not Started": 0 };
  const colors: Record<string, string> = { Complete: "#10b981", "In Progress": "#0ea5e9", Late: "#ef4444", "Not Started": "#94a3b8" };
  for (const a of activities) {
    const meta = statusMeta(a.status ?? "TK_NotStart", parseDate(a.end), today);
    counts[meta.label as keyof typeof counts]++;
  }
  const total = activities.length || 1;
  const segs = Object.entries(counts).filter(([, n]) => n > 0);
  const bar = segs.map(([label, n]) => {
    const pct = (n / total) * 100;
    return `<div style="flex:0 0 ${pct.toFixed(2)}%; background:${colors[label]}; height:100%;" title="${label}: ${n}"></div>`;
  }).join("");
  const legend = segs.map(([label, n]) => {
    const pct = Math.round((n / total) * 100);
    return `<div class="legend-item"><span class="legend-dot" style="background:${colors[label]}"></span><span><b>${label}:</b> ${n} <span class="muted">(${pct}%)</span></span></div>`;
  }).join("");
  return `
    <div class="bar-wrap"><div class="bar-fill">${bar}</div></div>
    <div class="legend">${legend}</div>
  `;
}

/** Main entry — opens new tab with print-ready briefing. */
export function exportScheduleBriefing(result: ScheduleResult, filename: string): void {
  const today = new Date();
  const activities = result.allActivities ?? [];
  const summary = result.summary ?? {};
  const project = result.project ?? {};
  const health = summary.healthScore ?? 0;
  const hm = healthMeta(health);
  const generated = today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

  const critical = (result.criticalActivities ?? activities.filter(a => {
    const f = parseFloat(String(a.float ?? "9999")) / 8;
    return isFinite(f) && f <= 0;
  })).slice(0, 30);

  const criticalRows = critical.map(a => {
    const f = parseFloat(String(a.float ?? "9999")) / 8;
    const meta = statusMeta(a.status ?? "TK_NotStart", parseDate(a.end), today);
    return `
      <tr>
        <td>${esc(a.name)}${a.code ? ` <span class="code">${esc(a.code)}</span>` : ""}</td>
        <td><span class="pill" style="background:${meta.color}1a;color:${meta.color};border-color:${meta.color}40;">${meta.label}</span></td>
        <td class="mono">${esc(fmtDateShort(a.start))}</td>
        <td class="mono">${esc(fmtDateShort(a.end))}</td>
        <td class="mono right">${parseFloat(String(a.pct ?? "0")).toFixed(0)}%</td>
        <td class="mono right" style="color:#c2410c;font-weight:600;">${isFinite(f) ? f.toFixed(1) + "d" : "—"}</td>
      </tr>
    `;
  }).join("");

  const milestones = (result.milestoneList ?? []).slice(0, 40);
  const milestoneRows = milestones.map(m => {
    const d = parseDate(m.date);
    const days = d ? dayDiff(today, d) : null;
    const isPast = days !== null && days < 0;
    const isComplete = m.status === "TK_Complete";
    let statusCell: string;
    if (isComplete) statusCell = `<span class="pill" style="background:#10b9811a;color:#10b981;border-color:#10b98140;">Complete</span>`;
    else if (days === null) statusCell = `<span class="muted">No date</span>`;
    else if (isPast) statusCell = `<span class="mono" style="color:#ef4444;font-weight:600;">${Math.abs(days)}d overdue</span>`;
    else if (days === 0) statusCell = `<span class="mono" style="color:#f59e0b;font-weight:600;">TODAY</span>`;
    else statusCell = `<span class="mono" style="color:${days <= 14 ? "#f59e0b" : "#6b7280"};font-weight:${days <= 14 ? 600 : 400};">${days}d left</span>`;
    return `<tr><td>${esc(m.name)}</td><td class="mono">${esc(fmtDate(m.date))}</td><td>${statusCell}</td></tr>`;
  }).join("");

  const agentBlocks = (result.agents ?? []).map(a => `
    <div class="agent">
      <div class="agent-head">
        <span class="agent-name">${esc(a.agentName)}</span>
        <span class="muted mono">${esc(a.model)}</span>
        <span class="confidence">${a.confidence ?? 0}% confidence</span>
      </div>
      ${(a.findings ?? []).map(f => `<p>${esc(f)}</p>`).join("")}
    </div>
  `).join("");

  const findings = (result.context?.keyFindings ?? []);
  const findingsBlock = findings.length > 0
    ? `<ul class="findings">${findings.map(f => `<li>${esc(f)}</li>`).join("")}</ul>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Schedule Intelligence Briefing — ${esc(filename)}</title>
<style>
  @page { size: Letter; margin: 0.6in 0.55in; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    color: #111827;
    background: #f8fafc;
    font-size: 11pt;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet {
    background: #fff;
    max-width: 8.5in;
    margin: 0 auto;
    padding: 0.5in;
  }
  .cover {
    padding: 0.5in 0;
    border-bottom: 3px solid #111827;
    margin-bottom: 0.3in;
  }
  .brand {
    font-size: 9pt;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #6b7280;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    margin-bottom: 0.2in;
  }
  .cover h1 {
    font-size: 26pt;
    line-height: 1.1;
    margin: 0 0 0.1in 0;
    font-weight: 800;
    color: #0f172a;
  }
  .cover .sub {
    font-size: 12pt;
    color: #475569;
    margin: 0.05in 0 0.25in 0;
  }
  .cover-meta {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.1in 0.3in;
    font-size: 10pt;
  }
  .cover-meta dt { color: #6b7280; font-family: ui-monospace, monospace; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.1em; }
  .cover-meta dd { margin: 0 0 0.05in 0; color: #111827; font-weight: 600; }
  h2 { font-size: 13pt; margin: 0.3in 0 0.12in 0; padding-bottom: 4pt; border-bottom: 1.5px solid #111827; color: #0f172a; }
  h3 { font-size: 11pt; margin: 0.18in 0 0.08in 0; color: #1e293b; }
  p { margin: 0 0 0.08in 0; }
  .muted { color: #6b7280; }
  .mono { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 9.5pt; }
  .right { text-align: right; }
  .code { font-family: ui-monospace, monospace; font-size: 8pt; color: #94a3b8; }

  .kpis {
    display: grid;
    grid-template-columns: 1.2fr repeat(4, 1fr);
    gap: 8pt;
    margin-bottom: 0.2in;
  }
  .kpi {
    border: 1px solid #e5e7eb;
    border-radius: 6pt;
    padding: 10pt;
    background: #fff;
  }
  .health-card {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 4pt;
  }
  .health-score { font-size: 28pt; font-weight: 800; line-height: 1; font-family: ui-monospace, monospace; }
  .health-label { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.12em; font-family: ui-monospace, monospace; font-weight: 700; }
  .kpi-label { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.1em; color: #6b7280; font-family: ui-monospace, monospace; }
  .kpi-value { font-size: 20pt; font-weight: 800; font-family: ui-monospace, monospace; margin-top: 4pt; }
  .kpi-value.orange { color: #ea580c; }
  .kpi-value.cyan { color: #0891b2; }
  .kpi-value.green { color: #10b981; }

  .bar-wrap { width: 100%; }
  .bar-fill { display: flex; height: 14pt; border-radius: 4pt; overflow: hidden; border: 1px solid #e5e7eb; }
  .legend { display: flex; flex-wrap: wrap; gap: 12pt 16pt; margin-top: 8pt; font-size: 9pt; }
  .legend-item { display: flex; align-items: center; gap: 5pt; }
  .legend-dot { width: 8pt; height: 8pt; border-radius: 50%; display: inline-block; }

  .panel { border: 1px solid #e5e7eb; border-radius: 6pt; padding: 12pt; margin-top: 8pt; background: #fff; }

  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 6pt; }
  thead th {
    text-align: left; padding: 6pt 8pt; background: #f1f5f9;
    border-bottom: 1.5px solid #cbd5e1; font-size: 8pt;
    text-transform: uppercase; letter-spacing: 0.08em; color: #475569;
    font-family: ui-monospace, monospace;
  }
  tbody td { padding: 6pt 8pt; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  tbody tr:nth-child(even) { background: #fafbfc; }
  .pill {
    display: inline-block; padding: 1pt 6pt; border-radius: 999pt;
    font-size: 8pt; font-weight: 600; border: 1px solid;
    font-family: ui-monospace, monospace; text-transform: uppercase; letter-spacing: 0.04em;
  }

  .agent { border: 1px solid #e5e7eb; border-radius: 6pt; padding: 10pt; margin-bottom: 8pt; background: #fafbfc; }
  .agent-head { display: flex; align-items: baseline; gap: 10pt; margin-bottom: 4pt; flex-wrap: wrap; }
  .agent-name { font-weight: 700; font-size: 10pt; }
  .confidence { margin-left: auto; font-family: ui-monospace, monospace; font-size: 9pt; color: #0891b2; font-weight: 700; }

  .findings { padding-left: 18pt; margin: 6pt 0 0 0; }
  .findings li { margin-bottom: 4pt; }

  .footer {
    margin-top: 0.4in; padding-top: 8pt; border-top: 1px solid #e5e7eb;
    font-size: 8pt; color: #6b7280; font-family: ui-monospace, monospace;
    display: flex; justify-content: space-between;
  }

  .page-break { page-break-before: always; }
  .avoid-break { page-break-inside: avoid; }

  .toolbar {
    position: sticky; top: 0; z-index: 10;
    background: #0f172a; color: #fff;
    padding: 10pt 14pt;
    display: flex; align-items: center; gap: 10pt;
    border-bottom: 1px solid #1e293b;
  }
  .toolbar button {
    background: #10b981; color: #021410; border: 0; font-weight: 700;
    padding: 6pt 14pt; border-radius: 4pt; cursor: pointer; font-size: 10pt;
  }
  .toolbar button.secondary { background: #334155; color: #fff; }
  .toolbar .tip { margin-left: auto; font-size: 9pt; color: #94a3b8; font-family: ui-monospace, monospace; }
  @media print {
    .toolbar { display: none !important; }
    body { background: #fff; }
    .sheet { padding: 0; max-width: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">Print / Save as PDF</button>
    <button class="secondary" onclick="window.close()">Close</button>
    <span class="tip">Tip: in the print dialog, choose “Save as PDF” and enable “Background graphics” for color.</span>
  </div>

  <div class="sheet">
    <header class="cover">
      <div class="brand">Project Controls · Schedule Intelligence Briefing</div>
      <h1>${esc(project.name || filename || "Schedule Snapshot")}</h1>
      <p class="sub">A point-in-time intelligence brief synthesized from the latest schedule file, highlighting health, critical path exposure, milestone runway, and AI-extracted findings.</p>
      <dl class="cover-meta">
        <div><dt>Source File</dt><dd>${esc(filename || "—")}</dd></div>
        <div><dt>Generated</dt><dd>${esc(generated)}</dd></div>
        <div><dt>Plan Window</dt><dd>${esc(fmtDate(project.planStart))} → ${esc(fmtDate(project.planEnd))}</dd></div>
        <div><dt>Activities Parsed</dt><dd>${(summary.totalActivities ?? activities.length).toLocaleString()}</dd></div>
      </dl>
    </header>

    <section class="avoid-break">
      <h2>1 · Executive Summary</h2>
      <div class="kpis">
        <div class="kpi health-card" style="border-color:${hm.color}66;">
          <div class="health-score" style="color:${hm.color};">${health}</div>
          <div class="health-label" style="color:${hm.color};">${hm.label}</div>
          <div class="muted mono" style="font-size:7.5pt;">Health Score</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Activities</div>
          <div class="kpi-value">${(summary.totalActivities ?? activities.length).toLocaleString()}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Critical Path</div>
          <div class="kpi-value orange">${(summary.criticalActivities ?? critical.length).toLocaleString()}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Milestones</div>
          <div class="kpi-value cyan">${(summary.milestones ?? milestones.length).toLocaleString()}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Avg Completion</div>
          <div class="kpi-value green">${summary.avgCompletion ?? 0}%</div>
        </div>
      </div>
      <div class="panel">
        <h3 style="margin-top:0;">Schedule Status Breakdown</h3>
        ${statusBreakdown(activities)}
      </div>
    </section>

    ${activities.length > 0 ? `
    <section class="avoid-break" style="margin-top:14pt;">
      <h2>2 · Visual Schedule — Gantt Snapshot</h2>
      <p class="muted" style="font-size:9.5pt;">Top ${Math.min(40, activities.filter(a => a.start && a.end).length)} activities, sorted by float (most critical first). Bars colored by status; inner shading shows percent complete. Dashed line marks today.</p>
      <div class="panel">
        ${ganttSvg(activities)}
        <div class="legend" style="margin-top:10pt;">
          <div class="legend-item"><span class="legend-dot" style="background:#10b981"></span>Complete</div>
          <div class="legend-item"><span class="legend-dot" style="background:#0ea5e9"></span>In Progress</div>
          <div class="legend-item"><span class="legend-dot" style="background:#f97316"></span>Critical (0 float)</div>
          <div class="legend-item"><span class="legend-dot" style="background:#ef4444"></span>Late</div>
          <div class="legend-item"><span class="legend-dot" style="background:#94a3b8"></span>Not Started</div>
        </div>
      </div>
    </section>
    ` : ""}

    ${critical.length > 0 ? `
    <section class="page-break">
      <h2>3 · Critical Path Exposure</h2>
      <p class="muted" style="font-size:9.5pt;">Activities at or below zero float — any slip translates day-for-day into project completion delay.</p>
      <table>
        <thead><tr>
          <th>Activity</th><th>Status</th><th>Start</th><th>Finish</th><th class="right">% Done</th><th class="right">Float</th>
        </tr></thead>
        <tbody>${criticalRows}</tbody>
      </table>
    </section>
    ` : ""}

    ${milestones.length > 0 ? `
    <section style="margin-top:18pt;" class="avoid-break">
      <h2>4 · Milestone Runway</h2>
      <table>
        <thead><tr><th>Milestone</th><th>Target Date</th><th>Status</th></tr></thead>
        <tbody>${milestoneRows}</tbody>
      </table>
    </section>
    ` : ""}

    ${(result.agents?.length ?? 0) > 0 ? `
    <section style="margin-top:18pt;">
      <h2>5 · Multi-Agent Analysis</h2>
      ${agentBlocks}
    </section>
    ` : ""}

    ${findings.length > 0 ? `
    <section style="margin-top:18pt;" class="avoid-break">
      <h2>${(result.agents?.length ?? 0) > 0 ? "6" : "5"} · AI-Extracted Key Findings</h2>
      ${findingsBlock}
    </section>
    ` : ""}

    <footer class="footer">
      <span>Guardian Posse QS · Project Controls Briefing</span>
      <span>Generated ${esc(today.toISOString().slice(0, 19).replace("T", " "))} UTC</span>
    </footer>
  </div>

  <script>
    // Auto-open print dialog once layout settles — gives the user instant
    // Save-as-PDF without an extra click. They can also re-trigger via the
    // toolbar button.
    window.addEventListener("load", function () { setTimeout(function () { try { window.focus(); window.print(); } catch (e) {} }, 350); });
  </script>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups for this site to export the briefing.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
