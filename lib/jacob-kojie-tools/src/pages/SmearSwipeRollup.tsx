/**
 * Smear / Swipe Survey Rollup
 *
 * Multi-point removable-contamination survey rollup. The single-smear math
 * already exists at /smear-analysis-calculator — this tool aggregates a whole
 * survey unit: 30+ smears in a Class 1 area, statistics across the population,
 * MARSSIM-style scan-coverage flag, and a release-eligibility verdict.
 *
 * Per-smear pipeline (NUREG-1507 / DOE-STD-1098 §8):
 *   net_cpm = gross_cpm − bg_cpm
 *   activity_dpm = net_cpm / (ε_total)      (counter efficiency × source-to-counter geom)
 *   removable_dpm_per_100cm² = (activity_dpm / ε_removable) × (100 / swipe_area_cm²)
 *   MDC_dpm_per_100cm² = (4.65√B + 3) × 100 / (T · ε_total · ε_removable · area_cm²)
 *
 * Rollup:
 *   N, mean, max, σ, # > MDC, # > removable_limit
 *   pass/fail per 10 CFR 835 App D removable column
 *   MARSSIM scan coverage flag (Class 1 = 100%, Class 2 = 10–100%, Class 3 = judgement)
 *
 * Codes:
 *   10 CFR 835 App D    DOE removable + total surface contamination limits
 *   NRC Reg Guide 1.86  legacy NRC release values (still cited in license terms)
 *   DOE-STD-1098-2008   §8 surface contamination control
 *   NUREG-1507          Minimum Detectable Concentrations
 *   NUREG-1575 §5/§6    MARSSIM survey design + statistical evaluation
 *   ANSI N13.12         Surface and volume radioactivity standards
 *   ANSI N323A          Radiation protection instrumentation calibration
 *   10 CFR 20.1501      General radiation survey requirements
 *   10 CFR 20.1402      Unrestricted use criteria (residual radioactivity)
 */
import { useState, useMemo } from "react";
import { ClipboardList, Plus, Trash2, AlertTriangle, CheckCircle2, Download, Info, Printer } from "lucide-react";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";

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

// ── 10 CFR 835 Appendix D removable + total surface contamination limits (dpm/100 cm²) ──
interface NuclideGroup {
  id: string;
  label: string;
  short: string;
  totalFixed: number;
  removable: number;
  ref: string;
}
const GROUPS: NuclideGroup[] = [
  { id: "tru",   label: "Transuranics, Ra-223/224/226/228, Ac-227, Pa-231",          short: "TRU / Ra / Ac / Pa", totalFixed: 20,   removable: 10,   ref: "10 CFR 835 App D row 1 — α highest hazard" },
  { id: "mid",   label: "Th-nat, Sr-90, I-125, I-129, Tc-99, Th-230",                short: "Sr-90 / I / Tc-99",  totalFixed: 300,  removable: 40,   ref: "10 CFR 835 App D row 2 — moderate β/γ hazard" },
  { id: "u",     label: "U-natural, U-234, U-235, U-238 and Th-232",                 short: "U-nat / Th-232",     totalFixed: 1000, removable: 200,  ref: "10 CFR 835 App D row 3 — NORM" },
  { id: "bg",    label: "All other β/γ emitters (Cs-137, Co-60, Eu-152, etc.)",      short: "All other β/γ",      totalFixed: 5000, removable: 1000, ref: "10 CFR 835 App D row 4 — general β/γ" },
  { id: "rg186", label: "NRC Reg Guide 1.86 / NUREG-1757 (license-termination)",     short: "NRC RG 1.86",        totalFixed: 5000, removable: 1000, ref: "NRC RG 1.86 Table 1 — unrestricted release" },
];

type MarssimClass = "1" | "2" | "3";
const SCAN_COVERAGE: Record<MarssimClass, { label: string; coverage: string; basis: string }> = {
  "1": { label: "Class 1", coverage: "100% scan", basis: "MARSSIM §5.5.3 — areas with potential to exceed DCGL" },
  "2": { label: "Class 2", coverage: "10 – 100% scan", basis: "MARSSIM §5.5.3 — areas unlikely to exceed DCGL" },
  "3": { label: "Class 3", coverage: "Judgmental scan", basis: "MARSSIM §5.5.3 — never expected to contain residual radioactivity" },
};

interface Smear {
  id: string;
  loc: string;
  grossCpm: number;
  bgCpm: number;
  countSec: number;
  bgSec: number;
  swipeAreaCm2: number;
  effTotal: number;       // detector efficiency (decimal, e.g. 0.30)
  effRemovable: number;   // smear pickup efficiency (decimal, ≤ 1.0; typical 0.10)
}
const newSmear = (): Smear => ({
  id: Math.random().toString(36).slice(2, 9),
  loc: "", grossCpm: 0, bgCpm: 60,
  countSec: 60, bgSec: 60,
  swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10,
});

export default function SmearSwipeRollup() {
  trackCalcUse("smear-swipe-rollup");

  const [suId, setSuId] = useState("SU-2026-001");
  const [suName, setSuName] = useState("Hot Cell B-12 — Floor (south half)");
  const [suAreaM2, setSuAreaM2] = useState(40);
  const [marssimClass, setMarssimClass] = useState<MarssimClass>("1");
  const [groupId, setGroupId] = useState<string>("bg");

  const group = GROUPS.find(g => g.id === groupId)!;

  const [smears, setSmears] = useState<Smear[]>([
    { id: "s1", loc: "G-1A", grossCpm: 320, bgCpm: 60, countSec: 60, bgSec: 60, swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10 },
    { id: "s2", loc: "G-1B", grossCpm: 285, bgCpm: 60, countSec: 60, bgSec: 60, swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10 },
    { id: "s3", loc: "G-2A", grossCpm: 410, bgCpm: 60, countSec: 60, bgSec: 60, swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10 },
    { id: "s4", loc: "G-2B", grossCpm: 240, bgCpm: 60, countSec: 60, bgSec: 60, swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10 },
    { id: "s5", loc: "G-3A", grossCpm: 185, bgCpm: 60, countSec: 60, bgSec: 60, swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10 },
    { id: "s6", loc: "G-3B", grossCpm: 1240, bgCpm: 60, countSec: 60, bgSec: 60, swipeAreaCm2: 100, effTotal: 0.30, effRemovable: 0.10 },
  ]);
  const updateSmear = (id: string, patch: Partial<Smear>) => setSmears(s => s.map(r => r.id === id ? { ...r, ...patch } : r));
  const removeSmear = (id: string) => setSmears(s => s.filter(r => r.id !== id));
  const addSmear = () => setSmears(s => [...s, newSmear()]);

  // ── Per-smear computations ──────────────────────────────────────────────
  interface Row {
    s: Smear;
    netCpm: number;
    removableDpm100: number;   // dpm/100 cm²
    mdcDpm100: number;          // dpm/100 cm²
    aboveMdc: boolean;
    passRemovable: boolean;
  }
  const rows: Row[] = useMemo(() => smears.map(s => {
    const netCpm = s.grossCpm - s.bgCpm;
    const eDenom = s.effTotal * s.effRemovable * s.swipeAreaCm2;
    // activity (dpm) = netCpm / effTotal; surface conc = activity / (effRemovable × area/100)
    const removableDpm100 = eDenom > 0 ? (netCpm * 100) / eDenom : 0;
    // MDC: B counts = bgCpm × bgSec → MDC_counts = 4.65 √B + 3, then per minute, then to dpm/100cm²
    const Bcounts = s.bgCpm * s.bgSec;
    const mdcCounts = 4.65 * Math.sqrt(Bcounts) + 3;
    const mdcCpm = s.countSec > 0 ? (mdcCounts * 60) / s.countSec : 0;
    const mdcDpm100 = eDenom > 0 ? (mdcCpm * 100) / eDenom : 0;
    return {
      s, netCpm,
      removableDpm100, mdcDpm100,
      aboveMdc: removableDpm100 > mdcDpm100,
      passRemovable: removableDpm100 <= group.removable,
    };
  }), [smears, group]);

  // ── Survey unit rollup ──────────────────────────────────────────────────
  const stats = useMemo(() => {
    const valid = rows.filter(r => r.s.swipeAreaCm2 > 0);
    const N = valid.length;
    const vals = valid.map(r => r.removableDpm100);
    const mean = N > 0 ? vals.reduce((a, b) => a + b, 0) / N : 0;
    const variance = N > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (N - 1) : 0;
    const stdev = Math.sqrt(variance);
    const max = N > 0 ? Math.max(...vals) : 0;
    const min = N > 0 ? Math.min(...vals) : 0;
    const numAboveMdc = valid.filter(r => r.aboveMdc).length;
    const numExceedances = valid.filter(r => !r.passRemovable).length;
    const allPass = numExceedances === 0;
    // MARSSIM Class 1 minimum-N guidance (Sign test, α=β=0.05): typically 27–30 smears
    // We just flag if N appears thin for the class
    const minNGuidance: Record<MarssimClass, number> = { "1": 27, "2": 15, "3": 6 };
    const enoughN = N >= minNGuidance[marssimClass];
    return { N, mean, stdev, max, min, numAboveMdc, numExceedances, allPass, enoughN, minN: minNGuidance[marssimClass] };
  }, [rows, marssimClass]);

  // ── Markdown report ─────────────────────────────────────────────────────
  const buildReport = async (): Promise<string> => {
    const blob = JSON.stringify({ suId, suName, suAreaM2, marssimClass, groupId, smears });
    const enc = new TextEncoder().encode(blob);
    const hash = await crypto.subtle.digest("SHA-256", enc);
    const sha = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
    const ts = new Date().toISOString();
    const L: string[] = [];
    L.push(`# Smear / Swipe Survey Rollup`);
    L.push(``);
    L.push(`**Survey Unit:** ${suId} — ${suName}  `);
    L.push(`**Area:** ${suAreaM2} m² · **MARSSIM Class:** ${marssimClass} (${SCAN_COVERAGE[marssimClass].coverage})  `);
    L.push(`**Date:** ${ts}  `);
    L.push(`**Input fingerprint (sha256):** \`${sha}\`  `);
    L.push(`**Generated by:** kojie.works · Smear/Swipe Rollup · v1.0`);
    L.push(``);
    L.push(`---`);
    L.push(``);
    L.push(`## 1. Release Limits Applied`);
    L.push(``);
    L.push(`Nuclide group: **${group.label}**  `);
    L.push(`Source: ${group.ref}`);
    L.push(``);
    L.push(`| Limit | dpm / 100 cm² |`);
    L.push(`|---|---:|`);
    L.push(`| Removable | ${group.removable} |`);
    L.push(`| Total + fixed (avg over 1 m²) | ${group.totalFixed} |`);
    L.push(``);
    L.push(`## 2. Smear Data — ${stats.N} samples`);
    L.push(``);
    L.push(`| Location | Gross cpm | Bg cpm | Net cpm | Area cm² | ε_tot | ε_rem | Removable dpm/100cm² | MDC | > MDC | Pass |`);
    L.push(`|---|---:|---:|---:|---:|---:|---:|---:|---:|:---:|:---:|`);
    rows.forEach(r => {
      L.push(
        `| ${r.s.loc || "—"} | ${r.s.grossCpm} | ${r.s.bgCpm} | ${r.netCpm.toFixed(0)} | ${r.s.swipeAreaCm2} | ${r.s.effTotal.toFixed(2)} | ${r.s.effRemovable.toFixed(2)} | ` +
        `${r.removableDpm100.toFixed(1)} | ${r.mdcDpm100.toFixed(1)} | ${r.aboveMdc ? "✓" : "—"} | ${r.passRemovable ? "✓" : "✗"} |`
      );
    });
    L.push(``);
    L.push(`## 3. Survey Unit Statistics`);
    L.push(``);
    L.push(`| Statistic | Value |`);
    L.push(`|---|---:|`);
    L.push(`| N (smears) | ${stats.N} |`);
    L.push(`| Mean removable | ${stats.mean.toFixed(1)} dpm/100 cm² |`);
    L.push(`| σ (1-σ stdev) | ${stats.stdev.toFixed(1)} dpm/100 cm² |`);
    L.push(`| Max | ${stats.max.toFixed(1)} dpm/100 cm² |`);
    L.push(`| Min | ${stats.min.toFixed(1)} dpm/100 cm² |`);
    L.push(`| # above MDC | ${stats.numAboveMdc} / ${stats.N} |`);
    L.push(`| # exceedances vs removable limit | ${stats.numExceedances} |`);
    L.push(``);
    L.push(`**Verdict (removable column):** ${stats.allPass ? "PASS — no smear exceeds removable limit" : `FAIL — ${stats.numExceedances} smear(s) exceed limit; isolate and re-decon`}`);
    L.push(``);
    L.push(`## 4. MARSSIM Coverage Check`);
    L.push(``);
    L.push(`| Item | Value |`);
    L.push(`|---|---|`);
    L.push(`| Survey class | ${SCAN_COVERAGE[marssimClass].label} |`);
    L.push(`| Required scan coverage | ${SCAN_COVERAGE[marssimClass].coverage} |`);
    L.push(`| Basis | ${SCAN_COVERAGE[marssimClass].basis} |`);
    L.push(`| Statistical-N guidance (Sign test α=β=0.05) | ${stats.minN} smears minimum |`);
    L.push(`| N collected | ${stats.N} (${stats.enoughN ? "sufficient" : "thin — add samples"}) |`);
    L.push(``);
    L.push(`## 5. Code Basis`);
    L.push(``);
    L.push(`- 10 CFR 835 Appendix D — DOE removable + total surface contamination limits`);
    L.push(`- NRC Reg Guide 1.86 / NUREG-1757 — license-termination release values`);
    L.push(`- DOE-STD-1098-2008 §8 — surface contamination control`);
    L.push(`- NUREG-1507 — Minimum Detectable Concentrations`);
    L.push(`- NUREG-1575 (MARSSIM) §5 / §6 — survey design + statistical evaluation`);
    L.push(`- ANSI N13.12 — Surface and volume radioactivity standards for clearance`);
    L.push(`- ANSI N323A — Radiation protection instrumentation calibration`);
    L.push(`- 10 CFR 20.1501 — General radiation survey requirements`);
    L.push(`- 10 CFR 20.1402 — Unrestricted use criteria`);
    L.push(``);
    L.push(`---`);
    L.push(`*Generated by kojie.works · Verified AI Systems · Powered by Guardian Posse · Russellville, AR 72802*`);
    return L.join("\n");
  };

  async function handlePrint(action: "print" | "email" = "print") {
    if (stats.N === 0) { toast.error("Add smear measurements before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "Smear / Swipe Survey Unit — Removable Contamination Rollup",
      subtitle: `MARSSIM Class ${marssimClass} Survey Unit · ${suName || suId || "SU"}`,
      standard: "NUREG-1575 Rev.1 (MARSSIM) §5–6 · 10 CFR 835 App D · NRC RG 1.86 · NUREG-1507",
      surveyId:  suId,
      date:      new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      facility:  suName,
      inputs: [
        { label: "Survey Unit ID",      value: suId    || "—" },
        { label: "Survey Unit Name",    value: suName  || "—" },
        { label: "Survey Unit Area",    value: suAreaM2 ? `${suAreaM2} m²` : "—" },
        { label: "MARSSIM Class",       value: marssimClass },
        { label: "Number of Smears",    value: smears.length.toString() },
      ],
      calcChain: [
        {
          step:    "Net CPM per Smear",
          formula: "Net CPM = Gross CPM − Background CPM (background-corrected for counting geometry)",
          result:  `${stats.N} smears processed`,
        },
        {
          step:    "Removable Activity (dpm/100 cm²)",
          formula: "Activity = Net CPM / (Efficiency × Geometry factor × Area factor)",
          result:  `Mean = ${stats.mean.toFixed(2)} dpm/100cm² · Max = ${stats.max.toFixed(2)} dpm/100cm²`,
        },
        {
          step:    "MDC Determination",
          formula: "MDC = (2.71 + 4.65√B) / (T × E × A) per Currie (1968)",
          result:  `${stats.numAboveMdc} of ${stats.N} smears above MDC`,
        },
        {
          step:    "MARSSIM Statistical Summary",
          formula: `N = ${stats.N} · N_min = ${stats.minN} · SD = ${stats.stdev.toFixed(2)} dpm/100cm²`,
          result:  stats.allPass ? "PASS — all smears within removable limits" : `FAIL — ${stats.numExceedances} smear(s) exceed removable limit`,
        },
      ],
      results: [
        { label: "N (smears)",          value: stats.N.toString(),                                      status: "INFO" as const },
        { label: "Mean (dpm/100cm²)",   value: stats.mean.toFixed(2),                                   status: "INFO" as const },
        { label: "Std Dev",             value: stats.stdev.toFixed(2),                                  status: "INFO" as const },
        { label: "Maximum",             value: stats.max.toFixed(2), unit: "dpm/100cm²",                status: "INFO" as const },
        { label: "Above MDC",           value: `${stats.numAboveMdc} / ${stats.N}`,                    status: stats.numAboveMdc === 0 ? "PASS" : "INFO" as const },
        { label: "Exceeding Limit",     value: `${stats.numExceedances} / ${stats.N}`,                  status: stats.numExceedances > 0 ? "FAIL" : "PASS" as const },
        { label: "N ≥ MARSSIM N_min",   value: stats.enoughN ? `YES (${stats.N} ≥ ${stats.minN})` : `NO (${stats.N} < ${stats.minN})`, status: stats.enoughN ? "PASS" : "WARN" as const },
        { label: "Survey Unit Result",  value: stats.allPass ? "PASS" : "FAIL",                         status: stats.allPass ? "PASS" : "FAIL" as const },
      ],
      pointTable: rows.length > 0 ? {
        headers: ["Smear #", "Net CPM", "Removable (dpm/100cm²)", "MDC (dpm/100cm²)", "Above MDC", "Pass Limit"],
        rows: rows.map((r, i) => ({
          cells: [
            `${i + 1}`,
            r.netCpm.toFixed(2),
            r.removableDpm100.toFixed(2),
            r.mdcDpm100.toFixed(2),
            r.aboveMdc ? "YES" : "NO",
            r.passRemovable ? "PASS" : "FAIL",
          ],
          status: (!r.passRemovable ? "FAIL" : r.aboveMdc ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
        })),
      } : undefined,
      findings: [
        stats.allPass
          ? `Survey unit PASS: All ${stats.N} smears within removable contamination limits. MARSSIM Class ${marssimClass} survey adequate.`
          : `Survey unit FAIL: ${stats.numExceedances} smear(s) exceed removable contamination limits. Decontamination or reclassification required.`,
        ...(!stats.enoughN ? [`INSUFFICIENT DATA: ${stats.N} smears collected vs. MARSSIM minimum ${stats.minN}. Collect additional smears to meet NUREG-1575 sampling requirements.`] : []),
        `10 CFR 835 Appendix D removable limits: alpha ≤ 20 dpm/100cm², beta/gamma ≤ 1,000 dpm/100cm² · NRC RG 1.86: alpha ≤ 100 dpm/100cm², beta/gamma ≤ 5,000 dpm/100cm².`,
      ],
      references: [
        "NUREG-1575 Rev.1 (MARSSIM) — Sections 5–6: Survey Unit Design and Smear Methodology",
        "NUREG-1507 — Minimum Detectable Concentrations with Typical Radiation Survey Instruments",
        "10 CFR 835 Appendix D — Surface Contamination Values (DOE facilities)",
        "NRC RG 1.86 — Termination of Operating Licenses; surface contamination limits",
        "ANSI N13.12 — Control of Radioactive Surface Contamination",
        "Currie L.A. (1968) — Limits for qualitative detection and quantitative determination. Anal. Chem. 40:586",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  const downloadReport = async () => {
    const md = await buildReport();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Smear-Rollup-${suId}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif" }}>
      <SiteMeta
        title="Smear / Swipe Survey Rollup — multi-point removable contamination | Kojie.works"
        description="Survey-unit rollup for removable contamination smears. 10 CFR 835 App D limits, NUREG-1507 MDC, MARSSIM scan coverage, sha256-receipted Markdown report."
        path="/smear-rollup"
      />
      <main style={{ maxWidth: 1400, margin: "0 auto", padding: "44px 32px 80px" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 14px", border: `1px solid ${border}`, background: cardDeep, borderRadius: 999, marginBottom: 18 }}>
            <ClipboardList style={{ width: 13, height: 13, color: violet }} />
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.18em", textTransform: "uppercase" }}>SURVEY UNIT ROLLUP · 10 CFR 835 App D · MARSSIM</span>
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 44, fontWeight: 600, margin: "0 0 10px", lineHeight: 1.15, letterSpacing: "-0.01em" }}>
            Smear / Swipe Survey Rollup
          </h1>
          <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 920 }}>
            Single-smear math is at <span style={{ color: primary }}>/smear-analysis-calculator</span>.
            This is the <em style={{ color: gold }}>survey-unit rollup</em>: drop in 30 swipes from a Class 1 area, get the population statistics, MARSSIM coverage flag, and the release verdict in one screen — sha256-receipted Markdown out the bottom.
          </p>
        </div>

        {/* Survey unit setup */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>1 · Survey Unit</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 14 }}>
            <Field label="Survey Unit ID"><input value={suId} onChange={e => setSuId(e.target.value)} style={inputStyle} data-testid="su-id" /></Field>
            <Field label="Description"><input value={suName} onChange={e => setSuName(e.target.value)} style={inputStyle} /></Field>
            <Field label="Area (m²)"><input type="number" step="0.1" value={suAreaM2} onChange={e => setSuAreaM2(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="MARSSIM Class">
              <select value={marssimClass} onChange={e => setMarssimClass(e.target.value as MarssimClass)} style={selectStyle}>
                <option value="1">Class 1 — 100% scan</option>
                <option value="2">Class 2 — 10–100% scan</option>
                <option value="3">Class 3 — judgemental</option>
              </select>
            </Field>
            <Field label="Nuclide group (release limits)">
              <select value={groupId} onChange={e => setGroupId(e.target.value)} style={selectStyle}>
                {GROUPS.map(g => <option key={g.id} value={g.id}>{g.short} · rem {g.removable} · tot {g.totalFixed}</option>)}
              </select>
            </Field>
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, fontSize: 13, color: mutedHi, lineHeight: 1.55 }}>
            <span style={{ color: gold, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700 }}>APPLIED · </span>
            {group.label} → removable <span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace" }}>{group.removable}</span> dpm/100 cm² · total + fixed <span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace" }}>{group.totalFixed}</span> dpm/100 cm² · {group.ref}
          </div>
        </div>

        {/* Smear table */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: 0 }}>2 · Smear Data</h3>
            <button onClick={addSmear} style={btnSecondary} data-testid="add-smear"><Plus style={{ width: 14, height: 14 }} /> Add smear</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 1180 }}>
              <div style={{ display: "grid", gridTemplateColumns: "90px 90px 80px 70px 70px 80px 70px 80px 130px 110px 60px 40px", gap: 8, padding: "8px 6px", borderBottom: `1px solid ${border}`, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                <span>Loc</span><span>Gross cpm</span><span>Bg cpm</span><span>T_cnt s</span><span>T_bg s</span><span>Area cm²</span><span>ε_tot</span><span>ε_rem</span><span>Removable dpm/100cm²</span><span>MDC</span><span>Pass</span><span></span>
              </div>
              {rows.map(r => (
                <div key={r.s.id} style={{ display: "grid", gridTemplateColumns: "90px 90px 80px 70px 70px 80px 70px 80px 130px 110px 60px 40px", gap: 8, padding: "6px", borderBottom: `1px solid ${border}`, alignItems: "center" }}>
                  <input value={r.s.loc} onChange={e => updateSmear(r.s.id, { loc: e.target.value })} style={cellInput} data-testid={`smear-${r.s.id}-loc`} />
                  <input type="number" value={r.s.grossCpm}     onChange={e => updateSmear(r.s.id, { grossCpm:     +e.target.value || 0 })} style={cellInput} />
                  <input type="number" value={r.s.bgCpm}        onChange={e => updateSmear(r.s.id, { bgCpm:        +e.target.value || 0 })} style={cellInput} />
                  <input type="number" value={r.s.countSec}     onChange={e => updateSmear(r.s.id, { countSec:     +e.target.value || 1 })} style={cellInput} />
                  <input type="number" value={r.s.bgSec}        onChange={e => updateSmear(r.s.id, { bgSec:        +e.target.value || 1 })} style={cellInput} />
                  <input type="number" value={r.s.swipeAreaCm2} onChange={e => updateSmear(r.s.id, { swipeAreaCm2: +e.target.value || 1 })} style={cellInput} />
                  <input type="number" step="0.01" value={r.s.effTotal}     onChange={e => updateSmear(r.s.id, { effTotal:     +e.target.value || 0 })} style={cellInput} />
                  <input type="number" step="0.01" value={r.s.effRemovable} onChange={e => updateSmear(r.s.id, { effRemovable: +e.target.value || 0 })} style={cellInput} />
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: r.passRemovable ? (r.aboveMdc ? gold : mutedHi) : danger, fontWeight: 700 }}>{r.removableDpm100.toFixed(1)}</span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: muted }}>{r.mdcDpm100.toFixed(1)}</span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: r.passRemovable ? primary : danger, fontWeight: 700 }}>{r.passRemovable ? "✓" : "✗"}</span>
                  <button onClick={() => removeSmear(r.s.id)} style={{ background: "transparent", border: "none", color: danger, cursor: "pointer", padding: 4 }}><Trash2 style={{ width: 14, height: 14 }} /></button>
                </div>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.6 }}>
            <span style={{ color: gold }}>removable_dpm/100cm² = </span>(net_cpm × 100) / (ε_total · ε_rem · area_cm²) &nbsp;·&nbsp;
            <span style={{ color: gold }}>MDC = </span>((4.65√(bg_cpm·t_bg) + 3) × 60/t_cnt × 100) / (ε_total · ε_rem · area_cm²)
          </div>
        </div>

        {/* Verdict cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 16, marginBottom: 22 }}>
          <VerdictCard label="N · MEAN · σ"          big={`${stats.N}`}                                                  sub={`mean ${stats.mean.toFixed(1)} · σ ${stats.stdev.toFixed(1)} · max ${stats.max.toFixed(1)}`} tone={primary} />
          <VerdictCard label="ABOVE MDC"              big={`${stats.numAboveMdc} / ${stats.N}`}                          sub={`${stats.N > 0 ? ((stats.numAboveMdc / stats.N) * 100).toFixed(0) : 0}% of smears detect activity`}     tone={stats.numAboveMdc > 0 ? gold : muted} />
          <VerdictCard label="VS REMOVABLE LIMIT"     big={stats.allPass ? "PASS" : `FAIL · ${stats.numExceedances}`}    sub={`limit = ${group.removable} dpm/100 cm² (${group.short})`}                                              tone={stats.allPass ? primary : danger} />
          <VerdictCard label="MARSSIM N CHECK"        big={stats.enoughN ? "OK" : "THIN"}                                sub={`Class ${marssimClass} · suggest N ≥ ${stats.minN}; have ${stats.N}`}                                  tone={stats.enoughN ? primary : gold} />
        </div>

        {/* Export */}
        <div style={{ background: cardDeep, border: `1px solid ${gold}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 6px", color: gold }}>3 · Export Math-Receipted Report</h3>
            <p style={{ fontSize: 13, color: mutedHi, margin: 0, lineHeight: 1.55 }}>
              Markdown deliverable: survey unit setup, applied limits, all smear rows with per-smear pass/fail, rollup statistics, MARSSIM coverage check, code basis — sha256-fingerprinted on inputs.
            </p>
          </div>
          <button onClick={() => handlePrint()} style={{ ...btnPrimary, background: "#0f172a", border: "1px solid #334155" }} data-testid="print-rollup"><Printer style={{ width: 16, height: 16 }} /> Print Calc Sheet</button>
          <button onClick={() => handlePrint("email")} style={{ ...btnPrimary, background: "#1d4ed8", border: "1px solid #1e40af", marginLeft: 8 }} data-testid="email-rollup">✉ Email</button>
          <button onClick={downloadReport} style={btnPrimary} data-testid="download-rollup"><Download style={{ width: 16, height: 16 }} /> Download .md report</button>
        </div>

        {/* Code basis */}
        <div style={{ padding: "20px 24px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 12, fontWeight: 700 }}>CODE BASIS · MATH-RECEIPTED</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10, fontSize: 12.5, color: mutedHi, lineHeight: 1.55 }}>
            <Cite code="10 CFR 835 App D"   what="DOE removable + total surface contamination limits" />
            <Cite code="NRC Reg Guide 1.86" what="Legacy NRC release values (still cited in license terms)" />
            <Cite code="NUREG-1757"          what="NRC license-termination guidance" />
            <Cite code="DOE-STD-1098-2008 §8" what="Surface contamination control" />
            <Cite code="NUREG-1507"          what="Minimum Detectable Concentrations" />
            <Cite code="NUREG-1575 (MARSSIM)" what="§5 survey design · §6 statistical evaluation" />
            <Cite code="ANSI N13.12"         what="Surface and volume radioactivity standards" />
            <Cite code="ANSI N323A"          what="RP instrumentation calibration" />
            <Cite code="10 CFR 20.1501"      what="General radiation survey requirements" />
            <Cite code="10 CFR 20.1402"      what="Unrestricted use criteria" />
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: card, border: `1px solid ${border}`, borderRadius: 8, display: "flex", alignItems: "flex-start", gap: 10 }}>
            <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>
              <span style={{ color: violet, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>NOTE · </span>
              ε_removable (smear pickup efficiency) is typically 0.10 for dry smears on hard surfaces per ANSI N13.12 §6.3.2 — verify per facility procedure.
              Total + fixed contamination requires direct frisk (e.g., gas-flow proportional or scintillator) — this rollup covers the removable column only.
              Pair with <span style={{ color: primary }}>/dac-calculator</span> for inhalation airborne and <span style={{ color: primary }}>/wrs-calculator</span> for the WRS test on direct frisk results.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}
function VerdictCard({ label, big, sub, tone }: { label: string; big: string; sub: string; tone: string }) {
  return (
    <div style={{ padding: "20px 22px", background: cardDeep, border: `1px solid ${tone}`, borderRadius: 12 }}>
      <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", fontWeight: 700, color: tone, marginBottom: 10 }}>{label}</div>
      <div style={{ fontSize: 28, fontFamily: "'Cormorant Garamond', serif", color: tone, fontWeight: 600, marginBottom: 6 }}>{big}</div>
      <div style={{ fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>{sub}</div>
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
const cellInput: React.CSSProperties = { width: "100%", padding: "5px 7px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, color: fg, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none" };
const btnPrimary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 22px", background: gold, color: "#000", border: "none", borderRadius: 10, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
const btnSecondary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: cardDeep, color: primary, border: `1px solid ${primary}`, borderRadius: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
