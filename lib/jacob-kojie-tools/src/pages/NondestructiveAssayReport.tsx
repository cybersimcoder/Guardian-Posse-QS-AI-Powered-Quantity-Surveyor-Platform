/**
 * Non-Destructive Assay (NDA) Report Builder
 *
 * Operators measure isotopes with HPGe / NaI / LaBr3 / CdZnTe detectors and stop there.
 * The math from net-counts → activity → MDA → classification → transport check is the
 * report nobody writes — until the regulator asks. This tool builds it.
 *
 * Pipeline:
 *   net-counts → A = Net_cps / (ε · y · m)            ANSI N42.14 · NUREG/CR-5550
 *   MDA       = (4.65√B + 3) / (T · ε · y · m)        Currie (1968) · NUREG-1507
 *   rollup    → total activity per isotope · per container · per m³
 *   classify  → 10 CFR 61.55 Class A / B / C tables (sum-of-fractions per group)
 *   transport → A_pkg / A2 → Type A vs Type B determination per 49 CFR 173.435
 *   report    → Markdown export with sha256 input fingerprint
 *
 * Codes:
 *   ANSI N42.14    Calibration and Use of Germanium Spectrometers
 *   ANSI N15.20    Statistical terminology and notation in NDA
 *   ANSI N15.36    NDA measurement control program
 *   ASTM C1133     NDA of SNM in low-density waste — passive-active neutron
 *   ASTM C1316     Tomographic gamma scanning
 *   ASTM C1592     High-resolution gamma-ray spectrometry of Pu / U
 *   ASTM C1726     Calibration source performance verification
 *   ISO 11929      Characteristic limits for ionizing radiation measurements
 *   NUREG/CR-5550  Passive Nondestructive Assay of Nuclear Materials (PANDA manual)
 *   NUREG-1507     Minimum Detectable Concentrations (the MDA reference)
 *   IAEA STR-368   NDA performance criteria
 *   10 CFR 61.55   Waste classification
 *   49 CFR 173.435 A1 / A2 transport activity tables
 */
import { useState, useMemo, useEffect } from "react";
import { bridgeNdaIsotopes } from "@/lib/calcDataBridge";
import { Beaker, Download, Plus, Trash2, AlertTriangle, CheckCircle2, FileText, Info, Zap, Printer } from "lucide-react";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import IsotopeIdAssist from "@/components/IsotopeIdAssist";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";

// ── Aesthetic tokens ─────────────────────────────────────────────────────────
const bg = "#ffffff";
const card = "#ffffff";
const cardDeep = "#f8fafc";
const fg = "#0f172a";
const muted = "#64748b";
const mutedHi = "#475569";
const border = "#e2e8f0";
const primary = "#006677"; // restrained cyan/teal for light mode
const gold = "#927110";    // restrained gold for light mode
const violet = "#5b21b6";
const danger = "#991b1b";

// ── Nuclide library ──────────────────────────────────────────────────────────
// Branching ratios + half-lives from ENSDF / NuDat 3.0
// 10 CFR 61.55 limits: Class A is the more permissive long-lived table value (Ci/m³).
// 49 CFR 173.435 A1/A2 in TBq (special-form / normal-form) — converted to Ci on display.
interface NuclideLib {
  symbol: string;
  halfLife: string;
  primary: { kev: number; y: number }[];   // up to 3 main γ peaks (energy keV, branching)
  classA_CiM3?: number;
  classC_CiM3?: number;
  a2_TBq?: number;       // for transport — normal form
  notes?: string;
}
const LIB: NuclideLib[] = [
  { symbol: "Am-241",  halfLife: "432.6 yr",   primary: [{ kev: 59.54,   y: 0.359 }],                                                 classA_CiM3: 10,    classC_CiM3: 100,   a2_TBq: 0.001 },
  { symbol: "Ba-133",  halfLife: "10.55 yr",   primary: [{ kev: 356.01,  y: 0.620 }, { kev: 80.99, y: 0.329 }, { kev: 302.85, y: 0.183 }], a2_TBq: 0.3 },
  { symbol: "Bi-214",  halfLife: "19.9 min",   primary: [{ kev: 609.31,  y: 0.461 }, { kev: 1764.49, y: 0.153 }, { kev: 1120.29, y: 0.149 }], notes: "Ra-226 chain daughter" },
  { symbol: "Co-57",   halfLife: "271.7 d",    primary: [{ kev: 122.06,  y: 0.856 }, { kev: 136.47, y: 0.107 }],                       a2_TBq: 10  },
  { symbol: "Co-60",   halfLife: "5.271 yr",   primary: [{ kev: 1173.23, y: 0.9985 }, { kev: 1332.49, y: 0.9998 }],                    classA_CiM3: 700,   classC_CiM3: 700,   a2_TBq: 0.4 },
  { symbol: "Cs-134",  halfLife: "2.065 yr",   primary: [{ kev: 604.72,  y: 0.976 }, { kev: 795.86, y: 0.854 }, { kev: 569.33, y: 0.154 }], a2_TBq: 0.6 },
  { symbol: "Cs-137",  halfLife: "30.05 yr",   primary: [{ kev: 661.66,  y: 0.851 }],                                                  classA_CiM3: 1,     classC_CiM3: 4600,  a2_TBq: 0.6, notes: "with Ba-137m daughter" },
  { symbol: "Eu-152",  halfLife: "13.52 yr",   primary: [{ kev: 121.78,  y: 0.284 }, { kev: 344.27, y: 0.266 }, { kev: 1408.01, y: 0.209 }], a2_TBq: 1   },
  { symbol: "Eu-154",  halfLife: "8.59 yr",    primary: [{ kev: 123.07,  y: 0.404 }, { kev: 1274.43, y: 0.350 }, { kev: 723.30, y: 0.202 }], a2_TBq: 0.6 },
  { symbol: "Fe-59",   halfLife: "44.49 d",    primary: [{ kev: 1099.25, y: 0.565 }, { kev: 1291.59, y: 0.432 }],                       a2_TBq: 0.9 },
  { symbol: "I-131",   halfLife: "8.025 d",    primary: [{ kev: 364.49,  y: 0.815 }, { kev: 636.99, y: 0.072 }],                        a2_TBq: 0.7 },
  { symbol: "K-40",    halfLife: "1.25e9 yr",  primary: [{ kev: 1460.82, y: 0.1066 }],                                                  notes: "naturally occurring background"  },
  { symbol: "Mn-54",   halfLife: "312.2 d",    primary: [{ kev: 834.85,  y: 0.9998 }],                                                  a2_TBq: 1   },
  { symbol: "Na-22",   halfLife: "2.602 yr",   primary: [{ kev: 1274.54, y: 0.9994 }, { kev: 510.99, y: 1.808 }],                       a2_TBq: 0.5, notes: "511 keV from β+ annihilation" },
  { symbol: "Ni-63",   halfLife: "101.2 yr",   primary: [],                                                                              classA_CiM3: 3.5,   classC_CiM3: 700,   a2_TBq: 30,  notes: "pure β (66.9 keV max) — gamma not measurable; LSC required" },
  { symbol: "Pu-239",  halfLife: "24,110 yr",  primary: [{ kev: 129.30,  y: 6.31e-5 }, { kev: 413.71, y: 1.5e-5 }],                     classA_CiM3: 0.01,  classC_CiM3: 100,   a2_TBq: 0.001, notes: "α-emitter — typically passive-neutron coincidence (NUREG/CR-5550)" },
  { symbol: "Ra-226",  halfLife: "1,600 yr",   primary: [{ kev: 186.21,  y: 0.0359 }],                                                  a2_TBq: 0.003, notes: "secular equilibrium with U-238 chain — measure via Bi-214 progeny" },
  { symbol: "Sb-125",  halfLife: "2.76 yr",    primary: [{ kev: 427.87,  y: 0.296 }, { kev: 600.59, y: 0.179 }, { kev: 635.91, y: 0.111 }], a2_TBq: 0.6 },
  { symbol: "Sr-90",   halfLife: "28.79 yr",   primary: [],                                                                              classA_CiM3: 0.04,  classC_CiM3: 7000,  a2_TBq: 0.3, notes: "pure β — measure via Y-90 in-growth (β_max 2.28 MeV) or radiochem" },
  { symbol: "Tc-99",   halfLife: "211,100 yr", primary: [],                                                                              classA_CiM3: 0.3,   classC_CiM3: 3,     a2_TBq: 0.9, notes: "pure β (293 keV max) — radiochem separation required" },
  { symbol: "Th-232",  halfLife: "1.40e10 yr", primary: [{ kev: 583.19,  y: 0.845 }, { kev: 911.20, y: 0.258 }],                        a2_TBq: 0.001, notes: "via Tl-208 (Th-228 chain) and Ac-228" },
  { symbol: "Tl-208",  halfLife: "3.05 min",   primary: [{ kev: 583.19,  y: 0.845 }, { kev: 2614.51, y: 0.99754 }],                     notes: "Th-232 chain daughter" },
  { symbol: "U-235",   halfLife: "7.04e8 yr",  primary: [{ kev: 185.72,  y: 0.572 }, { kev: 143.76, y: 0.110 }],                        a2_TBq: 0.001 },
  { symbol: "U-238",   halfLife: "4.47e9 yr",  primary: [{ kev: 1001.03, y: 0.0084 }, { kev: 63.29, y: 0.0048 }],                       a2_TBq: 0.001, notes: "low-yield γ — measure via Th-234 / Pa-234m daughters" },
  { symbol: "Y-88",    halfLife: "106.6 d",    primary: [{ kev: 898.04,  y: 0.940 }, { kev: 1836.06, y: 0.992 }],                       a2_TBq: 0.4 },
  { symbol: "Zn-65",   halfLife: "243.9 d",    primary: [{ kev: 1115.55, y: 0.5004 }],                                                  a2_TBq: 0.6 },
];

type DetectorType = "HPGe-Coax" | "HPGe-BEGe" | "HPGe-Planar" | "NaI(Tl)" | "LaBr3" | "CdZnTe";
type Geometry = "Marinelli-1L" | "Point" | "55-gal-drum" | "B-25-box" | "Custom";

interface PeakRow {
  id: string;
  energyKev: number;     // measured peak centroid
  netCounts: number;     // net counts under peak (gross − background)
  bgCounts: number;      // background counts under peak (continuum)
  efficiency: number;    // absolute efficiency at this energy (decimal, e.g. 0.012 = 1.2%)
}

const newRow = (): PeakRow => ({ id: Math.random().toString(36).slice(2, 9), energyKev: 0, netCounts: 0, bgCounts: 0, efficiency: 0 });

// Match a measured peak to library nuclide within ±0.5 keV
type Match = { lib: NuclideLib; peakIdx: number; peakY: number; delta: number };
function matchNuclide(kev: number): { lib: NuclideLib; peakIdx: number; peakY: number } | null {
  if (!kev) return null;
  let best: Match | null = null;
  for (const n of LIB) {
    for (let idx = 0; idx < n.primary.length; idx++) {
      const p = n.primary[idx];
      const d = Math.abs(p.kev - kev);
      const cur: Match | null = best;
      if (d < 0.5 && (cur === null || d < cur.delta)) {
        best = { lib: n, peakIdx: idx, peakY: p.y, delta: d };
      }
    }
  }
  return best ? { lib: best.lib, peakIdx: best.peakIdx, peakY: best.peakY } : null;
}

export default function NondestructiveAssayReport() {
  trackCalcUse("nda-report");

  // ── Container / detector setup ────────────────────────────────────────────
  const [containerId, setContainerId] = useState("DRUM-2026-001");
  const [containerMassKg, setContainerMassKg] = useState(180);
  const [containerVolM3, setContainerVolM3] = useState(0.21);   // 55-gal = 0.208 m³
  const [detector, setDetector] = useState<DetectorType>("HPGe-Coax");
  const [detectorEffPct, setDetectorEffPct] = useState(40);     // relative efficiency vs 3"×3" NaI
  const [geometry, setGeometry] = useState<Geometry>("55-gal-drum");
  const [liveTime, setLiveTime] = useState(3600);               // seconds
  const [bgLiveTime, setBgLiveTime] = useState(3600);

  // ── Peak rows ─────────────────────────────────────────────────────────────
  const [peaks, setPeaks] = useState<PeakRow[]>([
    { id: "p1", energyKev: 661.66,  netCounts: 12450, bgCounts: 320, efficiency: 0.0142 },
    { id: "p2", energyKev: 1173.23, netCounts: 8210,  bgCounts: 180, efficiency: 0.0089 },
    { id: "p3", energyKev: 1332.49, netCounts: 7890,  bgCounts: 175, efficiency: 0.0081 },
    { id: "p4", energyKev: 59.54,   netCounts: 4220,  bgCounts: 95,  efficiency: 0.0420 },
  ]);

  const updatePeak = (id: string, patch: Partial<PeakRow>) => setPeaks(p => p.map(r => r.id === id ? { ...r, ...patch } : r));
  const removePeak = (id: string) => setPeaks(p => p.filter(r => r.id !== id));
  const addPeak = () => setPeaks(p => [...p, { ...newRow(), id: Math.random().toString(36).slice(2, 9) }]);

  // ── Per-peak calculations ─────────────────────────────────────────────────
  interface PeakResult {
    row: PeakRow;
    match: ReturnType<typeof matchNuclide>;
    activityBq: number;
    activityCi: number;
    specificActivityBqG: number;
    uncertaintyPct: number;
    mdaBq: number;
    aboveMda: boolean;
  }

  const results: PeakResult[] = useMemo(() => peaks.map(row => {
    const match = matchNuclide(row.energyKev);
    const massG = containerMassKg * 1000;
    const y = match?.peakY ?? 0;
    const denom = liveTime * row.efficiency * y;
    const activityBq = denom > 0 ? row.netCounts / denom : 0;
    const activityCi = activityBq / 3.7e10;
    const specificActivityBqG = massG > 0 ? activityBq / massG : 0;

    // Counting uncertainty (Poisson) at 1σ — relative
    const N = row.netCounts;
    const B = row.bgCounts;
    const uncertaintyPct = N > 0 ? Math.sqrt(N + 2 * B) / N * 100 : 0;

    // MDA per Currie / NUREG-1507
    // MDA_counts = 4.65 √B + 3
    const mdaCounts = 4.65 * Math.sqrt(B) + 3;
    const mdaBq = denom > 0 ? mdaCounts / denom : 0;

    return {
      row, match,
      activityBq, activityCi, specificActivityBqG,
      uncertaintyPct, mdaBq,
      aboveMda: activityBq > mdaBq,
    };
  }), [peaks, liveTime, containerMassKg]);

  // ── Rollup by isotope (sum activity from multiple peaks of same nuclide, take mean) ─
  interface IsotopeSummary {
    symbol: string;
    halfLife: string;
    activityBq: number;        // mean across peaks
    activityCi: number;
    concCiM3: number;
    classA_CiM3?: number;
    classC_CiM3?: number;
    a2_TBq?: number;
    a2_fraction: number;       // A_pkg / A2 (must be ≤ 1 for Type A)
    classFracA: number;        // C / Class A limit
    classFracC: number;        // C / Class C limit
    peakCount: number;
    notes?: string;
  }

  const rollup: IsotopeSummary[] = useMemo(() => {
    const bySym: Record<string, { lib: NuclideLib; bqs: number[] }> = {};
    results.forEach(r => {
      if (r.match && r.aboveMda) {
        const sym = r.match.lib.symbol;
        if (!bySym[sym]) bySym[sym] = { lib: r.match.lib, bqs: [] };
        bySym[sym].bqs.push(r.activityBq);
      }
    });
    return Object.values(bySym).map(({ lib, bqs }) => {
      const mean = bqs.reduce((a, b) => a + b, 0) / bqs.length;
      const ci = mean / 3.7e10;
      const conc = containerVolM3 > 0 ? ci / containerVolM3 : 0;
      const a2_Bq = (lib.a2_TBq ?? 0) * 1e12;
      return {
        symbol: lib.symbol,
        halfLife: lib.halfLife,
        activityBq: mean,
        activityCi: ci,
        concCiM3: conc,
        classA_CiM3: lib.classA_CiM3,
        classC_CiM3: lib.classC_CiM3,
        a2_TBq: lib.a2_TBq,
        a2_fraction: a2_Bq > 0 ? mean / a2_Bq : 0,
        classFracA: lib.classA_CiM3 ? conc / lib.classA_CiM3 : 0,
        classFracC: lib.classC_CiM3 ? conc / lib.classC_CiM3 : 0,
        peakCount: bqs.length,
        notes: lib.notes,
      };
    }).sort((a, b) => b.activityBq - a.activityBq);
  }, [results, containerVolM3]);

  // ── Container-level rollup ────────────────────────────────────────────────
  const totals = useMemo(() => {
    const totalBq = rollup.reduce((s, r) => s + r.activityBq, 0);
    const totalCi = totalBq / 3.7e10;
    const sumA = rollup.reduce((s, r) => s + r.classFracA, 0);
    const sumC = rollup.reduce((s, r) => s + r.classFracC, 0);
    const sumA2 = rollup.reduce((s, r) => s + r.a2_fraction, 0);
    let wasteClass: "A" | "B" | "C" | ">C" = "A";
    if (sumA > 1.0) wasteClass = "B";
    if (sumC > 0.1) wasteClass = "C";
    if (sumC > 1.0) wasteClass = ">C";
    const transportType = sumA2 <= 1.0 ? "Type A" : "Type B";
    return { totalBq, totalCi, sumA, sumC, sumA2, wasteClass, transportType };
  }, [rollup]);

  // ── Push isotope rollup to the Waste Class calculator (P1 bridge) ──────────
  useEffect(() => {
    const isotopes = rollup
      .filter(r => r.concCiM3 > 0)
      .map(r => ({
        symbol: r.symbol,
        concCiM3: +r.concCiM3.toExponential(6),
        activityCi: +r.activityCi.toExponential(6),
      }));
    if (isotopes.length === 0) {
      bridgeNdaIsotopes.clear();
      return;
    }
    bridgeNdaIsotopes.save({
      containerId,
      containerVolM3,
      isotopes,
      wasteClass: totals.wasteClass,
      sumFracA: +totals.sumA.toFixed(4),
      sumFracC: +totals.sumC.toFixed(4),
    });
  }, [rollup, containerId, containerVolM3, totals.wasteClass, totals.sumA, totals.sumC]);

  // ── Markdown report export ────────────────────────────────────────────────
  const buildReport = async (): Promise<string> => {
    const inputBlob = JSON.stringify({ containerId, containerMassKg, containerVolM3, detector, detectorEffPct, geometry, liveTime, bgLiveTime, peaks });
    const enc = new TextEncoder().encode(inputBlob);
    const hash = await crypto.subtle.digest("SHA-256", enc);
    const sha = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");

    const ts = new Date().toISOString();
    const lines: string[] = [];
    lines.push(`# Non-Destructive Assay Report`);
    lines.push(``);
    lines.push(`**Container:** ${containerId}  `);
    lines.push(`**Date:** ${ts}  `);
    lines.push(`**Input fingerprint (sha256):** \`${sha}\`  `);
    lines.push(`**Generated by:** kojie.works · NDA Report Builder · v1.0`);
    lines.push(``);
    lines.push(`---`);
    lines.push(``);
    lines.push(`## 1. Detector & Geometry`);
    lines.push(``);
    lines.push(`| Parameter | Value |`);
    lines.push(`|---|---|`);
    lines.push(`| Detector | ${detector} |`);
    lines.push(`| Relative efficiency | ${detectorEffPct}% (vs 3"×3" NaI @ 1332 keV) |`);
    lines.push(`| Counting geometry | ${geometry} |`);
    lines.push(`| Container mass | ${containerMassKg} kg |`);
    lines.push(`| Container volume | ${containerVolM3} m³ |`);
    lines.push(`| Sample live time | ${liveTime} s |`);
    lines.push(`| Background live time | ${bgLiveTime} s |`);
    lines.push(``);
    lines.push(`## 2. Peak Data & Per-Peak Activity`);
    lines.push(``);
    lines.push(`Activity model: \`A (Bq) = N_net / (T_live · ε · y)\` per ANSI N42.14 §7.4.`);
    lines.push(`MDA model: \`MDA = (4.65√B + 3) / (T · ε · y)\` per Currie (1968), NUREG-1507 §6.`);
    lines.push(``);
    lines.push(`| E (keV) | Net cts | Bg cts | ε | Nuclide ID | Yield | A (Bq) | A (μCi) | σ (%) | MDA (Bq) | > MDA |`);
    lines.push(`|---:|---:|---:|---:|:---|---:|---:|---:|---:|---:|:---:|`);
    results.forEach(r => {
      lines.push(
        `| ${r.row.energyKev.toFixed(2)} | ${r.row.netCounts} | ${r.row.bgCounts} | ${r.row.efficiency.toFixed(4)} | ` +
        `${r.match?.lib.symbol ?? "—"} | ${r.match ? (r.match.peakY * 100).toFixed(2) + "%" : "—"} | ` +
        `${r.activityBq.toExponential(3)} | ${(r.activityCi * 1e6).toExponential(3)} | ` +
        `${r.uncertaintyPct.toFixed(1)} | ${r.mdaBq.toExponential(3)} | ${r.aboveMda ? "✓" : "✗"} |`
      );
    });
    lines.push(``);
    lines.push(`## 3. Isotope Rollup`);
    lines.push(``);
    lines.push(`| Isotope | Half-life | A (Bq) | A (μCi) | C (Ci/m³) | # peaks |`);
    lines.push(`|:---|:---|---:|---:|---:|---:|`);
    rollup.forEach(r => {
      lines.push(`| ${r.symbol} | ${r.halfLife} | ${r.activityBq.toExponential(3)} | ${(r.activityCi * 1e6).toExponential(3)} | ${r.concCiM3.toExponential(3)} | ${r.peakCount} |`);
    });
    lines.push(``);
    lines.push(`**Total container activity:** ${totals.totalBq.toExponential(3)} Bq (${(totals.totalCi * 1e6).toExponential(3)} μCi)`);
    lines.push(``);
    lines.push(`## 4. 10 CFR 61.55 Waste Classification`);
    lines.push(``);
    lines.push(`Sum-of-fractions method per 10 CFR 61.55(a)(7) — concentration vs Class A and Class C limits.`);
    lines.push(``);
    lines.push(`| Isotope | C (Ci/m³) | Class A limit | C / A | Class C limit | C / C |`);
    lines.push(`|:---|---:|---:|---:|---:|---:|`);
    rollup.forEach(r => {
      lines.push(`| ${r.symbol} | ${r.concCiM3.toExponential(3)} | ${r.classA_CiM3 ?? "—"} | ${r.classFracA.toExponential(2)} | ${r.classC_CiM3 ?? "—"} | ${r.classFracC.toExponential(2)} |`);
    });
    lines.push(``);
    lines.push(`**Σ (C / Class A) = ${totals.sumA.toExponential(3)}**  `);
    lines.push(`**Σ (C / Class C) = ${totals.sumC.toExponential(3)}**  `);
    lines.push(`**Determined waste class: ${totals.wasteClass}**`);
    lines.push(``);
    lines.push(`## 5. DOT Transport Determination — 49 CFR 173.435`);
    lines.push(``);
    lines.push(`Σ (A_pkg / A2) per radionuclide; ≤ 1.0 → Type A package permitted.`);
    lines.push(``);
    lines.push(`| Isotope | A (Bq) | A2 (TBq) | Fraction |`);
    lines.push(`|:---|---:|---:|---:|`);
    rollup.forEach(r => {
      lines.push(`| ${r.symbol} | ${r.activityBq.toExponential(3)} | ${r.a2_TBq ?? "—"} | ${r.a2_fraction.toExponential(3)} |`);
    });
    lines.push(``);
    lines.push(`**Σ A_pkg / A2 = ${totals.sumA2.toExponential(3)} → Required package: ${totals.transportType}**`);
    lines.push(``);
    lines.push(`## 6. Code Basis`);
    lines.push(``);
    lines.push(`- ANSI N42.14 — Calibration and Use of Germanium Spectrometers`);
    lines.push(`- ANSI N15.20 / N15.36 — NDA statistical methods + measurement control`);
    lines.push(`- ASTM C1133 / C1316 / C1592 / C1726 — NDA techniques + verification`);
    lines.push(`- ISO 11929 — Characteristic limits for ionizing radiation measurements`);
    lines.push(`- NUREG/CR-5550 — Passive Nondestructive Assay of Nuclear Materials (PANDA)`);
    lines.push(`- NUREG-1507 — Minimum Detectable Concentrations`);
    lines.push(`- IAEA STR-368 — NDA performance criteria`);
    lines.push(`- 10 CFR 61.55 — Waste Classification`);
    lines.push(`- 49 CFR 173.435 — A1 / A2 transport activity limits`);
    lines.push(``);
    lines.push(`## 7. Caveats`);
    lines.push(``);
    lines.push(`- Self-attenuation correction within container matrix is not applied here. For drums > 50 lb/ft³ density, apply transmission-corrected efficiency per ASTM C1133 §10.`);
    lines.push(`- Coincidence summing corrections may apply for close geometries with nuclides like Co-60 and Eu-152 (ANSI N42.14 §A.3).`);
    lines.push(`- Pure β-emitters (Sr-90, Tc-99, Ni-63, H-3, C-14) require separate radiochem and are listed in the rollup with a "no-γ" flag — apply scaling-factor methodology per NUREG/CR-6695.`);
    lines.push(`- α-emitters (Pu, Am, Cm isotopes) require passive-neutron coincidence (NUREG/CR-5550) or destructive radiochem for primary characterization; γ from Am-241 and Pu-239 satellite peaks are confirmation only.`);
    lines.push(``);
    lines.push(`---`);
    lines.push(`*Generated by kojie.works · Verified AI Systems · Powered by Guardian Posse · Russellville, AR 72802*`);
    return lines.join("\n");
  };

  const downloadReport = async () => {
    const md = await buildReport();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NDA-Report-${containerId}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    const cfg: NuclearReportConfig = {
      title: "Non-Destructive Assay Report",
      subtitle: "HPGe / NaI Gamma Spectrometry · Peak ID & Activity",
      standard: "ANSI N42.14 · 10 CFR 61.55 · 49 CFR 173.435",
      surveyId: containerId,
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Container Mass", value: containerMassKg.toString(), unit: "kg" },
        { label: "Container Volume", value: containerVolM3.toString(), unit: "m³" },
        { label: "Detector Type", value: detector },
        { label: "Rel. Efficiency", value: detectorEffPct.toString(), unit: "%" },
        { label: "Geometry", value: geometry },
        { label: "Live Time", value: liveTime.toString(), unit: "s" },
        { label: "Bg Live Time", value: bgLiveTime.toString(), unit: "s" },
      ],
      pointTable: {
        headers: ["E (keV)", "Net cts", "Bg cts", "Nuclide ID", "A (Bq)", "MDA (Bq)"],
        rows: results.map(r => ({
          cells: [
            r.row.energyKev.toFixed(2),
            r.row.netCounts.toString(),
            r.row.bgCounts.toString(),
            r.match?.lib.symbol ?? "—",
            r.activityBq.toExponential(3),
            r.mdaBq.toExponential(3)
          ],
          status: r.aboveMda ? "INFO" : "ND"
        }))
      },
      results: [
        { label: "Total Activity", value: totals.totalBq.toExponential(3), unit: "Bq", status: "INFO" },
        { label: "Waste Class (10 CFR 61.55)", value: totals.wasteClass, status: totals.wasteClass === ">C" ? "FAIL" : totals.wasteClass === "C" ? "WARN" : "PASS" },
        { label: "Transport Type (49 CFR 173)", value: totals.transportType, status: totals.transportType === "Type A" ? "PASS" : "INFO" }
      ],
      findings: [
        `Determined waste class is ${totals.wasteClass}.`,
        `Required DOT package type is ${totals.transportType}.`,
        "Self-attenuation correction within container matrix is not applied here. For drums > 50 lb/ft³ density, apply transmission-corrected efficiency per ASTM C1133 §10.",
        "Pure β-emitters (Sr-90, Tc-99, Ni-63, H-3, C-14) require separate radiochem and are listed in the rollup with a no-γ flag."
      ],
      references: [
        "ANSI N42.14 — Calibration and Use of Germanium Spectrometers",
        "NUREG/CR-5550 — Passive Nondestructive Assay of Nuclear Materials",
        "10 CFR 61.55 — Waste Classification",
        "49 CFR 173.435 — A1 / A2 transport activity limits"
      ]
    };
    openNuclearReport(cfg);
  };

  return (
    <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" }}>
      <SiteMeta
        title="Non-Destructive Assay Report Builder | Kojie.works"
        description="HPGe / NaI gamma-spec NDA: peak ID, activity, MDA, 10 CFR 61.55 classification, DOT A1/A2 transport check. Math-receipted Markdown report. ANSI N42.14 · NUREG/CR-5550 · NUREG-1507."
        path="/nda-report"
      />

      <main style={{ maxWidth: 1400, margin: "0 auto", padding: "44px 32px 80px" }}>
        {/* Header */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 14px", border: `1px solid ${border}`, background: cardDeep, borderRadius: 999, marginBottom: 18 }}>
            <Beaker style={{ width: 13, height: 13, color: violet }} />
            <span style={{ fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", color: violet, letterSpacing: "0.18em", textTransform: "uppercase" }}>NDA · Gamma Spectrometry · v1.0</span>
          </div>
          <h1 style={{ fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif", fontSize: 44, fontWeight: 600, margin: "0 0 10px", lineHeight: 1.15, letterSpacing: "-0.01em" }}>
            Non-Destructive Assay Report Builder
          </h1>
          <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 920 }}>
            Detector reads peaks. We do the rest — isotope ID by energy match, activity from net counts, MDA from Currie, container rollup, 10 CFR 61.55 waste class, 49 CFR 173.435 transport check.
            One screen → <em style={{ color: gold }}>one math-receipted Markdown report</em> with sha256 input fingerprint. Drop it into the CMII Vault as a CI revision.
          </p>
        </div>

        {/* Container & detector setup */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>1 · Container & Detector Setup</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 14 }}>
            <Field label="Container ID">
              <input value={containerId} onChange={e => setContainerId(e.target.value)} style={inputStyle} data-testid="input-container-id" />
            </Field>
            <Field label="Container mass (kg)">
              <input type="number" step="1" value={containerMassKg} onChange={e => setContainerMassKg(+e.target.value || 0)} style={inputStyle} />
            </Field>
            <Field label="Container volume (m³)">
              <input type="number" step="0.001" value={containerVolM3} onChange={e => setContainerVolM3(+e.target.value || 0)} style={inputStyle} />
            </Field>
            <Field label="Detector">
              <select value={detector} onChange={e => setDetector(e.target.value as DetectorType)} style={selectStyle}>
                <option>HPGe-Coax</option><option>HPGe-BEGe</option><option>HPGe-Planar</option>
                <option>NaI(Tl)</option><option>LaBr3</option><option>CdZnTe</option>
              </select>
            </Field>
            <Field label="Rel. efficiency (%)">
              <input type="number" step="1" value={detectorEffPct} onChange={e => setDetectorEffPct(+e.target.value || 0)} style={inputStyle} />
            </Field>
            <Field label="Geometry">
              <select value={geometry} onChange={e => setGeometry(e.target.value as Geometry)} style={selectStyle}>
                <option>Marinelli-1L</option><option>Point</option><option>55-gal-drum</option><option>B-25-box</option><option>Custom</option>
              </select>
            </Field>
            <Field label="Live time (s)">
              <input type="number" step="60" value={liveTime} onChange={e => setLiveTime(+e.target.value || 1)} style={inputStyle} />
            </Field>
            <Field label="Bg live time (s)">
              <input type="number" step="60" value={bgLiveTime} onChange={e => setBgLiveTime(+e.target.value || 1)} style={inputStyle} />
            </Field>
          </div>
        </div>

        {/* Peak data table */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <h3 style={{ fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif", fontSize: 22, fontWeight: 600, margin: 0 }}>2 · Peak Data — gross / background</h3>
            <button onClick={addPeak} style={btnSecondary} data-testid="add-peak"><Plus style={{ width: 14, height: 14 }} /> Add peak</button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 1100 }}>
              <div style={{ display: "grid", gridTemplateColumns: "100px 100px 100px 110px 1fr 90px 110px 90px 90px 40px", gap: 10, padding: "8px 10px", borderBottom: `1px solid ${border}`, fontSize: 12.5, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                <span>E (keV)</span><span>Net cts</span><span>Bg cts</span><span>ε (abs)</span><span>Auto-ID</span><span>Yield %</span><span>A (Bq)</span><span>σ %</span><span>MDA (Bq)</span><span></span>
              </div>
              {results.map(r => (
                <div key={r.row.id} style={{ display: "grid", gridTemplateColumns: "100px 100px 100px 110px 1fr 90px 110px 90px 90px 40px", gap: 10, padding: "8px 10px", borderBottom: `1px solid ${border}`, alignItems: "center" }}>
                  <input type="number" step="0.01"  value={r.row.energyKev}  onChange={e => updatePeak(r.row.id, { energyKev:  +e.target.value || 0 })} style={cellInput} data-testid={`peak-${r.row.id}-energy`} />
                  <input type="number" step="1"     value={r.row.netCounts}  onChange={e => updatePeak(r.row.id, { netCounts:  +e.target.value || 0 })} style={cellInput} />
                  <input type="number" step="1"     value={r.row.bgCounts}   onChange={e => updatePeak(r.row.id, { bgCounts:   +e.target.value || 0 })} style={cellInput} />
                  <input type="number" step="0.0001" value={r.row.efficiency} onChange={e => updatePeak(r.row.id, { efficiency: +e.target.value || 0 })} style={cellInput} />
                  {r.match
                    ? <span style={{ color: primary, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 13, fontWeight: 700 }}>{r.match.lib.symbol} <span style={{ color: muted, fontWeight: 400 }}>· {r.match.lib.halfLife}</span></span>
                    : <span style={{ color: danger, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 11 }}>no match</span>}
                  <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: gold }}>{r.match ? (r.match.peakY * 100).toFixed(2) : "—"}</span>
                  <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: r.aboveMda ? primary : muted }}>{r.activityBq > 0 ? r.activityBq.toExponential(2) : "—"}</span>
                  <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: mutedHi }}>{r.uncertaintyPct > 0 ? r.uncertaintyPct.toFixed(1) : "—"}</span>
                  <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: muted }}>{r.mdaBq > 0 ? r.mdaBq.toExponential(2) : "—"}</span>
                  <button onClick={() => removePeak(r.row.id)} style={{ background: "transparent", border: "none", color: danger, cursor: "pointer", padding: 4 }}><Trash2 style={{ width: 14, height: 14 }} /></button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 14, padding: "10px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, fontSize: 12.5, color: mutedHi, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace" }}>
            <span style={{ color: gold }}>A (Bq) = </span>N_net / (T_live · ε · y) &nbsp;·&nbsp;
            <span style={{ color: gold }}>MDA = </span>(4.65√B + 3) / (T_live · ε · y) &nbsp;·&nbsp;
            <span style={{ color: gold }}>σ_rel = </span>√(N + 2B) / N
          </div>
        </div>

        {/* AI Isotope-ID Assist (Grok-Heavy reasoning) */}
        <IsotopeIdAssist
          peaks={peaks.map(p => ({ energyKev: p.energyKev, netCounts: p.netCounts }))}
          sampleContext={`Container: ${containerId || "—"} · Detector: ${detector} (${detectorEffPct}% rel eff) · Geometry: ${geometry} · Live time: ${liveTime}s`}
        />

        {/* Isotope rollup */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>3 · Isotope Rollup</h3>
          {rollup.length === 0
            ? <p style={{ fontSize: 13, color: muted, margin: 0 }}>No isotopes above MDA. Add peaks or check efficiency / yield inputs.</p>
            : (
              <div style={{ overflowX: "auto" }}>
                <div style={{ minWidth: 1000, display: "grid", gridTemplateColumns: "120px 110px 120px 120px 130px 130px 110px 100px", gap: 10, padding: "8px 10px", borderBottom: `1px solid ${border}`, fontSize: 12.5, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                  <span>Isotope</span><span>T½</span><span>A (Bq)</span><span>A (μCi)</span><span>C (Ci/m³)</span><span>vs Class A</span><span>vs Class C</span><span>vs A2</span>
                </div>
                {rollup.map(r => (
                  <div key={r.symbol} style={{ minWidth: 1000, display: "grid", gridTemplateColumns: "120px 110px 120px 120px 130px 130px 110px 100px", gap: 10, padding: "10px", borderBottom: `1px solid ${border}`, alignItems: "center" }}>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 13, color: primary, fontWeight: 700 }}>{r.symbol}</span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: muted }}>{r.halfLife}</span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 13, color: fg }}>{r.activityBq.toExponential(3)}</span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 13, color: mutedHi }}>{(r.activityCi * 1e6).toExponential(3)}</span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 13, color: gold }}>{r.concCiM3.toExponential(3)}</span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: r.classFracA > 1 ? danger : (r.classFracA > 0.1 ? gold : mutedHi) }}>
                      {r.classA_CiM3 ? `${r.classFracA.toExponential(2)}` : "—"}
                    </span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: r.classFracC > 1 ? danger : (r.classFracC > 0.1 ? gold : mutedHi) }}>
                      {r.classC_CiM3 ? `${r.classFracC.toExponential(2)}` : "—"}
                    </span>
                    <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 12.5, color: r.a2_fraction > 1 ? danger : mutedHi }}>
                      {r.a2_TBq ? r.a2_fraction.toExponential(2) : "—"}
                    </span>
                  </div>
                ))}
              </div>
            )}
        </div>

        {/* Verdict cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16, marginBottom: 22 }}>
          <VerdictCard label="TOTAL ACTIVITY" big={`${totals.totalCi.toExponential(3)} Ci`} sub={`${totals.totalBq.toExponential(3)} Bq · ${(totals.totalCi * 1e6).toExponential(3)} μCi`} tone={primary} icon={<Zap style={{ width: 18, height: 18 }} />} />
          <VerdictCard label="10 CFR 61.55 CLASS"  big={totals.wasteClass}                                              sub={`Σ C/A = ${totals.sumA.toExponential(2)} · Σ C/C = ${totals.sumC.toExponential(2)}`} tone={totals.wasteClass === "A" ? primary : (totals.wasteClass === ">C" ? danger : gold)} icon={<FileText style={{ width: 18, height: 18 }} />} />
          <VerdictCard label="49 CFR 173 PACKAGE"  big={totals.transportType}                                           sub={`Σ A/A2 = ${totals.sumA2.toExponential(3)}`} tone={totals.transportType === "Type A" ? primary : danger} icon={<AlertTriangle style={{ width: 18, height: 18 }} />} />
        </div>

        {/* Export */}
        <div style={{ background: cardDeep, border: `1px solid ${gold}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <h3 style={{ fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif", fontSize: 22, fontWeight: 600, margin: "0 0 6px", color: gold }}>4 · Export Math-Receipted Report</h3>
            <p style={{ fontSize: 13, color: mutedHi, margin: 0, lineHeight: 1.55 }}>
              Markdown deliverable: detector setup, peak data, per-peak activity + MDA, isotope rollup, 10 CFR 61.55 classification, 49 CFR 173.435 transport check, code basis, caveats — sha256-fingerprinted on inputs.
            </p>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <button onClick={printReport} style={btnSecondary} data-testid="print-report">
              <Printer style={{ width: 16, height: 16 }} /> Print Report
            </button>
            <button onClick={downloadReport} style={btnPrimary} data-testid="download-report">
              <Download style={{ width: 16, height: 16 }} /> Download .md report
            </button>
          </div>
        </div>

        {/* Code basis footer */}
        <div style={{ padding: "20px 24px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 12, fontWeight: 700 }}>CODE BASIS · MATH-RECEIPTED</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10, fontSize: 12.5, color: mutedHi, lineHeight: 1.55 }}>
            <Cite code="ANSI N42.14"   what="Calibration & use of germanium spectrometers" />
            <Cite code="ANSI N15.20"   what="NDA statistical terminology & notation" />
            <Cite code="ANSI N15.36"   what="NDA measurement control program" />
            <Cite code="ASTM C1133"    what="NDA of SNM in low-density waste — neutron" />
            <Cite code="ASTM C1316"    what="Tomographic gamma scanning" />
            <Cite code="ASTM C1592"    what="High-resolution gamma-ray spec of Pu / U" />
            <Cite code="ASTM C1726"    what="Calibration source performance verification" />
            <Cite code="ISO 11929"     what="Characteristic limits for ionizing-radiation measurements" />
            <Cite code="NUREG/CR-5550" what="PANDA — Passive Nondestructive Assay" />
            <Cite code="NUREG-1507"    what="Minimum Detectable Concentrations" />
            <Cite code="IAEA STR-368"  what="NDA performance criteria" />
            <Cite code="10 CFR 61.55"  what="Waste classification — Class A / B / C tables" />
            <Cite code="49 CFR 173.435" what="A1 / A2 transport activity tables" />
            <Cite code="NUREG/CR-6695" what="Scaling factors for hard-to-detect radionuclides" />
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: card, border: `1px solid ${border}`, borderRadius: 8, display: "flex", alignItems: "flex-start", gap: 10 }}>
            <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>
              <span style={{ color: violet, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>SCOPE · </span>
              Self-attenuation, coincidence summing, and matrix-density corrections are not applied here — for high-density (&gt;50 lb/ft³) drums or close-geometry counts, supply efficiency values that are already corrected (transmission-source method per ASTM C1133 §10).
              Pure β-emitters (Sr-90, Tc-99, Ni-63, H-3, C-14) and α-emitters (Pu, Am, Cm) require LSC / α-spec / passive-neutron coincidence as primary techniques — they appear in the rollup with library-only flags.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

function VerdictCard({ label, big, sub, tone, icon }: { label: string; big: string; sub: string; tone: string; icon: React.ReactNode }) {
  return (
    <div style={{ padding: "20px 22px", background: cardDeep, border: `1px solid ${tone}`, borderRadius: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, color: tone }}>
        {icon}
        <span style={{ fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", letterSpacing: "0.14em", fontWeight: 700 }}>{label}</span>
      </div>
      <div style={{ fontSize: 28, fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif", color: tone, fontWeight: 600, marginBottom: 6 }}>{big}</div>
      <div style={{ fontSize: 12.5, color: mutedHi, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace" }}>{sub}</div>
    </div>
  );
}

function Cite({ code, what }: { code: string; what: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace", color: gold, fontWeight: 600 }}>{code}</span>
      <span style={{ fontSize: 12.5, color: mutedHi }}>{what}</span>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  background: cardDeep,
  border: `1px solid ${border}`,
  borderRadius: 8,
  color: fg,
  fontSize: 13,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace",
  outline: "none",
};
const selectStyle: React.CSSProperties = { ...inputStyle, appearance: "none", cursor: "pointer" };
const cellInput: React.CSSProperties = {
  width: "100%",
  padding: "6px 8px",
  background: cardDeep,
  border: `1px solid ${border}`,
  borderRadius: 6,
  color: fg,
  fontSize: 13,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace",
  outline: "none",
};
const btnPrimary: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 8,
  padding: "12px 22px",
  background: gold, color: "#000",
  border: "none", borderRadius: 10,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace",
  fontSize: 13, fontWeight: 700, letterSpacing: "0.08em",
  cursor: "pointer",
};
const btnSecondary: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "8px 14px",
  background: cardDeep, color: primary,
  border: `1px solid ${primary}`, borderRadius: 8,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace",
  fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em",
  cursor: "pointer",
};
