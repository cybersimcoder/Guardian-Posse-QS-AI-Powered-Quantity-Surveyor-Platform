import { useState, useMemo } from "react";
import { Layers, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import ChartExportPanel from "@/components/ChartExportPanel";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ReferenceLine, ResponsiveContainer,
} from "recharts";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── Foundation Settlement — Terzaghi / Boussinesq / Skempton-Bjerrum ──────
// Immediate settlement (elastic): Si = q × B × (1-μ²) / Es × If
// Primary consolidation: Sc = Cc × H / (1+e0) × log10((σv0'+Δσ) / σv0')
// Time for consolidation: T90 = 0.848 × Hdr² / Cv (t = T×Hdr²/Cv)
// Stress increase Δσ: 2:1 load spread method (Fadum / Newmark for uniform rectangular)

// Boussinesq 2:1 method stress increase
function stressIncrease_21(q: number, B: number, L: number, z: number): number {
  // Δσz = q × B × L / ((B + z) × (L + z))
  if (z <= 0) return q;
  return q * B * L / ((B + z) * (L + z));
}

// Influence factor for immediate settlement (Timoshenko & Goodier, flexible base)
// If = π/4 × (1 + m² / (m² + 1)^0.5) + ... (simplified)
// For L/B ratio:
function If_factor(LB_ratio: number, flexible: boolean): number {
  // Terzaghi & Peck influence values (simplified):
  // L/B = 1 (square): If = 0.82 flexible, 0.62 rigid
  // L/B = 2: If = 1.06, 0.82
  // L/B = 5: If = 1.39, 1.10
  // L/B = 10: If = 1.53, 1.22
  // Interpolate (log-linear in L/B)
  const data = [ [1,0.82,0.62],[2,1.06,0.82],[3,1.15,0.88],[5,1.39,1.10],[10,1.53,1.22],[100,2.00,1.60] ];
  const idx = flexible ? 1 : 2;
  for (let i = 0; i < data.length - 1; i++) {
    if (LB_ratio >= data[i][0] && LB_ratio <= data[i+1][0]) {
      const t = (LB_ratio - data[i][0]) / (data[i+1][0] - data[i][0]);
      return data[i][idx] + t * (data[i+1][idx] - data[i][idx]);
    }
  }
  return LB_ratio <= 1 ? (flexible ? 0.82 : 0.62) : (flexible ? 2.0 : 1.6);
}

// Terzaghi consolidation time factor
function T_consolidation(U_pct: number): number {
  const U = U_pct / 100;
  if (U <= 0.6) return (Math.PI / 4) * U * U;
  return -0.933 * Math.log10(1 - U) - 0.085;
}

const SOIL_PRESETS = [
  { label: "Loose sand (fine)",            Es: 10,  mu: 0.30, Cc: 0.15, e0: 0.70, Cv: 1.0,  gamma: 18 },
  { label: "Medium-dense sand",            Es: 30,  mu: 0.28, Cc: 0.08, e0: 0.60, Cv: 5.0,  gamma: 19 },
  { label: "Dense sand / gravel",          Es: 80,  mu: 0.25, Cc: 0.04, e0: 0.50, Cv: 20.0, gamma: 20 },
  { label: "Soft clay (NC, low plasticity)",Es: 3,  mu: 0.40, Cc: 0.35, e0: 1.10, Cv: 0.1,  gamma: 16 },
  { label: "Medium stiff clay (NC)",       Es: 8,   mu: 0.38, Cc: 0.22, e0: 0.90, Cv: 0.5,  gamma: 17 },
  { label: "Stiff clay (OC)",              Es: 20,  mu: 0.35, Cc: 0.10, e0: 0.75, Cv: 2.0,  gamma: 18 },
  { label: "Very stiff clay / hardpan",    Es: 50,  mu: 0.30, Cc: 0.05, e0: 0.60, Cv: 5.0,  gamma: 19 },
  { label: "Peat / organic soil",          Es: 1,   mu: 0.45, Cc: 1.20, e0: 2.50, Cv: 0.02, gamma: 12 },
  { label: "Custom",                       Es: 0,   mu: 0,    Cc: 0,    e0: 0,    Cv: 0,    gamma: 0  },
];

const DRAIN_OPTIONS = [
  { key: "double", label: "Double drainage (clay layer bounded above and below)", factor: 0.5 },
  { key: "single", label: "Single drainage (clay layer drains one side only)",   factor: 1.0 },
];

const FOOTING_OPTIONS = [
  { key: "flexible", label: "Flexible / raft slab", note: "Uniform pressure — max settlement at centre" },
  { key: "rigid",    label: "Rigid foundation / pile cap", note: "Uniform settlement — average pressure used" },
];

export default function FoundationSettlement() {
  const [soilIdx,  setSoilIdx]  = useState(3); // default soft clay
  const [customSoil, setCustomSoil] = useState({ Es: "5", mu: "0.40", Cc: "0.30", e0: "1.00", Cv: "0.20", gamma: "16" });
  const [B,        setB]        = useState("3.0");    // m, width
  const [L,        setL]        = useState("3.0");    // m, length
  const [Df,       setDf]       = useState("1.5");    // m, depth of foundation
  const [q_net,    setQNet]     = useState("100");    // kPa, net bearing pressure
  const [H_clay,   setHClay]    = useState("4.0");    // m, compressible layer thickness
  const [zMid,     setZMid]     = useState("2.0");    // m, depth to middle of layer from footing base
  const [drainIdx, setDrainIdx] = useState(0);
  const [footIdx,  setFootIdx]  = useState(0);
  const [OC,       setOC]       = useState("0");      // preconsolidation stress (0 = NC, > 0 = OC)
  const [showRef,  setShowRef]  = useState(false);

  const soil    = SOIL_PRESETS[soilIdx];
  const isCustom = soilIdx === SOIL_PRESETS.length - 1;
  const Es_MPa = isCustom ? (parseFloat(customSoil.Es) || 5) : soil.Es;   // MPa
  const mu     = isCustom ? (parseFloat(customSoil.mu) || 0.40) : soil.mu;
  const Cc_val = isCustom ? (parseFloat(customSoil.Cc) || 0.30) : soil.Cc;
  const e0_val = isCustom ? (parseFloat(customSoil.e0) || 1.00) : soil.e0;
  const Cv_val = isCustom ? (parseFloat(customSoil.Cv) || 0.20) : soil.Cv; // m²/yr
  const gam_kN = isCustom ? (parseFloat(customSoil.gamma) || 16) : soil.gamma; // kN/m³

  const r = useMemo(() => {
    const Bm = parseFloat(B)     || 0;
    const Lm = parseFloat(L)     || 0;
    const Df_m = parseFloat(Df)  || 0;
    const qnet = parseFloat(q_net)||0;  // kPa net
    const H    = parseFloat(H_clay)||0; // m
    const zm   = parseFloat(zMid) ||0;  // m to mid of layer from footing base
    const z_m  = Df_m + zm;            // depth from ground to mid-layer
    const OC_kPa = parseFloat(OC)||0;  // preconsolidation stress kPa

    if (Bm <= 0 || qnet <= 0 || Es_MPa <= 0) return null;

    // Effective vertical stress at mid of clay layer
    const sigma_v0 = gam_kN * z_m; // kPa (simplified, sat unit weight)

    // Immediate settlement (elastic)
    const LB = Lm > 0 ? Lm / Bm : 1;
    const If  = If_factor(LB, footIdx === 0);
    const Es_kPa = Es_MPa * 1000;
    const Si_m = (qnet * Bm * (1 - mu * mu)) / Es_kPa * If; // metres
    const Si_mm = Si_m * 1000;

    // Stress increase at mid of layer (2:1 method)
    const dSigma = stressIncrease_21(qnet, Bm, Lm > 0 ? Lm : Bm, zm);

    // Primary consolidation settlement
    let Sc_mm = 0;
    if (H > 0 && Cc_val > 0 && e0_val > 0 && sigma_v0 > 0) {
      const sigma_vf = sigma_v0 + dSigma;
      if (sigma_vf > sigma_v0) {
        if (OC_kPa <= 0 || sigma_v0 < OC_kPa) {
          // NC clay: Sc = Cc × H / (1+e0) × log10((σv0+Δσ)/σv0)
          Sc_mm = (Cc_val * H * 1000 / (1 + e0_val)) * Math.log10(sigma_vf / sigma_v0);
        } else {
          // OC clay: two-part compression (simplified: use Cs = 0.2Cc for recompression)
          const Cs  = 0.2 * Cc_val;
          const OC_sigma = OC_kPa;
          if (sigma_vf <= OC_sigma) {
            Sc_mm = (Cs * H * 1000 / (1 + e0_val)) * Math.log10(sigma_vf / sigma_v0);
          } else {
            Sc_mm = (H * 1000 / (1 + e0_val)) * (Cs * Math.log10(OC_sigma / sigma_v0) + Cc_val * Math.log10(sigma_vf / OC_sigma));
          }
        }
      }
    }

    // Time for 50% and 90% consolidation
    const drain = DRAIN_OPTIONS[drainIdx];
    const Hdr   = H * drain.factor; // drainage path
    const T50   = T_consolidation(50);
    const T90   = T_consolidation(90);
    const t50_yr = Cv_val > 0 ? T50 * Hdr * Hdr / Cv_val : null;
    const t90_yr = Cv_val > 0 ? T90 * Hdr * Hdr / Cv_val : null;
    const t50_days = t50_yr !== null ? t50_yr * 365 : null;
    const t90_days = t90_yr !== null ? t90_yr * 365 : null;

    const St_mm = Si_mm + Sc_mm; // total settlement

    // ASCE 7 / IBC typical limits for comparison
    const allowSingle = 25;  // 25 mm max for most structures
    const allowDiff   = 19;  // ~L/600 for flexible structures

    return { Si_mm, Sc_mm, St_mm, dSigma, sigma_v0, t50_days, t90_days, Hdr, LB, If, allowSingle, allowDiff };
  }, [Es_MPa, mu, Cc_val, e0_val, Cv_val, gam_kN, B, L, Df, q_net, H_clay, zMid, drainIdx, footIdx, OC]);

  // Chart: % Consolidation vs Time (Terzaghi)
  const consolChartData = useMemo(() => {
    if (!r || !r.t90_days || Cv_val <= 0) return [];
    const t_max_days = r.t90_days * 2.2; // show past T90
    const Hdr = r.Hdr;
    const points: { time_days: number; time_label: string; U_pct: number; settlement_mm: number }[] = [];
    const steps = 60;
    for (let i = 1; i <= steps; i++) {
      const t_days = (t_max_days * i) / steps;
      const t_yr   = t_days / 365;
      const Tv     = (Cv_val * t_yr) / (Hdr * Hdr);
      let U: number;
      if (Tv < (Math.PI / 4) * 0.36) {
        U = Math.sqrt((4 * Tv) / Math.PI);
      } else {
        U = 1 - Math.pow(10, -(Tv + 0.085) / 0.933);
      }
      U = Math.max(0, Math.min(0.999, U));
      const label = t_days < 365 ? `${Math.round(t_days)}d` : `${(t_days / 365).toFixed(1)}yr`;
      points.push({
        time_days: parseFloat(t_days.toFixed(1)),
        time_label: label,
        U_pct: parseFloat((U * 100).toFixed(1)),
        settlement_mm: parseFloat((U * r.Sc_mm).toFixed(2)),
      });
    }
    return points;
  }, [r, Cv_val]);

  const consolStructured = useMemo(() => {
    if (!r) return {};
    const soil = SOIL_PRESETS[soilIdx];
    return {
      calculator: "foundation-settlement-terzaghi",
      standard: "Terzaghi 1943 / ASCE 7 / IBC 2021",
      generated: new Date().toISOString(),
      inputs: {
        soil_type: soil.label, B_m: parseFloat(B), L_m: parseFloat(L),
        q_net_kPa: parseFloat(q_net), H_clay_m: parseFloat(H_clay),
        Cv_m2_yr: Cv_val, Hdr_m: r.Hdr, drainage: DRAIN_OPTIONS[drainIdx].label,
      },
      results: {
        Si_mm: r.Si_mm.toFixed(1), Sc_mm: r.Sc_mm.toFixed(1), St_mm: r.St_mm.toFixed(1),
        t50_days: r.t50_days?.toFixed(0), t90_days: r.t90_days?.toFixed(0),
      },
      chart: {
        xAxis: { key: "time_days", label: "Time (days)" },
        series: [
          { key: "U_pct",        label: "% Primary Consolidation", color: "var(--clr-gold)" },
          { key: "settlement_mm", label: "Consolidation Settlement (mm)", color: "#f97316" },
        ],
        milestones: [
          { U_pct: 50, time_days: r.t50_days?.toFixed(0) },
          { U_pct: 90, time_days: r.t90_days?.toFixed(0) },
        ],
        data: consolChartData,
      },
    };
  }, [r, soilIdx, B, L, q_net, H_clay, Cv_val, drainIdx, consolChartData]);

  const fmt1 = (v: number) => v.toFixed(1);
  const fmt2 = (v: number) => v.toFixed(2);

  return (
    <>
      <SiteMeta
        title="Foundation Settlement Calculator — Terzaghi Consolidation | Kojie.works"
        description="Foundation settlement calculator using Terzaghi's primary consolidation theory and elastic immediate settlement. Compute Si, Sc, total settlement, time for 50% and 90% consolidation, and stress increase using 2:1 method. Licensed geotechnical engineering tool."
        canonical={`https://kojie.works${BASE_URL}/foundation-settlement`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">CIVIL & GEOTECHNICAL · TERZAGHI · BOUSSINESQ</p>
          <h1 className="text-4xl font-display font-black tracking-tight">Foundation Settlement</h1>
          <p className="text-lg font-display text-primary mt-1">Immediate · Consolidation · Time Rate</p>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
            Immediate elastic settlement (Si) and Terzaghi primary consolidation settlement (Sc) for rectangular footings on cohesive soils. Includes 2:1 stress distribution, time-rate curves for 50% and 90% consolidation, and NC/OC clay treatment.
          </p>
        </div>

        {/* Soil Properties */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Soil Properties</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SOIL_PRESETS.map((s, i) => (
              <button key={i} onClick={() => setSoilIdx(i)}
                className={`py-2.5 px-4 rounded-lg text-xs text-left border transition-colors ${soilIdx === i ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/30"}`}>
                {s.label}
                {s.Es > 0 && <span className="opacity-70 ml-1">Es={s.Es}MPa, Cc={s.Cc}, e₀={s.e0}</span>}
              </button>
            ))}
          </div>
          {isCustom && (
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Es (MPa)", key: "Es",    hint: "Elastic modulus. Clay: 2–50 MPa" },
                { label: "μ (Poisson)", key: "mu", hint: "Clay: 0.35–0.45, Sand: 0.25–0.35" },
                { label: "Cc",        key: "Cc",   hint: "Compression index. Clay: 0.1–1.2" },
                { label: "e₀",        key: "e0",   hint: "Initial void ratio. Clay: 0.5–2.5" },
                { label: "Cv (m²/yr)",key: "Cv",   hint: "Coeff. of consolidation. Clay: 0.05–5" },
                { label: "γ (kN/m³)", key: "gamma",hint: "Unit weight. Saturated clay: 15–20" },
              ].map(({ label, key, hint }) => (
                <div key={key}>
                  <label className="block text-xs text-muted-foreground mb-1">{label}</label>
                  <input type="number" step="any" value={(customSoil as any)[key]}
                    onChange={e => setCustomSoil(prev => ({ ...prev, [key]: e.target.value }))}
                    className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
                  <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Foundation Geometry */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Foundation Geometry & Loading</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: "Width B (m)",               val: B,     set: setB,     hint: "Footing width" },
              { label: "Length L (m)",              val: L,     set: setL,     hint: "Footing length (= B for square)" },
              { label: "Depth of Foundation Df (m)",val: Df,    set: setDf,    hint: "Below grade to footing base" },
              { label: "Net Bearing Pressure (kPa)",val: q_net, set: setQNet,  hint: "Net load / footing area" },
              { label: "Clay Layer Thickness H (m)",val: H_clay,set: setHClay, hint: "Compressible layer to be consolidated" },
              { label: "Depth to Mid-Layer zm (m)", val: zMid,  set: setZMid,  hint: "From footing base to center of clay layer" },
            ].map(({ label, val, set, hint }) => (
              <div key={label}>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">{label}</label>
                <input type="number" step="any" value={val} onChange={e => set(e.target.value)}
                  className="w-full bg-input border border-border rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
                <p className="text-xs text-muted-foreground mt-1">{hint}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Footing Type</label>
              {FOOTING_OPTIONS.map((f, i) => (
                <button key={f.key} onClick={() => setFootIdx(i)}
                  className={`block w-full text-left py-2 px-3 mb-1.5 rounded-lg text-xs border transition-colors ${footIdx === i ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/30"}`}>
                  <div className="font-semibold">{f.label}</div>
                  <div className="opacity-70 mt-0.5">{f.note}</div>
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Drainage Conditions</label>
              {DRAIN_OPTIONS.map((d, i) => (
                <button key={d.key} onClick={() => setDrainIdx(i)}
                  className={`block w-full text-left py-2 px-3 mb-1.5 rounded-lg text-xs border transition-colors ${drainIdx === i ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/30"}`}>
                  {d.label}
                </button>
              ))}
              <div className="mt-3">
                <label className="block text-xs text-muted-foreground mb-1">Preconsolidation Stress σ'c (kPa) — 0 for NC clay</label>
                <input type="number" min="0" value={OC} onChange={e => setOC(e.target.value)} placeholder="0 = normally consolidated"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
            </div>
          </div>
        </div>

        {/* Results */}
        {r && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Settlement Results</h2>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Immediate Settlement Si",     val: `${fmt1(r.Si_mm)} mm`, big: true },
                { label: "Consolidation Settlement Sc", val: `${fmt1(r.Sc_mm)} mm`, big: true },
                { label: "Total Settlement St",         val: `${fmt1(r.St_mm)} mm`, big: true },
              ].map(m => (
                <div key={m.label} className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                  <p className="font-bold font-mono text-xl text-primary mt-1">{m.val}</p>
                  {m.label.includes("Total") && (
                    <p className={`text-xs mt-1 ${r.St_mm > r.allowSingle ? "text-yellow-400" : "text-green-400"}`}>
                      {r.St_mm > r.allowSingle ? "⚠ Exceeds typical 25mm limit" : "Within typical 25mm limit"}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Stress Increase Δσ at mid-layer", val: `${fmt1(r.dSigma)} kPa` },
                { label: "Initial Vert. Stress σ'v0",       val: `${fmt1(r.sigma_v0)} kPa` },
                { label: "Influence Factor If",             val: fmt2(r.If) },
                { label: "L/B Ratio",                       val: fmt2(r.LB) },
              ].map(m => (
                <div key={m.label} className="border border-border bg-muted/20 rounded-lg p-3">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                  <p className="font-mono font-bold text-sm mt-0.5">{m.val}</p>
                </div>
              ))}
            </div>

            {/* Time Rate */}
            {(r.t50_days !== null || r.t90_days !== null) && (
              <div className="grid grid-cols-2 gap-3">
                <div className="border border-secondary/20 bg-secondary/5 rounded-xl p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Time for 50% Consolidation</p>
                  <p className="font-mono font-bold text-xl text-secondary mt-1">{r.t50_days! < 365 ? `${Math.round(r.t50_days!)} days` : `${(r.t50_days!/365).toFixed(1)} years`}</p>
                  <p className="text-xs text-muted-foreground mt-1">Tv50 = 0.197, Hdr = {fmt1(r.Hdr)} m</p>
                </div>
                <div className="border border-secondary/20 bg-secondary/5 rounded-xl p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Time for 90% Consolidation</p>
                  <p className="font-mono font-bold text-xl text-secondary mt-1">{r.t90_days! < 365 ? `${Math.round(r.t90_days!)} days` : `${(r.t90_days!/365).toFixed(1)} years`}</p>
                  <p className="text-xs text-muted-foreground mt-1">Tv90 = 0.848</p>
                </div>
              </div>
            )}

            <SaveToProject tool="foundation-settlement" toolLabel="Foundation Settlement (Terzaghi)"
              inputs={{ B: parseFloat(B), L: parseFloat(L), qnet: parseFloat(q_net), H: parseFloat(H_clay), soil: SOIL_PRESETS[soilIdx].label }}
              outputs={{
                Si_mm: r.Si_mm, Sc_mm: r.Sc_mm, St_mm: r.St_mm, t50_days: r.t50_days, t90_days: r.t90_days,
                ...(consolChartData.length > 0 ? {
                  chartMeta: {
                    type: "terzaghi-consolidation-curve",
                    title: "Primary Consolidation vs Time",
                    standard: "Terzaghi 1943 / ASCE 7 / IBC 2021",
                    series: ["% Primary Consolidation", "Consolidation Settlement (mm)"],
                    milestones: { t50_days: r.t50_days, t90_days: r.t90_days },
                    Hdr_m: r.Hdr,
                    Cv_m2yr: Cv_val,
                    exportAvailable: true,
                  },
                } : {}),
              }}
              resultSummary={`${SOIL_PRESETS[soilIdx].label.split(" (")[0]} · St=${r.St_mm.toFixed(0)}mm · T90=${r.t90_days ? (r.t90_days < 365 ? `${Math.round(r.t90_days)}d` : `${(r.t90_days / 365).toFixed(1)}yr`) : "N/A"}`}
            />
          </div>
        )}

        {/* Chart: Consolidation vs Time */}
        {consolChartData.length > 1 && r && (
          <ChartExportPanel
            title="Primary Consolidation vs Time"
            subtitle={`Terzaghi 1-D consolidation · Hdr = ${r.Hdr.toFixed(1)} m · Cv = ${Cv_val} m²/yr`}
            filename={`consolidation-${SOIL_PRESETS[soilIdx].label.replace(/[^a-z0-9]/gi, "-")}`}
            structuredOutput={consolStructured}
          >
            <p className="text-[13px] text-muted-foreground mb-3">
              Settlement progresses along the Terzaghi consolidation curve. T50 and T90 milestones mark when 50% and 90% of primary consolidation is complete.
            </p>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={consolChartData} margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                <XAxis dataKey="time_days" stroke="#6b7280" tick={{ fontSize: 10 }}
                  tickFormatter={v => v < 365 ? `${Math.round(v)}d` : `${(v / 365).toFixed(1)}yr`}
                  label={{ value: "Time", position: "insideBottom", offset: -2, fontSize: 12.5, fill: "#6b7280" }} />
                <YAxis yAxisId="left" stroke="var(--clr-gold)" tick={{ fontSize: 11 }} domain={[0, 100]}
                  label={{ value: "% Consolidation", angle: -90, position: "insideLeft", fontSize: 12.5, fill: "var(--clr-gold)" }} />
                <YAxis yAxisId="right" orientation="right" stroke="#f97316" tick={{ fontSize: 11 }}
                  label={{ value: "Settlement (mm)", angle: 90, position: "insideRight", fontSize: 13, fill: "#f97316" }} />
                <Tooltip
                  contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid #d4a843", borderRadius: 8, fontSize: 12 }}
                  labelFormatter={v => {
                    const d = parseFloat(String(v));
                    return d < 365 ? `${Math.round(d)} days` : `${(d / 365).toFixed(2)} years`;
                  }}
                  formatter={(val: number, name: string) => [
                    name.includes("%") ? `${val.toFixed(1)} %` : `${val.toFixed(2)} mm`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12.5, paddingTop: 8 }} />
                {r.t50_days != null && (
                  <ReferenceLine yAxisId="left" x={r.t50_days} stroke="var(--clr-gold)" strokeDasharray="4 3" strokeWidth={1.5}
                    label={{ value: "T50", fontSize: 13, fill: "var(--clr-gold)", position: "insideTopRight" }} />
                )}
                {r.t90_days != null && (
                  <ReferenceLine yAxisId="left" x={r.t90_days} stroke="#f97316" strokeDasharray="4 3" strokeWidth={1.5}
                    label={{ value: "T90", fontSize: 13, fill: "#f97316", position: "insideTopRight" }} />
                )}
                <ReferenceLine yAxisId="left" y={90} stroke="#f9731640" strokeDasharray="3 4" strokeWidth={1} />
                <ReferenceLine yAxisId="left" y={50} stroke="var(--clr-gold-border)" strokeDasharray="3 4" strokeWidth={1} />
                <Line yAxisId="left"  type="monotone" dataKey="U_pct"        name="% Primary Consolidation" stroke="var(--clr-gold)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                <Line yAxisId="right" type="monotone" dataKey="settlement_mm" name="Consol. Settlement (mm)"  stroke="#f97316" strokeWidth={1.5} strokeDasharray="5 3" dot={false} activeDot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartExportPanel>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-5 py-4 text-sm text-muted-foreground hover:text-foreground">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Settlement Theory Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border text-xs text-muted-foreground space-y-2 mt-3">
              <p><strong className="text-foreground">Immediate settlement</strong>: Si = q × B × (1−μ²)/Es × If. Occurs immediately upon load application. Dominates for sands and gravel; small for clays.</p>
              <p><strong className="text-foreground">Primary consolidation</strong>: Sc = Cc×H/(1+e₀) × log₁₀((σ'v₀+Δσ)/σ'v₀). Occurs as excess pore pressure dissipates in clay. May take months to decades.</p>
              <p><strong className="text-foreground">2:1 stress distribution</strong>: Δσ = q×B×L / ((B+z)(L+z)) — conservative simplification of Boussinesq. Underestimates stress for narrow deep layers.</p>
              <p><strong className="text-foreground">Consolidation time</strong>: t = Tv × H²dr / Cv. Tv50 = π/4×U² for U{"≤"}60%, then Tv = −0.933log(1−U)−0.085.</p>
              <p><strong className="text-foreground">Typical limits</strong>: Total settlement 25 mm (sensitive structures), 50 mm (industrial), 75 mm (flexible). Differential settlement L/600 for most buildings.</p>
              <p>References: Terzaghi & Peck (1948) · Das, Principles of Geotechnical Engineering · ASCE 7 · IBC 2021 §1803</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
