/**
 * Lead-on-Pipe & Lead-on-Pump Load Calculator
 *
 * Bridges the RadCon ↔ General Engineering disconnect.
 * RadCon hangs lead. The pipe / pump / equipment underneath has to carry it.
 * This tool tells you whether it can — and if not, where the hangers go.
 *
 * Mode 1 — Pipe Span: distributed or point lead load on horizontal Sched 40/80
 *          carbon steel pipe. Computes max span by ASME B31.1 §104.8.1 sustained
 *          stress AND by B31.1 Table 121.5 suggested span (governing = lesser).
 *          Returns hanger count for a run length and per-hanger rod size from
 *          MSS SP-58 Type 1 carbon steel rod allowables.
 *
 * Mode 2 — Pump Nozzle: point lead weight at moment arm. Computes applied force
 *          and moment vs API 610 11th ed Table 5 allowables for top nozzles.
 *
 * Codes:
 *   ASME B31.1 §104.8.1 — Sustained loads (σ ≤ S_h)
 *   ASME B31.1 Table 121.5 — Suggested Maximum Pipe Support Spacing
 *   ASME B31.3 §320.2 — Process piping sustained stress (parallel methodology)
 *   MSS SP-58  — Pipe Hangers and Supports — Materials, Design, Manufacture
 *   MSS SP-69  — Pipe Hangers and Supports — Selection and Application
 *   MSS SP-89  — Pipe Hangers and Supports — Fabrication and Installation
 *   API 610 11th ed Table 5 — Allowable nozzle forces and moments (centrifugal pumps)
 *   ASME B36.10M — Welded and Seamless Wrought Steel Pipe (dimensions)
 *   ASME B&PV II-D Table 1A — Allowable stresses (A106 Gr B = 17,500 psi @ ≤400°F)
 */
import { useState, useMemo } from "react";
import { Wrench, AlertTriangle, CheckCircle2, Info, Anchor, Cog, Download, Activity, Shield } from "lucide-react";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import LeadOnPipeAIPanel from "@/components/LeadOnPipeAIPanel";
import { Explainer, JargonTip, fmt } from "@workspace/brand-tokens";

// ── Aesthetic tokens (locked) ────────────────────────────────────────────────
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

import { bridgeHangerSchedule } from "@/lib/calcDataBridge";

// ── ASME B36.10M pipe dimensions + section properties ────────────────────────
// Source: ASME B36.10M-2018 Welded and Seamless Wrought Steel Pipe

interface PipeProps {
  nps: number;       // nominal pipe size (in)
  od: number;        // outside diameter (in)
  wall40: number;    // sched 40 wall (in)
  wt40: number;      // sched 40 weight empty (lb/ft)
  z40: number;       // sched 40 section modulus (in³)
  i40: number;       // sched 40 moment of inertia (in⁴)
  wall80: number;    // sched 80 wall
  wt80: number;
  z80: number;
  i80: number;
  span_water: number; // ASME B31.1 Table 121.5 max span — water service (ft)
  span_vapor: number; // ASME B31.1 Table 121.5 max span — gas/vapor service (ft)
}

const PIPES: PipeProps[] = [
  { nps: 1,    od: 1.315,  wall40: 0.133, wt40: 1.68,  z40: 0.133, i40: 0.087,  wall80: 0.179, wt80: 2.17,  z80: 0.161, i80: 0.106, span_water: 7,  span_vapor: 9  },
  { nps: 1.5,  od: 1.900,  wall40: 0.145, wt40: 2.72,  z40: 0.326, i40: 0.310,  wall80: 0.200, wt80: 3.63,  z80: 0.412, i80: 0.391, span_water: 9,  span_vapor: 12 },
  { nps: 2,    od: 2.375,  wall40: 0.154, wt40: 3.65,  z40: 0.561, i40: 0.666,  wall80: 0.218, wt80: 5.02,  z80: 0.731, i80: 0.868, span_water: 10, span_vapor: 13 },
  { nps: 3,    od: 3.500,  wall40: 0.216, wt40: 7.58,  z40: 1.724, i40: 3.017,  wall80: 0.300, wt80: 10.25, z80: 2.225, i80: 3.894, span_water: 12, span_vapor: 15 },
  { nps: 4,    od: 4.500,  wall40: 0.237, wt40: 10.79, z40: 3.214, i40: 7.233,  wall80: 0.337, wt80: 14.98, z80: 4.271, i80: 9.610, span_water: 14, span_vapor: 17 },
  { nps: 6,    od: 6.625,  wall40: 0.280, wt40: 18.97, z40: 8.498, i40: 28.14,  wall80: 0.432, wt80: 28.57, z80: 12.22, i80: 40.49, span_water: 17, span_vapor: 21 },
  { nps: 8,    od: 8.625,  wall40: 0.322, wt40: 28.55, z40: 16.81, i40: 72.49,  wall80: 0.500, wt80: 43.39, z80: 24.51, i80: 105.7, span_water: 19, span_vapor: 24 },
  { nps: 10,   od: 10.75,  wall40: 0.365, wt40: 40.48, z40: 29.90, i40: 160.7,  wall80: 0.594, wt80: 64.43, z80: 46.42, i80: 244.8, span_water: 22, span_vapor: 28 },
  { nps: 12,   od: 12.75,  wall40: 0.406, wt40: 53.52, z40: 43.77, i40: 279.3,  wall80: 0.688, wt80: 88.63, z80: 71.07, i80: 453.3, span_water: 23, span_vapor: 30 },
  { nps: 14,   od: 14.00,  wall40: 0.438, wt40: 63.44, z40: 55.32, i40: 372.8,  wall80: 0.750, wt80: 106.13,z80: 90.74, i80: 652.0, span_water: 25, span_vapor: 32 },
  { nps: 16,   od: 16.00,  wall40: 0.500, wt40: 82.77, z40: 80.66, i40: 624.4,  wall80: 0.844, wt80: 136.61,z80: 130.85,i80: 1156,  span_water: 27, span_vapor: 34 },
  { nps: 18,   od: 18.00,  wall40: 0.562, wt40: 104.67,z40: 110.7, i40: 1053,   wall80: 0.938, wt80: 170.92,z80: 178.1, i80: 1893,  span_water: 28, span_vapor: 36 },
  { nps: 20,   od: 20.00,  wall40: 0.594, wt40: 123.11,z40: 144.5, i40: 1457,   wall80: 1.031, wt80: 208.87,z80: 235.3, i80: 2772,  span_water: 30, span_vapor: 38 },
  { nps: 24,   od: 24.00,  wall40: 0.688, wt40: 171.29,z40: 250.7, i40: 3422,   wall80: 1.219, wt80: 296.36,z80: 410.7, i80: 6770,  span_water: 32, span_vapor: 40 },
];

// ── MSS SP-58 Type 1 carbon steel hanger rod allowable loads ─────────────────
// Source: MSS SP-58-2018 Table 3 — Threaded carbon steel rod, 650°F max
const RODS = [
  { dia: '3/8"',   maxLoad: 730  },
  { dia: '1/2"',   maxLoad: 1130 },
  { dia: '5/8"',   maxLoad: 1810 },
  { dia: '3/4"',   maxLoad: 2710 },
  { dia: '7/8"',   maxLoad: 3770 },
  { dia: '1"',     maxLoad: 4960 },
  { dia: '1-1/4"', maxLoad: 8000 },
];

// ── Hilti Kwik Bolt TZ — concrete-anchor tension allowables (simplified) ─────
// Source: ICC-ES ESR-1917 (Kwik Bolt TZ in cracked normal-weight concrete)
// Values are tension allowable T_allow (lb) at nominal embedment, f'c=4000 psi,
// edge distance ≥ critical edge distance, no group reduction. Engineer must
// verify embedment, edge distance, group, seismic factor (often 0.75×) per the
// active ESR. These are baseline values for a single anchor at its lower-bound
// allowable — conservative for a screening check, NOT a final design value.
interface AnchorAllow {
  size: string;     // anchor diameter
  embed: number;    // standard embedment (in)
  T_allow: number;  // tension allowable (lb) — cracked concrete, f'c 4000 psi
  V_allow: number;  // shear allowable (lb) — cracked concrete, f'c 4000 psi
}
const ANCHORS: AnchorAllow[] = [
  { size: '3/8"',  embed: 2.50, T_allow: 720,  V_allow: 1450 },
  { size: '1/2"',  embed: 3.25, T_allow: 1310, V_allow: 2480 },
  { size: '5/8"',  embed: 4.00, T_allow: 2030, V_allow: 3680 },
  { size: '3/4"',  embed: 4.75, T_allow: 2950, V_allow: 5290 },
  { size: '7/8"',  embed: 5.50, T_allow: 3920, V_allow: 6940 },
  { size: '1"',    embed: 6.25, T_allow: 5180, V_allow: 8830 },
];

// ── API 610 11th ed Table 5 — Allowable nozzle forces & moments ──────────────
// Centrifugal pumps, top nozzle (most restrictive case shown).
// Engineer must verify final pump-vendor data sheet allowables.
interface NozzleAllow {
  nps: number;
  Fy: number;       // vertical force (lb) — primary axis for hanging weight
  M_total: number;  // resultant moment (ft-lb) — conservative single-axis check
}
const NOZZLES: NozzleAllow[] = [
  { nps: 2,  Fy: 240,   M_total: 170  },
  { nps: 3,  Fy: 400,   M_total: 440  },
  { nps: 4,  Fy: 580,   M_total: 820  },
  { nps: 6,  Fy: 940,   M_total: 1940 },
  { nps: 8,  Fy: 1300,  M_total: 3460 },
  { nps: 10, Fy: 1640,  M_total: 5180 },
];

// Lead density: 0.41 lb/in³ = 708 lb/ft³
const LEAD_DENSITY_LB_IN3 = 0.41;

// Water density inside pipe: 62.4 lb/ft³ ÷ 1728 = 0.0361 lb/in³
const WATER_DENSITY_LB_IN3 = 62.4 / 1728;

type Mode = "pipe" | "pump";
type Schedule = "40" | "80";
type Service = "water" | "dry" | "vapor";
type LeadInputMode = "thickness" | "lbft" | "point";

export default function LeadOnPipeCalculator() {
  trackCalcUse("lead-on-pipe-calculator");

  const [mode, setMode] = useState<Mode>("pipe");

  // ── Pipe Span inputs ──────────────────────────────────────────────────────
  const [npsIdx, setNpsIdx] = useState(5);             // default 6"
  const [schedule, setSchedule] = useState<Schedule>("40");
  const [service, setService] = useState<Service>("water");
  const [insulation, setInsulation] = useState(0);     // lb/ft
  const [leadMode, setLeadMode] = useState<LeadInputMode>("thickness");
  const [leadThickness, setLeadThickness] = useState(0.5); // in (sheet wrap)
  const [leadLbFt, setLeadLbFt] = useState(50);         // distributed lb/ft
  const [pointWeight, setPointWeight] = useState(50);   // lb per discrete weight
  const [pointSpacing, setPointSpacing] = useState(2);  // ft between weights
  const [runLength, setRunLength] = useState(40);       // ft
  const [allowableStress, setAllowableStress] = useState(17500); // psi

  // ── Beam / serviceability options ─────────────────────────────────────────
  const [continuousBeam, setContinuousBeam] = useState(false); // false = simply supported (M=wL²/8); true = continuous (M=wL²/10)
  const [deflLimitDenom, setDeflLimitDenom] = useState(240);   // L/240 industrial baseline; 360 for instrument piping

  // ── Seismic (ASCE 7-22 §13.3.1) — Fp on each hanger ───────────────────────
  const [includeSeismic, setIncludeSeismic] = useState(false);
  const [sds, setSds] = useState(0.50);    // Design spectral acceleration
  const [ip,  setIp ] = useState(1.50);    // Importance factor (1.5 nuclear)
  const [rp,  setRp ] = useState(4.5);     // Component response factor (piping support)
  const [ap,  setAp ] = useState(1.0);     // Component amplification (rigid)
  const [zh,  setZh ] = useState(0.5);     // z/h ratio (height in structure)

  // ── Concrete anchor check ─────────────────────────────────────────────────
  const [includeAnchor, setIncludeAnchor] = useState(false);
  const [anchorIdx, setAnchorIdx] = useState(2);  // 5/8" KBTZ default
  const [seismicAnchorReduction, setSeismicAnchorReduction] = useState(true); // ESR 0.75× factor in SDC C+

  // ── Free-text field notes for AI reviewer (sanitized server-side) ─────────
  const [fieldNotes, setFieldNotes] = useState("");

  // ── Pump Nozzle inputs ────────────────────────────────────────────────────
  const [pumpNpsIdx, setPumpNpsIdx] = useState(3);     // default 6"
  const [pumpLeadWeight, setPumpLeadWeight] = useState(50); // lb
  const [pumpMomentArm, setPumpMomentArm] = useState(12);   // in from flange face

  const pipe = PIPES[npsIdx];
  const wall = schedule === "40" ? pipe.wall40 : pipe.wall80;
  const wtPipe = schedule === "40" ? pipe.wt40 : pipe.wt80;
  const Z = schedule === "40" ? pipe.z40 : pipe.z80;
  const I = schedule === "40" ? pipe.i40 : pipe.i80;

  // ── Pipe span calculation ─────────────────────────────────────────────────
  const calc = useMemo(() => {
    // Media weight (fluid inside pipe)
    const id = pipe.od - 2 * wall;
    const innerArea = Math.PI * Math.pow(id / 2, 2); // in²
    const wtMedia = service === "water" ? innerArea * 12 * WATER_DENSITY_LB_IN3 : 0; // lb/ft

    // Lead distributed weight — three input modes
    let wtLead = 0;
    if (leadMode === "thickness") {
      // Lead sheet wrapped uniformly: annular cylinder of lead
      // W (lb/ft) = π·((D/2+t)² − (D/2)²)·12·ρ_lead
      const annularArea = Math.PI * (Math.pow(pipe.od / 2 + leadThickness, 2) - Math.pow(pipe.od / 2, 2));
      wtLead = annularArea * 12 * LEAD_DENSITY_LB_IN3;
    } else if (leadMode === "lbft") {
      wtLead = leadLbFt;
    } else {
      // Discrete weights — convert to equivalent distributed
      wtLead = pointWeight / pointSpacing;
    }

    const wTotal = wtPipe + wtMedia + insulation + wtLead; // lb/ft

    // ASME B31.1 §104.8.1 sustained stress — beam moment factor
    //   simply supported : M_max = w·L²/8   (conservative single span)
    //   continuous (≥3sp): M_max = w·L²/10  (per AISC continuous beam)
    // L_stress = √(M_factor·σ_allow·Z / (12·w))   factor 12 → lb·ft → lb·in
    const M_factor = continuousBeam ? 10 : 8;
    const L_stress = wTotal > 0 ? Math.sqrt((M_factor * allowableStress * Z) / (12 * wTotal)) : 0;

    // ASME B31.1 Table 121.5 suggested max span (governs when stress allows more)
    const L_table = service === "vapor" ? pipe.span_vapor : pipe.span_water;

    // Governing = the lesser
    const L_governing = Math.min(L_stress, L_table);

    // Number of hangers along the run (n+1 for n spans)
    const numSpans = Math.ceil(runLength / L_governing);
    const numHangers = numSpans + 1;
    const actualSpacing = runLength / numSpans;

    // Per-hanger load (vertical static)
    const perHangerLoad = wTotal * actualSpacing;

    // Pick MSS SP-58 rod size
    const rod = RODS.find(r => r.maxLoad >= perHangerLoad) ?? RODS[RODS.length - 1];
    const rodOK = rod.maxLoad >= perHangerLoad;
    const rodUtil = perHangerLoad / rod.maxLoad;

    // Deflection at midspan
    //   simply supported : δ = 5·w·L⁴ / (384·E·I)
    //   continuous       : δ = 1·w·L⁴ / (185·E·I)  (interior span, AISC)
    const E = 29e6;
    const wIn = wTotal / 12;
    const Lin = actualSpacing * 12;
    const deflection = continuousBeam
      ? (wIn * Math.pow(Lin, 4)) / (185 * E * I)
      : (5 * wIn * Math.pow(Lin, 4)) / (384 * E * I);
    const deflectionAllow = Lin / deflLimitDenom;          // L/n
    const deflectionUtil  = deflectionAllow > 0 ? deflection / deflectionAllow : 0;
    const deflectionOK    = deflectionUtil <= 1.0;

    // Stress utilization at governing span (uses same M_factor)
    const M_actual = wTotal * Math.pow(actualSpacing, 2) / M_factor * 12; // lb·in
    const sigma_actual = M_actual / Z;
    const stressUtil = sigma_actual / allowableStress;

    // Seismic Fp per ASCE 7-22 §13.3.1 (component force)
    //   Fp = 0.4·a_p·S_DS·W_p·(1 + 2·z/h) / (R_p / I_p)
    //   bounded:  0.3·S_DS·I_p·W_p ≤ Fp ≤ 1.6·S_DS·I_p·W_p
    let Fp = 0;
    let FpHorizUtil = 0; // ratio against rod tension (vector combo simplified to vertical Wp·sqrt(1+f²))
    if (includeSeismic && rp > 0) {
      const FpRaw  = 0.4 * ap * sds * perHangerLoad * (1 + 2 * zh) / (rp / ip);
      const FpMin  = 0.3 * sds * ip * perHangerLoad;
      const FpMax  = 1.6 * sds * ip * perHangerLoad;
      Fp = Math.min(Math.max(FpRaw, FpMin), FpMax);
      // Combined demand (treat Fp as transverse): T_demand = Wp·√(1 + (Fp/Wp)²)
      const combined = perHangerLoad * Math.sqrt(1 + Math.pow(Fp / perHangerLoad, 2));
      FpHorizUtil = combined / rod.maxLoad;
    }

    // Concrete anchor capacity (Hilti KBTZ baseline)
    const anchor = ANCHORS[anchorIdx];
    const anchorSeismicFactor = (includeSeismic && seismicAnchorReduction) ? 0.75 : 1.0;
    const anchor_T_allow = anchor.T_allow * anchorSeismicFactor;
    const anchor_V_allow = anchor.V_allow * anchorSeismicFactor;
    const anchorTRatio = perHangerLoad / anchor_T_allow;
    const anchorVRatio = includeSeismic ? Fp / anchor_V_allow : 0;
    // Combined T+V interaction per ESR-1917 §4.1.4 (5/3 power form)
    // Interaction per ACI 318-19 §17.8.3 / ESR-1917: (T/Ta)^(5/3) + (V/Va)^(5/3) ≤ 1.0
    // (The linear alternative (T/Ta + V/Va) ≤ 1.2 is permitted only when each
    // component ratio ≤ 0.2 — narrow case, not used here. We take the 5/3 form,
    // which is the broader-applicability conservative check.)
    const anchorInteraction = Math.pow(anchorTRatio, 5/3) + Math.pow(anchorVRatio, 5/3);
    const anchorOK = includeAnchor ? (anchorTRatio <= 1.0 && anchorVRatio <= 1.0 && anchorInteraction <= 1.0) : true;

    return {
      wtPipe, wtMedia, wtLead, wTotal,
      L_stress, L_table, L_governing,
      numSpans, numHangers, actualSpacing,
      perHangerLoad, rod, rodOK, rodUtil,
      deflection, deflectionAllow, deflectionUtil, deflectionOK,
      sigma_actual, stressUtil,
      M_factor,
      Fp, FpHorizUtil,
      anchor, anchor_T_allow, anchor_V_allow,
      anchorTRatio, anchorVRatio, anchorInteraction, anchorOK, anchorSeismicFactor,
    };
  }, [pipe, wall, wtPipe, Z, I, service, insulation, leadMode, leadThickness, leadLbFt,
      pointWeight, pointSpacing, runLength, allowableStress,
      continuousBeam, deflLimitDenom,
      includeSeismic, sds, ip, rp, ap, zh,
      includeAnchor, anchorIdx, seismicAnchorReduction]);

  // ── Pump nozzle calculation ───────────────────────────────────────────────
  const nozzle = NOZZLES[pumpNpsIdx];
  const pumpCalc = useMemo(() => {
    const Fy = pumpLeadWeight; // lb (vertical hanging weight)
    const M = pumpLeadWeight * pumpMomentArm / 12; // lb·in → lb·ft
    const Fy_ratio = Fy / nozzle.Fy;
    const M_ratio = M / nozzle.M_total;
    // API 610 §5.6.1 — sum-of-ratios criterion (must be ≤ 2.0; each component ≤ 1.0)
    const sumRatios = Fy_ratio + M_ratio;
    const passes = Fy_ratio <= 1.0 && M_ratio <= 1.0 && sumRatios <= 2.0;
    return { Fy, M, Fy_ratio, M_ratio, sumRatios, passes };
  }, [pumpLeadWeight, pumpMomentArm, nozzle]);

  // ── Markdown export with sha256 receipt ────────────────────────────────────
  async function sha256Hex(input: string): Promise<string> {
    const buf = new TextEncoder().encode(input);
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  function downloadFile(name: string, body: string) {
    const blob = new Blob([body], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
  // ── Hanger Schedule CSV export (MSS SP-69 field deliverable, P3) ──────────
  function downloadHangerScheduleCsv() {
    const ts = new Date().toISOString();
    const fpRatio = calc.Fp / Math.max(calc.perHangerLoad, 1);
    const seismicBracing = includeSeismic && fpRatio > 0.10;
    const anchorTxt = includeAnchor ? `${calc.anchor.size} KBTZ embed ${calc.anchor.embed}"` : "Per design";

    const header = [
      "hanger_id", "station_ft", "rod_size_in", "rod_cap_lb",
      "per_hanger_load_lb", "rod_util_pct", "anchor", "mss_reference", "seismic_brace_required",
    ];
    const rows: string[][] = [header];
    for (let i = 0; i < calc.numHangers; i++) {
      const station = +(i * calc.actualSpacing).toFixed(2);
      rows.push([
        `HGR-${String(i + 1).padStart(3, "0")}`,
        station.toString(),
        calc.rod.dia,
        calc.rod.maxLoad.toString(),
        calc.perHangerLoad.toFixed(0),
        (calc.rodUtil * 100).toFixed(1),
        anchorTxt,
        "MSS SP-58 Tbl 3 / SP-69",
        seismicBracing ? "YES (MSS SP-127)" : "NO",
      ]);
    }
    const csv = [
      `# Lead-on-Pipe Hanger Schedule — generated ${ts}`,
      `# Pipe: NPS ${pipe.nps}" Sch ${schedule} · Run: ${runLength} ft · Service: ${service}`,
      `# Code basis: ASME B31.1 §104.8.1 · MSS SP-58 Tbl 3 · MSS SP-69 / SP-89 / SP-127 · ASCE 7-22 §13.3.1`,
      `# Tool: kojie.works · Lead-on-Pipe Calculator`,
      ...rows.map(r => r.map(v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(",")),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hanger-schedule-${pipe.nps}in-Sch${schedule}-${ts.slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);

    bridgeHangerSchedule.save({
      pipeNps: pipe.nps,
      schedule,
      runLengthFt: runLength,
      numHangers: calc.numHangers,
      actualSpacingFt: +calc.actualSpacing.toFixed(2),
      perHangerLoadLb: +calc.perHangerLoad.toFixed(0),
      rodSize: calc.rod.dia,
      rodCapLb: calc.rod.maxLoad,
      rodUtilPct: +(calc.rodUtil * 100).toFixed(1),
      anchorSize: includeAnchor ? calc.anchor.size : null,
      seismicBracingRequired: seismicBracing,
    });
  }

  async function downloadPipeReport() {
    const ts = new Date().toISOString();
    const leadDesc = leadMode === "thickness" ? `${leadThickness}" sheet wrap`
                   : leadMode === "lbft"      ? `${leadLbFt} lb/ft distributed`
                                              : `${pointWeight} lb @ ${pointSpacing} ft spacing`;
    const body =
`# Lead-on-Pipe Shielding Load Report
**Generated:** ${ts}
**Tool:** kojie.works · /lead-on-pipe-calculator
**Mode:** Pipe Span (ASME B31.1)

## Inputs
| Parameter | Value |
|---|---|
| Pipe | NPS ${pipe.nps}" Sch ${schedule} (OD ${pipe.od}", wall ${wall}") |
| Service | ${service.toUpperCase()} |
| Insulation | ${insulation} lb/ft |
| Lead | ${leadDesc} |
| Run length | ${runLength} ft |
| Allowable stress S_h | ${allowableStress} psi |
| Beam model | ${continuousBeam ? "Continuous (M = wL²/10)" : "Simply-supported (M = wL²/8)"} |
| Deflection limit | L/${deflLimitDenom} |
| Seismic | ${includeSeismic ? `ON · S_DS=${sds} · I_p=${ip} · R_p=${rp} · a_p=${ap} · z/h=${zh}` : "OFF"} |
| Anchor check | ${includeAnchor ? `ON · ${calc.anchor.size} KBTZ embed ${calc.anchor.embed}"${calc.anchorSeismicFactor < 1 ? " · 0.75× seismic" : ""}` : "OFF"} |

## Loads (lb/ft)
| Component | Weight |
|---|---|
| Pipe (Sch ${schedule}) | ${calc.wtPipe.toFixed(2)} |
| Media (water in pipe) | ${calc.wtMedia.toFixed(2)} |
| Insulation | ${insulation.toFixed(2)} |
| Lead | ${calc.wtLead.toFixed(2)} |
| **TOTAL** | **${calc.wTotal.toFixed(2)}** |

## Span Analysis
| Source | Span (ft) |
|---|---|
| Stress (B31.1 §104.8.1, M = wL²/${calc.M_factor}) | ${calc.L_stress.toFixed(2)} |
| Table (B31.1 Table 121.5) | ${calc.L_table.toFixed(2)} |
| **GOVERNING (lesser)** | **${calc.L_governing.toFixed(2)}** |

## Hanger Plan — ${runLength} ft of run
- **Spans:** ${calc.numSpans}
- **Hangers:** ${calc.numHangers}
- **Actual spacing:** ${calc.actualSpacing.toFixed(2)} ft
- **Per-hanger load:** ${calc.perHangerLoad.toFixed(0)} lb
- **MSS SP-58 rod:** ⌀ ${calc.rod.dia} (cap ${calc.rod.maxLoad} lb · util ${(calc.rodUtil * 100).toFixed(1)}%)
- **Stress utilization:** ${(calc.stressUtil * 100).toFixed(1)}% of S_h${calc.stressUtil <= 1 ? " ✓" : " ✗ OVERSTRESSED"}

## Deflection Check (L/${deflLimitDenom})
- δ_actual: ${calc.deflection.toFixed(3)} in
- δ_allow:  ${calc.deflectionAllow.toFixed(3)} in
- δ / δ_a:  ${(calc.deflectionUtil * 100).toFixed(1)}%${calc.deflectionOK ? " ✓" : " ✗ EXCEEDS LIMIT"}
- Formula: ${continuousBeam ? "δ = wL⁴ / (185·E·I) — continuous interior span" : "δ = 5·w·L⁴ / (384·E·I) — simply supported"}, E = 29×10⁶ psi
${includeSeismic ? `
## Seismic — ASCE 7-22 §13.3.1 (per hanger)
- F_p (lateral): ${calc.Fp.toFixed(0)} lb
- W_p (vertical): ${calc.perHangerLoad.toFixed(0)} lb
- F_p / W_p ratio: ${(calc.Fp / Math.max(calc.perHangerLoad, 1)).toFixed(2)} — bracing per MSS SP-127 if > 0.10
- Combined demand vs rod cap: ${(calc.FpHorizUtil * 100).toFixed(1)}%${calc.FpHorizUtil <= 1 ? " ✓" : " ✗"}
- Formula: F_p = 0.4·a_p·S_DS·W_p·(1+2z/h)/(R_p/I_p), bounded [0.3, 1.6]·S_DS·I_p·W_p
` : ""}${includeAnchor ? `
## Concrete Anchor (Hilti KBTZ, ICC-ES ESR-1917 baseline)
- Anchor: ${calc.anchor.size} · embed ${calc.anchor.embed}"
- T_allow: ${calc.anchor_T_allow.toFixed(0)} lb · V_allow: ${calc.anchor_V_allow.toFixed(0)} lb${calc.anchorSeismicFactor < 1 ? " (0.75× seismic applied)" : ""}
- Tension util: ${(calc.anchorTRatio * 100).toFixed(1)}%${calc.anchorTRatio <= 1 ? " ✓" : " ✗"}
- Shear util: ${(calc.anchorVRatio * 100).toFixed(1)}%${calc.anchorVRatio <= 1 ? " ✓" : " ✗"}
- (T/T_a)^(5/3) + (V/V_a)^(5/3) interaction: ${calc.anchorInteraction.toFixed(2)}${calc.anchorInteraction <= 1.0 ? " ✓ (≤1.0)" : " ✗ (>1.0)"}
- Conservative — assumes cracked concrete f'c=4000 psi, edge dist ≥ critical, no group reduction. Verify against active ESR for final design.
` : ""}${fieldNotes ? `
## Field Notes
${fieldNotes}
` : ""}
## Code Basis
- ASME B31.1 §104.8.1 — Sustained-load stress (σ ≤ S_h)
- ASME B31.1 Table 121.5 — Suggested max pipe support spacing
- ASME B36.10M — Welded & seamless wrought steel pipe dimensions
- ASME B&PV II-D Table 1A — Allowable stresses
- MSS SP-58 Table 3 — Hanger rod allowable loads
- MSS SP-69 / SP-89 / SP-127 — Hanger selection / installation / seismic bracing
- ASCE 7-22 Ch. 13 — Seismic design of nonstructural components
- ICC-ES ESR-1917 — Hilti Kwik Bolt TZ in concrete

---
*Verified by Kojie AI · Powered by Guardian Posse · Russellville, AR 72802*
`;
    const hash = await sha256Hex(body);
    const final = body + `\n**SHA-256:** \`${hash}\`\n`;
    downloadFile(`lead-on-pipe-${pipe.nps}in-Sch${schedule}-${ts.slice(0, 10)}.md`, final);
  }

  async function downloadPumpReport() {
    const ts = new Date().toISOString();
    const body =
`# Lead-on-Pump-Nozzle Load Report
**Generated:** ${ts}
**Tool:** kojie.works · /lead-on-pipe-calculator
**Mode:** Pump Nozzle (API 610 11th ed Table 5)

## Inputs
| Parameter | Value |
|---|---|
| Nozzle | NPS ${nozzle.nps}" |
| Lead weight on nozzle | ${pumpLeadWeight} lb |
| Moment arm | ${pumpMomentArm} in from flange face |

## API 610 §5.6.1 Sum-of-Ratios
| Component | Actual | Allowable | Ratio |
|---|---|---|---|
| Vertical force F_y | ${pumpCalc.Fy.toFixed(0)} lb | ${nozzle.Fy} lb | ${(pumpCalc.Fy_ratio * 100).toFixed(1)}% |
| Bending moment M | ${pumpCalc.M.toFixed(1)} ft·lb | ${nozzle.M_total} ft·lb | ${(pumpCalc.M_ratio * 100).toFixed(1)}% |
| **Σ ratios** | | | **${pumpCalc.sumRatios.toFixed(3)}** (must be ≤ 2.0) |

**Verdict:** ${pumpCalc.passes ? "✓ Within API 610 Table 5 baseline allowable" : "✗ Exceeds API 610 baseline — DO NOT HANG"}

## Formulas
- F_y = W_lead = ${pumpLeadWeight} lb
- M = W_lead · d = ${pumpLeadWeight} × ${pumpMomentArm}/12 = ${pumpCalc.M.toFixed(1)} ft·lb
${fieldNotes ? `\n## Field Notes\n${fieldNotes}\n` : ""}
## Caveats
Allowables are API 610 11th ed Table 5 baseline (top nozzle). Vendor-certified data sheet may permit 1.0×, 1.7×, or 2.0× depending on pump category. Verify against pump nameplate before permanent install.

---
*Verified by Kojie AI · Powered by Guardian Posse · Russellville, AR 72802*
`;
    const hash = await sha256Hex(body);
    const final = body + `\n**SHA-256:** \`${hash}\`\n`;
    downloadFile(`lead-on-pump-${nozzle.nps}in-${ts.slice(0, 10)}.md`, final);
  }

  return (
    <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif" }}>
      <SiteMeta
        title="Lead Shielding Load Calculator — Pipe Span & Pump Nozzle | Kojie.works"
        description="ASME B31.1, MSS SP-58, API 610 — math-receipted load check for hanging lead shielding on pipe runs and pump nozzles. Bridges RadCon and General Engineering."
        path="/lead-on-pipe-calculator"
      />

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "44px 32px 80px" }}>
        {/* Header */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 14px", border: `1px solid ${border}`, background: cardDeep, borderRadius: 999, marginBottom: 18 }}>
            <Wrench style={{ width: 13, height: 13, color: violet }} />
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.18em", textTransform: "uppercase" }}>RadCon ↔ General Engineering Bridge</span>
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 44, fontWeight: 600, margin: "0 0 10px", lineHeight: 1.15, letterSpacing: "-0.01em" }}>
            Lead Shielding Load Calculator
          </h1>
          <p style={{ fontSize: 16, color: mutedHi, lineHeight: 1.65, margin: 0, maxWidth: 880 }}>
            The lead has to hang from <em style={{ color: gold }}>something</em>. This tool tells you what that something can carry —
            pipe runs by <JargonTip term="ASME B31.1" plain="The American Society of Mechanical Engineers code for power piping. §104.8.1 sets the rules for sustained loads (the dead weight a pipe must carry over time, like the lead you just hung on it)." source="ASME B31.1-2022 §104.8.1" /> + <JargonTip term="Table 121.5" plain="The same code's table that gives you a known-safe maximum distance between pipe supports for water-filled or gas-filled steel pipe — a field-tested rule of thumb older than most of us." source="ASME B31.1 Table 121.5" />, pump nozzles by <JargonTip term="API 610 Table 5" plain="The American Petroleum Institute's standard for centrifugal pumps. Table 5 gives the maximum sideways force and twisting moment a pump nozzle can take without leaking or shifting alignment." source="API 610 11th ed. Table 5" />.
            Hanger count and rod size from <JargonTip term="MSS SP-58" plain="The Manufacturers Standardization Society's standard for pipe hangers and supports — tells you the working load a 3/8-inch threaded rod can safely carry, etc." source="MSS SP-58-2018 Table 3" />. Every assumption stamped, every formula visible.
          </p>
        </div>

        <Explainer
          summary="Calculates whether a pipe run or pump nozzle can safely carry the weight of lead shielding before it goes up. Stops a 700-pound lead blanket from quietly overloading a 3-inch service-water line."
          audience="Pipefitters, mechanical engineers, RP/HP techs, outage planners, and ALARA reviewers — anyone signing off on temporary or permanent lead shielding installations."
          howToRead={[
            { label: "Stress utilisation",   meaning: "How much of the pipe's allowable stress your lead is using. Stay under 70 %; over 100 % means the pipe is overloaded — add hangers or shorten the run." },
            { label: "Per-hanger load",      meaning: "The pounds each hanger rod must carry. Compare it to the rod-capacity number — the rod must be the larger of the two." },
            { label: "Deflection",           meaning: "How much the pipe sags. The L/240 limit is the industrial baseline; instrumentation lines should use L/360." },
            { label: "Anchor interaction",   meaning: "When seismic shear and lead tension both pull on a concrete anchor, they combine. Must stay at or below 1.0 per ACI 318-19." },
          ]}
          codeBasis="ASME B31.1 §104.8.1 · MSS SP-58 / SP-69 / SP-89 · API 610 11th ed Table 5 · ASCE 7-22 §13.3.1 · ACI 318-19 §17.8.3 · ICC-ES ESR-1917"
        />

        {/* Mode selector */}
        <div style={{ display: "flex", gap: 8, marginBottom: 28, padding: 6, background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, width: "fit-content" }}>
          <button
            onClick={() => setMode("pipe")}
            data-testid="mode-pipe"
            style={{
              padding: "10px 18px",
              borderRadius: 8,
              border: "none",
              background: mode === "pipe" ? primary : "transparent",
              color: mode === "pipe" ? "#000" : mutedHi,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12.5,
              fontWeight: 700,
              letterSpacing: "0.1em",
              cursor: "pointer",
              display: "flex", alignItems: "center", gap: 8,
            }}
          >
            <Anchor style={{ width: 13, height: 13 }} /> PIPE SPAN
          </button>
          <button
            onClick={() => setMode("pump")}
            data-testid="mode-pump"
            style={{
              padding: "10px 18px",
              borderRadius: 8,
              border: "none",
              background: mode === "pump" ? primary : "transparent",
              color: mode === "pump" ? "#000" : mutedHi,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 12.5,
              fontWeight: 700,
              letterSpacing: "0.1em",
              cursor: "pointer",
              display: "flex", alignItems: "center", gap: 8,
            }}
          >
            <Cog style={{ width: 13, height: 13 }} /> PUMP NOZZLE
          </button>
        </div>

        {mode === "pipe" && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.3fr)", gap: 24 }}>
            {/* Inputs */}
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 24px" }}>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px", color: fg }}>Pipe & service</h3>

              <Field label="Pipe size (NPS)">
                <select value={npsIdx} onChange={e => setNpsIdx(+e.target.value)} style={selectStyle} data-testid="input-nps">
                  {PIPES.map((p, i) => <option key={p.nps} value={i}>{p.nps}" — OD {p.od}" · ID {(p.od - 2 * (schedule === "40" ? p.wall40 : p.wall80)).toFixed(3)}"</option>)}
                </select>
              </Field>

              <Field label="Schedule">
                <div style={{ display: "flex", gap: 8 }}>
                  {(["40", "80"] as Schedule[]).map(s => (
                    <button key={s} onClick={() => setSchedule(s)} style={pillStyle(schedule === s)} data-testid={`sch-${s}`}>Sch {s}</button>
                  ))}
                </div>
              </Field>

              <Field label="Service">
                <div style={{ display: "flex", gap: 8 }}>
                  {(["water", "dry", "vapor"] as Service[]).map(s => (
                    <button key={s} onClick={() => setService(s)} style={pillStyle(service === s)} data-testid={`svc-${s}`}>{s.toUpperCase()}</button>
                  ))}
                </div>
              </Field>

              <Field label="Insulation weight (lb/ft)">
                <input type="number" step="0.1" value={insulation} onChange={e => setInsulation(+e.target.value || 0)} style={inputStyle} data-testid="input-insulation" />
              </Field>

              <hr style={{ border: 0, borderTop: `1px solid ${border}`, margin: "20px 0" }} />

              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 12px", color: fg }}>Lead load</h3>

              <Field label="Input as">
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {([
                    { v: "thickness", l: "SHEET WRAP" },
                    { v: "lbft", l: "LB / FT" },
                    { v: "point", l: "DISCRETE WTS" },
                  ] as { v: LeadInputMode; l: string }[]).map(o => (
                    <button key={o.v} onClick={() => setLeadMode(o.v)} style={pillStyle(leadMode === o.v)} data-testid={`leadmode-${o.v}`}>{o.l}</button>
                  ))}
                </div>
              </Field>

              {leadMode === "thickness" && (
                <Field label="Lead sheet thickness (in)">
                  <input type="number" step="0.0625" value={leadThickness} onChange={e => setLeadThickness(+e.target.value || 0)} style={inputStyle} data-testid="input-thickness" />
                </Field>
              )}

              {leadMode === "lbft" && (
                <Field label="Distributed lead (lb/ft)">
                  <input type="number" step="1" value={leadLbFt} onChange={e => setLeadLbFt(+e.target.value || 0)} style={inputStyle} data-testid="input-lbft" />
                </Field>
              )}

              {leadMode === "point" && (
                <>
                  <Field label="Weight per discrete piece (lb)">
                    <input type="number" step="1" value={pointWeight} onChange={e => setPointWeight(+e.target.value || 0)} style={inputStyle} data-testid="input-pointweight" />
                  </Field>
                  <Field label="Spacing between pieces (ft)">
                    <input type="number" step="0.25" value={pointSpacing} onChange={e => setPointSpacing(+e.target.value || 1)} style={inputStyle} data-testid="input-pointspacing" />
                  </Field>
                </>
              )}

              <hr style={{ border: 0, borderTop: `1px solid ${border}`, margin: "20px 0" }} />

              <Field label="Total run length (ft)">
                <input type="number" step="1" value={runLength} onChange={e => setRunLength(+e.target.value || 1)} style={inputStyle} data-testid="input-runlength" />
              </Field>

              <Field label="Allowable stress S_h (psi) — ASME B&PV II-D">
                <input type="number" step="100" value={allowableStress} onChange={e => setAllowableStress(+e.target.value || 17500)} style={inputStyle} data-testid="input-stress" />
                <p style={{ fontSize: 13, color: muted, margin: "6px 0 0", fontFamily: "'JetBrains Mono', monospace" }}>A106 Gr B @ ≤400°F = 17,500 psi · @ 600°F = 17,400 psi</p>
              </Field>

              <hr style={{ border: 0, borderTop: `1px solid ${border}`, margin: "20px 0" }} />

              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 12px", color: fg }}>Beam &amp; serviceability</h3>

              <Field label="Beam model">
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button onClick={() => setContinuousBeam(false)} style={pillStyle(!continuousBeam)} data-testid="beam-simply">SIMPLY-SUPP · M=wL²/8</button>
                  <button onClick={() => setContinuousBeam(true)}  style={pillStyle( continuousBeam)} data-testid="beam-cont">CONTINUOUS ≥3SP · M=wL²/10</button>
                </div>
              </Field>

              <Field label="Deflection limit (L / n)">
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {[180, 240, 360].map(d => (
                    <button key={d} onClick={() => setDeflLimitDenom(d)} style={pillStyle(deflLimitDenom === d)} data-testid={`defl-${d}`}>L/{d}</button>
                  ))}
                  <input type="number" step="10" min="60" value={deflLimitDenom} onChange={e => setDeflLimitDenom(Math.max(60, +e.target.value || 240))} style={{ ...inputStyle, width: 100 }} data-testid="input-defl" />
                </div>
                <p style={{ fontSize: 13, color: muted, margin: "6px 0 0", fontFamily: "'JetBrains Mono', monospace" }}>L/240 industrial baseline · L/360 instrument piping</p>
              </Field>

              <hr style={{ border: 0, borderTop: `1px solid ${border}`, margin: "20px 0" }} />

              <Field label="Seismic — ASCE 7-22 §13.3">
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => setIncludeSeismic(false)} style={pillStyle(!includeSeismic)} data-testid="seis-off">OFF</button>
                  <button onClick={() => setIncludeSeismic(true)}  style={pillStyle( includeSeismic)} data-testid="seis-on">ON</button>
                </div>
              </Field>

              {includeSeismic && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
                  <Field label="S_DS (g)">
                    <input type="number" step="0.05" value={sds} onChange={e => setSds(+e.target.value || 0)} style={inputStyle} data-testid="input-sds" />
                  </Field>
                  <Field label="I_p — importance">
                    <input type="number" step="0.5" value={ip} onChange={e => setIp(+e.target.value || 1)} style={inputStyle} data-testid="input-ip" />
                  </Field>
                  <Field label="R_p — response">
                    <input type="number" step="0.5" value={rp} onChange={e => setRp(+e.target.value || 1)} style={inputStyle} data-testid="input-rp" />
                  </Field>
                  <Field label="a_p — amplif.">
                    <input type="number" step="0.5" value={ap} onChange={e => setAp(+e.target.value || 1)} style={inputStyle} data-testid="input-ap" />
                  </Field>
                  <Field label="z/h height ratio">
                    <input type="number" step="0.1" min="0" max="1" value={zh} onChange={e => setZh(Math.max(0, Math.min(1, +e.target.value || 0)))} style={inputStyle} data-testid="input-zh" />
                  </Field>
                  <Field label="Anchor seismic 0.75×">
                    <button onClick={() => setSeismicAnchorReduction(s => !s)} style={pillStyle(seismicAnchorReduction)} data-testid="seis-anchor-red">{seismicAnchorReduction ? "APPLIED" : "OFF"}</button>
                  </Field>
                </div>
              )}

              <hr style={{ border: 0, borderTop: `1px solid ${border}`, margin: "20px 0" }} />

              <Field label="Concrete anchor (ICC-ES ESR-1917 baseline)">
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => setIncludeAnchor(false)} style={pillStyle(!includeAnchor)} data-testid="anchor-off">OFF</button>
                  <button onClick={() => setIncludeAnchor(true)}  style={pillStyle( includeAnchor)} data-testid="anchor-on">ON</button>
                </div>
              </Field>

              {includeAnchor && (
                <Field label="Anchor — Hilti KBTZ in 4000 psi cracked concrete">
                  <select value={anchorIdx} onChange={e => setAnchorIdx(+e.target.value)} style={selectStyle} data-testid="input-anchor">
                    {ANCHORS.map((a, i) => <option key={a.size} value={i}>{a.size} — embed {a.embed}" · T_allow {a.T_allow} lb · V_allow {a.V_allow} lb</option>)}
                  </select>
                </Field>
              )}

              <hr style={{ border: 0, borderTop: `1px solid ${border}`, margin: "20px 0" }} />

              <Field label="Field notes (optional — sent to AI reviewer)">
                <textarea value={fieldNotes} onChange={e => setFieldNotes(e.target.value.slice(0, 600))} maxLength={600} placeholder="e.g., outage shielding for SG manway access; pipe is 25-yr-old A106 with FAC inspections current; concrete is 1970s-era." style={{ ...inputStyle, minHeight: 70, resize: "vertical", fontFamily: "'Raleway', sans-serif" }} data-testid="input-fieldnotes" />
                <p style={{ fontSize: 13, color: muted, margin: "6px 0 0", fontFamily: "'JetBrains Mono', monospace" }}>{fieldNotes.length} / 600 · sanitized server-side</p>
              </Field>
            </div>

            {/* Results */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Verdict */}
              <div style={{
                padding: "18px 22px",
                background: calc.stressUtil <= 1.0 ? "rgba(0,200,160,0.08)" : "rgba(239,107,107,0.10)",
                border: `1px solid ${calc.stressUtil <= 1.0 ? primary : danger}`,
                borderRadius: 12,
                display: "flex", alignItems: "center", gap: 14,
              }}>
                {calc.stressUtil <= 1.0
                  ? <CheckCircle2 style={{ width: 22, height: 22, color: primary, flexShrink: 0 }} />
                  : <AlertTriangle style={{ width: 22, height: 22, color: danger, flexShrink: 0 }} />}
                <div>
                  <div style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: calc.stressUtil <= 1.0 ? primary : danger, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 2 }}>
                    {calc.stressUtil <= 1.0 ? "STRESS UTILIZATION OK" : "OVERSTRESSED — REDUCE SPAN"}
                  </div>
                  <div style={{ fontSize: 13, color: mutedHi }}>
                    σ_actual / S_h = <span style={{ color: gold, fontFamily: "'JetBrains Mono', monospace" }}>{(calc.stressUtil * 100).toFixed(1)}%</span> at {calc.actualSpacing.toFixed(2)} ft span
                  </div>
                </div>
              </div>

              {/* Load breakdown */}
              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "18px 22px" }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", marginBottom: 12 }}>LOAD BREAKDOWN — lb/ft</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <Stat label={`Pipe (Sch ${schedule})`}    value={calc.wtPipe.toFixed(2)}   tone={mutedHi} />
                  <Stat label="Media (water in pipe)"      value={calc.wtMedia.toFixed(2)}  tone={mutedHi} />
                  <Stat label="Insulation"                 value={insulation.toFixed(2)}    tone={mutedHi} />
                  <Stat label="Lead"                       value={calc.wtLead.toFixed(2)}   tone={gold} />
                </div>
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 12.5, color: muted, letterSpacing: "0.1em", fontFamily: "'JetBrains Mono', monospace" }}>TOTAL DISTRIBUTED LOAD</span>
                  <span style={{ fontSize: 22, fontFamily: "'Cormorant Garamond', serif", color: primary, fontWeight: 600 }} data-testid="total-load">{calc.wTotal.toFixed(2)} lb/ft</span>
                </div>
              </div>

              {/* Span comparison */}
              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "18px 22px" }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", marginBottom: 14 }}>MAX ALLOWABLE SPAN — comparison</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <SpanRow label="By stress (B31.1 §104.8.1)" value={calc.L_stress.toFixed(2)} formula="L = √(8·S_h·Z / 12·w)" governing={calc.L_governing === calc.L_stress} />
                  <SpanRow label="By table (B31.1 Table 121.5)" value={calc.L_table.toFixed(2)} formula="suggested max span" governing={calc.L_governing === calc.L_table} />
                </div>
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 12.5, color: gold, letterSpacing: "0.1em", fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>GOVERNING SPAN</span>
                  <span style={{ fontSize: 22, fontFamily: "'Cormorant Garamond', serif", color: gold, fontWeight: 600 }} data-testid="governing-span">{calc.L_governing.toFixed(2)} ft</span>
                </div>
              </div>

              {/* Hanger plan */}
              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "18px 22px" }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", marginBottom: 12 }}>HANGER PLAN — {runLength} ft of run</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <Stat label="Number of spans"              value={calc.numSpans.toString()}   tone={mutedHi} />
                  <Stat label="Number of hangers"            value={calc.numHangers.toString()} tone={primary} testid="num-hangers" />
                  <Stat label="Actual spacing"               value={`${calc.actualSpacing.toFixed(2)} ft`} tone={mutedHi} />
                  <Stat label="Per-hanger load"              value={`${calc.perHangerLoad.toFixed(0)} lb`} tone={mutedHi} testid="per-hanger" />
                </div>
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div>
                    <div style={{ fontSize: 12.5, color: muted, letterSpacing: "0.1em", fontFamily: "'JetBrains Mono', monospace" }}>MSS SP-58 ROD SIZE</div>
                    <div style={{ fontSize: 13, color: muted, marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>Type 1 carbon steel · 650°F max</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 22, fontFamily: "'Cormorant Garamond', serif", color: calc.rodOK ? primary : danger, fontWeight: 600 }} data-testid="rod-size">⌀ {calc.rod.dia}</div>
                    <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted }}>cap. {calc.rod.maxLoad} lb</div>
                  </div>
                </div>
                {!calc.rodOK && (
                  <div style={{ marginTop: 10, padding: "10px 12px", background: "rgba(239,107,107,0.1)", border: `1px solid ${danger}`, borderRadius: 8, fontSize: 13, color: danger }}>
                    Per-hanger load exceeds the largest standard rod (1-1/4" = 8,000 lb). Reduce span or use double-rod / trapeze hanger per MSS SP-58 §4.
                  </div>
                )}
              </div>

              {/* Deflection check */}
              <div style={{ background: cardDeep, border: `1px solid ${calc.deflectionOK ? border : danger}`, borderRadius: 12, padding: "18px 22px" }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", marginBottom: 12 }}>DEFLECTION CHECK — L/{deflLimitDenom}</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                  <Stat label="δ_actual"  value={`${calc.deflection.toFixed(3)} in`}      tone={calc.deflectionOK ? mutedHi : danger} testid="defl-actual" />
                  <Stat label="δ_allow"   value={`${calc.deflectionAllow.toFixed(3)} in`} tone={mutedHi} />
                  <Stat label="δ / δ_a"   value={`${(calc.deflectionUtil * 100).toFixed(1)} %`} tone={calc.deflectionOK ? primary : danger} testid="defl-util" />
                </div>
                <p style={{ fontSize: 12.5, color: muted, margin: "10px 0 0", fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.55 }}>
                  {continuousBeam ? "δ = wL⁴ / (185·E·I) — continuous interior span" : "δ = 5·w·L⁴ / (384·E·I) — simply supported"}, E = 29×10⁶ psi.
                </p>
              </div>

              {/* Seismic Fp — only if enabled */}
              {includeSeismic && (
                <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "18px 22px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <Activity style={{ width: 13, height: 13, color: violet }} />
                    <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em" }}>SEISMIC F_p — ASCE 7-22 §13.3.1 (per hanger)</div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <Stat label="F_p (lateral)"     value={`${calc.Fp.toFixed(0)} lb`} tone={gold} testid="fp-lateral" />
                    <Stat label="W_p (vertical)"    value={`${calc.perHangerLoad.toFixed(0)} lb`} tone={mutedHi} />
                    <Stat label="Combined / rod"    value={`${(calc.FpHorizUtil * 100).toFixed(1)} %`} tone={calc.FpHorizUtil <= 1.0 ? primary : danger} testid="fp-rodutil" />
                  </div>
                  <p style={{ fontSize: 12.5, color: muted, margin: "10px 0 0", fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.55 }}>
                    F_p = 0.4·a_p·S_DS·W_p·(1+2z/h)/(R_p/I_p), bounded [0.3·S_DS·I_p·W_p, 1.6·S_DS·I_p·W_p]. F_p / W_p = {(calc.Fp / Math.max(calc.perHangerLoad, 1)).toFixed(2)} — provide transverse bracing per MSS SP-127 if &gt; 0.10.
                  </p>
                </div>
              )}

              {/* Concrete anchor — only if enabled */}
              {includeAnchor && (
                <div style={{ background: cardDeep, border: `1px solid ${calc.anchorOK ? border : danger}`, borderRadius: 12, padding: "18px 22px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <Shield style={{ width: 13, height: 13, color: gold }} />
                    <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em" }}>CONCRETE ANCHOR — {calc.anchor.size} KBTZ · embed {calc.anchor.embed}"{calc.anchorSeismicFactor < 1 ? ` · seismic 0.75×` : ""}</div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <Stat label="Tension T/T_a"   value={`${(calc.anchorTRatio * 100).toFixed(1)} %`} tone={calc.anchorTRatio <= 1.0 ? primary : danger} testid="anchor-t" />
                    <Stat label="Shear V/V_a"     value={`${(calc.anchorVRatio * 100).toFixed(1)} %`} tone={calc.anchorVRatio <= 1.0 ? primary : danger} testid="anchor-v" />
                    <Stat label="Interaction"     value={`${calc.anchorInteraction.toFixed(2)}`} tone={calc.anchorInteraction <= 1.0 ? primary : danger} testid="anchor-int" />
                  </div>
                  <p style={{ fontSize: 12.5, color: muted, margin: "10px 0 0", fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.55 }}>
                    T_allow {calc.anchor_T_allow.toFixed(0)} lb · V_allow {calc.anchor_V_allow.toFixed(0)} lb · interaction (T/T_a)^(5/3) + (V/V_a)^(5/3) ≤ 1.0 per ACI 318-19 §17.8.3 / ESR-1917.
                    Verify edge distance ≥ critical, embedment matches drilled depth, and concrete is in fact f'c ≥ 4000 psi (uncracked = 1.4× boost; cracked is the conservative default here).
                  </p>
                  {!calc.anchorOK && (
                    <div style={{ marginTop: 10, padding: "10px 12px", background: "rgba(239,107,107,0.1)", border: `1px solid ${danger}`, borderRadius: 8, fontSize: 13, color: danger }}>
                      Anchor capacity exceeded. Step up size, increase embedment, or use multiple anchors per support and re-check group reduction per ACI 318 Ch. 17.
                    </div>
                  )}
                </div>
              )}

              {/* Methodology */}
              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "16px 20px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
                  <div style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6 }}>
                    <span style={{ color: violet, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>METHODOLOGY · </span>
                    {continuousBeam
                      ? "Continuous beam (≥3 spans) with uniform load. M_max = w·L²/10; σ = M/Z (B31.1 §104.8.1 sustained). Use only when the run actually continues across ≥ 3 supports — end spans still see M ≈ wL²/8."
                      : "Simply-supported beam with uniform load (conservative single-span). M_max = w·L²/8; σ = M/Z (B31.1 §104.8.1 sustained). Switch to continuous if the run crosses ≥ 3 supports — recovers ~20% margin."}
                    {" "}Hanger location and lateral restraint must be coordinated with the pipe-stress isometric and the seismic restraint plan per MSS SP-127 / ASCE 7-22 Ch. 13.
                  </div>
                </div>
              </div>

              {/* Export + AI reviewer */}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  onClick={() => downloadHangerScheduleCsv()}
                  style={{ ...exportBtnStyle, background: `${gold}10`, borderColor: `${gold}40`, color: gold, marginRight: 8 }}
                  data-testid="download-hanger-csv"
                  title="MSS SP-69 hanger schedule — field deliverable (HGR-001 … per-station rod size, load, anchor, bracing)"
                >
                  ⛓ Hanger Schedule (CSV) — {calc.numHangers} hangers
                </button>
                <button onClick={() => downloadPipeReport()} style={exportBtnStyle} data-testid="download-pipe-md">
                  <Download style={{ width: 14, height: 14 }} /> EXPORT .MD · SHA256 RECEIPT
                </button>
              </div>

              <LeadOnPipeAIPanel
                mode="pipe"
                inputs={{
                  pipe: `NPS ${pipe.nps}" Sch ${schedule}`, OD: pipe.od, wall, service, insulation_lbft: insulation,
                  lead_mode: leadMode,
                  lead_thickness_in: leadMode === "thickness" ? leadThickness : null,
                  lead_lbft: leadMode === "lbft" ? leadLbFt : null,
                  point_weight_lb: leadMode === "point" ? pointWeight : null,
                  point_spacing_ft: leadMode === "point" ? pointSpacing : null,
                  run_length_ft: runLength, allowable_stress_psi: allowableStress,
                  beam_model: continuousBeam ? "continuous (M=wL²/10)" : "simply-supported (M=wL²/8)",
                  deflection_limit: `L/${deflLimitDenom}`,
                  seismic: includeSeismic ? { sds, ip, rp, ap, zh } : "off",
                  anchor: includeAnchor ? { size: calc.anchor.size, embed_in: calc.anchor.embed, seismic_factor: calc.anchorSeismicFactor } : "off",
                }}
                results={{
                  total_load_lbft: +calc.wTotal.toFixed(2),
                  governing_span_ft: +calc.L_governing.toFixed(2),
                  num_hangers: calc.numHangers,
                  per_hanger_load_lb: +calc.perHangerLoad.toFixed(0),
                  rod_size: calc.rod.dia, rod_capacity_lb: calc.rod.maxLoad, rod_util_pct: +(calc.rodUtil * 100).toFixed(1),
                  stress_util_pct: +(calc.stressUtil * 100).toFixed(1),
                  deflection_in: +calc.deflection.toFixed(4),
                  deflection_util_pct: +(calc.deflectionUtil * 100).toFixed(1),
                  ...(includeSeismic ? { seismic_Fp_lb: +calc.Fp.toFixed(0), combined_rod_util_pct: +(calc.FpHorizUtil * 100).toFixed(1) } : {}),
                  ...(includeAnchor ? { anchor_T_util_pct: +(calc.anchorTRatio * 100).toFixed(1), anchor_V_util_pct: +(calc.anchorVRatio * 100).toFixed(1), anchor_interaction: +calc.anchorInteraction.toFixed(2) } : {}),
                }}
                context={fieldNotes}
              />
            </div>
          </div>
        )}

        {mode === "pump" && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.3fr)", gap: 24 }}>
            {/* Inputs */}
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 24px" }}>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>Pump nozzle</h3>

              <Field label="Nozzle size (NPS)">
                <select value={pumpNpsIdx} onChange={e => setPumpNpsIdx(+e.target.value)} style={selectStyle} data-testid="input-pump-nps">
                  {NOZZLES.map((n, i) => <option key={n.nps} value={i}>{n.nps}" — Fy_allow {n.Fy} lb · M_allow {n.M_total} ft·lb</option>)}
                </select>
              </Field>

              <Field label="Lead weight hung on nozzle (lb)">
                <input type="number" step="1" value={pumpLeadWeight} onChange={e => setPumpLeadWeight(+e.target.value || 0)} style={inputStyle} data-testid="input-pump-weight" />
              </Field>

              <Field label="Moment arm from flange face (in)">
                <input type="number" step="0.5" value={pumpMomentArm} onChange={e => setPumpMomentArm(+e.target.value || 0)} style={inputStyle} data-testid="input-pump-arm" />
                <p style={{ fontSize: 13, color: muted, margin: "6px 0 0", fontFamily: "'JetBrains Mono', monospace" }}>distance from flange face to lead C.G. — typical strap install: 6–18 in</p>
              </Field>

              <div style={{ marginTop: 20, padding: "14px 16px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 10 }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.12em", marginBottom: 8 }}>RULE OF THUMB</div>
                <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.55, margin: 0 }}>
                  When in doubt, <em style={{ color: gold }}>do not hang lead directly on a pump nozzle</em>.
                  Build an independent lead-shield stand off the pump baseplate or floor. API 610 §5.6.4 requires the
                  pump to be operable with simultaneous nozzle loads at allowable — adding lead burns that allowance.
                </p>
              </div>
            </div>

            {/* Results */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{
                padding: "18px 22px",
                background: pumpCalc.passes ? "rgba(0,200,160,0.08)" : "rgba(239,107,107,0.10)",
                border: `1px solid ${pumpCalc.passes ? primary : danger}`,
                borderRadius: 12,
                display: "flex", alignItems: "center", gap: 14,
              }}>
                {pumpCalc.passes
                  ? <CheckCircle2 style={{ width: 22, height: 22, color: primary, flexShrink: 0 }} />
                  : <AlertTriangle style={{ width: 22, height: 22, color: danger, flexShrink: 0 }} />}
                <div>
                  <div style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: pumpCalc.passes ? primary : danger, letterSpacing: "0.1em", fontWeight: 700, marginBottom: 2 }}>
                    {pumpCalc.passes ? "WITHIN API 610 TABLE 5 ALLOWABLE" : "EXCEEDS API 610 ALLOWABLE — DO NOT HANG"}
                  </div>
                  <div style={{ fontSize: 13, color: mutedHi }}>
                    Σ ratios = <span style={{ color: gold, fontFamily: "'JetBrains Mono', monospace" }}>{pumpCalc.sumRatios.toFixed(3)}</span> (must be ≤ 2.0; each component ≤ 1.0)
                  </div>
                </div>
              </div>

              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "18px 22px" }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", marginBottom: 14 }}>API 610 §5.6.1 — SUM-OF-RATIOS CHECK</div>
                <div style={{ display: "grid", gap: 12 }}>
                  <RatioRow label="Vertical force Fy" actual={`${pumpCalc.Fy.toFixed(0)} lb`} allow={`${nozzle.Fy} lb`} ratio={pumpCalc.Fy_ratio} />
                  <RatioRow label="Bending moment M" actual={`${pumpCalc.M.toFixed(1)} ft·lb`} allow={`${nozzle.M_total} ft·lb`} ratio={pumpCalc.M_ratio} />
                </div>
              </div>

              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "18px 22px" }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", marginBottom: 12 }}>FORMULAS</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: gold, lineHeight: 1.7 }}>
                  <div>Fy = W_lead = {pumpLeadWeight} lb</div>
                  <div>M  = W_lead · d = {pumpLeadWeight} × {pumpMomentArm}/12 = {pumpCalc.M.toFixed(1)} ft·lb</div>
                  <div style={{ color: violet }}>cite: API 610 11th ed §5.6.1 · Table 5 (top nozzle, allowable per axis)</div>
                </div>
              </div>

              <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, padding: "16px 20px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
                  <div style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6 }}>
                    <span style={{ color: violet, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>SCOPE · </span>
                    Allowable values are API 610 11th ed Table 5 baseline (top nozzle). The actual allowable is set by the pump
                    vendor's data sheet and may be 1.0×, 1.7×, or 2.0× Table 5 depending on the pump category. Always verify
                    against the certified pump nameplate / data sheet before relying on this number for a permanent shielding install.
                    Lead added to suction or discharge piping near the nozzle is treated as a nozzle load via piping flexibility analysis (Caesar II / AutoPIPE).
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button onClick={() => downloadPumpReport()} style={exportBtnStyle} data-testid="download-pump-md">
                  <Download style={{ width: 14, height: 14 }} /> EXPORT .MD · SHA256 RECEIPT
                </button>
              </div>

              <LeadOnPipeAIPanel
                mode="pump"
                inputs={{
                  nozzle_size: `NPS ${nozzle.nps}"`,
                  lead_weight_lb: pumpLeadWeight,
                  moment_arm_in: pumpMomentArm,
                }}
                results={{
                  Fy_lb: +pumpCalc.Fy.toFixed(0),
                  Fy_allow_lb: nozzle.Fy,
                  Fy_ratio_pct: +(pumpCalc.Fy_ratio * 100).toFixed(1),
                  M_ftlb: +pumpCalc.M.toFixed(1),
                  M_allow_ftlb: nozzle.M_total,
                  M_ratio_pct: +(pumpCalc.M_ratio * 100).toFixed(1),
                  sum_of_ratios: +pumpCalc.sumRatios.toFixed(3),
                  passes_baseline: pumpCalc.passes,
                }}
                context={fieldNotes}
              />
            </div>
          </div>
        )}

        {/* Code basis footer */}
        <div style={{ marginTop: 32, padding: "20px 24px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 12, fontWeight: 700 }}>CODE BASIS · MATH-RECEIPTED</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10, fontSize: 12.5, color: mutedHi, lineHeight: 1.55 }}>
            <Cite code="ASME B31.1 §104.8.1"   what="Sustained-load stress: σ_LP + σ_W ≤ S_h" />
            <Cite code="ASME B31.1 Table 121.5" what="Suggested max pipe support spacing" />
            <Cite code="ASME B31.3 §320.2"      what="Process piping sustained stress (parallel)" />
            <Cite code="ASME B36.10M-2018"     what="Welded & seamless wrought steel pipe dimensions" />
            <Cite code="ASME B&PV II-D Tab 1A" what="Allowable stress · A106 Gr B = 17,500 psi" />
            <Cite code="MSS SP-58 Tab 3"       what="Hanger rod allowable loads (Type 1 CS)" />
            <Cite code="MSS SP-69"             what="Hanger selection & application" />
            <Cite code="MSS SP-89"             what="Hanger fabrication & installation" />
            <Cite code="MSS SP-127"            what="Bracing for piping systems — seismic" />
            <Cite code="API 610 11th ed Tab 5" what="Centrifugal pump nozzle allowable F & M" />
            <Cite code="ANSI/HI 9.6.2"         what="Rotodynamic pumps — allowable nozzle loads" />
            <Cite code="ASCE 7-22 Ch. 13"      what="Seismic design — nonstructural components (hangers)" />
          </div>
        </div>
      </main>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

function Stat({ label, value, tone, testid }: { label: string; value: string; tone: string; testid?: string }) {
  return (
    <div style={{ padding: "10px 12px", background: card, border: `1px solid ${border}`, borderRadius: 8 }}>
      <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 16, fontFamily: "'JetBrains Mono', monospace", color: tone, fontWeight: 600 }} data-testid={testid}>{value}</div>
    </div>
  );
}

function SpanRow({ label, value, formula, governing }: { label: string; value: string; formula: string; governing: boolean }) {
  return (
    <div style={{ padding: "10px 12px", background: governing ? "rgba(212,168,67,0.08)" : card, border: `1px solid ${governing ? gold : border}`, borderRadius: 8, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: fg, marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>{formula}</div>
      </div>
      <div style={{ fontSize: 16, fontFamily: "'JetBrains Mono', monospace", color: governing ? gold : mutedHi, fontWeight: 600, whiteSpace: "nowrap" }}>{value} ft</div>
    </div>
  );
}

function RatioRow({ label, actual, allow, ratio }: { label: string; actual: string; allow: string; ratio: number }) {
  const ok = ratio <= 1.0;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: fg }}>{label}</span>
        <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: ok ? primary : danger, fontWeight: 700 }}>{(ratio * 100).toFixed(1)}%</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: muted, fontFamily: "'JetBrains Mono', monospace", marginBottom: 6 }}>
        <span>actual: {actual}</span>
        <span>allow: {allow}</span>
      </div>
      <div style={{ height: 5, background: card, borderRadius: 3, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${Math.min(ratio * 100, 100)}%`, background: ok ? primary : danger, transition: "width 0.2s" }} />
      </div>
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

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  background: cardDeep,
  border: `1px solid ${border}`,
  borderRadius: 8,
  color: fg,
  fontSize: 13,
  fontFamily: "'JetBrains Mono', monospace",
  outline: "none",
};

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  appearance: "none",
  cursor: "pointer",
};

const exportBtnStyle: React.CSSProperties = {
  padding: "10px 16px",
  background: cardDeep,
  border: `1px solid ${gold}55`,
  borderRadius: 8,
  color: gold,
  fontSize: 12.5,
  fontFamily: "'JetBrains Mono', monospace",
  fontWeight: 700,
  letterSpacing: "0.08em",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
};

function pillStyle(active: boolean): React.CSSProperties {
  return {
    padding: "8px 12px",
    background: active ? primary : cardDeep,
    border: `1px solid ${active ? primary : border}`,
    borderRadius: 8,
    color: active ? "#000" : mutedHi,
    fontSize: 13,
    fontFamily: "'JetBrains Mono', monospace",
    fontWeight: 700,
    letterSpacing: "0.08em",
    cursor: "pointer",
  };
}
