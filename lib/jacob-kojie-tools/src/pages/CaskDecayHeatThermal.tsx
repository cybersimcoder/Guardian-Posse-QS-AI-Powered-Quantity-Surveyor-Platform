import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import {
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Thermometer,
  Activity,
  Flame,
  TrendingDown,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Cask Decay Heat & Thermal Envelope
//
// Physics:
//   Total decay heat:    Q(t) [W] = Σᵢ Aᵢ(t) · qᵢ
//   Per-nuclide:         qᵢ [W/Bq] = Ē_total,i [MeV/dis] · 1.6022e-13 [J/MeV]
//                        qᵢ [W/Ci] = 5.927e-3 · Ē_total,i [MeV/dis]
//   Activity decay:      Aᵢ(t) = Aᵢ(0) · exp(−λᵢ t)
//   Pu-241→Am-241:       Bateman ingrowth (Am-241 has ~1000× q of Pu-241 →
//                        decay heat RISES for the first ~75 yr for Pu-heavy waste)
//                        A_Am(t) = A_Am(0)·e^(−λ_Am t)
//                                + A_Pu(0)·[λ_Am/(λ_Pu − λ_Am)]·(e^(−λ_Am t) − e^(−λ_Pu t))
//
//   Cask surface heat balance (steady state, lumped surface temperature):
//     Q = ε σ A_s (T_s⁴ − T_amb⁴)  +  h_conv A_s (T_s − T_amb)
//     σ = 5.670374e-8 W·m⁻²·K⁻⁴ (Stefan–Boltzmann)
//     Solve T_s by Newton iteration on monotone increasing g(T_s) = LHS − Q.
//
//   Cylindrical cask surface area:
//     A_s = π D H (lateral) + 2 × π D²/4 (top + bottom)
//          = π D H + π D² / 2
//
//   Natural-convection h_conv (vertical cylinder, air, free convection):
//     h ≈ 1.42 · (ΔT / L)^0.25     [W/m²·K]   (McAdams correlation)
//     Auto-mode iterates h with ΔT.
//
// Data sources:
//   Per-nuclide decay energies Ē_total : ICRP Publication 107 + ORIGEN-S /
//     SCALE 6.2 isotope inventory tables (decay heat constants validated
//     against NRC RG 3.54 and ANSI/ANS-5.1).
//   Half-lives                          : NNDC NuDat 3.0
//
// Regulatory limits (selectable):
//   10 CFR 71.43(g)   Type B shipping cask accessible surface ≤ 50 °C in shade
//                     (38 °C ambient, 10 CFR 71.71 normal conditions of transport)
//   10 CFR 72.122(h)  ISFSI thermal performance — fuel cladding 400 °C long-term
//                     (570 °C short-term off-normal); structures within design
//   10 CFR 72.128     SSC design criteria for storage
//   NRC RG 7.10       Thermal evaluation of shipping packages (50 °C surface)
//   ACI 349 / RG 1.81 Concrete overpack ≤ 65 °C bulk, ≤ 95 °C local
// ─────────────────────────────────────────────────────────────────────────────

const LN2 = Math.log(2);
const SIGMA = 5.670374e-8;       // Stefan–Boltzmann, W·m⁻²·K⁻⁴
const BQ_PER_CI = 3.7e10;

// ───────── Nuclide library ──────────────────────────────────────────────────
// q [W/Bq] = Ē_total [MeV/dis] × 1.6022e-13
// Ē_total covers β-avg, γ, α, conversion-electrons, X-rays, recoil; recoverable
// energy that becomes heat in the package (neutrino energy is excluded).
interface Nuclide {
  key: string;
  label: string;
  halfLife_yr: number;
  E_total_MeV: number;  // Total recoverable decay energy per disintegration (heat)
  q_W_per_Bq: number;   // derived
  notes?: string;
}

function nuc(key: string, label: string, halfLife_yr: number, E_total_MeV: number, notes?: string): Nuclide {
  return { key, label, halfLife_yr, E_total_MeV, q_W_per_Bq: E_total_MeV * 1.6022e-13, notes };
}

// Validated against ORIGEN-S / SCALE 6.2 (Q_per_Ci in comments for cross-check).
const NUCLIDES: Nuclide[] = [
  // Activation products (steel / nickel-base / concrete)
  nuc("Co-60",  "Co-60",                          5.271,    2.601, "γ + β; dominant activated-steel heater 0–50 yr.    q ≈ 0.01542 W/Ci"),
  nuc("Cs-137", "Cs-137 (+ Ba-137m equil.)",      30.07,    0.799, "Fission-product heater 30–300 yr.                   q ≈ 0.00473 W/Ci"),
  nuc("Sr-90",  "Sr-90 (+ Y-90 equil.)",          28.79,    1.130, "β-only pair; 2.28 MeV Y-90 β dominates.             q ≈ 0.00670 W/Ci"),
  nuc("Fe-55",  "Fe-55",                          2.737,    0.0058,"EC + Mn-Kα X-rays; very low heat per Ci.            q ≈ 3.4e-5 W/Ci"),
  nuc("Ni-63",  "Ni-63",                          101.2,    0.0171,"β-only; 17 keV E_avg.                                q ≈ 1.01e-4 W/Ci"),
  nuc("Mn-54",  "Mn-54",                          0.855,    0.839, "EC + 835 keV γ.                                      q ≈ 0.00497 W/Ci"),
  nuc("Zn-65",  "Zn-65",                          0.668,    0.584, "EC + β⁺ + γ.                                          q ≈ 0.00346 W/Ci"),
  nuc("Eu-152", "Eu-152",                         13.54,    1.400, "Concrete-activation marker.                          q ≈ 0.00830 W/Ci"),
  nuc("Eu-154", "Eu-154",                         8.601,    1.610, "Concrete-activation marker.                          q ≈ 0.00954 W/Ci"),
  nuc("H-3",    "H-3 (tritium)",                  12.32,    0.00569,"β-only, 5.7 keV E_avg.                              q ≈ 3.37e-5 W/Ci"),
  nuc("C-14",   "C-14",                           5730,     0.0495,"β-only, 49 keV E_avg.                                q ≈ 2.93e-4 W/Ci"),

  // Long-lived activation
  nuc("Ni-59",  "Ni-59",                          7.60e4,   0.0085,"EC.                                                  q ≈ 5.04e-5 W/Ci"),
  nuc("Nb-94",  "Nb-94",                          2.03e4,   2.050, "γ + β; activated-steel long-lived heater.            q ≈ 0.01215 W/Ci"),
  nuc("Tc-99",  "Tc-99",                          2.111e5,  0.085, "β-only, 85 keV E_avg.                                q ≈ 5.04e-4 W/Ci"),
  nuc("I-129",  "I-129",                          1.57e7,   0.0710,"β + γ.                                               q ≈ 4.21e-4 W/Ci"),

  // Actinides (α heaters)
  nuc("Pu-238", "Pu-238",                         87.74,    5.593, "α; RTG fuel. Major thermal driver in TRU waste.     q ≈ 0.03314 W/Ci"),
  nuc("Pu-239", "Pu-239",                         24110,    5.156, "α.                                                   q ≈ 0.03057 W/Ci"),
  nuc("Pu-240", "Pu-240",                         6561,     5.255, "α.                                                   q ≈ 0.03115 W/Ci"),
  nuc("Pu-241", "Pu-241 (β⁻ → Am-241)",           14.4,     0.00569,"β-only (low Q); ingrows Am-241 with q 1000× higher. q ≈ 3.37e-5 W/Ci"),
  nuc("Am-241", "Am-241",                         432.2,    5.638, "α; long-lived TRU thermal driver.                    q ≈ 0.03342 W/Ci"),
  nuc("Cm-244", "Cm-244",                         18.10,    5.948, "α; high heat-per-Ci in SNF.                          q ≈ 0.03526 W/Ci"),
  nuc("Cm-242", "Cm-242",                         0.4458,   6.220, "α; very high short-term heater.                      q ≈ 0.03687 W/Ci"),
];

const PU241 = NUCLIDES.find(n => n.key === "Pu-241")!;
const AM241 = NUCLIDES.find(n => n.key === "Am-241")!;

// ───────── Bateman: Pu-241 → Am-241 ingrowth ────────────────────────────────
function pu241_to_am241(A_Pu0_Bq: number, A_Am0_Bq: number, t_yr: number): { Pu: number; Am: number } {
  const lp = LN2 / PU241.halfLife_yr;
  const la = LN2 / AM241.halfLife_yr;
  const Pu = A_Pu0_Bq * Math.exp(-lp * t_yr);
  let Am: number;
  if (Math.abs(lp - la) < 1e-12) {
    // Degenerate λ_p == λ_a — L'Hôpital limit of the standard Bateman:
    //   A_Am(t) = A_Am(0)·e^(−λt) + A_Pu(0)·λ·t·e^(−λt)
    // (Defensive guard — physically λ_Pu241 ≠ λ_Am241, but protects against
    //  future edits to the half-life table.)
    const e = Math.exp(-la * t_yr);
    Am = A_Am0_Bq * e + A_Pu0_Bq * la * t_yr * e;
  } else {
    Am = A_Am0_Bq * Math.exp(-la * t_yr)
       + A_Pu0_Bq * (la / (lp - la)) * (Math.exp(-la * t_yr) - Math.exp(-lp * t_yr));
  }
  return { Pu, Am: Math.max(0, Am) };
}

// ───────── Activity vector at time t (handles Bateman) ──────────────────────
function activityAt(A0: Record<string, number>, t_yr: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of NUCLIDES) {
    if (n.key === "Pu-241" || n.key === "Am-241") continue;
    const a0 = A0[n.key] ?? 0;
    if (a0 <= 0) { out[n.key] = 0; continue; }
    out[n.key] = a0 * Math.exp(-LN2 * t_yr / n.halfLife_yr);
  }
  const { Pu, Am } = pu241_to_am241(A0["Pu-241"] ?? 0, A0["Am-241"] ?? 0, t_yr);
  out["Pu-241"] = Pu;
  out["Am-241"] = Am;
  return out;
}

// ───────── Total decay heat at time t ───────────────────────────────────────
function totalHeat_W(A: Record<string, number>): number {
  let Q = 0;
  for (const n of NUCLIDES) Q += (A[n.key] ?? 0) * n.q_W_per_Bq;
  return Q;
}
function perNuclideHeat_W(A: Record<string, number>): { key: string; W: number; pct: number }[] {
  const rows = NUCLIDES.map(n => ({ key: n.key, W: (A[n.key] ?? 0) * n.q_W_per_Bq }));
  const tot = rows.reduce((s, r) => s + r.W, 0);
  return rows
    .map(r => ({ ...r, pct: tot > 0 ? 100 * r.W / tot : 0 }))
    .sort((a, b) => b.W - a.W);
}

// ───────── Cask surface heat balance (Newton iteration) ─────────────────────
// Solve Q = ε σ A_s (T_s⁴ − T_amb⁴) + h A_s (T_s − T_amb)  for T_s [K].
interface ThermalIn {
  Q_W: number;
  A_s_m2: number;
  epsilon: number;
  h_conv: number;   // W/m²·K. Set to NaN to auto-compute with McAdams.
  T_amb_K: number;
  L_char_m: number; // characteristic vertical length for natural-conv correlation
}
function solveSurfaceT(input: ThermalIn): { T_s_K: number; h_used: number; q_rad: number; q_conv: number } {
  const { Q_W, A_s_m2, epsilon, T_amb_K, L_char_m } = input;
  if (Q_W <= 0 || A_s_m2 <= 0) return { T_s_K: T_amb_K, h_used: input.h_conv || 0, q_rad: 0, q_conv: 0 };

  const calc_h = (dT: number) => {
    if (!isNaN(input.h_conv)) {
      // Defensive: manual h must be positive and finite to keep Newton iteration well-posed.
      const h = input.h_conv;
      if (!isFinite(h) || h <= 0) return 0.5;
      return Math.min(1000, h);
    }
    if (dT <= 0) return 1.5;
    // McAdams: h = 1.42 * (ΔT / L)^0.25 for laminar natural convection on vertical surface
    return 1.42 * Math.pow(dT / Math.max(L_char_m, 0.1), 0.25);
  };

  // Newton iteration with under-relaxation
  let T = T_amb_K + Math.max(5, Math.min(200, Q_W / Math.max(A_s_m2, 0.01) / 10));  // initial guess
  let h_used = calc_h(T - T_amb_K);
  for (let it = 0; it < 100; it++) {
    h_used = calc_h(T - T_amb_K);
    const g  = epsilon * SIGMA * A_s_m2 * (T ** 4 - T_amb_K ** 4) + h_used * A_s_m2 * (T - T_amb_K) - Q_W;
    const gp = 4 * epsilon * SIGMA * A_s_m2 * T ** 3 + h_used * A_s_m2;
    const dT = g / gp;
    T -= dT * 0.7;     // under-relaxation for stability
    if (Math.abs(dT) < 1e-4) break;
    if (T < T_amb_K) T = T_amb_K + 0.1;
  }
  const q_rad = epsilon * SIGMA * A_s_m2 * (T ** 4 - T_amb_K ** 4);
  const q_conv = h_used * A_s_m2 * (T - T_amb_K);
  return { T_s_K: T, h_used, q_rad, q_conv };
}

// ───────── Utilities ─────────────────────────────────────────────────────────
function sci(x: number, sig = 3): string {
  if (!isFinite(x) || x === 0) return "0";
  const ax = Math.abs(x);
  if (ax >= 1e-2 && ax < 1e4) return Number(x.toPrecision(sig)).toString();
  return x.toExponential(sig - 1);
}
function fmtPower(W: number): string {
  if (W === 0) return "0 W";
  const a = Math.abs(W);
  if (a >= 1e6) return `${(W / 1e6).toPrecision(3)} MW`;
  if (a >= 1e3) return `${(W / 1e3).toPrecision(3)} kW`;
  if (a >= 1)   return `${W.toPrecision(3)} W`;
  if (a >= 1e-3)return `${(W * 1e3).toPrecision(3)} mW`;
  return `${W.toExponential(2)} W`;
}
function CtoK(C: number) { return C + 273.15; }
function KtoC(K: number) { return K - 273.15; }

// Preset limits
type LimitPreset = "type_b_shipping" | "isfsi_concrete" | "isfsi_metal" | "custom";
interface Limit {
  key: LimitPreset;
  label: string;
  T_max_C: number;
  basis: string;
}
const LIMITS: Limit[] = [
  { key: "type_b_shipping", label: "Type B shipping cask — accessible surface (shade)", T_max_C: 50,  basis: "10 CFR 71.43(g) · IAEA SSR-6 ¶662 · NRC RG 7.10" },
  { key: "isfsi_concrete",  label: "ISFSI concrete overpack — bulk concrete",            T_max_C: 65,  basis: "10 CFR 72.128 · ACI 349 · NRC RG 1.81" },
  { key: "isfsi_metal",     label: "ISFSI metal cask — accessible surface (occupied)",   T_max_C: 85,  basis: "10 CFR 72.122(h) · NUREG-1536 §4.5" },
  { key: "custom",          label: "Custom limit",                                       T_max_C: 100, basis: "User-specified design temperature" },
];

// ───────── Standards map ─────────────────────────────────────────────────────
const STANDARDS = [
  { code: "10 CFR 71.43(g)",   title: "General standards for all packages — accessible surface temperature", relevance: "≤50 °C in shade for accessible Type B shipping package surfaces under normal conditions (10 CFR 71.71). The selectable Type-B preset enforces this." },
  { code: "10 CFR 71.71",      title: "Normal conditions of transport (NCT)", relevance: "Defines 38 °C (100 °F) ambient with insolation — the default ambient temperature in this tool." },
  { code: "10 CFR 72.122(h)",  title: "Overall requirements — ISFSI thermal performance", relevance: "Storage systems must keep SSCs within design temperatures; cladding ≤ 400 °C long-term, ≤ 570 °C short-term off-normal." },
  { code: "10 CFR 72.128",     title: "Design criteria for spent-fuel storage and handling systems", relevance: "Concrete-overpack and confinement-boundary thermal margins; 65 °C bulk concrete is the canonical pass criterion." },
  { code: "NRC RG 7.10",       title: "Establishing Quality Assurance Programs for Packaging Used in Transport of Radioactive Material", relevance: "QA program guidance for transport-package activities (design, fabrication, testing, use). NOT a thermal-evaluation methodology — listed here as a parallel QA requirement, not as the basis for the heat-balance math implemented in this tool." },
  { code: "NRC RG 1.81",       title: "Independent Spent Fuel Storage Facilities", relevance: "Concrete thermal design reference; ACI 349 limits propagated through 72.128." },
  { code: "NUREG-1536",        title: "Standard Review Plan for Spent Fuel Dry Storage Systems at a General License Facility", relevance: "Defines the dry-cask thermal acceptance pathway and the heat-balance methodology this tool implements at screening level." },
  { code: "NUREG-1567",        title: "Standard Review Plan for Spent Fuel Dry Storage Facilities", relevance: "Site-license SRP — same thermal methodology, additional site-boundary criteria." },
  { code: "ANSI/ANS-5.1-2014", title: "Decay Heat Power in Light Water Reactors", relevance: "Reference standard for the LWR fission-product decay-heat functional curve f(t). This tool does NOT implement the ANS-5.1 functional form — it computes Q(t)=Σᵢ Aᵢ(t)·qᵢ from the user-entered nuclide inventory, which is appropriate for separated-isotope inventories (TRU, activated metals, contained sources) but is not equivalent to ANS-5.1 for spent-fuel bulk decay heat. For spent-fuel applications use ORIGEN/SCALE or the ANS-5.1 closed-form curve directly." },
  { code: "NRC RG 3.54",       title: "Spent Fuel Heat Generation in an Independent Spent Fuel Storage Installation", relevance: "Burnup-credit-aware decay-heat methodology; comparison reference for the per-nuclide q[W/Ci] table used here." },
  { code: "ASME III Div 3",    title: "Containments for Transportation and Storage of Spent Fuel and HLW", relevance: "Code stress + temperature limits for the metal cask body; this tool's surface temperature feeds the ASME III thermal-stress analysis input." },
  { code: "ACI 349",           title: "Code Requirements for Nuclear Safety-Related Concrete Structures", relevance: "Concrete temperature limits — 65 °C bulk normal, 95 °C local short-term — the basis for the ISFSI concrete preset here." },
  { code: "IAEA SSR-6 (Rev.1)",title: "Regulations for the Safe Transport of Radioactive Material", relevance: "International equivalent of 10 CFR 71 — same 50 °C accessible-surface limit; harmonizes with 71.43(g)." },
  { code: "ICRP Publication 107", title: "Nuclear Decay Data for Dosimetric Calculations", relevance: "Source for per-nuclide E_total[MeV/dis] used to compute q[W/Bq]." },
  { code: "ORIGEN-S / SCALE 6.2", title: "Oak Ridge Isotope Generation and Depletion Code", relevance: "Industry-standard inventory and decay-heat reference; cross-validation source for this tool's q values." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function CaskDecayHeatThermal() {
  const [, navigate] = useLocation();

  // ── Inputs ────────────────────────────────────────────────────────────────
  const [unit, setUnit] = useState<"Bq" | "MBq" | "GBq" | "TBq" | "Ci">("TBq");
  // Default preset: a representative TRU waste drum (Am-241 + Pu-239 + Cs-137)
  const defaultVals: Record<string, string> = Object.fromEntries(NUCLIDES.map(n => [n.key, "0"]));
  defaultVals["Am-241"] = "5";    // 5 TBq Am-241 — TRU waste signature
  defaultVals["Pu-239"] = "0.5";
  defaultVals["Pu-241"] = "50";   // ingrows more Am-241 over decades
  defaultVals["Cs-137"] = "2";
  defaultVals["Co-60"]  = "0.1";
  const [vals, setVals] = useState<Record<string, string>>(defaultVals);

  // Cask geometry
  const [geomMode, setGeomMode] = useState<"cylinder" | "direct">("cylinder");
  const [diameterStr, setDiameterStr] = useState("1.8");   // m (typical TRU-DOT 72B drum-overpack)
  const [heightStr, setHeightStr]     = useState("3.0");   // m
  const [areaStr, setAreaStr]         = useState("20.0");  // m²

  // Surface / cooling
  const [epsilonStr, setEpsilonStr]  = useState("0.85");   // painted steel
  const [hMode, setHMode] = useState<"auto" | "manual">("auto");
  const [hStr, setHStr] = useState("5.0");
  const [TambStr, setTambStr] = useState("38");            // °C — 10 CFR 71.71 default

  const [limitKey, setLimitKey] = useState<LimitPreset>("type_b_shipping");
  const [customLimitStr, setCustomLimitStr] = useState("100");
  const [timeStr, setTimeStr] = useState("0");             // initial time offset (yr from t=0 inventory)
  const [horizonStr, setHorizonStr] = useState("200");     // chart horizon

  const [shown, setShown] = useState(true);

  // Unit conversion → Bq
  const toBq = (v: number) => {
    switch (unit) {
      case "Bq":  return v;
      case "MBq": return v * 1e6;
      case "GBq": return v * 1e9;
      case "TBq": return v * 1e12;
      case "Ci":  return v * BQ_PER_CI;
    }
  };

  const epsilon = Math.min(1, Math.max(0.05, parseFloat(epsilonStr) || 0.85));
  const T_amb_C = parseFloat(TambStr);
  const T_amb_K = CtoK(isFinite(T_amb_C) ? T_amb_C : 38);
  const h_manual = parseFloat(hStr);
  const limitC = limitKey === "custom" ? (parseFloat(customLimitStr) || 100) : LIMITS.find(l => l.key === limitKey)!.T_max_C;
  const t_offset_yr = Math.max(0, parseFloat(timeStr) || 0);
  const horizon_yr = Math.max(10, parseFloat(horizonStr) || 200);

  // Cask geometry
  const geom = useMemo(() => {
    if (geomMode === "direct") {
      const A = Math.max(0.1, parseFloat(areaStr) || 20);
      return { A_s_m2: A, L_char_m: Math.sqrt(A / Math.PI), D: NaN, H: NaN };
    }
    const D = Math.max(0.1, parseFloat(diameterStr) || 1.8);
    const H = Math.max(0.1, parseFloat(heightStr) || 3.0);
    const A_s = Math.PI * D * H + Math.PI * D * D / 2;
    return { A_s_m2: A_s, L_char_m: H, D, H };
  }, [geomMode, areaStr, diameterStr, heightStr]);

  // Build A0 in Bq
  const A0 = useMemo(() => {
    const out: Record<string, number> = {};
    for (const n of NUCLIDES) {
      const raw = parseFloat(vals[n.key] || "0");
      out[n.key] = isFinite(raw) && raw > 0 ? toBq(raw) : 0;
    }
    return out;
  }, [vals, unit]);

  // ── Calculation ──────────────────────────────────────────────────────────
  const result = useMemo(() => {
    if (!shown) return null;

    // Activity & heat at t_offset
    const A_now = activityAt(A0, t_offset_yr);
    const Q_now = totalHeat_W(A_now);
    const per   = perNuclideHeat_W(A_now);

    // Surface T now
    const th = solveSurfaceT({
      Q_W: Q_now,
      A_s_m2: geom.A_s_m2,
      epsilon,
      h_conv: hMode === "auto" ? NaN : h_manual,
      T_amb_K,
      L_char_m: geom.L_char_m,
    });

    // Profile: sample years to build Q(t) and T_s(t)
    const samples = 80;
    const profile: { t: number; Q: number; T_C: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      // log-ish sampling: more density near t=0
      const frac = i / samples;
      const t = horizon_yr * (Math.exp(3 * frac) - 1) / (Math.exp(3) - 1);
      const A_t = activityAt(A0, t_offset_yr + t);
      const Q_t = totalHeat_W(A_t);
      const th_t = solveSurfaceT({
        Q_W: Q_t,
        A_s_m2: geom.A_s_m2,
        epsilon,
        h_conv: hMode === "auto" ? NaN : h_manual,
        T_amb_K,
        L_char_m: geom.L_char_m,
      });
      profile.push({ t, Q: Q_t, T_C: KtoC(th_t.T_s_K) });
    }

    // Time to reach limit (T_s ≤ limit) — bisection if currently above
    let timeToLimit_yr: number | null = null;
    if (KtoC(th.T_s_K) > limitC) {
      let lo = 0, hi = Math.max(horizon_yr, 2000);
      // Check feasibility at horizon
      const A_far = activityAt(A0, t_offset_yr + hi);
      const Q_far = totalHeat_W(A_far);
      const th_far = solveSurfaceT({ Q_W: Q_far, A_s_m2: geom.A_s_m2, epsilon, h_conv: hMode === "auto" ? NaN : h_manual, T_amb_K, L_char_m: geom.L_char_m });
      if (KtoC(th_far.T_s_K) > limitC) {
        timeToLimit_yr = null; // never within horizon
      } else {
        for (let it = 0; it < 60; it++) {
          const mid = 0.5 * (lo + hi);
          const A_m = activityAt(A0, t_offset_yr + mid);
          const Q_m = totalHeat_W(A_m);
          const th_m = solveSurfaceT({ Q_W: Q_m, A_s_m2: geom.A_s_m2, epsilon, h_conv: hMode === "auto" ? NaN : h_manual, T_amb_K, L_char_m: geom.L_char_m });
          if (KtoC(th_m.T_s_K) > limitC) lo = mid; else hi = mid;
          if (hi - lo < 0.1) break;
        }
        timeToLimit_yr = 0.5 * (lo + hi);
      }
    }

    // Heat half-life: time for Q to fall to Q_now/2 (within horizon)
    let heatHalfLife_yr: number | null = null;
    const targetQ = Q_now / 2;
    for (let i = 0; i < profile.length - 1; i++) {
      if (profile[i].Q >= targetQ && profile[i + 1].Q <= targetQ) {
        const f = (profile[i].Q - targetQ) / (profile[i].Q - profile[i + 1].Q);
        heatHalfLife_yr = profile[i].t + f * (profile[i + 1].t - profile[i].t);
        break;
      }
    }

    // Detect rising-heat regime (Pu-241 ingrowth)
    const Q_peak = profile.reduce((m, p) => p.Q > m.Q ? p : m, { t: 0, Q: Q_now, T_C: KtoC(th.T_s_K) });
    const risingHeat = Q_peak.t > 0.5 && Q_peak.Q > 1.05 * Q_now;

    return {
      A_now, Q_now, per, th,
      profile, timeToLimit_yr, heatHalfLife_yr,
      Q_peak, risingHeat,
    };
  }, [shown, A0, t_offset_yr, geom, epsilon, hMode, h_manual, T_amb_K, limitC, horizon_yr]);

  // Verdict
  const verdict = useMemo(() => {
    if (!result || result.Q_now <= 0) return null;
    const T_C = KtoC(result.th.T_s_K);
    if (T_C > limitC) {
      return {
        tag: `EXCEEDS ${limitC} °C LIMIT by ${(T_C - limitC).toFixed(1)} °C`,
        cls: "text-red-400 bg-red-400/10 border-red-400/30",
        pass: false,
      };
    }
    const margin = limitC - T_C;
    if (margin < 5) return { tag: `Within limit — margin only ${margin.toFixed(1)} °C`, cls: "text-orange-400 bg-orange-400/10 border-orange-400/30", pass: true };
    if (margin < 15) return { tag: `Within limit — margin ${margin.toFixed(1)} °C`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30", pass: true };
    return { tag: `Comfortable margin — ${margin.toFixed(1)} °C below limit`, cls: "text-green-400 bg-green-400/10 border-green-400/30", pass: true };
  }, [result, limitC]);

  // Chart sizing
  const chartW = 640, chartH = 220, padL = 56, padR = 12, padT = 12, padB = 36;
  const plotW = chartW - padL - padR, plotH = chartH - padT - padB;

  return (
    <>
      <SiteMeta
        title="Cask Decay Heat & Thermal Envelope | Kojie"
        description="Licensed decay-heat and surface-temperature calculator for radioactive waste casks and shipping packages. Per-nuclide thermal power (ICRP-107 / ORIGEN-S q[W/Bq]), Pu-241 → Am-241 Bateman ingrowth, cylindrical-cask passive heat balance with Stefan–Boltzmann radiation + McAdams natural convection. Maps surface temperature against 10 CFR 71.43(g) Type B (50 °C), 10 CFR 72.128 / ACI 349 concrete (65 °C), and 10 CFR 72.122(h) ISFSI metal-cask limits."
        keywords="cask decay heat calculator, dry cask surface temperature, 10 CFR 71.43 shipping cask 50C, 10 CFR 72.128 ISFSI concrete temperature, ORIGEN decay heat, ICRP 107 decay energy, Pu-241 Am-241 ingrowth thermal, NUREG-1536, RG 7.10 thermal evaluation"
        canonical="https://kojie.works/kojie-tools/cask-decay-heat-thermal"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Cask Decay Heat & Thermal Envelope Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Decommissioning / Cask Thermal Design",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Computes total decay heat from any multi-nuclide source term (per-nuclide ICRP-107/ORIGEN-S q values, with Pu-241 → Am-241 Bateman ingrowth), solves the cylindrical-cask passive heat balance (Stefan–Boltzmann radiation + McAdams natural convection) for surface temperature, and posts margin vs 10 CFR 71.43(g) Type B (50 °C), 10 CFR 72.128 / ACI 349 concrete overpack (65 °C), and 10 CFR 72.122(h) ISFSI metal cask limits.",
            "url": "https://kojie.works/kojie-tools/cask-decay-heat-thermal",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          }
        ]}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <CheckCircle className="w-3.5 h-3.5" /> Licensed Calculator Bundle
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Cask Decay Heat &<br />
            <span className="text-primary">Thermal Envelope</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            Same Bq-vector, different multiplier. Per-nuclide decay-energy (ICRP-107 / ORIGEN-S)
            → total cask heat → passive-cooling steady-state surface temperature with
            <span className="text-foreground"> Stefan–Boltzmann radiation</span> +
            <span className="text-foreground"> McAdams natural convection</span>.
            Includes <span className="text-primary">Pu-241 → Am-241 ingrowth</span> so the heat curve correctly <em>rises</em>
            for the first ~75 yr in TRU-heavy waste. Posts margin vs 10 CFR 71.43(g) (Type B shipping, 50 °C),
            10 CFR 72.128 / ACI 349 (concrete overpack, 65 °C), and 10 CFR 72.122(h) (ISFSI metal cask).
          </p>
        </div>

        {/* Inputs */}
        <div className="space-y-5 bg-card border border-border rounded-2xl p-5 sm:p-6">

          {/* Source term */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Activity unit</Label>
              <Select value={unit} onValueChange={v => setUnit(v as typeof unit)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bq">Bq</SelectItem>
                  <SelectItem value="MBq">MBq</SelectItem>
                  <SelectItem value="GBq">GBq</SelectItem>
                  <SelectItem value="TBq">TBq</SelectItem>
                  <SelectItem value="Ci">Ci</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Inventory age <span className="text-xs font-normal text-muted-foreground">(yr)</span></Label>
              <Input type="number" min="0" step="any" value={timeStr} onChange={e => setTimeStr(e.target.value)} className="bg-background border-border" />
              <p className="text-[10px] text-muted-foreground">Years since the activity vector was characterized.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Chart horizon <span className="text-xs font-normal text-muted-foreground">(yr)</span></Label>
              <Input type="number" min="10" step="any" value={horizonStr} onChange={e => setHorizonStr(e.target.value)} className="bg-background border-border" />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Per-nuclide initial activity ({unit}) — leave 0 to exclude</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {NUCLIDES.map(n => (
                <div key={n.key} className="flex items-center gap-2 bg-background/50 border border-border rounded px-2 py-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono font-bold text-foreground truncate">{n.label}</p>
                    <p className="text-[10px] text-muted-foreground truncate">T½ {n.halfLife_yr >= 1000 ? sci(n.halfLife_yr) + " yr" : n.halfLife_yr + " yr"} · Ē {n.E_total_MeV.toFixed(3)} MeV/dis · q {sci(n.q_W_per_Bq * BQ_PER_CI)} W/Ci</p>
                  </div>
                  <Input
                    type="text"
                    value={vals[n.key] ?? "0"}
                    onChange={e => setVals(v => ({ ...v, [n.key]: e.target.value }))}
                    className="bg-background border-border w-24 h-7 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Cask geometry */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Cask geometry</Label>
              <Select value={geomMode} onValueChange={v => setGeomMode(v as typeof geomMode)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cylinder">Cylinder (D × H)</SelectItem>
                  <SelectItem value="direct">Direct surface area</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {geomMode === "cylinder" ? (
              <>
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-foreground">Diameter <span className="text-xs font-normal text-muted-foreground">(m)</span></Label>
                  <Input type="number" min="0.1" step="any" value={diameterStr} onChange={e => setDiameterStr(e.target.value)} className="bg-background border-border" />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-foreground">Height <span className="text-xs font-normal text-muted-foreground">(m)</span></Label>
                  <Input type="number" min="0.1" step="any" value={heightStr} onChange={e => setHeightStr(e.target.value)} className="bg-background border-border" />
                </div>
              </>
            ) : (
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-sm font-semibold text-foreground">Total external surface area <span className="text-xs font-normal text-muted-foreground">(m²)</span></Label>
                <Input type="number" min="0.1" step="any" value={areaStr} onChange={e => setAreaStr(e.target.value)} className="bg-background border-border" />
              </div>
            )}
          </div>

          {/* Surface + ambient */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Emissivity ε</Label>
              <Input type="number" min="0.05" max="1" step="0.05" value={epsilonStr} onChange={e => setEpsilonStr(e.target.value)} className="bg-background border-border" />
              <p className="text-[10px] text-muted-foreground">Painted steel 0.85; polished 0.10; concrete 0.90.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Convection h</Label>
              <Select value={hMode} onValueChange={v => setHMode(v as typeof hMode)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (natural)</SelectItem>
                  <SelectItem value="manual">Manual W/m²·K</SelectItem>
                </SelectContent>
              </Select>
              {hMode === "manual" && (
                <Input type="number" min="0.5" step="any" value={hStr} onChange={e => setHStr(e.target.value)} className="bg-background border-border h-8 text-xs" />
              )}
              <p className="text-[10px] text-muted-foreground">{hMode === "auto" ? "McAdams: h = 1.42 · (ΔT/L)^0.25" : "Free 3–8; forced air 25–100."}</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Ambient T <span className="text-xs font-normal text-muted-foreground">(°C)</span></Label>
              <Input type="number" step="any" value={TambStr} onChange={e => setTambStr(e.target.value)} className="bg-background border-border" />
              <p className="text-[10px] text-muted-foreground">10 CFR 71.71 NCT default = 38 °C.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Limit preset</Label>
              <Select value={limitKey} onValueChange={v => setLimitKey(v as LimitPreset)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LIMITS.map(l => <SelectItem key={l.key} value={l.key}>{l.T_max_C} °C — {l.label.split("—")[0].trim()}</SelectItem>)}
                </SelectContent>
              </Select>
              {limitKey === "custom" && (
                <Input type="number" min="20" step="any" value={customLimitStr} onChange={e => setCustomLimitStr(e.target.value)} className="bg-background border-border h-8 text-xs" />
              )}
              <p className="text-[10px] text-muted-foreground">{LIMITS.find(l => l.key === limitKey)?.basis}</p>
            </div>
          </div>

          <Button onClick={() => setShown(true)} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Compute Cask Thermal <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Results */}
        {result && result.Q_now > 0 && (
          <div className="space-y-6">

            {/* Verdict */}
            {verdict && (
              <div className={`rounded-xl border-2 p-5 ${verdict.cls}`}>
                <div className="flex items-start gap-3">
                  {verdict.pass ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" /> : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                  <div className="flex-1">
                    <p className="text-xs font-mono uppercase tracking-widest opacity-80">Surface temperature at t = {t_offset_yr.toFixed(1)} yr</p>
                    <p className="text-xl font-bold mt-0.5">T<sub>s</sub> = {KtoC(result.th.T_s_K).toFixed(1)} °C — {verdict.tag}</p>
                    <p className="text-xs opacity-80 mt-2">
                      Q = <span className="font-mono font-bold">{fmtPower(result.Q_now)}</span> ·
                      A<sub>s</sub> = <span className="font-mono">{geom.A_s_m2.toFixed(2)} m²</span> ·
                      heat flux <span className="font-mono">{(result.Q_now / geom.A_s_m2).toFixed(2)} W/m²</span> ·
                      h<sub>used</sub> = <span className="font-mono">{result.th.h_used.toFixed(2)} W/m²·K</span> ·
                      radiative fraction <span className="font-mono">{(100 * result.th.q_rad / Math.max(result.Q_now, 1e-9)).toFixed(1)}%</span>
                    </p>
                    {result.timeToLimit_yr != null && (
                      <p className="text-xs opacity-80 mt-1">Time to reach {limitC} °C limit: <span className="font-mono font-bold">{result.timeToLimit_yr.toFixed(1)} yr</span></p>
                    )}
                    {result.timeToLimit_yr == null && !verdict.pass && (
                      <p className="text-xs opacity-80 mt-1">Surface temperature does not drop below {limitC} °C within the {horizon_yr}-yr chart horizon.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Decay heat now</p>
                <p className="text-lg font-bold text-primary mt-1">{fmtPower(result.Q_now)}</p>
                <p className="text-[10px] text-muted-foreground">t = {t_offset_yr.toFixed(1)} yr</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Surface T</p>
                <p className="text-lg font-bold text-foreground mt-1">{KtoC(result.th.T_s_K).toFixed(1)} °C</p>
                <p className="text-[10px] text-muted-foreground">ΔT = {(KtoC(result.th.T_s_K) - T_amb_C).toFixed(1)} °C</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Heat half-life</p>
                <p className="text-lg font-bold text-foreground mt-1">{result.heatHalfLife_yr ? `${result.heatHalfLife_yr.toFixed(1)} yr` : "> horizon"}</p>
                <p className="text-[10px] text-muted-foreground">time for Q → ½ Q₀</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Q<sub>peak</sub></p>
                <p className="text-lg font-bold text-foreground mt-1">{fmtPower(result.Q_peak.Q)}</p>
                <p className="text-[10px] text-muted-foreground">@ t = {result.Q_peak.t.toFixed(1)} yr {result.risingHeat && "↑"}</p>
              </div>
            </div>

            {/* Pu-241 → Am-241 alert */}
            {result.risingHeat && (
              <div className="rounded-xl border-2 border-orange-400/40 bg-orange-400/10 p-4 text-orange-400 text-xs flex gap-2">
                <Flame className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Rising-heat regime detected (Pu-241 → Am-241 ingrowth).</p>
                  <p className="opacity-80 mt-0.5">Decay heat peaks at <span className="font-mono">{fmtPower(result.Q_peak.Q)}</span> around year {result.Q_peak.t.toFixed(0)} — that's <span className="font-mono">{((result.Q_peak.Q / result.Q_now - 1) * 100).toFixed(0)}%</span> above the current value. Specify the cask thermal envelope against the peak, not the t=0 value.</p>
                </div>
              </div>
            )}

            {/* Q(t) chart */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider mb-2">Decay heat vs storage time · log y</p>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                {(() => {
                  const ys = result.profile.map(p => Math.max(p.Q, 1e-9));
                  const yMax = Math.max(...ys, result.Q_now);
                  const yMin = Math.max(Math.min(...ys), yMax * 1e-6);
                  const logMax = Math.log10(yMax), logMin = Math.log10(yMin);
                  const xOf = (x: number) => padL + (x / horizon_yr) * plotW;
                  const yOf = (y: number) => padT + plotH - ((Math.log10(Math.max(y, yMin)) - logMin) / (logMax - logMin || 1)) * plotH;
                  const path = result.profile.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p.t).toFixed(1)} ${yOf(p.Q).toFixed(1)}`).join(" ");
                  const xticks = [0, horizon_yr * 0.25, horizon_yr * 0.5, horizon_yr * 0.75, horizon_yr];
                  const yticks = [yMax, yMax * 0.1, yMax * 0.01, Math.max(yMin, yMax * 1e-4)];
                  return (
                    <>
                      {xticks.map((t, i) => (
                        <g key={i}>
                          <line x1={xOf(t)} y1={padT + plotH} x2={xOf(t)} y2={padT + plotH + 4} stroke="currentColor" className="text-muted-foreground" />
                          <text x={xOf(t)} y={padT + plotH + 16} textAnchor="middle" fontSize="10" className="fill-muted-foreground">{t.toFixed(0)}</text>
                        </g>
                      ))}
                      {yticks.map((t, i) => (
                        <g key={i}>
                          <line x1={padL - 4} y1={yOf(t)} x2={padL} y2={yOf(t)} stroke="currentColor" className="text-muted-foreground" />
                          <text x={padL - 6} y={yOf(t) + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground">{fmtPower(t)}</text>
                        </g>
                      ))}
                      <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      {result.heatHalfLife_yr && (
                        <>
                          <line x1={xOf(result.heatHalfLife_yr)} y1={padT} x2={xOf(result.heatHalfLife_yr)} y2={padT + plotH} strokeDasharray="3,3" stroke="currentColor" className="text-yellow-400/70" />
                          <text x={xOf(result.heatHalfLife_yr) + 4} y={padT + 12} fontSize="10" className="fill-yellow-400">½Q₀ @ {result.heatHalfLife_yr.toFixed(0)} yr</text>
                        </>
                      )}
                      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
                      <text x={padL + plotW / 2} y={chartH - 6} textAnchor="middle" fontSize="10" className="fill-muted-foreground">storage time (yr from now)</text>
                    </>
                  );
                })()}
              </svg>
            </div>

            {/* T(t) chart with limit */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider mb-2">Cask surface temperature vs storage time</p>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                {(() => {
                  const ys = result.profile.map(p => p.T_C);
                  const yMax = Math.max(...ys, limitC * 1.1, T_amb_C + 5);
                  const yMin = Math.min(...ys, T_amb_C);
                  const xOf = (x: number) => padL + (x / horizon_yr) * plotW;
                  const yOf = (y: number) => padT + plotH - ((y - yMin) / (yMax - yMin || 1)) * plotH;
                  const path = result.profile.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p.t).toFixed(1)} ${yOf(p.T_C).toFixed(1)}`).join(" ");
                  const xticks = [0, horizon_yr * 0.25, horizon_yr * 0.5, horizon_yr * 0.75, horizon_yr];
                  const yticks = [yMin, T_amb_C, limitC, yMax].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
                  return (
                    <>
                      {xticks.map((t, i) => (
                        <g key={i}>
                          <line x1={xOf(t)} y1={padT + plotH} x2={xOf(t)} y2={padT + plotH + 4} stroke="currentColor" className="text-muted-foreground" />
                          <text x={xOf(t)} y={padT + plotH + 16} textAnchor="middle" fontSize="10" className="fill-muted-foreground">{t.toFixed(0)}</text>
                        </g>
                      ))}
                      {yticks.map((t, i) => (
                        <g key={i}>
                          <line x1={padL - 4} y1={yOf(t)} x2={padL} y2={yOf(t)} stroke="currentColor" className="text-muted-foreground" />
                          <text x={padL - 6} y={yOf(t) + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground">{t.toFixed(0)} °C</text>
                        </g>
                      ))}
                      <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <line x1={padL} y1={yOf(limitC)} x2={padL + plotW} y2={yOf(limitC)} strokeDasharray="4,3" stroke="currentColor" className="text-red-400/70" />
                      <text x={padL + plotW - 4} y={yOf(limitC) - 4} textAnchor="end" fontSize="10" className="fill-red-400">limit {limitC} °C</text>
                      <line x1={padL} y1={yOf(T_amb_C)} x2={padL + plotW} y2={yOf(T_amb_C)} strokeDasharray="2,4" stroke="currentColor" className="text-muted-foreground/50" />
                      <text x={padL + plotW - 4} y={yOf(T_amb_C) - 4} textAnchor="end" fontSize="10" className="fill-muted-foreground">ambient {T_amb_C.toFixed(0)} °C</text>
                      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
                      <text x={padL + plotW / 2} y={chartH - 6} textAnchor="middle" fontSize="10" className="fill-muted-foreground">storage time (yr from now)</text>
                    </>
                  );
                })()}
              </svg>
            </div>

            {/* Per-nuclide heat breakdown */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Per-nuclide heat contribution at t = {t_offset_yr.toFixed(1)} yr</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Nuclide</th>
                      <th className="text-right px-3 py-2">A (Bq)</th>
                      <th className="text-right px-3 py-2">q (W/Ci)</th>
                      <th className="text-right px-3 py-2">Heat</th>
                      <th className="text-right px-3 py-2">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.per.filter(r => r.W > 0).map(r => {
                      const n = NUCLIDES.find(x => x.key === r.key)!;
                      const A_now = result.A_now[r.key] ?? 0;
                      return (
                        <tr key={r.key} className="border-t border-border/40">
                          <td className="px-3 py-2 font-mono font-bold text-foreground">{r.key}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(A_now)}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(n.q_W_per_Bq * BQ_PER_CI)}</td>
                          <td className="px-3 py-2 text-right font-mono text-primary">{fmtPower(r.W)}</td>
                          <td className="px-3 py-2 text-right font-mono">{r.pct.toFixed(1)}%</td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-border bg-muted/20 font-bold">
                      <td className="px-3 py-2">TOTAL</td>
                      <td colSpan={2} />
                      <td className="px-3 py-2 text-right font-mono text-primary">{fmtPower(result.Q_now)}</td>
                      <td className="px-3 py-2 text-right font-mono">100.0%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Cross-tool bridges */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <ArrowRight className="w-4 h-4 text-primary" />
                <p className="text-xs font-mono uppercase tracking-widest text-primary">Cross-tool bridges</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button onClick={() => navigate("/volumetric-activation-estimator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Upstream source</p>
                  <p className="text-sm font-bold text-foreground">Activation Estimator →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Per-nuclide Bq from reactor steel/concrete — × mass = total Bq for this cask.</p>
                </button>
                <button onClick={() => navigate("/decay-class-demotion")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Aging</p>
                  <p className="text-sm font-bold text-foreground">Decay Class Demotion →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Same time evolution applied to waste class — pick a disposal year that's thermally <em>and</em> class-compliant.</p>
                </button>
                <button onClick={() => navigate("/multi-nuclide-shielding")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Dose</p>
                  <p className="text-sm font-bold text-foreground">Photon Shielding →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Same Bq-vector → mSv/h at the cask surface. Pair with this thermal output for the full design envelope.</p>
                </button>
              </div>
            </div>

            {/* Engineering notes */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold mb-1">Engineering notes</p>
              <p>· q<sub>i</sub> [W/Bq] = Ē<sub>total,i</sub>[MeV/dis] × 1.6022e-13. Ē<sub>total</sub> covers β-avg, γ, α, IC electrons, X-rays, and recoil — i.e. recoverable energy that becomes heat in the package. Neutrino energy is excluded (it leaves). Values cross-validated against ORIGEN-S / SCALE 6.2.</p>
              <p>· <strong>Pu-241 → Am-241 Bateman</strong>: q(Pu-241) ≈ 3.4×10⁻⁵ W/Ci (β E_avg only 5.2 keV) but q(Am-241) ≈ 3.3×10⁻² W/Ci (5.5 MeV α). Ingrowth multiplies the heat of Pu-heavy waste by 1000× per Bq transmuted. Heat peaks around year 75–90, then declines on the 432-yr Am-241 half-life.</p>
              <p>· Surface heat balance is steady-state, lumped (single T<sub>s</sub>): Q = εσA(T<sub>s</sub>⁴ − T<sub>amb</sub>⁴) + hA(T<sub>s</sub> − T<sub>amb</sub>). For natural convection, h = 1.42·(ΔT/L)<sup>0.25</sup> (McAdams; vertical-surface laminar regime, valid 10⁴ &lt; Gr·Pr &lt; 10⁹). Auto mode iterates h with ΔT.</p>
              <p>· Cylindrical-cask A<sub>s</sub> = πDH + πD²/2 (lateral + top + bottom). For overpacks with cooling fins or annulus, switch to direct-area input and use the wetted/finned area.</p>
              <p>· Internal-to-surface ΔT (cladding → shell) is <em>not</em> modeled here — this tool yields the external surface temperature for accessibility-limit checks. For internal fuel-cladding evaluation use NUREG-1536 §4.5 / RG 7.10 with a multi-region conduction model (ANSYS, COBRA-SFS, or hand-calc with overpack k).</p>
              <p>· Limits: 10 CFR 71.43(g) Type B accessible-surface 50 °C (shade; insolation not added here — add per RG 7.10 §4.3.3 for full Type-B docket); 72.128 ISFSI concrete 65 °C (ACI 349); 72.122(h) metal-cask 85 °C accessible. Custom limit for non-standard designs.</p>
              <p>· Validation: 1 PWR PWR-17×17 spent fuel assembly @ 40 GWd/MTU, 10-yr cool ≈ 1.0 kW (per RG 3.54 / SCALE). A 24-assembly TN-32B equivalent should land near 24 kW total — use this as a sanity check when scaling per-nuclide inventories from ORIGEN.</p>
            </div>

            {/* Standards */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Standards & references</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Code</th>
                      <th className="text-left px-3 py-2">Title</th>
                      <th className="text-left px-3 py-2">Relevance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {STANDARDS.map(s => (
                      <tr key={s.code} className="border-t border-border/40">
                        <td className="px-3 py-2 font-mono font-bold text-foreground whitespace-nowrap">{s.code}</td>
                        <td className="px-3 py-2 text-muted-foreground">{s.title}</td>
                        <td className="px-3 py-2 text-muted-foreground">{s.relevance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* AI panel */}
            <NuclearAIPanel
              calculator="cask-decay-heat-thermal"
              inputs={{
                activityUnit: unit,
                inventoryAge_yr: t_offset_yr,
                geometry: geomMode,
                D_m: geom.D, H_m: geom.H, A_s_m2: geom.A_s_m2,
                emissivity: epsilon, h_mode: hMode, h_W_m2K: hMode === "auto" ? "auto (McAdams)" : h_manual,
                T_amb_C, limit_C: limitC, limit_basis: LIMITS.find(l => l.key === limitKey)?.basis,
                activity_Bq: Object.fromEntries(Object.entries(A0).filter(([, v]) => v > 0)),
              }}
              outputs={{
                Q_W: result.Q_now,
                T_surface_C: KtoC(result.th.T_s_K),
                margin_C: limitC - KtoC(result.th.T_s_K),
                passes_limit: verdict?.pass,
                heat_half_life_yr: result.heatHalfLife_yr,
                Q_peak_W: result.Q_peak.Q, Q_peak_yr: result.Q_peak.t,
                rising_heat_due_to_Pu241_ingrowth: result.risingHeat,
                time_to_reach_limit_yr: result.timeToLimit_yr,
                radiative_fraction: result.th.q_rad / Math.max(result.Q_now, 1e-9),
                h_used_W_m2K: result.th.h_used,
                per_nuclide: result.per.filter(r => r.W > 0).map(r => ({ nuclide: r.key, W: r.W, pct: r.pct })),
              }}
            />
          </div>
        )}

        {result && result.Q_now <= 0 && (
          <div className="rounded-xl border-2 border-green-400/40 bg-green-400/10 p-5 text-green-400 text-xs flex gap-2">
            <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">No detectable decay heat in the source term.</p>
              <p className="opacity-80 mt-0.5">Total Q = 0. Add per-nuclide activities to compute the cask thermal envelope.</p>
            </div>
          </div>
        )}

        {!result && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Activity className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Default: a representative TRU drum (5 TBq Am-241, 50 TBq Pu-241, 0.5 TBq Pu-239, 2 TBq Cs-137, 0.1 TBq Co-60) in a 1.8 m × 3.0 m TRU-DOT-72B class overpack. Watch the Q(t) curve <em>rise</em> for the first ~70 yr as Pu-241 transmutes into Am-241.</span>
          </div>
        )}

      </div>
    </>
  );
}
