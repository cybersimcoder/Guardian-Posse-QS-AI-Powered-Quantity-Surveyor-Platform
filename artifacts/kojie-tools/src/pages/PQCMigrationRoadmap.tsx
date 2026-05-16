import { useMemo, useState } from "react";
import { ShieldCheck, CalendarClock, Download, Printer, AlertTriangle, Upload, Plus, Trash2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import {
  ALGORITHMS,
  OT_ASSETS,
  hndlScore,
  hndlBand,
  lookupAlgorithm,
  lookupAsset,
  type OTAssetTemplate,
  type OTAssetType,
} from "@/data/pqcInventory";
import {
  DIFFICULTY,
  REG_MILESTONES,
  WAVES,
  assignWave,
  priorityScore,
  importCbom,
  type WaveId,
  type ImportedAsset,
} from "@/data/pqcMigration";

// Locked palette
const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const border = "rgba(255,255,255,0.07)";
const fg = "#eef2f6";
const muted = "rgba(255,255,255,0.78)";
const mutedHi = "rgba(255,255,255,0.88)";
const teal = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";

const WAVE_COLOR: Record<WaveId, string> = {
  1: "#10b981",
  2: "#84cc16",
  3: "#f97316",
  4: "#a78bfa",
};

interface PlanRow {
  asset: ImportedAsset;
  template: OTAssetTemplate | undefined;
  worstHndl: number;
  worstBand: ReturnType<typeof hndlBand>;
  hasShorBroken: boolean;
  difficultyTier: 1 | 2 | 3 | 4 | 5;
  difficultyRationale: string;
  effortDays: number;
  priority: number;
  wave: WaveId;
  unresolved: string[];
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function seedFromTemplate(tpl: OTAssetTemplate, name?: string): ImportedAsset {
  return {
    id: uid(),
    name: name ?? tpl.label,
    type: tpl.type,
    zone: "Level-2 (Control LAN)",
    lifetimeYears: tpl.defaultDataLifetimeYears,
    confidentiality: tpl.defaultConfidentiality,
    algorithmIds: [...tpl.typicalAlgorithms],
  };
}

const STARTER: ImportedAsset[] = [
  seedFromTemplate(OT_ASSETS.find(a => a.type === "historian")!, "PI Historian — Unit 1"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "plc")!, "PLC-101 (CompactLogix)"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "jump-server")!, "OT Bastion (RG 5.71 §C.10.5)"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "vendor-rmt")!, "Vendor RMT — Siemens"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "safety-system")!, "SIS Logic Solver A"),
  seedFromTemplate(OT_ASSETS.find(a => a.type === "field-device")!, "WirelessHART Field Sensor (×24)"),
];

function rollupRow(asset: ImportedAsset): PlanRow {
  const template = lookupAsset(asset.type);
  let worst = 0;
  let hasShor = false;
  const unresolved: string[] = [];
  for (const id of asset.algorithmIds) {
    const algo = lookupAlgorithm(id);
    if (!algo) { unresolved.push(id); continue; }
    if (algo.quantum === "broken") hasShor = true;
    const s = hndlScore(asset.lifetimeYears, asset.confidentiality, algo.quantum);
    if (s > worst) worst = s;
  }
  const band = hndlBand(worst);
  const diff = DIFFICULTY[asset.type];
  const wave = assignWave(band.label, diff.tier);
  return {
    asset,
    template,
    worstHndl: worst,
    worstBand: band,
    hasShorBroken: hasShor,
    difficultyTier: diff.tier,
    difficultyRationale: diff.rationale,
    effortDays: diff.effortDays,
    priority: priorityScore(worst, diff.tier),
    wave,
    unresolved,
  };
}

function downloadText(filename: string, mime: string, text: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildMarkdown(rows: PlanRow[]): string {
  const lines: string[] = [];
  lines.push(`# PQC Migration Roadmap`);
  lines.push(``);
  lines.push(`Generated ${new Date().toISOString()} · Kojie.works PQC Migration Roadmap`);
  lines.push(``);
  lines.push(`## Regulatory anchors`);
  lines.push(``);
  for (const m of REG_MILESTONES) {
    lines.push(`- **${m.date} · ${m.short}** (${m.binding}) — ${m.full}`);
    lines.push(`  - Impact: ${m.impact}`);
  }
  lines.push(``);
  for (const w of WAVES) {
    const wRows = rows.filter(r => r.wave === w.id);
    if (wRows.length === 0) continue;
    const totalEffort = wRows.reduce((s, r) => s + r.effortDays, 0);
    lines.push(`## ${w.label}`);
    lines.push(``);
    lines.push(`Target: **${w.target}** (${w.window}) · Total effort: **${totalEffort} person-days** · Assets: **${wRows.length}**`);
    lines.push(``);
    lines.push(`Rationale: ${w.rationale}`);
    lines.push(``);
    lines.push(`Citations: ${w.cite.map(c => `\`${c}\``).join("; ")}`);
    lines.push(``);
    lines.push(`| Asset | Type | HNDL | Difficulty | Effort (PD) | Priority | Quantum status |`);
    lines.push(`|---|---|---|---|---|---|---|`);
    for (const r of wRows.sort((a, b) => b.priority - a.priority)) {
      const status = r.hasShorBroken ? "Shor-broken algorithms present" : (r.worstBand.label === "none" ? "no quantum exposure" : `${r.worstBand.label} HNDL`);
      lines.push(`| ${r.asset.name} | ${r.template?.label ?? r.asset.type} | ${r.worstBand.label} (${r.worstHndl}) | T${r.difficultyTier} | ${r.effortDays} | ${r.priority} | ${status} |`);
    }
    lines.push(``);
  }
  lines.push(`## Honest disclosures`);
  lines.push(``);
  lines.push(`- Effort estimates are order-of-magnitude per the difficulty tier. Replace with vendor-confirmed estimates before budgeting.`);
  lines.push(`- Wave dates anchor to NSA CNSA 2.0 milestones (binding for NSS, defensible benchmark elsewhere). NRC has not yet issued PQC-specific guidance for 10 CFR 73.54.`);
  lines.push(`- HNDL scoring is a triage signal (lifetime × confidentiality × quantum vulnerability), not a CVSS replacement.`);
  return lines.join("\n");
}

export default function PQCMigrationRoadmap() {
  const [inventory, setInventory] = useState<ImportedAsset[]>(STARTER);
  const [importJson, setImportJson] = useState("");
  const [importMsg, setImportMsg] = useState<{ kind: "ok" | "err" | "warn"; text: string } | null>(null);

  const rows = useMemo(() => inventory.map(rollupRow), [inventory]);

  const waveSummary = useMemo(() => {
    return WAVES.map(w => {
      const wRows = rows.filter(r => r.wave === w.id);
      return {
        wave: w,
        count: wRows.length,
        effort: wRows.reduce((s, r) => s + r.effortDays, 0),
        criticalCount: wRows.filter(r => r.worstBand.label === "critical").length,
      };
    });
  }, [rows]);

  const totals = useMemo(() => {
    const totalAssets = rows.length;
    const totalEffort = rows.reduce((s, r) => s + r.effortDays, 0);
    const totalShor = rows.filter(r => r.hasShorBroken).length;
    const unresolvedCount = rows.reduce((s, r) => s + r.unresolved.length, 0);
    return { totalAssets, totalEffort, totalShor, unresolvedCount };
  }, [rows]);

  function addAsset(type: OTAssetType) {
    const tpl = OT_ASSETS.find(a => a.type === type);
    if (!tpl) return;
    setInventory(prev => [...prev, seedFromTemplate(tpl)]);
  }
  function removeAsset(id: string) {
    setInventory(prev => prev.filter(a => a.id !== id));
  }
  function updateAsset(id: string, patch: Partial<ImportedAsset>) {
    setInventory(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)));
  }

  function handleImport() {
    setImportMsg(null);
    try {
      const parsed = JSON.parse(importJson);
      const result = importCbom(parsed);
      if (result.assets.length === 0) {
        setImportMsg({ kind: "err", text: result.warnings.join(" · ") || "No assets found in CBOM." });
        return;
      }
      setInventory(result.assets);
      setImportJson("");
      const msg = `Imported ${result.assets.length} asset(s).` + (result.warnings.length ? ` Warnings: ${result.warnings.join(" · ")}` : "");
      setImportMsg({ kind: result.warnings.length ? "warn" : "ok", text: msg });
    } catch (e) {
      setImportMsg({ kind: "err", text: `Invalid JSON: ${(e as Error).message}` });
    }
  }

  function exportMarkdown() {
    downloadText("pqc-migration-roadmap.md", "text/markdown;charset=utf-8", buildMarkdown(rows));
  }
  function exportJson() {
    const out = {
      generated: new Date().toISOString(),
      tool: "Kojie.works PQC Migration Roadmap",
      regulatoryAnchors: REG_MILESTONES,
      waves: WAVES.map(w => ({
        ...w,
        assets: rows.filter(r => r.wave === w.id).map(r => ({
          id: r.asset.id, name: r.asset.name, type: r.asset.type, zone: r.asset.zone,
          worstHndl: r.worstHndl, hndlBand: r.worstBand.label,
          difficultyTier: r.difficultyTier, effortDays: r.effortDays, priority: r.priority,
          hasShorBroken: r.hasShorBroken, unresolved: r.unresolved,
        })),
        totalEffortDays: rows.filter(r => r.wave === w.id).reduce((s, r) => s + r.effortDays, 0),
      })),
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "pqc-migration-plan.json"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <SiteMeta
        title="PQC Migration Roadmap & Wave Planner — Kojie Tools"
        description="Sequence your OT cryptographic inventory into four migration waves anchored to NSA CNSA 2.0, OMB M-23-02, NSM-10, and NIST IR 8547 milestones. Imports a CycloneDX 1.6 CBOM from the Kojie PQC Inventory tool. Outputs an audit-ready Markdown plan with HNDL priority, difficulty tiers, effort estimates, and per-wave citations."
        path="/pqc-migration-roadmap"
        keywords="PQC migration roadmap, post-quantum migration plan SCADA, CNSA 2.0 timeline OT, OMB M-23-02, NSM-10, NIST IR 8547, cryptographic inventory wave plan, HNDL prioritization, IEC 62443 patch sequencing, CycloneDX CBOM import, OT crypto agility schedule"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "PQC Migration Roadmap & Wave Planner",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/pqc-migration-roadmap",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          featureList: [
            "Sequences OT crypto assets into 4 waves anchored to CNSA 2.0",
            "Difficulty model per asset class (server vs SIS vs field device)",
            "HNDL × 1/difficulty priority score",
            "Imports CycloneDX 1.6 CBOM from Kojie PQC Inventory",
            "Markdown + JSON export with regulation citations",
          ],
        }}
      />
      <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 22px 64px" }}>

          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <CalendarClock style={{ width: 28, height: 28, color: teal }} aria-hidden="true" />
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 38, lineHeight: 1.1, margin: 0, color: fg }}>
              PQC Migration Roadmap
            </h1>
          </div>
          <p style={{ color: muted, fontSize: 15, lineHeight: 1.55, margin: "0 0 8px", maxWidth: 880 }}>
            Sequences your OT cryptographic inventory into four migration waves bounded by the NSA CNSA 2.0
            milestones (2027 prefer, 2030 software/network exclusive, 2033 hardware exclusive),
            OMB M-23-02 inventory cadence, and NIST IR 8547 deprecation/disallow dates.
            Priority = <code style={{ color: gold }}>HNDL ÷ difficulty tier</code>, so high-impact, low-friction work goes first.
          </p>
          <p style={{ color: mutedHi, fontSize: 14, margin: "0 0 22px", maxWidth: 880 }}>
            Inventory loads from a starter set or imports a CycloneDX 1.6 CBOM exported from{" "}
            <a href="/pqc-inventory" style={{ color: teal }}>/pqc-inventory</a>. Nothing is uploaded — all calculation is in-browser.
          </p>

          {/* Totals strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 18 }}>
            {[
              { label: "Assets in plan", value: String(totals.totalAssets), color: teal },
              { label: "Total effort (PD)", value: String(totals.totalEffort), color: gold },
              { label: "Shor-broken assets", value: String(totals.totalShor), color: "#ef4444" },
              { label: "Unresolved algos", value: String(totals.unresolvedCount), color: violet },
            ].map(s => (
              <div key={s.label} style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: "12px 14px" }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.label}</div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 26, color: s.color, fontWeight: 700, marginTop: 4 }}>{s.value}</div>
              </div>
            ))}
          </div>

          {totals.unresolvedCount > 0 && (
            <div role="alert" style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.45)", color: "#fecaca", borderRadius: 10, padding: "10px 14px", marginBottom: 18, display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14 }}>
              <AlertTriangle style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
              <span>
                {totals.unresolvedCount} algorithm reference(s) not in catalog. They are kept visible (not silently dropped). They are <strong>excluded from the asset's HNDL score</strong>, but the asset itself is still placed in a wave based on its remaining (catalogued) algorithms and difficulty tier — assets with <em>only</em> unresolved algorithms therefore land in the wave their difficulty tier dictates (HNDL = 0). Add the algorithms to <code>pqcInventory.ts</code> for an accurate score.
              </span>
            </div>
          )}

          {/* Wave summary cards */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "8px 0 12px" }}>Migration waves</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, marginBottom: 24 }}>
            {waveSummary.map(({ wave, count, effort, criticalCount }) => (
              <div key={wave.id} style={{ background: card, border: `1px solid ${WAVE_COLOR[wave.id]}40`, borderRadius: 12, padding: "14px 16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: WAVE_COLOR[wave.id], fontWeight: 700, letterSpacing: "0.08em" }}>WAVE {wave.id}</div>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: muted }}>{wave.window}</div>
                </div>
                <div style={{ fontSize: 15, color: fg, fontWeight: 600, lineHeight: 1.35, marginBottom: 6 }}>{wave.label.replace(/^Wave \d · /, "")}</div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: mutedHi, marginBottom: 8 }}>
                  {count} asset{count === 1 ? "" : "s"} · {effort} person-days
                  {criticalCount > 0 && <> · <span style={{ color: "#ef4444" }}>{criticalCount} critical</span></>}
                </div>
                <div style={{ fontSize: 13, color: muted, lineHeight: 1.45, marginBottom: 8 }}>{wave.rationale}</div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: muted, lineHeight: 1.4 }}>
                  {wave.cite.map(c => <div key={c}>· {c}</div>)}
                </div>
              </div>
            ))}
          </div>

          {/* Per-asset plan table */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "8px 0 12px" }}>Per-asset plan</h2>
          <div style={{ overflowX: "auto", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ background: cardDeep, color: muted, fontFamily: "'Space Mono', monospace", fontSize: 13, letterSpacing: "0.04em" }}>
                  <th style={{ textAlign: "left", padding: "10px 12px" }}>Asset</th>
                  <th style={{ textAlign: "left", padding: "10px 12px" }}>Type</th>
                  <th style={{ textAlign: "right", padding: "10px 12px" }}>HNDL</th>
                  <th style={{ textAlign: "right", padding: "10px 12px" }}>Tier</th>
                  <th style={{ textAlign: "right", padding: "10px 12px" }}>Effort</th>
                  <th style={{ textAlign: "right", padding: "10px 12px" }}>Priority</th>
                  <th style={{ textAlign: "center", padding: "10px 12px" }}>Wave</th>
                  <th style={{ textAlign: "left", padding: "10px 12px" }}>Difficulty rationale</th>
                </tr>
              </thead>
              <tbody>
                {rows.sort((a, b) => b.priority - a.priority).map(r => (
                  <tr key={r.asset.id} style={{ borderTop: `1px solid ${border}` }}>
                    <td style={{ padding: "10px 12px", color: fg, fontWeight: 600 }}>{r.asset.name}</td>
                    <td style={{ padding: "10px 12px", color: mutedHi }}>{r.template?.label ?? r.asset.type}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", color: r.worstBand.color, fontFamily: "'Space Mono', monospace", fontWeight: 700 }}>
                      {r.worstBand.label} ({r.worstHndl})
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "'Space Mono', monospace", color: mutedHi }}>T{r.difficultyTier}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "'Space Mono', monospace", color: mutedHi }}>{r.effortDays} d</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "'Space Mono', monospace", color: gold, fontWeight: 700 }}>{r.priority}</td>
                    <td style={{ padding: "10px 12px", textAlign: "center" }}>
                      <span style={{ display: "inline-block", padding: "2px 10px", borderRadius: 999, background: `${WAVE_COLOR[r.wave]}25`, border: `1px solid ${WAVE_COLOR[r.wave]}60`, color: WAVE_COLOR[r.wave], fontFamily: "'Space Mono', monospace", fontSize: 13, fontWeight: 700 }}>
                        W{r.wave}
                      </span>
                    </td>
                    <td style={{ padding: "10px 12px", color: muted, fontSize: 13, maxWidth: 380 }}>{r.difficultyRationale}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={8} style={{ padding: 20, textAlign: "center", color: muted }}>No assets — load starter or import a CBOM.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Inventory editor */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "28px 0 12px" }}>Inventory editor</h2>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <select
                aria-label="Add asset of type"
                onChange={e => { if (e.target.value) { addAsset(e.target.value as OTAssetType); e.target.value = ""; } }}
                style={{ background: cardDeep, color: fg, border: `1px solid ${border}`, borderRadius: 8, padding: "6px 10px", fontSize: 14 }}
              >
                <option value="">+ Add asset…</option>
                {OT_ASSETS.map(a => <option key={a.type} value={a.type}>{a.label}</option>)}
              </select>
              <button onClick={() => setInventory(STARTER)} style={btnGhost}>Reset to starter</button>
              <button onClick={() => setInventory([])} style={btnGhost}>Clear all</button>
              <button onClick={exportMarkdown} style={btnPrimary}><Download style={{ width: 14, height: 14 }} /> Export Markdown plan</button>
              <button onClick={exportJson} style={btnGhost}><Download style={{ width: 14, height: 14 }} /> Export JSON</button>
              <button onClick={() => window.print()} style={btnGhost}><Printer style={{ width: 14, height: 14 }} /> Print</button>
            </div>

            {inventory.map(a => {
              const tpl = lookupAsset(a.type);
              return (
                <div key={a.id} style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 100px 130px 1.2fr auto", gap: 8, alignItems: "center", padding: "8px 0", borderTop: `1px solid ${border}` }}>
                  <input
                    aria-label="Asset name"
                    value={a.name}
                    onChange={e => updateAsset(a.id, { name: e.target.value })}
                    style={inputStyle}
                  />
                  <input
                    aria-label="Zone"
                    value={a.zone}
                    onChange={e => updateAsset(a.id, { zone: e.target.value })}
                    style={inputStyle}
                  />
                  <input
                    type="number" min={0} max={50}
                    aria-label="Lifetime years"
                    value={a.lifetimeYears}
                    onChange={e => updateAsset(a.id, { lifetimeYears: Math.max(0, Number(e.target.value) || 0) })}
                    style={inputStyle}
                  />
                  <select
                    aria-label="Confidentiality"
                    value={a.confidentiality}
                    onChange={e => updateAsset(a.id, { confidentiality: e.target.value as ImportedAsset["confidentiality"] })}
                    style={inputStyle}
                  >
                    <option value="low">low</option>
                    <option value="moderate">moderate</option>
                    <option value="high">high</option>
                    <option value="critical">critical</option>
                  </select>
                  <select
                    aria-label="Algorithm presence"
                    multiple
                    value={a.algorithmIds}
                    onChange={e => {
                      const opts = Array.from(e.target.selectedOptions).map(o => o.value);
                      updateAsset(a.id, { algorithmIds: opts });
                    }}
                    style={{ ...inputStyle, minHeight: 60, fontSize: 12 }}
                  >
                    {ALGORITHMS.map(al => <option key={al.id} value={al.id}>{al.name}</option>)}
                  </select>
                  <button
                    onClick={() => removeAsset(a.id)}
                    aria-label={`Remove ${a.name}`}
                    style={{ ...btnGhost, padding: "4px 8px" }}
                  >
                    <Trash2 style={{ width: 14, height: 14 }} />
                  </button>
                  <div style={{ gridColumn: "1 / -1", color: muted, fontSize: 12 }}>
                    {tpl?.desc ?? "Unknown asset type"}
                  </div>
                </div>
              );
            })}
          </div>

          {/* CBOM import */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "12px 0 12px" }}>Import CBOM from PQC Inventory</h2>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
            <p style={{ color: muted, fontSize: 14, margin: "0 0 10px" }}>
              Paste a CycloneDX 1.6 CBOM exported from <a href="/pqc-inventory" style={{ color: teal }}>/pqc-inventory</a>.
              All parsing happens in-browser.
            </p>
            <textarea
              value={importJson}
              onChange={e => setImportJson(e.target.value)}
              placeholder='{"bomFormat":"CycloneDX","specVersion":"1.6", ...}'
              rows={6}
              style={{ ...inputStyle, width: "100%", fontFamily: "'Space Mono', monospace", fontSize: 12 }}
              aria-label="CBOM JSON paste area"
            />
            <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
              <button onClick={handleImport} disabled={!importJson.trim()} style={btnPrimary}>
                <Upload style={{ width: 14, height: 14 }} /> Import & replace inventory
              </button>
              {importMsg && (
                <span style={{
                  fontSize: 13,
                  color: importMsg.kind === "ok" ? teal : importMsg.kind === "warn" ? gold : "#fecaca",
                }}>
                  {importMsg.text}
                </span>
              )}
            </div>
          </div>

          {/* Regulatory timeline */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "12px 0 12px" }}>Regulatory anchors</h2>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {REG_MILESTONES.map(m => (
                <li key={m.short + m.date} style={{ display: "grid", gridTemplateColumns: "120px 180px 1fr 110px", gap: 12, padding: "8px 0", borderTop: `1px solid ${border}`, alignItems: "baseline", fontSize: 14 }}>
                  <div style={{ fontFamily: "'Space Mono', monospace", color: gold }}>{m.date}</div>
                  <div style={{ fontFamily: "'Space Mono', monospace", color: teal, fontWeight: 700 }}>{m.short}</div>
                  <div>
                    <div style={{ color: fg }}>{m.full}</div>
                    <div style={{ color: muted, fontSize: 13, marginTop: 2 }}>{m.impact}</div>
                  </div>
                  <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: m.binding === "binding" ? "#ef4444" : m.binding === "draft" ? violet : muted, textAlign: "right", textTransform: "uppercase" }}>
                    {m.binding}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Honest disclosure */}
          <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, marginBottom: 18, color: mutedHi, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
              <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Honest disclosures</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>Difficulty tier and effort-day estimates are order-of-magnitude defaults from IEC 62443-2-3 patch-management practice and CISA OT field guidance — replace with vendor-confirmed numbers before budgeting.</li>
              <li>NSA CNSA 2.0 dates are <strong>binding for National Security Systems</strong>; everywhere else they are a defensible benchmark. NRC has not yet published PQC-specific guidance for 10 CFR 73.54 / RG 5.71. NERC CIP has no PQC-specific Standard as of the milestone dates above.</li>
              <li>NIST IR 8547 dates (deprecate 2030, disallow 2035) are from the November 2024 <strong>initial public draft</strong> — final values may shift.</li>
              <li>HNDL is a triage signal (lifetime × confidentiality × quantum vulnerability), not a CVSS replacement. Critical-band rows are pulled one wave earlier as an explicit override.</li>
              <li>Wave 4 assets (SIS, field devices) often migrate only at hardware refresh — the planner reflects this, not a wishful patch path.</li>
            </ul>
          </div>

        </div>
      </div>
    </>
  );
}

const inputStyle: React.CSSProperties = {
  background: cardDeep,
  color: fg,
  border: `1px solid ${border}`,
  borderRadius: 6,
  padding: "6px 8px",
  fontSize: 13,
  fontFamily: "inherit",
};

const btnGhost: React.CSSProperties = {
  background: "transparent",
  color: mutedHi,
  border: `1px solid ${border}`,
  borderRadius: 8,
  padding: "6px 12px",
  cursor: "pointer",
  fontSize: 13,
  fontFamily: "inherit",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};

const btnPrimary: React.CSSProperties = {
  background: teal,
  color: "#001712",
  border: "none",
  borderRadius: 8,
  padding: "6px 12px",
  cursor: "pointer",
  fontSize: 13,
  fontWeight: 700,
  fontFamily: "inherit",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};
