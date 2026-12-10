/**
 * Contamination Area Mapper & Posting-Requirement Engine
 *
 * Walk a survey unit with an Inspector-1000 / RO-20 / ZnS scintillator and a
 * smear pad. Drop the readings into a 2-D grid. The tool classifies every cell
 * against 10 CFR 20.1003 (NRC) and 10 CFR 835.603 (DOE) and tells you exactly
 * which postings the area requires under 10 CFR 20.1902 / 835.601.
 *
 * Per cell, four measurements drive classification:
 *   1. Dose rate  (mrem/h at 30 cm)         → Radiation / High Rad / VHRA
 *   2. Removable  (dpm/100 cm²)              → Contamination / High Contamination
 *   3. Airborne   (DAC, fraction of 10 CFR 20 App B)  → Airborne Radioactivity Area
 *   4. Nuclide group → sets the App D removable basis
 *
 * Color-coded heatmap, rollup by area-type, posting-requirements list,
 * sha256-receipted Markdown deliverable.
 *
 * Codes:
 *   10 CFR 20.1003     NRC area definitions (radiation, high-rad, VHRA, airborne)
 *   10 CFR 20.1902     NRC posting requirements
 *   10 CFR 20 App B    Airborne DAC values (concentration → 1 DAC per nuclide)
 *   10 CFR 835.603     DOE radiological-area definitions
 *   10 CFR 835.601     DOE posting requirements
 *   10 CFR 835 App D   Surface contamination limits (basis for ×10 / ×100 multipliers)
 *   ANSI N13.49        Performance criteria for surveys
 *   DOE-STD-1098-2008  §3 area control, §8 contamination control
 *   NUREG-1556 Vol 7   Survey methodology guidance
 */
import { useState, useMemo } from "react";
import { Map as MapIcon, Download, AlertTriangle, Info, Trash2 } from "lucide-react";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";

const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const fg = "#ffffff";
const muted = "rgba(255,255,255,0.72)";
const mutedHi = "rgba(255,255,255,0.88)";
const border = "rgba(255,255,255,0.08)";
const primary = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const danger = "#ef6b6b";

// ── Nuclide groups → 10 CFR 835 App D removable basis ───────────────────────
interface NuclideGroup { id: string; short: string; removable: number; }
const GROUPS: NuclideGroup[] = [
  { id: "tru",  short: "TRU / Ra / Ac",  removable: 10   },
  { id: "mid",  short: "Sr-90 / I / Tc", removable: 40   },
  { id: "u",    short: "U-nat / Th-232", removable: 200  },
  { id: "bg",   short: "Other β/γ",      removable: 1000 },
];

// ── 10 CFR 20.1003 / 835.603 area-classification thresholds ─────────────────
//   Dose rate (mrem/h @ 30 cm) → tier
//   Removable (× App D removable) → contamination tier
//   Airborne (DAC, fraction) → airborne-area threshold
const AREA_TYPES = {
  CLEAN:        { label: "Clean / Unrestricted",         color: "#1a3a2e", text: "#5fcf9a", postingCFR: "—" },
  RADIATION:    { label: "Radiation Area",               color: "#3a3a1a", text: "#d4d04d", postingCFR: "10 CFR 20.1902(a) / 835.601(a)" },
  HIGH_RAD:     { label: "High Radiation Area",          color: "#3a2a1a", text: "#e09858", postingCFR: "10 CFR 20.1902(b) / 835.601(b)" },
  VHRA:         { label: "Very High Radiation Area",     color: "#4a1a1a", text: "#ef6b6b", postingCFR: "10 CFR 20.1902(c) / 835.601(c)" },
  CONTAM:       { label: "Contamination Area",           color: "#2a1a3a", text: "#a78bfa", postingCFR: "10 CFR 835.603(d)" },
  HIGH_CONTAM:  { label: "High Contamination Area",      color: "#3a1a3a", text: "#d168e0", postingCFR: "10 CFR 835.603(e)" },
  AIRBORNE:     { label: "Airborne Radioactivity Area",  color: "#1a2a3a", text: "#5fcfd4", postingCFR: "10 CFR 20.1902(d) / 835.603(g)" },
} as const;
type AreaTypeKey = keyof typeof AREA_TYPES;

interface CellData {
  doseRate: number;     // mrem/h @ 30 cm
  removable: number;    // dpm/100 cm²
  airborneDac: number;  // fraction of 1 DAC
  groupId: string;
  note?: string;
}
const emptyCell = (groupId: string): CellData => ({ doseRate: 0, removable: 0, airborneDac: 0, groupId });

function classifyCell(c: CellData | undefined): AreaTypeKey[] {
  if (!c) return ["CLEAN"];
  const tags: AreaTypeKey[] = [];
  // Dose-rate tiers (10 CFR 20.1003 — at 30 cm from source / surface)
  if (c.doseRate >= 500_000) tags.push("VHRA");          // 500 rad/h at 1 m → VHRA
  else if (c.doseRate >= 100) tags.push("HIGH_RAD");     // ≥100 mrem/h at 30 cm
  else if (c.doseRate >= 5)   tags.push("RADIATION");    // ≥5 mrem/h at 30 cm
  // Surface-contamination tiers (10 CFR 835.603(d)/(e) — multiples of App D)
  const grp = GROUPS.find(g => g.id === c.groupId) ?? GROUPS[3];
  if (c.removable >= 100 * grp.removable) tags.push("HIGH_CONTAM");
  else if (c.removable >= 10 * grp.removable) tags.push("CONTAM");
  // Airborne (10 CFR 20.1003 — average concentration in air ≥ 0.3 DAC OR uptake > 12 DAC-hr/wk)
  if (c.airborneDac >= 0.3) tags.push("AIRBORNE");
  return tags.length === 0 ? ["CLEAN"] : tags;
}

// Highest-tier color for the cell heatmap (priority order)
const TIER_PRIORITY: AreaTypeKey[] = ["VHRA", "HIGH_RAD", "HIGH_CONTAM", "CONTAM", "AIRBORNE", "RADIATION", "CLEAN"];
function dominantTier(tags: AreaTypeKey[]): AreaTypeKey {
  for (const t of TIER_PRIORITY) if (tags.includes(t)) return t;
  return "CLEAN";
}

export default function ContaminationAreaMapper() {
  trackCalcUse("contamination-mapper");

  const [areaName, setAreaName] = useState("Hot Cell B-12");
  const [areaId, setAreaId] = useState("AREA-2026-001");
  const [cols, setCols] = useState(10);
  const [rows, setRows] = useState(6);
  const [cellMeters, setCellMeters] = useState(1.0);
  const [defaultGroupId, setDefaultGroupId] = useState("bg");
  const [selected, setSelected] = useState<{ x: number; y: number } | null>({ x: 0, y: 0 });
  const [grid, setGrid] = useState<Record<string, CellData>>({
    "0,0": { doseRate: 8,    removable: 800,  airborneDac: 0,    groupId: "bg" },
    "1,0": { doseRate: 12,   removable: 600,  airborneDac: 0,    groupId: "bg" },
    "2,0": { doseRate: 6,    removable: 200,  airborneDac: 0,    groupId: "bg" },
    "3,0": { doseRate: 110,  removable: 300,  airborneDac: 0.4,  groupId: "bg" },
    "4,0": { doseRate: 220,  removable: 1500, airborneDac: 0.6,  groupId: "bg" },
    "5,0": { doseRate: 80,   removable: 12000, airborneDac: 0.4, groupId: "bg" },
    "0,1": { doseRate: 2,    removable: 50,   airborneDac: 0,    groupId: "bg" },
    "1,1": { doseRate: 4,    removable: 80,   airborneDac: 0,    groupId: "bg" },
    "5,2": { doseRate: 4,    removable: 110000, airborneDac: 0,  groupId: "bg" },
  });

  const sel = selected ? grid[`${selected.x},${selected.y}`] : undefined;
  const setSelCell = (patch: Partial<CellData>) => {
    if (!selected) return;
    const k = `${selected.x},${selected.y}`;
    setGrid(g => ({ ...g, [k]: { ...emptyCell(defaultGroupId), ...g[k], ...patch } }));
  };
  const clearSel = () => {
    if (!selected) return;
    const k = `${selected.x},${selected.y}`;
    setGrid(g => { const ng = { ...g }; delete ng[k]; return ng; });
  };

  // Iterate all cells and classify
  interface CellResult { x: number; y: number; data?: CellData; tags: AreaTypeKey[]; dominant: AreaTypeKey; }
  const allCells: CellResult[] = useMemo(() => {
    const out: CellResult[] = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const data = grid[`${x},${y}`];
      const tags = classifyCell(data);
      out.push({ x, y, data, tags, dominant: dominantTier(tags) });
    }
    return out;
  }, [cols, rows, grid]);

  // Rollup by area type
  interface Rollup { tier: AreaTypeKey; count: number; areaM2: number; }
  const rollup: Rollup[] = useMemo(() => {
    const counts: Record<AreaTypeKey, number> = { CLEAN: 0, RADIATION: 0, HIGH_RAD: 0, VHRA: 0, CONTAM: 0, HIGH_CONTAM: 0, AIRBORNE: 0 };
    allCells.forEach(c => { c.tags.forEach(t => { counts[t]++; }); });
    return TIER_PRIORITY.map(t => ({ tier: t, count: counts[t], areaM2: counts[t] * cellMeters * cellMeters })).filter(r => r.count > 0);
  }, [allCells, cellMeters]);

  // Required postings list (any non-clean tier triggers a posting)
  const postings = rollup.filter(r => r.tier !== "CLEAN");
  const totalAreaM2 = rows * cols * cellMeters * cellMeters;

  // ── Markdown report ─────────────────────────────────────────────────────
  const buildReport = async (): Promise<string> => {
    const blob = JSON.stringify({ areaId, areaName, cols, rows, cellMeters, defaultGroupId, grid });
    const enc = new TextEncoder().encode(blob);
    const hash = await crypto.subtle.digest("SHA-256", enc);
    const sha = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
    const ts = new Date().toISOString();
    const L: string[] = [];
    L.push(`# Contamination Area Mapping & Posting Determination`);
    L.push(``);
    L.push(`**Area:** ${areaId} — ${areaName}  `);
    L.push(`**Dimensions:** ${cols} × ${rows} cells @ ${cellMeters} m/cell = ${totalAreaM2.toFixed(1)} m²  `);
    L.push(`**Date:** ${ts}  `);
    L.push(`**Input fingerprint (sha256):** \`${sha}\`  `);
    L.push(`**Generated by:** kojie.works · Contamination Area Mapper · v1.0`);
    L.push(``);
    L.push(`---`);
    L.push(``);
    L.push(`## 1. Cells With Measurements`);
    L.push(``);
    L.push(`| Cell (x,y) | Dose mrem/h@30cm | Removable dpm/100cm² | Airborne (DAC) | Nuclide group | Classification |`);
    L.push(`|:---|---:|---:|---:|:---|:---|`);
    allCells.filter(c => c.data).forEach(c => {
      const grp = GROUPS.find(g => g.id === c.data!.groupId)?.short ?? "—";
      const cls = c.tags.map(t => AREA_TYPES[t].label).join(" + ");
      L.push(`| (${c.x},${c.y}) | ${c.data!.doseRate} | ${c.data!.removable} | ${c.data!.airborneDac.toFixed(2)} | ${grp} | ${cls} |`);
    });
    L.push(``);
    L.push(`## 2. Area-Type Rollup`);
    L.push(``);
    L.push(`| Classification | Cells | Area (m²) | % of unit |`);
    L.push(`|:---|---:|---:|---:|`);
    rollup.forEach(r => {
      L.push(`| ${AREA_TYPES[r.tier].label} | ${r.count} | ${r.areaM2.toFixed(1)} | ${((r.areaM2 / totalAreaM2) * 100).toFixed(1)}% |`);
    });
    L.push(``);
    L.push(`## 3. Required Postings`);
    L.push(``);
    if (postings.length === 0) {
      L.push(`No postings required — all cells classify as Clean / Unrestricted.`);
    } else {
      L.push(`| Sign | Triggering area | Code reference |`);
      L.push(`|:---|:---|:---|`);
      postings.forEach(p => {
        L.push(`| ${signTextFor(p.tier)} | ${p.count} cell(s) · ${p.areaM2.toFixed(1)} m² | ${AREA_TYPES[p.tier].postingCFR} |`);
      });
    }
    L.push(``);
    L.push(`## 4. Classification Thresholds Applied`);
    L.push(``);
    L.push(`| Tier | Trigger |`);
    L.push(`|:---|:---|`);
    L.push(`| Radiation Area | dose rate ≥ 5 mrem/h @ 30 cm (10 CFR 20.1003) |`);
    L.push(`| High Radiation Area | dose rate ≥ 100 mrem/h @ 30 cm (10 CFR 20.1003) |`);
    L.push(`| Very High Radiation Area | dose rate ≥ 500 rad/h @ 1 m (10 CFR 20.1003) |`);
    L.push(`| Contamination Area | removable ≥ 10 × App D row (10 CFR 835.603(d)) |`);
    L.push(`| High Contamination Area | removable ≥ 100 × App D row (10 CFR 835.603(e)) |`);
    L.push(`| Airborne Radioactivity Area | air conc ≥ 0.3 DAC averaged (10 CFR 20.1003) |`);
    L.push(``);
    L.push(`## 5. Code Basis`);
    L.push(``);
    L.push(`- 10 CFR 20.1003 — area definitions (NRC)`);
    L.push(`- 10 CFR 20.1902 — posting requirements (NRC)`);
    L.push(`- 10 CFR 20 Appendix B — DAC values for inhalation`);
    L.push(`- 10 CFR 835.603 — DOE radiological-area definitions`);
    L.push(`- 10 CFR 835.601 — DOE posting requirements`);
    L.push(`- 10 CFR 835 App D — surface contamination basis`);
    L.push(`- ANSI N13.49 — survey performance criteria`);
    L.push(`- DOE-STD-1098-2008 §3, §8 — area + contamination control`);
    L.push(`- NUREG-1556 Vol 7 — survey methodology`);
    L.push(``);
    L.push(`---`);
    L.push(`*Generated by kojie.works · Verified AI Systems · Powered by Guardian Posse · Russellville, AR 72802*`);
    return L.join("\n");
  };
  const downloadReport = async () => {
    const md = await buildReport();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `Area-Mapping-${areaId}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif" }}>
      <SiteMeta
        title="Contamination Area Mapper — 10 CFR 20.1003 / 835.603 posting engine | Kojie.works"
        description="Walk a survey unit, drop the readings into a 2-D grid. Auto-classifies each cell per 10 CFR 20.1003 / 835.603 and outputs the required postings under 10 CFR 20.1902 / 835.601."
        path="/contamination-mapper"
      />
      <main style={{ maxWidth: 1400, margin: "0 auto", padding: "44px 32px 80px" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 14px", border: `1px solid ${border}`, background: cardDeep, borderRadius: 999, marginBottom: 18 }}>
            <MapIcon style={{ width: 13, height: 13, color: violet }} />
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.18em", textTransform: "uppercase" }}>POSTING ENGINE · 10 CFR 20.1003 + 835.603</span>
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 44, fontWeight: 600, margin: "0 0 10px", lineHeight: 1.15, letterSpacing: "-0.01em" }}>
            Contamination Area Mapper
          </h1>
          <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 920 }}>
            Walk the survey unit. Drop readings into the grid. The tool tells you exactly which signs the area requires under <span style={{ color: gold }}>10 CFR 20.1902</span> and <span style={{ color: gold }}>835.601</span> — Radiation, High-Rad, VHRA, Contamination, High-Contam, Airborne — with cell-by-cell classification and a sha256-receipted Markdown deliverable.
          </p>
        </div>

        {/* Setup */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>1 · Survey-Unit Geometry</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 14 }}>
            <Field label="Area ID"><input value={areaId} onChange={e => setAreaId(e.target.value)} style={inputStyle} data-testid="area-id" /></Field>
            <Field label="Description"><input value={areaName} onChange={e => setAreaName(e.target.value)} style={inputStyle} /></Field>
            <Field label="Cols"><input type="number" min={1} max={20} value={cols} onChange={e => setCols(Math.max(1, Math.min(20, +e.target.value || 1)))} style={inputStyle} /></Field>
            <Field label="Rows"><input type="number" min={1} max={20} value={rows} onChange={e => setRows(Math.max(1, Math.min(20, +e.target.value || 1)))} style={inputStyle} /></Field>
            <Field label="Cell size (m)"><input type="number" step="0.1" min={0.1} value={cellMeters} onChange={e => setCellMeters(+e.target.value || 1)} style={inputStyle} /></Field>
            <Field label="Default nuclide group">
              <select value={defaultGroupId} onChange={e => setDefaultGroupId(e.target.value)} style={selectStyle}>
                {GROUPS.map(g => <option key={g.id} value={g.id}>{g.short} · rem {g.removable}</option>)}
              </select>
            </Field>
          </div>
          <div style={{ marginTop: 12, fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>
            Total surveyed area: <span style={{ color: primary }}>{totalAreaM2.toFixed(1)} m²</span> · Cell area: <span style={{ color: primary }}>{(cellMeters * cellMeters).toFixed(2)} m²</span> · Click any cell to enter readings.
          </div>
        </div>

        {/* Grid + cell editor */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 20, marginBottom: 22 }}>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px" }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 14px" }}>2 · Survey Grid</h3>
            <div style={{ overflowX: "auto" }}>
              <div style={{
                display: "grid",
                gridTemplateColumns: `repeat(${cols}, minmax(50px, 1fr))`,
                gap: 4,
                minWidth: cols * 54,
              }}>
                {allCells.map(c => {
                  const isSel = selected?.x === c.x && selected?.y === c.y;
                  const ty = AREA_TYPES[c.dominant];
                  return (
                    <button
                      key={`${c.x},${c.y}`}
                      onClick={() => setSelected({ x: c.x, y: c.y })}
                      data-testid={`cell-${c.x}-${c.y}`}
                      title={`(${c.x},${c.y}) · ${c.tags.map(t => AREA_TYPES[t].label).join(", ")}${c.data ? ` · ${c.data.doseRate} mrem/h · ${c.data.removable} dpm/100cm² · ${c.data.airborneDac} DAC` : ""}`}
                      style={{
                        background: ty.color,
                        color: ty.text,
                        border: isSel ? `2px solid ${gold}` : `1px solid ${border}`,
                        borderRadius: 6,
                        padding: "8px 4px",
                        cursor: "pointer",
                        aspectRatio: "1 / 1",
                        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: muted }}>{c.x},{c.y}</span>
                      {c.data && (
                        <span style={{ fontSize: 13, fontWeight: 700, color: ty.text, marginTop: 2 }}>
                          {c.data.doseRate >= 1 ? `${c.data.doseRate}mR` : c.data.removable > 0 ? `${(c.data.removable / 1000).toFixed(1)}k` : "·"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {/* Legend */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              {TIER_PRIORITY.map(t => {
                const ty = AREA_TYPES[t];
                return (
                  <div key={t} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", background: ty.color, borderRadius: 6 }}>
                    <span style={{ width: 8, height: 8, background: ty.text, borderRadius: 2 }} />
                    <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: ty.text, fontWeight: 700 }}>{ty.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cell editor */}
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px" }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 14px" }}>
              Cell {selected ? `(${selected.x}, ${selected.y})` : "—"}
            </h3>
            {selected ? (
              <>
                <Field label="Dose rate (mrem/h @ 30 cm)">
                  <input type="number" step="0.1" value={sel?.doseRate ?? 0} onChange={e => setSelCell({ doseRate: +e.target.value || 0 })} style={inputStyle} data-testid="cell-dose" />
                </Field>
                <Field label="Removable (dpm/100 cm²)">
                  <input type="number" step="1" value={sel?.removable ?? 0} onChange={e => setSelCell({ removable: +e.target.value || 0 })} style={inputStyle} data-testid="cell-removable" />
                </Field>
                <Field label="Airborne (DAC fraction)">
                  <input type="number" step="0.01" value={sel?.airborneDac ?? 0} onChange={e => setSelCell({ airborneDac: +e.target.value || 0 })} style={inputStyle} data-testid="cell-dac" />
                </Field>
                <Field label="Nuclide group (App D row)">
                  <select value={sel?.groupId ?? defaultGroupId} onChange={e => setSelCell({ groupId: e.target.value })} style={selectStyle}>
                    {GROUPS.map(g => <option key={g.id} value={g.id}>{g.short} · rem {g.removable}</option>)}
                  </select>
                </Field>
                <button onClick={clearSel} style={{ ...btnSecondary, color: danger, borderColor: danger, marginTop: 8 }}>
                  <Trash2 style={{ width: 13, height: 13 }} /> Clear cell
                </button>

                {/* Live classification for selected cell */}
                {sel && (
                  <div style={{ marginTop: 16, padding: "12px 14px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8 }}>
                    <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", marginBottom: 8 }}>CLASSIFICATION</div>
                    {classifyCell(sel).map(t => (
                      <div key={t} style={{ display: "inline-block", padding: "4px 10px", background: AREA_TYPES[t].color, color: AREA_TYPES[t].text, borderRadius: 6, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, marginRight: 6, marginBottom: 4 }}>
                        {AREA_TYPES[t].label}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p style={{ fontSize: 13, color: muted }}>Click a cell in the grid to edit.</p>
            )}
          </div>
        </div>

        {/* Rollup + postings */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 20, marginBottom: 22 }}>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px" }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 14px" }}>3 · Area-Type Rollup</h3>
            {rollup.map(r => {
              const ty = AREA_TYPES[r.tier];
              return (
                <div key={r.tier} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, marginBottom: 8 }}>
                  <div style={{ width: 4, height: 28, background: ty.text, borderRadius: 2 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, color: ty.text, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace" }}>{ty.label}</div>
                    <div style={{ fontSize: 13, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>{r.count} cells · {r.areaM2.toFixed(1)} m² · {((r.areaM2 / totalAreaM2) * 100).toFixed(1)}%</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px" }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 14px" }}>4 · Required Postings</h3>
            {postings.length === 0 ? (
              <p style={{ fontSize: 13, color: muted }}>No postings required — all cells clean.</p>
            ) : (
              postings.map(p => {
                const ty = AREA_TYPES[p.tier];
                return (
                  <div key={p.tier} style={{ padding: "12px 14px", background: cardDeep, border: `1px solid ${ty.text}`, borderRadius: 8, marginBottom: 8 }}>
                    <div style={{ fontSize: 13, color: ty.text, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", marginBottom: 4 }}>{signTextFor(p.tier)}</div>
                    <div style={{ fontSize: 13, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>{p.count} cell(s) · {ty.postingCFR}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Export */}
        <div style={{ background: cardDeep, border: `1px solid ${gold}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 6px", color: gold }}>5 · Export Math-Receipted Report</h3>
            <p style={{ fontSize: 13, color: mutedHi, margin: 0, lineHeight: 1.55 }}>
              Markdown deliverable: cell-by-cell readings + classifications, area-type rollup, posting list with CFR cite per sign, threshold reference, code basis — sha256-fingerprinted on the full grid input.
            </p>
          </div>
          <button onClick={downloadReport} style={btnPrimary} data-testid="download-mapping"><Download style={{ width: 16, height: 16 }} /> Download .md report</button>
        </div>

        {/* Code basis */}
        <div style={{ padding: "20px 24px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 12, fontWeight: 700 }}>CODE BASIS · MATH-RECEIPTED</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10, fontSize: 12.5, color: mutedHi, lineHeight: 1.55 }}>
            <Cite code="10 CFR 20.1003"   what="NRC area definitions — radiation, high-rad, VHRA, airborne" />
            <Cite code="10 CFR 20.1902"   what="NRC posting requirements" />
            <Cite code="10 CFR 20 App B"  what="DAC values (1 DAC airborne reference)" />
            <Cite code="10 CFR 835.603"   what="DOE radiological-area definitions" />
            <Cite code="10 CFR 835.601"   what="DOE posting requirements" />
            <Cite code="10 CFR 835 App D" what="Surface contamination basis (×10 / ×100 multipliers)" />
            <Cite code="ANSI N13.49"      what="Performance criteria for radiation surveys" />
            <Cite code="DOE-STD-1098-2008" what="§3 area control · §8 contamination control" />
            <Cite code="NUREG-1556 Vol 7" what="Survey methodology guidance" />
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: card, border: `1px solid ${border}`, borderRadius: 8, display: "flex", alignItems: "flex-start", gap: 10 }}>
            <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>
              <span style={{ color: violet, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>NOTE · </span>
              VHRA threshold (500 rad/h at 1 m) is encoded as 500,000 mrem/h at the 30 cm reference for grid simplicity — the regulatory definition specifies 1 m, so any reading ≥ 500 R/h flags VHRA conservatively.
              Total + fixed contamination triggers Contamination Area separately at exactly 1× App D total — pair with direct frisk results from <span style={{ color: primary }}>/smear-rollup</span>.
              Posting-removal criteria (10 CFR 20.1903 / 835.602) are not auto-evaluated here — use this for posting placement; downgrade decisions go through the RP organization.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function signTextFor(tier: AreaTypeKey): string {
  switch (tier) {
    case "RADIATION":   return 'CAUTION — RADIATION AREA';
    case "HIGH_RAD":    return 'CAUTION — HIGH RADIATION AREA';
    case "VHRA":        return 'GRAVE DANGER — VERY HIGH RADIATION AREA';
    case "CONTAM":      return 'CAUTION — CONTAMINATION AREA';
    case "HIGH_CONTAM": return 'CAUTION — HIGH CONTAMINATION AREA';
    case "AIRBORNE":    return 'CAUTION — AIRBORNE RADIOACTIVITY AREA';
    default:            return "—";
  }
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: "block", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}
function Cite({ code, what }: { code: string; what: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, fontWeight: 600 }}>{code}</span>
      <span style={{ fontSize: 12.5, color: mutedHi }}>{what}</span>
    </div>
  );
}
const inputStyle: React.CSSProperties = { width: "100%", padding: "9px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, color: fg, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none" };
const selectStyle: React.CSSProperties = { ...inputStyle, appearance: "none", cursor: "pointer" };
const btnPrimary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 22px", background: gold, color: "#000", border: "none", borderRadius: 10, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
const btnSecondary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: cardDeep, color: primary, border: `1px solid ${primary}`, borderRadius: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
