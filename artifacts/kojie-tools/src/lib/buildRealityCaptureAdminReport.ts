export interface RealityCaptureReportMetric {
  label: string;
  value: string;
  detail: string;
}

export interface RealityCaptureReportRow {
  id: string;
  title: string;
  detail: string;
  evidence: string;
}

export interface RealityCaptureAdminReportData {
  generatedAt: string;
  regulationLabel: string;
  boundaryLabel: string;
  classLabel: string;
  platformLabel: string;
  recommendation: {
    name: string;
    configuration: string;
    posture: string;
    reason: string;
  };
  metrics: RealityCaptureReportMetric[];
  inputs: Array<{ label: string; value: string }>;
  capabilities: string[];
  controls: string[];
  requirements: RealityCaptureReportRow[];
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function listMarkup(items: string[]) {
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

export function buildRealityCaptureAdminReportHtml(data: RealityCaptureAdminReportData) {
  const metricMarkup = data.metrics.map((metric) => `
    <div class="metric">
      <div class="eyebrow">${escapeHtml(metric.label)}</div>
      <div class="metric-value">${escapeHtml(metric.value)}</div>
      <div class="muted">${escapeHtml(metric.detail)}</div>
    </div>
  `).join("");

  const inputMarkup = data.inputs.map((input) => `
    <tr><th>${escapeHtml(input.label)}</th><td>${escapeHtml(input.value)}</td></tr>
  `).join("");

  const requirementsMarkup = data.requirements.map((row) => `
    <tr>
      <td class="req-id">${escapeHtml(row.id)}</td>
      <td><strong>${escapeHtml(row.title)}</strong><div class="muted">${escapeHtml(row.detail)}</div></td>
      <td>${escapeHtml(row.evidence)}</td>
    </tr>
  `).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Reality Capture Capacity &amp; Requirements Brief</title>
  <style>
    :root { color-scheme: light; --navy: #071a2d; --ink: #17202b; --muted: #5d6b78; --line: #d9e1e8; --cyan: #087f99; --amber: #b96a00; --pale: #f3f7fa; }
    * { box-sizing: border-box; }
    @page { size: Letter; margin: 0.55in; }
    body { margin: 0; color: var(--ink); background: #fff; font: 10pt/1.48 Arial, Helvetica, sans-serif; }
    .sheet { max-width: 8in; margin: 0 auto; }
    .topbar { height: 8px; background: linear-gradient(90deg, var(--amber), #f0a51a 35%, var(--cyan)); margin-bottom: 26px; }
    .brand { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
    .brand-mark { color: var(--navy); font-weight: 900; letter-spacing: .18em; font-size: 14px; }
    .brand-sub { color: var(--muted); font-size: 8px; letter-spacing: .14em; margin-top: 5px; text-transform: uppercase; }
    .classification { border: 1px solid #e6b96e; background: #fff8e9; color: #8a5200; padding: 7px 10px; font-size: 8px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; text-align: right; }
    h1 { color: var(--navy); font-size: 27px; line-height: 1.08; letter-spacing: -.035em; margin: 31px 0 8px; }
    h2 { color: var(--navy); font-size: 15px; margin: 0 0 12px; letter-spacing: -.01em; }
    h3 { color: var(--navy); font-size: 11px; margin: 0 0 8px; }
    .subtitle { color: var(--muted); font-size: 12px; max-width: 630px; }
    .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; background: var(--line); border: 1px solid var(--line); margin: 24px 0; }
    .meta div { background: #fff; padding: 10px 12px; }
    .eyebrow { color: var(--cyan); font-size: 8px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    .muted { color: var(--muted); font-size: 8.5pt; }
    .verdict { border: 1px solid #92cbd3; background: linear-gradient(135deg, #edfafd, #f8fbfc); padding: 19px; margin: 24px 0; break-inside: avoid; }
    .verdict-grid { display: grid; grid-template-columns: 1fr auto; gap: 18px; align-items: start; }
    .recommendation { color: var(--navy); font-size: 22px; font-weight: 900; letter-spacing: -.03em; margin-top: 4px; }
    .configuration { color: var(--cyan); font-family: "Courier New", monospace; font-size: 9px; margin-top: 5px; }
    .posture { border: 1px solid #e6b96e; background: #fff8e9; color: #8a5200; padding: 10px 13px; font-weight: 800; min-width: 145px; }
    .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin: 14px 0 26px; }
    .metric { border: 1px solid var(--line); padding: 11px; background: #fff; break-inside: avoid; }
    .metric-value { color: var(--navy); font-size: 16px; font-weight: 900; margin: 4px 0 2px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 20px 0; }
    .panel { border: 1px solid var(--line); padding: 15px; break-inside: avoid; }
    table { border-collapse: collapse; width: 100%; font-size: 9px; }
    th, td { border-bottom: 1px solid var(--line); padding: 8px 7px; text-align: left; vertical-align: top; }
    th { color: var(--navy); font-weight: 800; width: 42%; }
    tr:last-child th, tr:last-child td { border-bottom: 0; }
    ul { margin: 0; padding-left: 18px; }
    li { margin: 6px 0; }
    .requirements { margin-top: 28px; }
    .requirements table { border: 1px solid var(--line); }
    .requirements th, .requirements td { border: 1px solid var(--line); }
    .requirements thead th { background: var(--navy); color: #fff; width: auto; }
    .req-id { color: var(--cyan); font-family: "Courier New", monospace; font-weight: 800; white-space: nowrap; width: 18%; }
    .callout { border-left: 4px solid var(--amber); background: #fff8e9; padding: 12px 14px; margin: 25px 0; break-inside: avoid; }
    .footer { border-top: 1px solid var(--line); color: var(--muted); display: flex; justify-content: space-between; gap: 20px; padding-top: 12px; margin-top: 30px; font-size: 8px; }
    .page-break { break-before: page; }
    @media print {
      .sheet { max-width: none; }
      a { color: inherit; text-decoration: none; }
    }
    @media (max-width: 640px) {
      .meta, .metrics, .two-col, .verdict-grid { grid-template-columns: 1fr; }
      .classification { text-align: left; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topbar"></div>
    <div class="brand">
      <div>
        <div class="brand-mark">KOJIE AI</div>
        <div class="brand-sub">Guardian Posse · Nuclear Decommissioning Tools</div>
      </div>
      <div class="classification">Admin controlled<br />Internal planning brief</div>
    </div>

    <h1>Reality Capture Capacity &amp; Requirements Brief</h1>
    <div class="subtitle">A governed planning output for Leica-compatible reality-capture workflows, storage retention, workstation sizing, and FR-01–FR-23 capability alignment.</div>

    <div class="meta">
      <div><div class="eyebrow">Generated</div><strong>${escapeHtml(data.generatedAt)}</strong></div>
      <div><div class="eyebrow">Control basis</div><strong>${escapeHtml(data.regulationLabel)}</strong></div>
      <div><div class="eyebrow">Capture platform</div><strong>${escapeHtml(data.platformLabel)}</strong></div>
    </div>

    <section class="verdict">
      <div class="eyebrow">Capacity verdict</div>
      <div class="verdict-grid">
        <div>
          <div class="recommendation">${escapeHtml(data.recommendation.name)}</div>
          <div class="configuration">${escapeHtml(data.recommendation.configuration)}</div>
          <p>${escapeHtml(data.recommendation.reason)}</p>
        </div>
        <div class="posture">${escapeHtml(data.recommendation.posture)}</div>
      </div>
    </section>

    <div class="metrics">${metricMarkup}</div>

    <div class="two-col">
      <section class="panel">
        <h2>Scenario definition</h2>
        <table>${inputMarkup}</table>
      </section>
      <section class="panel">
        <h2>Governance posture</h2>
        <h3>Delivery boundary</h3>
        <p class="muted">${escapeHtml(data.boundaryLabel)}</p>
        <h3>Software classification</h3>
        <p class="muted">${escapeHtml(data.classLabel)}</p>
        <h3>Enabled workflow profile</h3>
        <ul>${listMarkup(data.capabilities)}</ul>
      </section>
    </div>

    <section class="panel">
      <h2>Evidence and records controls</h2>
      <ul>${listMarkup(data.controls)}</ul>
    </section>

    <section class="requirements">
      <h2>FR-01–FR-23 planning trace</h2>
      <table>
        <thead><tr><th>Requirement set</th><th>Capability</th><th>Planning evidence</th></tr></thead>
        <tbody>${requirementsMarkup}</tbody>
      </table>
    </section>

    <div class="callout">
      <strong>Decision boundary.</strong> This brief is capacity guidance, not an NQA-1 certification,
      records determination, survey accuracy statement, safety-software validation, or hardware performance guarantee.
      Native Leica project-file support remains conditional on validated vendor exports, SDK access, and licensing.
    </div>

    <div class="footer">
      <span>Guardian Posse, LLC · Kojie AI · Admin controlled</span>
      <span>Generated from Reality Capture Capacity Calculator · FR-01–FR-23 baseline</span>
    </div>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 350);
    });
  </script>
</body>
</html>`;
}

export function openRealityCaptureAdminReport(data: RealityCaptureAdminReportData) {
  const reportWindow = window.open("", "_blank");
  if (!reportWindow) throw new Error("The report window was blocked. Allow pop-ups to download the admin report.");
  reportWindow.document.open();
  reportWindow.document.write(buildRealityCaptureAdminReportHtml(data));
  reportWindow.document.close();
  reportWindow.focus();
}