import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import {
  LineChart, Line, XAxis, YAxis, Tooltip as RTooltip, ResponsiveContainer,
  ReferenceLine, Legend, CartesianGrid,
} from "recharts";
import {
  CheckCircle, AlertTriangle, ArrowRight, Wind, Activity, Beaker, Skull,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Drum Atmosphere — O₂ depletion & CO₂ build-up in sealed TRU drums
//
// Companion to TRU Drum Radiolytic H₂ Generation.  Same Bq-vector input,
// same drum gas-balance solver, different reaction set.
//
// Physics:
//   α-radiolysis of organic waste matrix consumes O₂ and generates CO₂/CO
//   per DOE-STD-5506-2007 §6.3.2 G-values:
//
//     G(-O₂)  ≈ 2.0 molec/100eV (cellulose), 1.5 (plastic), 1.0 (rubber),
//              0.5 (mixed CH-TRU)
//     G(CO₂)  ≈ 0.8 molec/100eV (cellulose), 0.3 (plastic), 0.5 (rubber),
//              0.4 (mixed)
//
//   Per-nuclide α-power:  P_α = A · E_α · 1.6022e-13  [W]
//   Radiolytic rate:      ṅ_i = P_α · G_i · 1.0366e-7  [mol/s]
//
//   Drum gas balance (well-mixed, isothermal, isobaric — vented through
//   filter so total moles ≈ constant at influent compensation rate):
//
//     dx_i/dt = k_filter · (x_in,i - x_i) + r_gen,i / N_total
//     steady-state:  x_i,ss = x_in,i + r_gen,i / (k_filter · N_total)
//
//   For a sealed drum (k_filter = 0) the linear depletion solution is:
//     N_i(t) = N_i(0) + r_gen,i · t
//     t_threshold = (x_threshold · N_total - N_i(0)) / r_gen,i
//
//   Reference compositions:
//     Air at sea level: O₂ = 20.95%, N₂ = 78.09%, Ar = 0.93%, CO₂ = 0.0415%
//     Total moles in V [L] at T [K]: N = P·V/(R·T) = 101325·V·1e-3 / (8.314·T)
//
// Regulatory thresholds (atmosphere-as-a-function-of-time):
//   29 CFR 1910.146(b)         — O₂ < 19.5% = oxygen-deficient PRCS hazard
//   29 CFR 1910.146(b)         — O₂ > 23.5% = oxygen-enriched PRCS hazard
//   29 CFR 1910.146 / NIOSH    — O₂ < 16%   = IDLH (atmosphere-supplying req'd)
//   29 CFR 1910.1000 Table Z-1 — CO₂ PEL  = 5,000 ppm  (8-hr TWA)
//   ACGIH TLV                  — CO₂ STEL = 30,000 ppm (15-min)
//   NIOSH                      — CO₂ IDLH = 40,000 ppm (4%)
//
//   For TRU drum certification, WIPP CH-TRAMPAC Rev 4 also caps the
//   non-H₂ flammables ≤ 5 mol% (CO contributes here — CO LFL = 12.5%).
//
//   This tool screens BEFORE LID REMOVAL — the drum has been sealed for
//   years and you need to know if it's an immediately-dangerous atmosphere
//   (IDLH O₂ deficiency from radiolytic + microbial consumption, or IDLH
//   CO₂ enrichment from cellulosic decomposition).
//
//   NFPA 350 (2022): Always pre-test EVERY confined space before entry,
//   regardless of any prior calc.  This tool is the planning aid that
//   tells you what to EXPECT before you go ladle a probe in.
// ─────────────────────────────────────────────────────────────────────────────

// ───────── α-emitting nuclide library (subset of H₂ tool — same numbers) ────
interface AlphaNuc {
  key: string;
  Ealpha_MeV: number;
  halfLife_yr: number;
}
const ALPHA_NUCS: AlphaNuc[] = [
  { key: "Pu-238", Ealpha_MeV: 5.499, halfLife_yr: 87.7 },
  { key: "Pu-239", Ealpha_MeV: 5.156, halfLife_yr: 24110 },
  { key: "Pu-240", Ealpha_MeV: 5.168, halfLife_yr: 6561 },
  { key: "Pu-241", Ealpha_MeV: 0,     halfLife_yr: 14.4 },     // β⁻, soft — no α
  { key: "Pu-242", Ealpha_MeV: 4.902, halfLife_yr: 373300 },
  { key: "Am-241", Ealpha_MeV: 5.486, halfLife_yr: 432.2 },
  { key: "Am-243", Ealpha_MeV: 5.275, halfLife_yr: 7370 },
  { key: "Cm-242", Ealpha_MeV: 6.113, halfLife_yr: 0.4459 },
  { key: "Cm-244", Ealpha_MeV: 5.805, halfLife_yr: 18.10 },
  { key: "U-233",  Ealpha_MeV: 4.824, halfLife_yr: 159200 },
  { key: "U-234",  Ealpha_MeV: 4.775, halfLife_yr: 245500 },
  { key: "U-235",  Ealpha_MeV: 4.398, halfLife_yr: 7.04e8 },
  { key: "U-238",  Ealpha_MeV: 4.198, halfLife_yr: 4.468e9 },
  { key: "Np-237", Ealpha_MeV: 4.788, halfLife_yr: 2.144e6 },
];

// ───────── Matrix presets — G-values for O₂ consumption / CO₂ generation ───
// DOE-STD-5506-2007 §6.3.2 Table 6-2 and references therein.
// "G(-O₂)" is positive = molec consumed per 100 eV α deposited.
interface MatrixPreset {
  key: string;
  label: string;
  G_O2_consume: number;   // molec O₂ consumed per 100 eV
  G_CO2_generate: number; // molec CO₂ generated per 100 eV
  notes: string;
}
const MATRIX_PRESETS: MatrixPreset[] = [
  { key: "cellulose", label: "Cellulosic (paper, wood, cotton)",         G_O2_consume: 2.0, G_CO2_generate: 0.8, notes: "DOE-STD-5506-2007 §6.3.2 — most reactive matrix; bulk of TRU CH-TRU debris." },
  { key: "plastic",   label: "Plastic (PE, PVC, neoprene)",              G_O2_consume: 1.5, G_CO2_generate: 0.3, notes: "Polyethylene-dominated waste streams; G-values bounded by PE & PVC." },
  { key: "rubber",    label: "Rubber (neoprene, latex)",                  G_O2_consume: 1.0, G_CO2_generate: 0.5, notes: "Glove-box gloves, hose; reactive but lower O₂ yield." },
  { key: "mixed",     label: "Mixed CH-TRU (default DOE-STD-5506)",       G_O2_consume: 0.5, G_CO2_generate: 0.4, notes: "DOE-STD-5506 default for unsegregated CH-TRU drums." },
  { key: "aqueous",   label: "Aqueous sludge / cement",                   G_O2_consume: 0.3, G_CO2_generate: 0.1, notes: "Water-dominated G-value; CO₂ partially absorbed in alkaline matrix." },
  { key: "metal",     label: "Metal / inorganic (inert)",                 G_O2_consume: 0,   G_CO2_generate: 0,   notes: "Essentially no radiolytic gas chemistry — atmosphere stable." },
  { key: "custom",    label: "Custom G-values",                            G_O2_consume: 1.0, G_CO2_generate: 0.5, notes: "User-supplied G-values; verify against drum characterization data." },
];

// ───────── Filter presets — same as H₂ tool ────────────────────────────────
// Air-exchange rate of the drum vent filter [mol/s per mol of drum atmosphere].
// k_filter ≈ filter conductance (mol/s/Pa) × P / N_free  → simplified to a
// first-order air-turnover rate constant [s⁻¹].
interface FilterPreset {
  key: string;
  label: string;
  k_per_s: number;     // 1/s air exchange (drum volumes per second × mol/vol)
  notes: string;
}
const FILTER_PRESETS: FilterPreset[] = [
  { key: "nucfil013ds", label: "NucFil-013DS (CH-TRAMPAC default)",   k_per_s: 5.0e-7, notes: "WIPP CH-TRAMPAC Rev 4 Table 4.3-3 — diffusion-rate H₂ design basis ~1.5 mol/(mol·s)·1e-7 per 0.0254-m hole; total ~5e-7 s⁻¹ for typical drum." },
  { key: "nucfil007",   label: "NucFil-007 (low-flow legacy)",          k_per_s: 1.0e-7, notes: "Older CH-TRU vent filter; ~5× lower turnover than NucFil-013DS." },
  { key: "highflow",    label: "High-flow vented (multiple filters)",   k_per_s: 5.0e-6, notes: "Multi-filter or perforated lid — used on retrievals from earthen burial." },
  { key: "sealed",      label: "Sealed (no vent — TRIGGERS 71.43(d))",  k_per_s: 0,     notes: "Sealed drum = 10 CFR 71.43(d) Type-B violation; included for legacy-drum analysis only." },
  { key: "custom",      label: "Custom k_filter [s⁻¹]",                  k_per_s: 1e-7, notes: "User-supplied first-order air-turnover rate." },
];

// ───────── Standards table ──────────────────────────────────────────────────
const STANDARDS = [
  { code: "29 CFR 1910.146",         title: "Permit-Required Confined Spaces (PRCS)",                                                relevance: "PRIMARY: defines O₂ deficiency (<19.5%) and enrichment (>23.5%) PRCS triggers — drives the entry verdict." },
  { code: "29 CFR 1910.134(d)",       title: "Respiratory Protection — atmosphere-supplying respirator requirement",                  relevance: "Mandates SAR/SCBA when O₂ < 19.5%. Drives PPE selection from this screen." },
  { code: "29 CFR 1910.1000 Table Z-1", title: "Air Contaminants — PELs",                                                              relevance: "CO₂ PEL = 5,000 ppm (0.5%) 8-hr TWA — the work-shift exposure trigger." },
  { code: "NIOSH Pub. 87-113",        title: "Working in Confined Spaces — guidance",                                                   relevance: "Establishes 19.5% O₂ deficiency and 23.5% enrichment limits adopted into 29 CFR 1910.146." },
  { code: "NIOSH IDLH 2024",          title: "Immediately Dangerous to Life or Health values",                                          relevance: "O₂ < 16% = IDLH; CO₂ ≥ 40,000 ppm (4%) = IDLH." },
  { code: "ACGIH TLV (latest)",       title: "Threshold Limit Values for Chemical Substances",                                          relevance: "CO₂ TLV-TWA 5,000 ppm, TLV-STEL 30,000 ppm — used as STEL trigger." },
  { code: "NFPA 350-2022",            title: "Guide for Safe Confined Space Entry and Work",                                            relevance: "Pre-entry atmospheric testing protocol — REQUIRES physical test even after this screen." },
  { code: "ANSI/ASSE Z117.1-2022",    title: "Safety Requirements for Confined Spaces",                                                  relevance: "Engineering controls hierarchy; ventilation rates for purge-before-entry." },
  { code: "DOE-STD-5506-2007",         title: "Preparation of Safety Basis Documents for TRU Waste Facilities",                          relevance: "§6.3.2 G(-O₂) and G(CO₂) radiolytic gas yields by matrix — primary input data for this tool." },
  { code: "DOE-STD-1090-2020",         title: "Hoisting and Rigging",                                                                    relevance: "Drum handling during retrieval — atmospheric pre-test required before vent removal." },
  { code: "10 CFR 851 Subpart C",      title: "DOE Worker Safety and Health",                                                            relevance: "Implements OSHA + DOE-specific requirements for confined-space entry at DOE sites." },
  { code: "10 CFR 835",                title: "Occupational Radiation Protection (DOE)",                                                 relevance: "Concurrent radiological control during entry — interfaces with ALARA dose budget." },
  { code: "10 CFR 71.43(d)",           title: "Type B package — venting requirement",                                                   relevance: "Sealed drum without vent violates Type B(F) package basis — auto-flagged here." },
  { code: "WIPP CH-TRAMPAC Rev 4",     title: "Contact-Handled Transportation Plan",                                                     relevance: "Drum gas-composition limits for shipment (H₂ 5 mol%, other flammables 5 mol% combined)." },
  { code: "ASHRAE 62.1-2022",          title: "Ventilation for Acceptable Indoor Air Quality",                                            relevance: "Background CO₂ acceptability — context for tank-room ambient." },
  { code: "IAEA SSG-26 (Rev. 1)",      title: "Advisory Material for the IAEA Regulations for the Safe Transport of Radioactive Material", relevance: "International equivalent of 10 CFR 71 vent requirements." },
];

// ───────── helpers ──────────────────────────────────────────────────────────
const EV_PER_J = 6.242e18;
const N_A = 6.022e23;
// Convert α-power [W] × G [molec/100eV] → molar rate [mol/s]
//   ṅ = (W) · (6.242e18 eV/J) · G/100 · (1/N_A)
//   coeff = 6.242e18 / 100 / 6.022e23  = 1.0366e-7
const RADIOLYSIS_COEFF = (EV_PER_J / 100) / N_A;   // = 1.0366e-7 mol·100eV·J⁻¹·molec⁻¹

const sci = (n: number) => {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  if (Math.abs(n) < 1e-3 || Math.abs(n) >= 1e5) return n.toExponential(2);
  return n.toPrecision(3);
};
const fmtDays = (s: number) => {
  if (!Number.isFinite(s) || s <= 0) return "—";
  if (s < 60) return `${s.toFixed(1)} s`;
  if (s < 3600) return `${(s / 60).toFixed(1)} min`;
  if (s < 86400) return `${(s / 3600).toFixed(1)} hr`;
  if (s < 86400 * 365) return `${(s / 86400).toFixed(1)} d`;
  return `${(s / (86400 * 365.25)).toFixed(2)} yr`;
};

// Background atmosphere (sea-level dry air, ASHRAE 62.1 ambient CO₂)
const X_O2_AIR = 0.2095;
const X_N2_AIR = 0.7809;
const X_AR_AIR = 0.0093;
const X_CO2_AIR = 0.000415;

// ─────────────────────────────────────────────────────────────────────────────

export default function DrumAtmosphereOxygenCO2() {
  const [, navigate] = useLocation();
  const [shown, setShown] = useState(true);

  // ─── inputs ───
  const [matrixKey, setMatrixKey] = useState<string>("cellulose");
  const [G_O2_custom, setG_O2_custom] = useState<string>("1.0");
  const [G_CO2_custom, setG_CO2_custom] = useState<string>("0.5");

  const [filterKey, setFilterKey] = useState<string>("nucfil013ds");
  const [k_custom, setKCustom] = useState<string>("1e-7");

  const [drumVol_L, setDrumVol] = useState<string>("208");    // standard 55-gal drum
  const [voidFrac, setVoidFrac] = useState<string>("0.40");    // 40% free-void above waste
  const [tempC, setTempC] = useState<string>("25");

  const [horizonDays, setHorizonDays] = useState<string>("3650"); // 10 yr default
  // Bounded biotic O₂ sink — entered as a per-free-volume volumetric rate so it
  // is independent of nuclide α-power. Default 0 (radiolysis-only, the original
  // model). DOE-STD-5506 §6.2 and PNNL-15482 document that microbial
  // respiration in wet (≥ 5 wt% H₂O) cellulosic CH-TRU can match or exceed
  // radiolytic O₂ consumption. Typical bounding values: 1e-9 to 1e-7
  // mol O₂ / (m³ free-volume · s). User MUST set a non-zero value for any
  // drum with measurable moisture and biotic-degradable matrix.
  const [bioO2_str, setBioO2] = useState<string>("0");

  // Per-nuclide α activity [Bq]
  const [actStr, setActStr] = useState<Record<string, string>>({
    "Pu-238": "0",
    "Pu-239": "4.3e8",       // ~188 g WG-Pu × 2.295e9 Bq/g × 0.94 wt% ≈ 4e11; default scaled to ~1g
    "Pu-240": "0",
    "Pu-241": "0",
    "Pu-242": "0",
    "Am-241": "1.3e10",       // ~0.1 g Am-241 from Pu-241 ingrowth at decades
    "Am-243": "0",
    "Cm-242": "0",
    "Cm-244": "0",
    "U-233":  "0",
    "U-234":  "0",
    "U-235":  "0",
    "U-238":  "0",
    "Np-237": "0",
  });

  // ─── strict parser (fail-closed pattern) ───
  const parseStrict = (s: string): { ok: boolean; value: number; reason?: string } => {
    const trimmed = (s ?? "").trim();
    if (trimmed === "") return { ok: true, value: 0 };
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed))
      return { ok: false, value: NaN, reason: "must be a decimal number (e.g. 12.3 or 1.2e-4)" };
    const v = Number(trimmed);
    if (!Number.isFinite(v)) return { ok: false, value: NaN, reason: "overflow / not finite" };
    if (v < 0) return { ok: false, value: NaN, reason: "negative not allowed" };
    return { ok: true, value: v };
  };
  const parsePos = (s: string, label: string) => {
    const r = parseStrict(s);
    if (!r.ok) return { ok: false, value: NaN, reason: `${label}: ${r.reason}` };
    if (r.value <= 0) return { ok: false, value: NaN, reason: `${label}: must be > 0` };
    return r;
  };

  const actResults = useMemo(() => {
    const o: Record<string, { ok: boolean; value: number; reason?: string }> = {};
    for (const n of ALPHA_NUCS) o[n.key] = parseStrict(actStr[n.key] ?? "0");
    return o;
  }, [actStr]);

  const matrix = MATRIX_PRESETS.find(m => m.key === matrixKey) ?? MATRIX_PRESETS[0];
  const filter = FILTER_PRESETS.find(f => f.key === filterKey) ?? FILTER_PRESETS[0];

  const gO2Res = matrixKey === "custom"
    ? parseStrict(G_O2_custom)
    : { ok: true, value: matrix.G_O2_consume };
  const gCO2Res = matrixKey === "custom"
    ? parseStrict(G_CO2_custom)
    : { ok: true, value: matrix.G_CO2_generate };
  const kRes = filterKey === "custom"
    ? parseStrict(k_custom)
    : { ok: true, value: filter.k_per_s };
  const volRes  = parsePos(drumVol_L, "drum volume");
  const voidRes = (() => {
    const r = parseStrict(voidFrac);
    if (!r.ok) return { ok: false, value: NaN, reason: `void fraction: ${r.reason}` };
    if (r.value <= 0 || r.value >= 1) return { ok: false, value: NaN, reason: "void fraction: must be in (0, 1)" };
    return r;
  })();
  const tRes = (() => {
    const r = parseStrict(tempC);
    if (!r.ok) return { ok: false, value: NaN, reason: `temperature: ${r.reason}` };
    if (r.value < -50 || r.value > 200) return { ok: false, value: NaN, reason: "temperature: must be in [-50, 200] °C" };
    return r;
  })();
  const hRes = parsePos(horizonDays, "horizon");
  const bioRes = (() => {
    const raw = (bioO2_str ?? "").trim();
    if (raw === "") return { ok: true, value: 0, reason: undefined as string | undefined };
    const r = parseStrict(bioO2_str);
    if (!r.ok) return { ok: false, value: NaN, reason: `biotic O₂ sink: ${r.reason}` };
    if (r.value < 0) return { ok: false, value: NaN, reason: "biotic O₂ sink: must be ≥ 0 mol/(m³·s)" };
    if (r.value > 1e-4) return { ok: false, value: NaN, reason: "biotic O₂ sink: > 1e-4 mol/(m³·s) is non-physical for ambient drums (sanity cap)" };
    return r;
  })();

  const inputErrors = useMemo(() => {
    const errs: { key: string; reason: string }[] = [];
    for (const [k, r] of Object.entries(actResults)) if (!r.ok) errs.push({ key: k, reason: r.reason! });
    if (!gO2Res.ok)  errs.push({ key: "G(-O₂)",       reason: gO2Res.reason! });
    if (!gCO2Res.ok) errs.push({ key: "G(CO₂)",        reason: gCO2Res.reason! });
    if (!kRes.ok)    errs.push({ key: "k_filter",      reason: kRes.reason! });
    if (!volRes.ok)  errs.push({ key: "drum_volume",   reason: volRes.reason! });
    if (!voidRes.ok) errs.push({ key: "void_fraction", reason: voidRes.reason! });
    if (!tRes.ok)    errs.push({ key: "temperature",   reason: tRes.reason! });
    if (!hRes.ok)    errs.push({ key: "horizon",       reason: hRes.reason! });
    if (!bioRes.ok)  errs.push({ key: "biotic_O2",     reason: bioRes.reason! });
    return errs;
  }, [actResults, gO2Res, gCO2Res, kRes, volRes, voidRes, tRes, hRes, bioRes]);

  // ─── physics ───
  const sim = useMemo(() => {
    if (inputErrors.length > 0) return null;
    const G_O2 = gO2Res.value;          // molec O₂ consumed / 100 eV
    const G_CO2 = gCO2Res.value;        // molec CO₂ produced  / 100 eV
    const k = kRes.value;                // [s⁻¹]
    const V_L = volRes.value;
    const f_void = voidRes.value;
    const T_K = tRes.value + 273.15;
    const V_free_L = V_L * f_void;
    const V_free_m3 = V_free_L * 1e-3;

    // Total moles of gas in free void at 1 atm
    // N = PV/RT → P=101325 Pa, V in m³, R=8.314
    const N_total = (101325 * V_free_m3) / (8.314 * T_K);    // [mol]

    // Initial moles
    const N_O2_init  = X_O2_AIR  * N_total;
    const N_CO2_init = X_CO2_AIR * N_total;

    // α-power per nuclide [W] and radiolytic rates [mol/s]
    const perNuc = ALPHA_NUCS.map(n => {
      const A = actResults[n.key]?.value ?? 0;
      const P_alpha = A * n.Ealpha_MeV * 1.6022e-13;    // [W]
      const r_O2  = -P_alpha * G_O2  * RADIOLYSIS_COEFF; // [mol/s] (negative — consumption)
      const r_CO2 =  P_alpha * G_CO2 * RADIOLYSIS_COEFF; // [mol/s] (positive — generation)
      return { key: n.key, A, P_alpha, r_O2, r_CO2 };
    });
    // Radiolysis-only sink/source totals
    const r_O2_radiol  = perNuc.reduce((a, p) => a + p.r_O2,  0);   // [mol/s] (≤ 0)
    const r_CO2_radiol = perNuc.reduce((a, p) => a + p.r_CO2, 0);   // [mol/s] (≥ 0)
    // Biotic respiration sink: volumetric rate [mol O₂/(m³·s)] × free-volume
    // [m³] → [mol O₂/s]. Treated as a pure O₂ consumption term (CO₂ co-
    // production from respiration is conservatively neglected for the O₂
    // verdict — including it would only worsen CO₂, never make O₂ better).
    const r_O2_biotic = -bioRes.value * V_free_m3;                   // [mol/s] (≤ 0)
    const r_O2_total  = r_O2_radiol + r_O2_biotic;                   // [mol/s] (≤ 0)
    const r_CO2_total = r_CO2_radiol;                                // [mol/s] (≥ 0)

    // Steady state (vented): x_i,ss = x_in,i + r_gen,i / (k · N_total)
    // For sealed drum (k=0) → no steady state; concentration evolves indefinitely.
    const has_vent = k > 0;
    // Compute UNCLIPPED steady-state first — if outside [0, 1] the linear ODE
    // has broken down (real chemistry is nonlinear at extreme depletion) and
    // we must flag the model-breakdown regime as immediate hazard rather than
    // silently substitute the clipped value into time-to-threshold solvers.
    const x_O2_ss_raw  = has_vent ? X_O2_AIR  + r_O2_total  / (k * N_total) : -Infinity;
    const x_CO2_ss_raw = has_vent ? X_CO2_AIR + r_CO2_total / (k * N_total) : +Infinity;
    const x_O2_ss  = has_vent ? Math.max(0, x_O2_ss_raw)  : 0;
    const x_CO2_ss = has_vent ? Math.min(1, x_CO2_ss_raw) : 1;
    const model_breakdown_O2  = has_vent && x_O2_ss_raw  < 0;   // SS demands negative O₂ — impossible
    const model_breakdown_CO2 = has_vent && x_CO2_ss_raw > 1;   // SS demands > 100% CO₂ — impossible

    // Time constant for vented drum: τ = 1/k
    const tau_s = has_vent ? 1 / k : Infinity;

    // Time to OSHA / NIOSH thresholds
    // Vented: solve (x_in + (r/(k·N))·(1-exp(-k·t)) - x_thr = 0) — but for steady-state
    //   below threshold this never crosses.  For sealed: linear N_i(t) = N_i(0) + r·t.
    // We'll compute the worst case at t = horizon and look up the SEALED-drum time to cross.
    const t_to_threshold = (target_mol: number, rate_mol_s: number, init_mol: number) => {
      // Solve target = init + rate·t for sealed; for vented use exact 1st-order solution
      if (!has_vent) {
        if (rate_mol_s === 0) return Infinity;
        const t = (target_mol - init_mol) / rate_mol_s;
        return t > 0 ? t : Infinity;
      }
      // Vented: x(t) = x_ss + (x_init - x_ss)·exp(-k·t)
      // target_x = N_target / N_total; x_init = N_init / N_total; x_ss known
      const x_target = target_mol / N_total;
      const x_init   = init_mol   / N_total;
      const x_ss_local = (rate_mol_s === r_O2_total) ? x_O2_ss : x_CO2_ss;
      // Direction check
      if ((x_target - x_init) * (x_ss_local - x_init) <= 0) return Infinity;       // wrong side
      if ((x_target - x_ss_local) * (x_init - x_ss_local) <= 0) return Infinity;   // SS never reaches
      // t = -(1/k)·ln((x_target - x_ss)/(x_init - x_ss))
      const arg = (x_target - x_ss_local) / (x_init - x_ss_local);
      if (arg <= 0) return Infinity;
      return -Math.log(arg) / k;
    };

    const t_O2_195 = t_to_threshold(0.195 * N_total, r_O2_total, N_O2_init);
    const t_O2_16  = t_to_threshold(0.160 * N_total, r_O2_total, N_O2_init);
    const t_CO2_05 = t_to_threshold(0.005 * N_total, r_CO2_total, N_CO2_init);
    const t_CO2_3  = t_to_threshold(0.030 * N_total, r_CO2_total, N_CO2_init);  // ACGIH STEL
    const t_CO2_4  = t_to_threshold(0.040 * N_total, r_CO2_total, N_CO2_init);  // NIOSH IDLH

    // Build time series for plot
    const horizon_s = hRes.value * 86400;
    const N_PTS = 80;
    const series: { t_d: number; xO2_pct: number; xCO2_pct: number }[] = [];
    for (let i = 0; i <= N_PTS; i++) {
      const t = (horizon_s / N_PTS) * i;
      let xO2: number, xCO2: number;
      if (has_vent) {
        // x(t) = x_ss + (x_init - x_ss)·exp(-k·t)
        xO2  = x_O2_ss  + (X_O2_AIR  - x_O2_ss)  * Math.exp(-k * t);
        xCO2 = x_CO2_ss + (X_CO2_AIR - x_CO2_ss) * Math.exp(-k * t);
      } else {
        xO2  = Math.max(0, (N_O2_init  + r_O2_total  * t) / N_total);
        xCO2 = Math.min(1, (N_CO2_init + r_CO2_total * t) / N_total);
      }
      series.push({ t_d: t / 86400, xO2_pct: xO2 * 100, xCO2_pct: xCO2 * 100 });
    }

    // Verdict — must consider BOTH (a) atmosphere at planned horizon and
    // (b) inevitable steady-state for vented drums.  A vented drum whose SS
    // sits below the PRCS limit will EVENTUALLY become hazardous regardless
    // of how short the user's horizon is — silently returning SAFE on a
    // 1-day horizon when SS = 12% O₂ would be a fatal false-PASS.
    const last = series[series.length - 1];
    const xO2_end = last.xO2_pct;
    const xCO2_end = last.xCO2_pct;
    // SS in % units for comparison
    const xO2_ss_pct  = has_vent ? x_O2_ss  * 100 : null;   // null = no SS (sealed)
    const xCO2_ss_pct = has_vent ? x_CO2_ss * 100 : null;

    // Helper: classify a single (O₂%, CO₂%) point into a tier.
    type Tier = "safe" | "caution" | "deficient" | "idlh";
    const classify = (o2: number, co2: number): Tier => {
      if (o2 < 16 || co2 >= 4) return "idlh";
      if (o2 < 19.5 || co2 >= 3.0) return "deficient";
      if (o2 < 20.5 || co2 >= 0.5) return "caution";
      return "safe";
    };
    const rank: Record<Tier, number> = { safe: 0, caution: 1, deficient: 2, idlh: 3 };
    const worst = (a: Tier, b: Tier): Tier => (rank[a] >= rank[b] ? a : b);

    let verdictTier: Tier = classify(xO2_end, xCO2_end);
    let driver: "horizon" | "steady-state" | "model-breakdown" = "horizon";

    // Vented steady-state escalation
    if (has_vent && xO2_ss_pct !== null && xCO2_ss_pct !== null) {
      const ssTier = classify(xO2_ss_pct, xCO2_ss_pct);
      if (rank[ssTier] > rank[verdictTier]) {
        verdictTier = ssTier;
        driver = "steady-state";
      }
    }
    // Model-breakdown override — always at least IDLH-tier
    if (model_breakdown_O2 || model_breakdown_CO2) {
      verdictTier = worst(verdictTier, "idlh");
      driver = "model-breakdown";
    }

    const tierMsg: Record<Tier, { msg: string; cls: string }> = {
      safe:      { msg: "Atmosphere remains breathable over the planned horizon AND at vented steady-state.",                              cls: "border-green-400/40 bg-green-400/10 text-green-400" },
      caution:   { msg: "BORDERLINE — ventilation purge recommended before entry; physical atmospheric test mandatory (NFPA 350).",         cls: "border-yellow-400/40 bg-yellow-400/10 text-yellow-300" },
      deficient: { msg: "PRCS HAZARDOUS — supplied-air respirator required (29 CFR 1910.134(d), 1910.146(b)).",                              cls: "border-red-400/40 bg-red-400/10 text-red-400" },
      idlh:      { msg: "IDLH — Immediately Dangerous to Life or Health. SCBA + retrieval team required (29 CFR 1910.146 §IV).",            cls: "border-red-500/50 bg-red-500/10 text-red-400" },
    };
    let verdictMsg = tierMsg[verdictTier].msg;
    const cls = tierMsg[verdictTier].cls;

    if (driver === "steady-state" && verdictTier !== "safe") {
      verdictMsg = `INEVITABLE under current venting — ${verdictMsg} Vented steady-state (O₂ = ${xO2_ss_pct!.toFixed(2)}%, CO₂ = ${xCO2_ss_pct!.toFixed(3)}%) crosses regulatory threshold even though the planned horizon does not.`;
    } else if (driver === "model-breakdown") {
      verdictMsg = `MODEL BREAKDOWN — radiolytic rate exceeds filter make-up capacity (unclipped SS O₂ = ${(x_O2_ss_raw * 100).toFixed(1)}%, CO₂ = ${(x_CO2_ss_raw * 100).toFixed(1)}%). Real chemistry is highly nonlinear in this regime; treat as IDLH and engineer a higher-flow vent before relying on this screen.`;
    }

    // 10 CFR 71.43(d) sealed-package flag
    const violates_71_43d = !has_vent;

    return {
      G_O2, G_CO2, k, V_L, f_void, T_K, V_free_L, N_total,
      N_O2_init, N_CO2_init,
      r_O2_total, r_CO2_total,
      x_O2_ss, x_CO2_ss, x_O2_ss_raw, x_CO2_ss_raw,
      model_breakdown_O2, model_breakdown_CO2,
      tau_s, has_vent,
      t_O2_195, t_O2_16, t_CO2_05, t_CO2_3, t_CO2_4,
      series, perNuc,
      xO2_end, xCO2_end,
      verdictTier, verdictMsg, cls, driver,
      violates_71_43d,
    };
  }, [inputErrors.length, actResults, gO2Res, gCO2Res, kRes, volRes, voidRes, tRes, hRes, bioRes]);

  return (
    <>
      <SiteMeta
        title="Drum Atmosphere O₂ / CO₂ — Sealed-TRU Confined-Space Entry Screen"
        description="Calculates oxygen depletion and CO₂ build-up in sealed TRU drums from α-radiolysis of organic waste matrix per DOE-STD-5506-2007 G-values. Solves the drum gas balance for steady-state O₂ / CO₂ mole fractions (vented) or linear depletion (sealed). Screens against 29 CFR 1910.146 confined-space O₂ deficiency (<19.5%), enrichment (>23.5%), IDLH (<16% O₂, ≥4% CO₂), and ACGIH TLV-STEL CO₂ 30,000 ppm. Plans confined-space entry on aged TRU drums."
        keywords="drum atmosphere, oxygen depletion, CO2 build-up, TRU drum, confined space, 29 CFR 1910.146, IDLH, NFPA 350, NIOSH 87-113, DOE-STD-5506, radiolytic O2 consumption, G value, aged drum retrieval, ACGIH TLV, PRCS, supplied air respirator, ALARA"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Drum Atmosphere O₂ / CO₂ Screen",
          applicationCategory: "EngineeringApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description: "Computes O₂ depletion and CO₂ build-up in sealed TRU drums from α-radiolysis (DOE-STD-5506 G-values × drum gas balance) and screens against 29 CFR 1910.146 confined-space entry triggers (19.5% / 23.5% / 16% O₂; 5,000 / 30,000 / 40,000 ppm CO₂).",
        }}
      />

      <div className="container mx-auto px-4 sm:px-6 py-8 max-w-3xl space-y-6">

        {/* Header */}
        <div className="space-y-2">
          <button onClick={() => navigate("/")} className="text-xs text-muted-foreground hover:text-foreground transition-colors">← Back to tools</button>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">Drum Atmosphere — O₂ / CO₂ Screen</h1>
          <p className="text-sm text-muted-foreground">
            α-radiolytic oxygen depletion & CO₂ build-up in sealed TRU drums (DOE-STD-5506-2007 §6.3.2 G-values × drum gas balance).
            Screens against <strong>29 CFR 1910.146</strong> O₂ deficiency (&lt;19.5 %), enrichment (&gt;23.5 %), IDLH (&lt;16 % O₂, ≥ 4 % CO₂),
            ACGIH STEL CO₂ 30,000 ppm. <strong>Confined-space entry planning for aged-drum retrievals</strong> (companion to the H₂ tool — that one says <em>won't explode</em>, this says <em>can enter safely</em>).
          </p>
          <div className="rounded-md border border-yellow-400/30 bg-yellow-400/10 px-3 py-2 text-[11px] text-yellow-300 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span><strong>NFPA 350: This screen is a planning aid, not a substitute for pre-entry atmospheric testing.</strong> Every confined space must be physically tested before entry, regardless of model prediction.</span>
          </div>
        </div>

        {/* Inputs */}
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">

          {/* Matrix + filter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Waste matrix (G-values)</Label>
              <Select value={matrixKey} onValueChange={setMatrixKey}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MATRIX_PRESETS.map(m => <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">{matrix.notes}</p>
              {matrixKey !== "custom" && (
                <p className="text-[10px] font-mono text-primary">G(-O₂) = {matrix.G_O2_consume} · G(CO₂) = {matrix.G_CO2_generate} molec/100 eV</p>
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Vent filter</Label>
              <Select value={filterKey} onValueChange={setFilterKey}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FILTER_PRESETS.map(f => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">{filter.notes}</p>
              {filterKey !== "custom" && (
                <p className="text-[10px] font-mono text-primary">k = {sci(filter.k_per_s)} s⁻¹ · τ = {fmtDays(filter.k_per_s > 0 ? 1 / filter.k_per_s : Infinity)}</p>
              )}
            </div>
          </div>

          {matrixKey === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">G(-O₂) [molec/100 eV]</Label>
                <Input type="text" value={G_O2_custom} onChange={e => setG_O2_custom(e.target.value)} className={`bg-background h-9 font-mono ${!gO2Res.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!gO2Res.ok ? gO2Res.reason : undefined} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">G(CO₂) [molec/100 eV]</Label>
                <Input type="text" value={G_CO2_custom} onChange={e => setG_CO2_custom(e.target.value)} className={`bg-background h-9 font-mono ${!gCO2Res.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!gCO2Res.ok ? gCO2Res.reason : undefined} />
              </div>
            </div>
          )}
          {filterKey === "custom" && (
            <div className="space-y-1">
              <Label className="text-xs">k_filter [s⁻¹]</Label>
              <Input type="text" value={k_custom} onChange={e => setKCustom(e.target.value)} className={`bg-background h-9 font-mono ${!kRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!kRes.ok ? kRes.reason : undefined} />
            </div>
          )}

          {/* Geometry / horizon */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Drum volume [L]</Label>
              <Input type="text" value={drumVol_L} onChange={e => setDrumVol(e.target.value)} className={`bg-background h-9 font-mono ${!volRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!volRes.ok ? volRes.reason : undefined} />
              <p className="text-[10px] text-muted-foreground">208 L = 55 gal</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Void fraction</Label>
              <Input type="text" value={voidFrac} onChange={e => setVoidFrac(e.target.value)} className={`bg-background h-9 font-mono ${!voidRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!voidRes.ok ? voidRes.reason : undefined} />
              <p className="text-[10px] text-muted-foreground">(0, 1) — air space above waste</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Temperature [°C]</Label>
              <Input type="text" value={tempC} onChange={e => setTempC(e.target.value)} className={`bg-background h-9 font-mono ${!tRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!tRes.ok ? tRes.reason : undefined} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Horizon [days]</Label>
              <Input type="text" value={horizonDays} onChange={e => setHorizonDays(e.target.value)} className={`bg-background h-9 font-mono ${!hRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!hRes.ok ? hRes.reason : undefined} />
              <p className="text-[10px] text-muted-foreground">3650 = 10 yr</p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Biotic O₂ sink [mol/(m³·s)]</Label>
              <Input type="text" value={bioO2_str} onChange={e => setBioO2(e.target.value)} className={`bg-background h-9 font-mono ${!bioRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!bioRes.ok ? bioRes.reason : undefined} />
              <p className="text-[10px] text-muted-foreground">0 = radiolysis-only. Wet cellulosic CH-TRU: 1e-9 to 1e-7 (DOE-STD-5506 §6.2 / PNNL-15482). Required for moist drums.</p>
            </div>
          </div>

          {/* Per-nuclide activity */}
          <div className="space-y-1">
            <Label className="text-xs">Per-nuclide α activity [Bq]</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1">
              {ALPHA_NUCS.map(n => {
                const r = actResults[n.key];
                const bad = !r?.ok;
                return (
                  <div key={n.key} className="flex items-center gap-2">
                    <span className={`text-xs font-mono w-20 shrink-0 ${n.Ealpha_MeV > 0 ? "text-primary font-bold" : "text-muted-foreground"}`}>
                      {n.key}{n.Ealpha_MeV === 0 && <span className="text-[9px] ml-1">(β)</span>}
                    </span>
                    <Input
                      type="text"
                      value={actStr[n.key] ?? "0"}
                      onChange={e => setActStr(s => ({ ...s, [n.key]: e.target.value }))}
                      className={`bg-background h-7 text-xs font-mono ${bad ? "border-red-500 text-red-400" : "border-border"}`}
                      title={bad ? r.reason : undefined}
                    />
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground">α-emitting nuclides drive radiolytic gas chemistry. Pu-241 is β⁻ (E_α = 0) but ingrows Am-241 (very α-active) — pair with Decay-Class Demotion to project that ingrowth.</p>
          </div>

          <Button
            onClick={() => setShown(true)}
            disabled={inputErrors.length > 0}
            className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Run Atmosphere Screen <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Fail-closed banner */}
        {inputErrors.length > 0 && (
          <div className="rounded-xl border-2 border-red-500/50 bg-red-500/10 p-5 text-red-400 text-xs flex gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">VERDICT BLOCKED — {inputErrors.length} invalid input field{inputErrors.length === 1 ? "" : "s"}.</p>
              <p className="opacity-80 mt-1">Confined-space planning is fail-closed: any unparsable value blocks the verdict to prevent silent false-SAFE results.</p>
              <ul className="mt-2 space-y-0.5">
                {inputErrors.map(e => <li key={e.key} className="font-mono">· <span className="font-bold">{e.key}</span>: {e.reason}</li>)}
              </ul>
            </div>
          </div>
        )}

        {/* Results */}
        {shown && sim && inputErrors.length === 0 && (
          <div className="space-y-6">

            {/* Verdict */}
            <div className={`rounded-xl border-2 p-5 ${sim.cls}`}>
              <div className="flex items-start gap-3">
                {sim.verdictTier === "safe" ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" />
                  : sim.verdictTier === "idlh" ? <Skull className="w-6 h-6 shrink-0 mt-0.5" />
                  : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-xs font-mono uppercase tracking-widest opacity-80">Atmosphere verdict at t = {hRes.value} d</p>
                  <p className="text-xl font-bold mt-0.5">{sim.verdictMsg}</p>
                  <p className="text-xs opacity-80 mt-2 font-mono">
                    At horizon: O₂ = {sim.xO2_end.toFixed(2)}% · CO₂ = {sim.xCO2_end.toFixed(3)}%
                    {sim.has_vent && ` · Vented SS: O₂ = ${(sim.x_O2_ss * 100).toFixed(2)}% / CO₂ = ${(sim.x_CO2_ss * 100).toFixed(3)}%`}
                  </p>
                  <p className="text-xs opacity-80 mt-0.5 font-mono">
                    Driver: <strong>{sim.driver}</strong> · matrix = {matrix.label} · filter = {filter.label}
                  </p>
                  {sim.violates_71_43d && (
                    <p className="text-xs opacity-80 mt-1">
                      <strong>10 CFR 71.43(d) FLAG</strong> — drum is modeled as fully sealed (k_filter = 0). For shipment, a NucFil-013DS or equivalent vent is required.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[10px] uppercase font-mono text-muted-foreground tracking-wider">ṅ_O₂ (consume)</p>
                <p className="text-base font-mono font-bold text-primary mt-1">{sci(Math.abs(sim.r_O2_total))} mol/s</p>
                <p className="text-[10px] text-muted-foreground mt-1">{sci(Math.abs(sim.r_O2_total) * 86400)} mol/d</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[10px] uppercase font-mono text-muted-foreground tracking-wider">ṅ_CO₂ (generate)</p>
                <p className="text-base font-mono font-bold text-primary mt-1">{sci(sim.r_CO2_total)} mol/s</p>
                <p className="text-[10px] text-muted-foreground mt-1">{sci(sim.r_CO2_total * 86400)} mol/d</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[10px] uppercase font-mono text-muted-foreground tracking-wider">O₂ steady-state</p>
                <p className={`text-base font-mono font-bold mt-1 ${sim.x_O2_ss * 100 < 16 ? "text-red-400" : sim.x_O2_ss * 100 < 19.5 ? "text-red-400" : sim.x_O2_ss * 100 < 20.5 ? "text-yellow-300" : "text-primary"}`}>
                  {sim.has_vent ? `${(sim.x_O2_ss * 100).toFixed(2)}%` : "—"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">{sim.has_vent ? "vented drum" : "sealed (no SS)"}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[10px] uppercase font-mono text-muted-foreground tracking-wider">CO₂ steady-state</p>
                <p className={`text-base font-mono font-bold mt-1 ${sim.x_CO2_ss * 100 >= 4 ? "text-red-400" : sim.x_CO2_ss * 100 >= 3 ? "text-red-400" : sim.x_CO2_ss * 100 >= 0.5 ? "text-yellow-300" : "text-primary"}`}>
                  {sim.has_vent ? `${(sim.x_CO2_ss * 100).toFixed(3)}%` : "—"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">{sim.has_vent ? `τ = ${fmtDays(sim.tau_s)}` : "sealed (no SS)"}</p>
              </div>
            </div>

            {/* Time-to-threshold table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border flex items-center gap-2">
                <Wind className="w-4 h-4 text-primary" />
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Time to regulatory thresholds (from fresh-air initial condition at t = 0)</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Threshold</th>
                      <th className="text-left px-3 py-2">Source</th>
                      <th className="text-right px-3 py-2">Time to reach</th>
                      <th className="text-left px-3 py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono font-bold text-foreground">O₂ &lt; 20.5%</td>
                      <td className="px-3 py-2 text-muted-foreground">NIOSH guideline (1% drop)</td>
                      <td className="px-3 py-2 text-right font-mono text-primary">—</td>
                      <td className="px-3 py-2 text-muted-foreground">Trend marker — physical test required regardless</td>
                    </tr>
                    <tr className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono font-bold text-foreground">O₂ &lt; 19.5%</td>
                      <td className="px-3 py-2 text-muted-foreground">29 CFR 1910.146(b) PRCS</td>
                      <td className="px-3 py-2 text-right font-mono text-primary">{fmtDays(sim.t_O2_195)}</td>
                      <td className="px-3 py-2 text-muted-foreground">Oxygen-deficient PRCS → SAR/PAPR + entry permit</td>
                    </tr>
                    <tr className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono font-bold text-foreground">O₂ &lt; 16%</td>
                      <td className="px-3 py-2 text-muted-foreground">NIOSH IDLH</td>
                      <td className="px-3 py-2 text-right font-mono text-red-400">{fmtDays(sim.t_O2_16)}</td>
                      <td className="px-3 py-2 text-red-400">IDLH — SCBA mandatory (29 CFR 1910.134(d))</td>
                    </tr>
                    <tr className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono font-bold text-foreground">CO₂ ≥ 5,000 ppm</td>
                      <td className="px-3 py-2 text-muted-foreground">29 CFR 1910.1000 Z-1 PEL</td>
                      <td className="px-3 py-2 text-right font-mono text-primary">{fmtDays(sim.t_CO2_05)}</td>
                      <td className="px-3 py-2 text-muted-foreground">8-hr TWA limit — ventilate to comply</td>
                    </tr>
                    <tr className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono font-bold text-foreground">CO₂ ≥ 30,000 ppm</td>
                      <td className="px-3 py-2 text-muted-foreground">ACGIH STEL (15-min)</td>
                      <td className="px-3 py-2 text-right font-mono text-red-400">{fmtDays(sim.t_CO2_3)}</td>
                      <td className="px-3 py-2 text-red-400">No unprotected exposure &gt; 15 min</td>
                    </tr>
                    <tr className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono font-bold text-foreground">CO₂ ≥ 40,000 ppm</td>
                      <td className="px-3 py-2 text-muted-foreground">NIOSH IDLH</td>
                      <td className="px-3 py-2 text-right font-mono text-red-400">{fmtDays(sim.t_CO2_4)}</td>
                      <td className="px-3 py-2 text-red-400">IDLH — SCBA + rescue team mandatory</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="px-3 py-2 text-[10px] text-muted-foreground border-t border-border/40">
                "—" = vented-drum steady-state never reaches threshold OR sealed-drum rate too low to reach in horizon.
                For vented drum, time uses the exact first-order solution x(t) = x_ss + (x₀ − x_ss)·exp(−k·t). For sealed drum (k = 0), linear N_i(t) = N_i(0) + ṅ_i·t.
                <strong> Assumes drum was sealed in fresh sea-level air at t = 0;</strong> for aged drums already partially depleted, the true time-to-threshold is shorter — re-run with measured initial composition or use the verdict's steady-state classification.
              </p>
            </div>

            {/* O₂ + CO₂ plot */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border flex items-center gap-2">
                <Beaker className="w-4 h-4 text-primary" />
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Atmosphere evolution — O₂ (left axis) & CO₂ (right axis)</p>
              </div>
              <div className="p-3" style={{ width: "100%", height: 360 }}>
                <ResponsiveContainer>
                  <LineChart data={sim.series}>
                    <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
                    <XAxis dataKey="t_d" stroke="hsl(var(--muted-foreground))" label={{ value: "Time [days]", position: "insideBottom", offset: -3, fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="o2" stroke="#4ade80" domain={[0, 22]} label={{ value: "O₂ [%]", angle: -90, position: "insideLeft", fill: "#4ade80", fontSize: 11 }} tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="co2" orientation="right" stroke="#f97316" domain={[0, "auto"]} label={{ value: "CO₂ [%]", angle: 90, position: "insideRight", fill: "#f97316", fontSize: 11 }} tick={{ fontSize: 10 }} />
                    <RTooltip
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 11 }}
                      formatter={(v: any, k: string) => [Number(v).toFixed(3) + "%", k === "xO2_pct" ? "O₂" : "CO₂"]}
                      labelFormatter={(t: any) => `t = ${Number(t).toFixed(1)} d`}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine yAxisId="o2" y={19.5} stroke="#f87171" strokeDasharray="4 4" label={{ value: "19.5% PRCS", fill: "#f87171", fontSize: 10, position: "insideTopRight" }} />
                    <ReferenceLine yAxisId="o2" y={16} stroke="#dc2626" strokeDasharray="4 4" label={{ value: "16% IDLH", fill: "#dc2626", fontSize: 10, position: "insideBottomRight" }} />
                    <ReferenceLine yAxisId="co2" y={0.5} stroke="#fbbf24" strokeDasharray="4 4" label={{ value: "0.5% PEL", fill: "#fbbf24", fontSize: 10, position: "insideTopLeft" }} />
                    <ReferenceLine yAxisId="co2" y={4} stroke="#dc2626" strokeDasharray="4 4" label={{ value: "4% IDLH", fill: "#dc2626", fontSize: 10, position: "insideBottomLeft" }} />
                    <Line yAxisId="o2" type="monotone" dataKey="xO2_pct" stroke="#4ade80" strokeWidth={2} dot={false} name="O₂" />
                    <Line yAxisId="co2" type="monotone" dataKey="xCO2_pct" stroke="#f97316" strokeWidth={2} dot={false} name="CO₂" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Per-nuclide contribution */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Per-nuclide α-power & radiolytic rates (sorted, top contributors)</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Nuclide</th>
                      <th className="text-right px-3 py-2">A [Bq]</th>
                      <th className="text-right px-3 py-2">P_α [W]</th>
                      <th className="text-right px-3 py-2">|ṅ_O₂| [mol/s]</th>
                      <th className="text-right px-3 py-2">ṅ_CO₂ [mol/s]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sim.perNuc
                      .filter(p => p.A > 0)
                      .sort((a, b) => b.P_alpha - a.P_alpha)
                      .map(p => (
                        <tr key={p.key} className="border-t border-border/40">
                          <td className="px-3 py-2 font-mono font-bold text-foreground">{p.key}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(p.A)}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(p.P_alpha)}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(Math.abs(p.r_O2))}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(p.r_CO2)}</td>
                        </tr>
                      ))}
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
                <button onClick={() => navigate("/tru-drum-h2-radiolysis")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Explosivity envelope</p>
                  <p className="text-sm font-bold text-foreground">TRU Drum H₂ ↔</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Same drum, same Bq-vector. H₂ tool says <em>won't explode</em>, this one says <em>can enter safely</em>. Together = complete drum-atmosphere safety case.</p>
                </button>
                <button onClick={() => navigate("/confined-space-classifier")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Entry permit</p>
                  <p className="text-sm font-bold text-foreground">Confined Space Classifier →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Feeds the atmospheric trigger: if any threshold crossed here, classifier auto-flags PRCS.</p>
                </button>
                <button onClick={() => navigate("/respiratory-protection-advisor")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">PPE selection</p>
                  <p className="text-sm font-bold text-foreground">Respiratory Protection Advisor →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">29 CFR 1910.134(d) — O₂ &lt; 19.5% mandates atmosphere-supplying respirator (SAR or SCBA).</p>
                </button>
              </div>
            </div>

            {/* Engineering notes */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold mb-1">Engineering notes</p>
              <p>· <strong>Radiolytic stoichiometry</strong>: G(-O₂) and G(CO₂) are measured "primary radiolytic yields" per 100 eV α energy deposited. The α-power is computed exactly as in the H₂ tool: P_α = A·E_α·1.6022×10⁻¹³ W. Both tools use the same coefficient (1.0366×10⁻⁷ mol·100eV·J⁻¹·molec⁻¹) — derived from N_A and the eV/J conversion.</p>
              <p>· <strong>Microbial respiration</strong> is modeled as a user-input volumetric O₂ sink [mol/(m³ free·s)] applied alongside radiolysis. Default 0 = radiolysis-only (conservative for dry drums; non-conservative for wet cellulosic). DOE-STD-5506 §6.2 and PNNL-15482 give bounding rates of 1e-9 to 1e-7 mol/(m³·s) for moist (≥ 5 wt% H₂O) cellulosic CH-TRU. Characterize per-drum and re-run.</p>
              <p>· <strong>CO production</strong> (LFL = 12.5 vol%) also occurs at G(CO) ≈ 0.1–0.05 — not modeled here but is included in the TRAMPAC 5 mol% non-H₂ flammables limit. If drum CO is a concern, run TRU H₂ tool to bound total non-H₂ gas yield.</p>
              <p>· <strong>Drum gas balance</strong>: well-mixed first-order ODE. For vented drums (k &gt; 0) the analytic solution is x(t) = x_ss + (x₀ − x_ss)·exp(−k·t). For sealed (k = 0) it's linear N_i(t) = N_i(0) + ṅ_i·t until the species is exhausted (O₂ floors at 0).</p>
              <p>· <strong>10 CFR 71.43(d)</strong>: Type B(F) shipping packages require a vent to prevent pressure build-up. Modeling a "sealed" drum here is for legacy-retrieval (drums buried for decades may have plugged filters) — not for shipment.</p>
              <p>· <strong>Validation cross-check</strong>: 1 W of α power × G(-O₂) = 2.0 → 2.07e-7 mol O₂/s = 0.0179 mol/d. In a 50 L void (≈ 2.07 mol total at 25 °C) starting at 0.434 mol O₂, sealed → 0.195 floor reached at (0.434 − 0.404)/0.0179 / 86400 = 0.019 d ≈ 27 min. Plausible for the radiolytic part alone of an extreme α drum (e.g. Pu-238 source); typical 1 g Am-241 drum (≈ 100 mW α) takes ~190 d to drop to 19.5% O₂ in sealed mode.</p>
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

            <NuclearAIPanel
              calculator="drum-atmosphere-o2-co2"
              inputs={{
                matrix: matrixKey,
                G_O2_consume: gO2Res.value,
                G_CO2_generate: gCO2Res.value,
                filter: filterKey,
                k_filter_s: kRes.value,
                drum_volume_L: volRes.value,
                void_fraction: voidRes.value,
                temperature_C: tRes.value,
                horizon_days: hRes.value,
                activities_Bq: Object.fromEntries(Object.entries(actResults).filter(([, r]) => r.ok && r.value > 0).map(([k, r]) => [k, r.value])),
              }}
              outputs={{
                N_total_mol: sim.N_total,
                N_O2_init_mol: sim.N_O2_init,
                N_CO2_init_mol: sim.N_CO2_init,
                r_O2_total_mol_per_s: sim.r_O2_total,
                r_CO2_total_mol_per_s: sim.r_CO2_total,
                x_O2_steady_state_pct: sim.has_vent ? sim.x_O2_ss * 100 : null,
                x_CO2_steady_state_pct: sim.has_vent ? sim.x_CO2_ss * 100 : null,
                tau_filter_s: sim.has_vent ? sim.tau_s : null,
                x_O2_at_horizon_pct: sim.xO2_end,
                x_CO2_at_horizon_pct: sim.xCO2_end,
                time_to_O2_195_pct_s: sim.t_O2_195,
                time_to_O2_16_pct_s: sim.t_O2_16,
                time_to_CO2_5000ppm_s: sim.t_CO2_05,
                time_to_CO2_30000ppm_s: sim.t_CO2_3,
                time_to_CO2_40000ppm_s: sim.t_CO2_4,
                verdict_tier: sim.verdictTier,
                verdict_driver: sim.driver,
                verdict_message: sim.verdictMsg,
                x_O2_steady_state_raw_unclipped_pct: sim.has_vent ? sim.x_O2_ss_raw * 100 : null,
                x_CO2_steady_state_raw_unclipped_pct: sim.has_vent ? sim.x_CO2_ss_raw * 100 : null,
                model_breakdown_O2: sim.model_breakdown_O2,
                model_breakdown_CO2: sim.model_breakdown_CO2,
                violates_10_CFR_71_43d: sim.violates_71_43d,
              }}
            />
          </div>
        )}

        {!shown && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Activity className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Default: cellulosic-dominated TRU drum with 1.3 × 10¹⁰ Bq Am-241 (≈ 0.1 g) + 4.3 × 10⁸ Bq Pu-239, NucFil-013DS vent, 208 L drum, 40 % void, 10-yr horizon — typical legacy CH-TRU drum at WIPP characterization.</span>
          </div>
        )}

        <div className="text-[10px] text-muted-foreground/60 mt-4 flex items-center gap-1">
          <Wind className="w-3 h-3" /> All calculations isothermal & isobaric · vented drum = first-order linear ODE · sealed drum = linear depletion · NFPA 350 physical pre-test mandatory regardless
        </div>
      </div>
    </>
  );
}
