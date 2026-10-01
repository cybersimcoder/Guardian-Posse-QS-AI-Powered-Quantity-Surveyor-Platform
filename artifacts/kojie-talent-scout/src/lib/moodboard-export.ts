/**
 * Mood Board — BDM intelligence report exporter.
 *
 * Renders a mood board into a print-optimized HTML brief (cover page with
 * embedded homepage screenshot, executive brief, BDM angle, decision makers,
 * points of interest, website mood, grounding evidence) in a new window and
 * triggers the browser's native print dialog so the user can Save as PDF.
 *
 * The homepage screenshot is sourced from image.thum.io (free, no key, no
 * backend round-trip required). If the screenshot service or board has no
 * homepage URL, the cover degrades gracefully to a text-only header.
 */

type DecisionMaker = {
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  email: string | null;
  linkedinUrl: string | null;
  twitter: string | null;
  confidence: number | null;
  seniority: string | null;
  department: string | null;
};

type PointOfInterest = { label: string; value: string; source: string };

type MoodBoardNaicsCode = {
  code: string;
  sourceType: "company_website";
  sourceUrl: string;
  sourcePath: string;
  excerpt: string;
};

type WebsiteIntel = {
  homepageUrl?: string;
  title: string | null;
  description: string | null;
  ogImage: string | null;
  headings: string[];
};

export type MoodBoardForExport = {
  companyName: string;
  domain: string | null;
  homepageUrl: string | null;
  summary: string | null;
  bdmAngle: string | null;
  decisionMakers: DecisionMaker[] | null;
  pointsOfInterest: PointOfInterest[] | null;
  websiteIntel: WebsiteIntel | null;
  tags: string[] | null;
  naicsCodes: MoodBoardNaicsCode[] | null;
  generatedAt: string;
};

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Free public screenshot service — no key, generous rate limits. */
export function homepageScreenshotUrl(homepageUrl: string | null | undefined, width = 1200): string | null {
  if (!homepageUrl) return null;
  try {
    const u = new URL(homepageUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return `https://image.thum.io/get/width/${width}/crop/750/noanimate/${u.toString()}`;
  } catch { return null; }
}

/** Split a paragraph into bullets if it looks like a bulleted list. */
function paragraphBullets(text: string): string[] | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const bulletish = lines.filter(l => /^[-*•]\s+/.test(l) || /^\d+[.)]\s+/.test(l));
  if (bulletish.length >= 2 && bulletish.length === lines.length) {
    return lines.map(l => l.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, ""));
  }
  return null;
}

/** Render LLM prose as paragraphs + bullet lists. */
function renderProse(text: string | null): string {
  if (!text) return `<p class="muted italic">No content generated.</p>`;
  const paragraphs = text.split(/\n{2,}/).filter(Boolean);
  return paragraphs.map(p => {
    const bullets = paragraphBullets(p);
    if (bullets) {
      return `<ul class="bullets">${bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul>`;
    }
    return `<p>${esc(p)}</p>`;
  }).join("");
}

export function exportMoodBoardReport(board: MoodBoardForExport): void {
  const today = new Date();
  const generated = today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const screenshot = homepageScreenshotUrl(board.homepageUrl, 1200);

  const dm = board.decisionMakers || [];
  const poi = board.pointsOfInterest || [];
  const wi = board.websiteIntel;
  const naicsCodes = (board.naicsCodes || []).filter((item) => /^\d{6}$/.test(item.code));
  const naicsBlock = naicsCodes.length
    ? `<table>
        <thead><tr><th>Code</th><th>Source</th><th>Evidence excerpt</th></tr></thead>
        <tbody>${naicsCodes.map((item) => `
          <tr>
            <td class="mono"><b>NAICS ${esc(item.code)}</b></td>
            <td class="mono muted">${item.sourceUrl ? `<a href="${esc(item.sourceUrl)}">Company website · ${esc(item.sourcePath)}</a>` : `Company website · ${esc(item.sourcePath)}`} · not registry-confirmed</td>
            <td>${esc(item.excerpt)}</td>
          </tr>
        `).join("")}</tbody>
      </table>`
    : `<p class="muted italic">NAICS unknown — no exact 6-digit code was found in crawled company pages. Company-page extraction only; registry data is not checked. No code has been inferred.</p>`;

  const dmRows = dm.length === 0
    ? `<p class="muted italic">No decision makers surfaced via Hunter.</p>`
    : `<table>
        <thead><tr><th>Name</th><th>Title</th><th>Email</th><th>LinkedIn</th><th class="right">Conf.</th></tr></thead>
        <tbody>${dm.slice(0, 20).map(p => `
          <tr>
            <td><b>${esc(p.name || p.email || "Unknown")}</b></td>
            <td>${esc(p.title || "—")}${p.department ? ` <span class="muted">· ${esc(p.department)}</span>` : ""}</td>
            <td class="mono">${p.email ? esc(p.email) : "—"}</td>
            <td class="mono">${p.linkedinUrl ? `<a href="${esc(p.linkedinUrl)}">LinkedIn</a>` : "—"}</td>
            <td class="mono right">${p.confidence != null ? `${p.confidence}%` : "—"}</td>
          </tr>
        `).join("")}</tbody>
      </table>`;

  const poiRows = poi.length === 0
    ? `<p class="muted italic">No homepage signal captured.</p>`
    : `<table>
        <thead><tr><th style="width:20%;">Signal</th><th>Value</th><th style="width:18%;">Source</th></tr></thead>
        <tbody>${poi.map(p => `
          <tr>
            <td class="kicker">${esc(p.label)}</td>
            <td>${/^https?:\/\//.test(p.value) ? `<a href="${esc(p.value)}" class="mono">${esc(p.value)}</a>` : esc(p.value)}</td>
            <td class="mono muted">${esc(p.source)}</td>
          </tr>
        `).join("")}</tbody>
      </table>`;

  const headingsBlock = (wi?.headings ?? []).length
    ? `<div class="chips">${wi!.headings.map(h => `<span class="chip">${esc(h)}</span>`).join("")}</div>`
    : "";

  const tagsBlock = (board.tags ?? []).length
    ? `<div class="tags">${board.tags!.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Mood Board · ${esc(board.companyName)}</title>
<style>
  @page { size: Letter; margin: 0.55in 0.55in; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    color: #111827; background: #f8fafc;
    font-size: 11pt; line-height: 1.5;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sheet { background: #fff; max-width: 8.5in; margin: 0 auto; padding: 0.5in; }
  .brand { font-size: 9pt; letter-spacing: 0.18em; text-transform: uppercase; color: #6b7280;
           font-family: ui-monospace, monospace; margin-bottom: 0.18in; }
  .cover { padding-bottom: 0.25in; border-bottom: 3px solid #111827; margin-bottom: 0.3in; }
  .cover h1 { font-size: 26pt; margin: 0 0 0.08in 0; font-weight: 800; color: #0f172a; line-height: 1.05; }
  .cover .sub { font-size: 11pt; color: #475569; margin: 0.05in 0 0.2in 0; }
  .cover-row { display: grid; grid-template-columns: 1.4fr 1fr; gap: 18pt; align-items: start; }
  .cover-meta dt { color: #6b7280; font-family: ui-monospace, monospace; font-size: 8.5pt;
                   text-transform: uppercase; letter-spacing: 0.1em; }
  .cover-meta dd { margin: 0 0 0.08in 0; color: #111827; font-weight: 600; }
  .cover-meta a { color: #0f766e; text-decoration: none; }
  .screenshot-wrap {
    border: 1px solid #e5e7eb; border-radius: 6pt; overflow: hidden;
    background: #f8fafc; min-height: 140pt; display: flex; align-items: center; justify-content: center;
  }
  .screenshot-wrap img { width: 100%; height: auto; display: block; }
  .screenshot-fallback { padding: 18pt; color: #94a3b8; font-size: 9pt; font-family: ui-monospace, monospace; text-align: center; }

  h2 { font-size: 13pt; margin: 0.28in 0 0.1in 0; padding-bottom: 4pt;
       border-bottom: 1.5px solid #111827; color: #0f172a; }
  h3 { font-size: 10.5pt; margin: 0.16in 0 0.06in 0; color: #1e293b; font-weight: 700; }
  p { margin: 0 0 0.08in 0; }
  .muted { color: #6b7280; }
  .italic { font-style: italic; }
  .mono { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 9.5pt; }
  .right { text-align: right; }
  .kicker { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.1em;
            color: #6b7280; font-family: ui-monospace, monospace; }
  a { color: #0f766e; }

  .tags { display: flex; flex-wrap: wrap; gap: 4pt; margin-top: 6pt; }
  .tag { background: #0f766e15; color: #0f766e; border: 1px solid #0f766e35;
         padding: 1.5pt 7pt; border-radius: 999pt; font-size: 8.5pt;
         font-family: ui-monospace, monospace; }

  .chips { display: flex; flex-wrap: wrap; gap: 4pt 5pt; margin-top: 6pt; }
  .chip { background: #f1f5f9; border: 1px solid #e2e8f0; padding: 2pt 7pt;
          border-radius: 4pt; font-size: 9pt; color: #334155; }

  .panel { border: 1px solid #e5e7eb; border-radius: 6pt; padding: 12pt;
           margin-top: 6pt; background: #fff; }
  .panel.brief { border-left: 3pt solid #0f766e; background: #f0fdfa20; }
  .panel.angle { border-left: 3pt solid #d97706; background: #fffbeb20; }
  .bullets { padding-left: 18pt; margin: 4pt 0 0 0; }
  .bullets li { margin-bottom: 6pt; }

  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 6pt; }
  thead th { text-align: left; padding: 5pt 8pt; background: #f1f5f9;
             border-bottom: 1.5px solid #cbd5e1; font-size: 8pt;
             text-transform: uppercase; letter-spacing: 0.08em; color: #475569;
             font-family: ui-monospace, monospace; }
  tbody td { padding: 5pt 8pt; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  tbody tr:nth-child(even) { background: #fafbfc; }

  .footer { margin-top: 0.35in; padding-top: 8pt; border-top: 1px solid #e5e7eb;
            font-size: 8pt; color: #6b7280; font-family: ui-monospace, monospace;
            display: flex; justify-content: space-between; }
  .page-break { page-break-before: always; }
  .avoid-break { page-break-inside: avoid; }

  .toolbar { position: sticky; top: 0; z-index: 10; background: #0f172a; color: #fff;
             padding: 10pt 14pt; display: flex; align-items: center; gap: 10pt;
             border-bottom: 1px solid #1e293b; }
  .toolbar button { background: #0f766e; color: #fff; border: 0; font-weight: 700;
                    padding: 6pt 14pt; border-radius: 4pt; cursor: pointer; font-size: 10pt; }
  .toolbar button.secondary { background: #334155; color: #fff; }
  .toolbar .tip { margin-left: auto; font-size: 9pt; color: #94a3b8;
                  font-family: ui-monospace, monospace; }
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
    <span class="tip">Tip: in the print dialog enable “Background graphics” for color and the screenshot.</span>
  </div>

  <div class="sheet">
    <header class="cover">
      <div class="brand">Kojie Talent Scout · BDM Intelligence Brief</div>
      <h1>${esc(board.companyName)}</h1>
      <p class="sub">A persistent company intelligence brief synthesized from the public web, ranked decision makers, homepage signal, and full-service implementation angle.</p>
      <div class="cover-row">
        <dl class="cover-meta">
          <div><dt>Domain</dt><dd>${board.domain ? esc(board.domain) : "—"}</dd></div>
          <div><dt>Homepage</dt><dd>${board.homepageUrl ? `<a href="${esc(board.homepageUrl)}">${esc(board.homepageUrl)}</a>` : "—"}</dd></div>
          <div><dt>Generated</dt><dd>${esc(generated)}</dd></div>
          <div><dt>Decision Makers</dt><dd>${dm.length} surfaced</dd></div>
          ${tagsBlock ? `<div><dt>Tags</dt><dd>${tagsBlock}</dd></div>` : ""}
        </dl>
        <div class="screenshot-wrap">
          ${screenshot
            ? `<img src="${esc(screenshot)}" alt="Homepage screenshot of ${esc(board.companyName)}" onerror="this.parentElement.innerHTML='<div class=\\'screenshot-fallback\\'>Homepage screenshot unavailable</div>'"/>`
            : `<div class="screenshot-fallback">No homepage URL — add a domain to capture the screenshot.</div>`}
        </div>
      </div>
    </header>

    <section class="avoid-break">
      <h2>1 · Executive Brief</h2>
      <div class="panel brief">${renderProse(board.summary)}</div>
    </section>

    <section class="avoid-break">
      <h2>2 · BDM Angle — Full-Service Implementation</h2>
      <div class="panel angle">${renderProse(board.bdmAngle)}</div>
    </section>

    <section class="avoid-break" style="margin-top:14pt;">
      <h2>3 · Website-sourced NAICS Codes (not registry-confirmed)</h2>
      ${naicsBlock}
    </section>

    <section class="avoid-break" style="margin-top:14pt;">
      <h2>4 · Decision Makers</h2>
      ${dmRows}
    </section>

    <section class="avoid-break" style="margin-top:14pt;">
      <h2>5 · Points of Interest</h2>
      ${poiRows}
    </section>

    ${wi ? `
    <section class="avoid-break" style="margin-top:14pt;">
      <h2>6 · Website Mood</h2>
      <div class="panel">
        ${wi.title ? `<h3 style="margin-top:0;">${esc(wi.title)}</h3>` : ""}
        ${wi.description ? `<p class="muted">${esc(wi.description)}</p>` : ""}
        ${headingsBlock}
      </div>
    </section>
    ` : ""}

    <footer class="footer">
      <span>Kojie Talent Scout · BDM Intelligence Brief</span>
      <span>Generated ${esc(today.toISOString().slice(0, 19).replace("T", " "))} UTC</span>
    </footer>
  </div>

  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { try { window.focus(); window.print(); } catch (e) {} }, 500);
    });
  </script>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups for this site to export the report.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
