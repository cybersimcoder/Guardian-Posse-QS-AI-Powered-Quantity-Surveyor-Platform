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
  FlaskConical,
  Activity,
  Flame,
  Wind,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// TRU Drum Radiolytic Hydrogen Generation
//
// Same Bq-vector that drives Cask Decay Heat *also* drives radiolysis of
// hydrogenous matrix material (cellulosics, plastics, rubber) inside sealed
// TRU waste containers. α decay deposits its full ~5 MeV per disintegration
// locally in the matrix (the α range in solids is ~25 µm); some fraction of
// that deposited energy breaks C–H bonds and yields molecular H₂ gas.
//
// Physics:
//   Per-nuclide α heat:    P_α,i [W] = A_i [Bq] · E_α,i [MeV] · 1.6022e-13 [J/MeV]
//   H₂ generation rate:    R_i [molec/s] = P_α,i [J/s] · G(H₂) [molec/100 eV]
//                                          · (1/100 eV) · (6.242e18 eV/J)
//                                        = P_α,i · G(H₂) · 6.242e16        [molec/s]
//   In moles:              ṅ_i [mol/s]   = R_i / N_A
//                                        = P_α,i · G(H₂) · 1.0366e-7        [mol/s]
//
//   Sealed-drum H₂ mass balance:
//     V_free · dx/dt = ṅ_gen − k_filter · x         (constant T, P)
//   where x is H₂ mole fraction inside the drum and k_filter is the filter's
//   effective release coefficient [mol/s per unit mole fraction]
//   (NucFil-013DS, NucFil-007, etc. — TRAMPAC Table 4.3-3).
//
//   Steady-state:          x_ss = ṅ_gen / k_filter
//   Approach time:         τ = N_free / k_filter ;  N_free = P·V_free/(R·T)
//   Time to LFL unvented:  t_LFL = (x_LFL · N_free) / ṅ_gen
//
//   Pu-241 → Am-241 Bateman ingrowth: Pu-241 is a soft β (q ≈ 5 keV → near-zero
//   α heat AND near-zero H₂). Am-241 is a 5.49 MeV α → 1000× the H₂ per Bq.
//   So drums dominated by fresh Pu-241 will see H₂ generation RISE for the
//   first ~75 yr before declining. Modeled with the same Bateman as Decay-Heat.
//
// G(H₂) effective values [molec H₂ / 100 eV α absorbed]
//   (DOE-STD-5506-2007 Table 6-1; WIPP CH-TRAMPAC Rev 4 §4.3):
//   · Cellulosics (paper, cardboard, wood, cotton):   3.4
//   · Plastics (PE, PP, PVC, PS):                     4.0
//   · Rubber (neoprene, butyl, latex):                1.3
//   · Mixed CH-TRU surrogate (TRAMPAC default):       1.6
//   · Aqueous solutions:                              1.6
//   · Sludge / soil (low-organic):                    0.06
//   · Steel / inorganic only:                         0.0
//
//   β/γ effective G(H₂) is ~10× smaller in solid organic matrices and is
//   conservatively neglected here (TRAMPAC §4.3 — α-dominant approximation).
//
// Regulatory limits (verify each against current revisions before relying on
// the values shown — limits below are the screening values used by this tool):
//   NFPA 497                 Lower flammability limit (LFL) for H₂ in air = 4 vol%
//   NFPA 69                  Combustible-gas control: working limit ≤ 25% of LFL
//                            = 1 vol% H₂ in air (the operational margin)
//   WIPP CH-TRAMPAC Rev 4    Payload-acceptance limit ≈ 5 mol-% H₂ at time of
//                            shipment in the innermost confinement layer. This
//                            is the shipment cap, NOT a margin below LFL — it
//                            allows for continued in-transit ingrowth and is
//                            applied against post-shipment confinement criteria,
//                            not directly against the 4-vol% LFL.
//   10 CFR 71.43(d)          Package shall not contain any explosive substance
//                            (radiolytic H₂ accumulation is the controlling
//                             phenomenon for sealed Type-B TRU casks)
//   49 CFR 173.412           Type A package integrity (HMRs)
// ─────────────────────────────────────────────────────────────────────────────

const LN2 = Math.log(2);
const N_A = 6.02214076e23;
const R_GAS = 8.314462618;   // J/(mol·K)
const BQ_PER_CI = 3.7e10;
const LFL_H2 = 0.04;          // lower flammability limit in air [mole fraction]
const TRAMPAC_LIMIT = 0.05;   // 5 mol% — TRAMPAC shipment ceiling

// ───────── α-emitter library ────────────────────────────────────────────────
interface Nuclide {
  key: string;
  label: string;
  halfLife_yr: number;
  E_alpha_MeV: number;   // weighted-average α energy per disintegration
  isAlpha: boolean;      // false → β/γ-only, contributes negligibly to H₂
  notes?: string;
}

function nuc(key: string, label: string, halfLife_yr: number, E_alpha_MeV: number, isAlpha: boolean, notes?: string): Nuclide {
  return { key, label, halfLife_yr, E_alpha_MeV, isAlpha, notes };
}

// E_α weighted by branching, includes recoil energy.  Sources: NNDC NuDat 3.0
// (α-line tabulations) cross-checked with DOE-STD-5506-2007 Table 6-3.
const NUCLIDES: Nuclide[] = [
  // Plutonium isotopes
  nuc("Pu-238",  "Pu-238",                    87.7,       5.499, true,  "α; dominant heat & H₂ driver in Pu-238 heat sources & some legacy TRU."),
  nuc("Pu-239",  "Pu-239",                    24110,      5.157, true,  "α; weapons-grade Pu — most common TRU drum α-driver."),
  nuc("Pu-240",  "Pu-240",                    6561,       5.168, true,  "α; ~6% of weapons-grade Pu inventory."),
  nuc("Pu-241",  "Pu-241",                    14.33,      0.0052, false, "β-only (E_avg 5.2 keV) → near-zero direct H₂. Decays to Am-241 (5.49 MeV α) — drives RISING H₂ for ~75 yr."),
  nuc("Pu-242",  "Pu-242",                    3.733e5,    4.901, true,  "α; small inventory fraction."),

  // Americium / curium
  nuc("Am-241",  "Am-241",                    432.6,      5.486, true,  "α; in-grown from Pu-241 → ×1000 the H₂ per Bq vs Pu-241. Heat & H₂ peak ~yr 75."),
  nuc("Am-243",  "Am-243",                    7370,       5.275, true,  "α."),
  nuc("Cm-242",  "Cm-242",                    0.4458,     6.113, true,  "α; very short half-life — only relevant in fresh material."),
  nuc("Cm-244",  "Cm-244",                    18.10,      5.805, true,  "α; LWR HLW α-heater 0–100 yr."),

  // Uranium
  nuc("U-233",   "U-233",                     1.592e5,    4.824, true,  "α; thorium-cycle fissile."),
  nuc("U-234",   "U-234",                     2.455e5,    4.776, true,  "α; in-grown from Pu-238 (long-term)."),
  nuc("U-235",   "U-235",                     7.04e8,     4.398, true,  "α; very low specific activity but α contributes."),
  nuc("U-238",   "U-238",                     4.468e9,    4.198, true,  "α; very low specific activity."),

  // Neptunium
  nuc("Np-237",  "Np-237",                    2.144e6,    4.788, true,  "α."),

  // β/γ controllers carried for completeness — H₂ contribution negligible at TRAMPAC G-values
  nuc("Cs-137",  "Cs-137 (+ Ba-137m)",        30.07,      0,     false, "β/γ; negligible H₂ contribution (G_β,γ ~10× lower; TRAMPAC ignores)."),
  nuc("Sr-90",   "Sr-90 (+ Y-90)",            28.79,      0,     false, "β-only; negligible H₂ contribution."),
  nuc("Co-60",   "Co-60",                     5.271,      0,     false, "β/γ; negligible H₂ contribution."),
];

const PU241 = NUCLIDES.find(n => n.key === "Pu-241")!;
const AM241 = NUCLIDES.find(n => n.key === "Am-241")!;

// ───────── Bateman: Pu-241 (β-decay) → Am-241 (α-decay) ─────────────────────
function pu241_to_am241(A_Pu0_Bq: number, A_Am0_Bq: number, t_yr: number): { Pu: number; Am: number } {
  const lp = LN2 / PU241.halfLife_yr;
  const la = LN2 / AM241.halfLife_yr;
  const Pu = A_Pu0_Bq * Math.exp(-lp * t_yr);
  let Am: number;
  if (Math.abs(lp - la) < 1e-12) {
    const e = Math.exp(-la * t_yr);
    Am = A_Am0_Bq * e + A_Pu0_Bq * la * t_yr * e;
  } else {
    Am = A_Am0_Bq * Math.exp(-la * t_yr)
       + A_Pu0_Bq * (la / (lp - la)) * (Math.exp(-la * t_yr) - Math.exp(-lp * t_yr));
  }
  return { Pu, Am: Math.max(0, Am) };
}

function activityAt(A0: Record<string, number>, t_yr: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of NUCLIDES) {
    if (n.key === "Pu-241" || n.key === "Am-241") continue;
    const lam = LN2 / n.halfLife_yr;
    out[n.key] = (A0[n.key] ?? 0) * Math.exp(-lam * t_yr);
  }
  const bt = pu241_to_am241(A0["Pu-241"] ?? 0, A0["Am-241"] ?? 0, t_yr);
  out["Pu-241"] = bt.Pu;
  out["Am-241"] = bt.Am;
  return out;
}

// ───────── G-value matrix presets (DOE-STD-5506 / TRAMPAC) ──────────────────
interface MatrixPreset { key: string; label: string; G: number; basis: string; }
const MATRICES: MatrixPreset[] = [
  { key: "cellulosic", label: "Cellulosics (paper, cardboard, wood, cotton)", G: 3.4,  basis: "DOE-STD-5506-2007 Table 6-1; cotton-rag PPE & cardboard packaging" },
  { key: "plastic",    label: "Plastics (PE, PP, PVC, PS)",                   G: 4.0,  basis: "DOE-STD-5506-2007 Table 6-1; max G-value matrix in CH-TRU" },
  { key: "mixed",      label: "Mixed CH-TRU (TRAMPAC default)",               G: 1.6,  basis: "WIPP CH-TRAMPAC Rev 4 §4.3 — bounding-mix surrogate" },
  { key: "rubber",     label: "Rubber (neoprene, butyl, latex gloves)",       G: 1.3,  basis: "DOE-STD-5506-2007 Table 6-1" },
  { key: "aqueous",    label: "Aqueous solution (water-based sludge)",        G: 1.6,  basis: "DOE-STD-5506-2007; α-radiolysis of water" },
  { key: "sludge",     label: "Sludge / soil (low-organic)",                  G: 0.06, basis: "DOE-STD-5506-2007 Table 6-1" },
  { key: "metal",      label: "Steel / metallic only (no organics)",          G: 0.0,  basis: "No radiolysis pathway" },
  { key: "custom",     label: "Custom G-value",                               G: 2.0,  basis: "User-specified" },
];

// ───────── Filter presets (TRAMPAC Rev 4 Table 4.3-3) ───────────────────────
interface FilterPreset { key: string; label: string; k_filter: number; basis: string; }
// k_filter units: mol/s per mol-fraction (i.e. release rate when x_H₂ = 1.0).
// Equivalent to 22.4 L/mol × spec value @ STP.  Values are nominal — actual
// release rate is filter-, temperature-, and pressure-dependent.
const FILTERS: FilterPreset[] = [
  { key: "nucfil013ds", label: "NucFil-013DS (CH-TRU standard)",   k_filter: 5.4e-6, basis: "TRAMPAC Rev 4 Table 4.3-3 — nominal release rate" },
  { key: "nucfil007",   label: "NucFil-007 (lower-flow)",          k_filter: 1.4e-6, basis: "TRAMPAC Rev 4 Table 4.3-3" },
  { key: "highflow",    label: "High-flow vented (open metallic)", k_filter: 5.0e-5, basis: "Engineering estimate for open vents (non-HEPA)" },
  { key: "sealed",      label: "Sealed (no vent)",                  k_filter: 0,      basis: "10 CFR 71.43(d) — unvented sealed package; H₂ accumulates indefinitely" },
  { key: "custom",      label: "Custom k_filter",                   k_filter: 5.4e-6, basis: "User-specified" },
];

// ───────── Standards table ──────────────────────────────────────────────────
const STANDARDS = [
  { code: "DOE-STD-5506-2007",        title: "Preparation of Safety Basis Documents for TRU Waste Facilities", relevance: "Authoritative source for matrix G(H₂) values; defines bounding G for safety-basis radiolysis calculations." },
  { code: "DOE-STD-5505-2007",        title: "Hazard Baseline Documentation for TRU Waste",                    relevance: "Companion standard — flammability hazard categorization for TRU drums." },
  { code: "WIPP CH-TRAMPAC Rev 4",    title: "Contact-Handled TRU Authorized Methods for Payload Control",    relevance: "5 mol% H₂ shipment limit; filter release rates; α-only G(H₂) approximation." },
  { code: "WIPP RH-TRAMPAC",          title: "Remote-Handled TRU Authorized Methods",                          relevance: "RH analog of CH-TRAMPAC for higher-activity payloads." },
  { code: "10 CFR 71.43(d)",          title: "General standards for all packages — explosives",                relevance: "Mandates that packages not contain any explosive substance; H₂ accumulation is the governing phenomenon for sealed TRU casks." },
  { code: "10 CFR 71.55",             title: "General requirements for fissile material packages",             relevance: "Leak-tight requirement combined with H₂ accumulation drives venting requirement." },
  { code: "49 CFR 173.412",           title: "Additional design requirements for Type A packages",             relevance: "DOT companion of NRC 71.43 for transport." },
  { code: "NRC NUREG-1609",           title: "Standard Review Plan for Transportation Packages for Radioactive Material", relevance: "SRP guidance on radiolytic H₂ analysis for SARP." },
  { code: "NRC NUREG-2125",           title: "TRUPACT-II Safety Analysis Report (CoC USA/9218/B(U)F-96)",     relevance: "Reference Type-B TRU package SAR — codifies H₂ analysis methodology." },
  { code: "NFPA 69",                  title: "Standard on Explosion Prevention Systems",                       relevance: "Operational working limit ≤ 25% of LFL (= 1 vol% H₂ in air). The WIPP TRAMPAC 5 mol% shipment cap is a separate payload-acceptance number — not a 25%-of-LFL derivation." },
  { code: "NFPA 497",                 title: "Recommended Practice for Classification of Flammable Liquids/Gases", relevance: "LFL of 4 vol% H₂ in air; UFL 74%." },
  { code: "ASTM D6677",               title: "Standard Practice for Sampling of TRU Waste",                    relevance: "Matrix-content characterization basis for G-value selection." },
  { code: "ANSI N14.5",               title: "Leakage Tests on Packages for Shipment of Radioactive Materials", relevance: "Sealed-package leak-test criteria interact with vent design." },
  { code: "DOE M 435.1-1",            title: "Radioactive Waste Management Manual",                            relevance: "TRU waste storage & disposal program — references TRAMPAC for shipment." },
];

// ───────── helpers ──────────────────────────────────────────────────────────
function sci(n: number): string {
  if (n === 0) return "0";
  if (Math.abs(n) < 1e-3 || Math.abs(n) >= 1e5) return n.toExponential(2);
  return n.toPrecision(3);
}
function fmtMol(mol_per_s: number): string {
  if (mol_per_s <= 0) return "0 mol/yr";
  const mol_per_yr = mol_per_s * 3.156e7;
  if (mol_per_yr < 1e-4) return `${mol_per_yr.toExponential(2)} mol/yr`;
  if (mol_per_yr < 1) return `${mol_per_yr.toFixed(3)} mol/yr`;
  return `${mol_per_yr.toFixed(2)} mol/yr`;
}
function fmtPct(frac: number): string {
  return `${(frac * 100).toFixed(3)} mol%`;
}

// ─────────────────────────────────────────────────────────────────────────────

export default function TruDrumH2Radiolysis() {
  const [, navigate] = useLocation();
  const [shown, setShown] = useState(true);

  // Unit
  const [unit, setUnit] = useState<"Bq" | "Ci" | "g_Pu239">("Bq");

  // Default scenario: representative CH-TRU drum with PuO₂ in cellulosic packaging.
  // 50 g WG-Pu (Pu-239 + Pu-240) is a TRAMPAC-bounding inventory.
  // 50 g Pu-239 ≈ 1.15e11 Bq; 6 g Pu-240 ≈ 5.0e10 Bq (6% WG);
  // 1 g Pu-241 ≈ 3.8e12 Bq (FRESH; decays fast); 0.05 g Am-241 in-grown ≈ 6.3e9 Bq
  const [A0Str, setA0Str] = useState<Record<string, string>>({
    "Pu-239": "1.15e11",
    "Pu-240": "5.00e10",
    "Pu-241": "3.80e12",
    "Am-241": "6.30e9",
    "Pu-238": "0",
    "U-234":  "0",
    "U-235":  "0",
    "U-238":  "0",
    "Np-237": "0",
    "Am-243": "0",
    "Cm-244": "0",
    "Cm-242": "0",
    "Pu-242": "0",
    "U-233":  "0",
    "Cs-137": "0",
    "Sr-90":  "0",
    "Co-60":  "0",
  });

  // Matrix & G
  const [matrixKey, setMatrixKey] = useState<string>("cellulosic");
  const [customGStr, setCustomGStr] = useState<string>("2.0");

  // Filter
  const [filterKey, setFilterKey] = useState<string>("nucfil013ds");
  const [customKStr, setCustomKStr] = useState<string>("5.4e-6");

  // Drum geometry & conditions
  const [V_drum_L, setV_drum_L] = useState<string>("208");        // 55 gal
  const [freeFrac, setFreeFrac] = useState<string>("0.30");       // TRAMPAC bounding
  const [T_drum_C, setT_drum_C] = useState<string>("25");
  const [P_drum_atm, setP_drum_atm] = useState<string>("1.0");

  // Inventory age (years since A0 specified)
  const [t_offset_yr_str, setT_offset_str] = useState<string>("0");
  const [horizon_yr_str, setHorizonStr] = useState<string>("150");

  const t_offset_yr = parseFloat(t_offset_yr_str) || 0;
  const horizon_yr = Math.max(1, parseFloat(horizon_yr_str) || 150);

  // Detect invalid activity inputs (non-empty, non-"0", but unparseable to a
  // non-negative finite number). FAIL-CLOSED: a malformed entry must block the
  // verdict — never silently coerce to 0, because that would let a typo or
  // unit-pasted text under-report the H₂ inventory and produce a non-
  // conservative PASS.
  const activityInputErrors = useMemo(() => {
    const errs: string[] = [];
    // Strict numeric: optional sign, digits with optional decimal, optional
    // scientific exponent — and NOTHING ELSE. Rejects "1,000", "5 Ci",
    // "1e5kg", etc., which parseFloat would silently truncate to a wrong
    // smaller number and produce a non-conservative PASS.
    const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
    for (const n of NUCLIDES) {
      const raw = (A0Str[n.key] ?? "").trim();
      if (raw === "" || raw === "0") continue;
      if (!STRICT_NUM.test(raw)) { errs.push(`${n.key}: "${raw}" is not a valid number (no commas, units, or trailing text)`); continue; }
      const v = Number(raw);
      if (!isFinite(v)) { errs.push(`${n.key}: "${raw}" is not finite`); continue; }
      if (v < 0)        { errs.push(`${n.key}: negative activity not allowed`); continue; }
    }
    return errs;
  }, [A0Str]);

  // Convert input to Bq vector (only called when activityInputErrors is empty;
  // result useMemo guards on the error list).
  const A0: Record<string, number> = useMemo(() => {
    const out: Record<string, number> = {};
    for (const n of NUCLIDES) {
      const s = A0Str[n.key] ?? "0";
      const v = parseFloat(s);
      if (!isFinite(v) || v <= 0) { out[n.key] = 0; continue; }
      if (unit === "Bq") out[n.key] = v;
      else if (unit === "Ci") out[n.key] = v * BQ_PER_CI;
      else {
        // g of Pu-239 equivalent — only used for Pu-239 row; others stay Bq for clarity.
        if (n.key === "Pu-239") out[n.key] = v * 2.295e9;  // specific activity Pu-239: 2.295 GBq/g
        else out[n.key] = v;
      }
    }
    return out;
  }, [A0Str, unit]);

  // Matrix G
  const G_H2 = useMemo(() => {
    if (matrixKey === "custom") {
      const v = parseFloat(customGStr);
      return isFinite(v) && v >= 0 ? v : 0;
    }
    return MATRICES.find(m => m.key === matrixKey)?.G ?? 0;
  }, [matrixKey, customGStr]);

  // Filter k
  const k_filter = useMemo(() => {
    if (filterKey === "custom") {
      const v = parseFloat(customKStr);
      return isFinite(v) && v >= 0 ? v : 0;
    }
    return FILTERS.find(f => f.key === filterKey)?.k_filter ?? 0;
  }, [filterKey, customKStr]);

  // Drum gas balance
  const V_free_m3 = useMemo(() => {
    const V = Math.max(0.001, parseFloat(V_drum_L) || 0) * 1e-3;
    const f = Math.max(0, Math.min(1, parseFloat(freeFrac) || 0));
    return V * f;
  }, [V_drum_L, freeFrac]);
  const T_K = (parseFloat(T_drum_C) || 25) + 273.15;
  const P_Pa = (parseFloat(P_drum_atm) || 1) * 101325;
  const N_free_mol = (P_Pa * V_free_m3) / (R_GAS * T_K);

  // Per-time H₂ generation rate from a given activity vector
  function ndotAt(A_t: Record<string, number>): { total: number; per: Array<{ key: string; mol_per_s: number; W_alpha: number; pct: number }> } {
    let total = 0;
    const per: Array<{ key: string; mol_per_s: number; W_alpha: number; pct: number }> = [];
    for (const n of NUCLIDES) {
      if (!n.isAlpha) { per.push({ key: n.key, mol_per_s: 0, W_alpha: 0, pct: 0 }); continue; }
      const A = A_t[n.key] ?? 0;
      const W_alpha = A * n.E_alpha_MeV * 1.6022e-13;   // J/s deposited as α
      const mol_per_s = W_alpha * G_H2 * 1.0366e-7;     // = W * G * 6.242e16 / N_A
      per.push({ key: n.key, mol_per_s, W_alpha, pct: 0 });
      total += mol_per_s;
    }
    for (const r of per) r.pct = total > 0 ? (r.mol_per_s / total) * 100 : 0;
    return { total, per };
  }

  // Full evaluation — FAIL-CLOSED on any invalid activity input
  const result = useMemo(() => {
    if (!shown) return null;
    if (activityInputErrors.length > 0) return null;
    const A_now = activityAt(A0, t_offset_yr);
    const now = ndotAt(A_now);

    // Profile over horizon
    const steps = 200;
    const profile: Array<{ t: number; ndot: number; x_ss: number }> = [];
    let peak = { t: 0, ndot: now.total };
    let nowIndexSet = false;
    let totalH2_mol = 0;
    for (let i = 0; i <= steps; i++) {
      const t = t_offset_yr + (i / steps) * horizon_yr;
      const A_t = activityAt(A0, t);
      const r = ndotAt(A_t);
      const x_ss = k_filter > 0 ? r.total / k_filter : Infinity;
      profile.push({ t, ndot: r.total, x_ss });
      if (r.total > peak.ndot) peak = { t, ndot: r.total };
      // Integrate cumulative H₂ (mol) generated over horizon
      if (i > 0) {
        const dt_s = (horizon_yr / steps) * 3.156e7;
        totalH2_mol += 0.5 * (profile[i].ndot + profile[i - 1].ndot) * dt_s;
      }
      if (!nowIndexSet) nowIndexSet = true;
    }
    const risingH2 = peak.ndot > now.total * 1.01 && peak.t > t_offset_yr;

    // Steady-state mole fraction at current time
    const x_ss_now = k_filter > 0 ? now.total / k_filter : Infinity;

    // Approach time τ to steady state
    const tau_s = k_filter > 0 ? N_free_mol / k_filter : Infinity;

    // Time to LFL if unvented
    const t_LFL_s = now.total > 0 ? (LFL_H2 * N_free_mol) / now.total : Infinity;
    const t_TRAMPAC_s = now.total > 0 ? (TRAMPAC_LIMIT * N_free_mol) / now.total : Infinity;

    return {
      A_now,
      ndot_now: now.total,
      per_now: now.per,
      x_ss_now,
      tau_s,
      t_LFL_s,
      t_TRAMPAC_s,
      profile,
      peak,
      risingH2,
      totalH2_mol,
      W_alpha_total: now.per.reduce((a, b) => a + b.W_alpha, 0),
    };
  }, [shown, A0, G_H2, k_filter, t_offset_yr, horizon_yr, N_free_mol, activityInputErrors]);

  // Verdict
  const verdict = useMemo(() => {
    if (!result) return null;
    const x = result.x_ss_now;
    if (!isFinite(x)) {
      // Sealed — use time-to-LFL
      return {
        pass: false,
        cls: "border-red-500/40 bg-red-500/10 text-red-400",
        tag: `SEALED — H₂ reaches LFL (4%) in ${result.t_LFL_s < 3.156e7 ? `${(result.t_LFL_s / 86400).toFixed(1)} days` : `${(result.t_LFL_s / 3.156e7).toFixed(2)} yr`}.  10 CFR 71.43(d) prohibits sealed accumulation — a vent is required.`,
      };
    }
    if (x >= LFL_H2) return { pass: false, cls: "border-red-500/40 bg-red-500/10 text-red-400", tag: "FAIL — flammable: ≥ 4 vol% LFL in air (NFPA 497). Combustible mixture; not shippable, not safe to handle." };
    if (x >= TRAMPAC_LIMIT) return { pass: false, cls: "border-red-500/40 bg-red-500/10 text-red-400", tag: "FAIL — exceeds 5 mol% TRAMPAC payload-acceptance limit (WIPP CH-TRAMPAC Rev 4 §4.3). Below LFL but above shipment cap." };
    if (x >= 0.01) return { pass: true, cls: "border-yellow-400/40 bg-yellow-400/10 text-yellow-300", tag: "MARGINAL — above 1 vol% NFPA 69 working limit (25% of LFL). Below TRAMPAC shipment cap; engineering controls advised." };
    if (x >= 0.001) return { pass: true, cls: "border-green-400/40 bg-green-400/10 text-green-400", tag: "ACCEPTABLE — well within TRAMPAC envelope" };
    return { pass: true, cls: "border-green-400/40 bg-green-400/10 text-green-400", tag: "PASS — negligible H₂ inventory" };
  }, [result]);

  // Chart geometry
  const chartW = 720, chartH = 240, padL = 64, padR = 12, padT = 18, padB = 32;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const matrix = MATRICES.find(m => m.key === matrixKey);
  const filter = FILTERS.find(f => f.key === filterKey);

  return (
    <>
      <SiteMeta
        title="TRU Drum Radiolytic H₂ Generation — DOE-STD-5506 / WIPP TRAMPAC"
        description="Per-nuclide α-radiolysis H₂ generation in sealed TRU drums. Matrix G-values (cellulosic, plastic, rubber), filter release rates (NucFil-013DS / -007), steady-state H₂ mole fraction vs 5% TRAMPAC ceiling and 4% LFL. Includes Pu-241 → Am-241 ingrowth for rising-H₂ regime detection. Standards: DOE-STD-5506-2007, WIPP CH-TRAMPAC Rev 4, 10 CFR 71.43(d), 49 CFR 173.412, NFPA 69, NUREG-1609."
        keywords="TRU drum hydrogen generation, radiolytic H2, DOE-STD-5506, WIPP TRAMPAC, G-value hydrogen, 10 CFR 71.43(d), Pu-241 Am-241 ingrowth, NucFil filter, TRUPACT-II, TRU waste shipment, alpha radiolysis"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "TRU Drum Radiolytic H₂ Generation Calculator",
          applicationCategory: "EngineeringApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description: "Calculates α-radiolytic H₂ generation rate in sealed TRU drums using DOE-STD-5506-2007 G-values, evaluates steady-state mole fraction against the WIPP CH-TRAMPAC 5% shipment ceiling and the 4 vol% hydrogen LFL, and includes Pu-241 → Am-241 Bateman ingrowth for rising-H₂ regime detection.",
        }}
      />

      <div className="container mx-auto px-4 sm:px-6 py-8 max-w-3xl space-y-6">

        {/* Header */}
        <div className="space-y-2">
          <button onClick={() => navigate("/")} className="text-xs text-muted-foreground hover:text-foreground transition-colors">← Back to tools</button>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">TRU Drum Radiolytic H₂ Generation</h1>
          <p className="text-sm text-muted-foreground">
            α-radiolysis of sealed TRU waste containers, per <strong>DOE-STD-5506-2007</strong> G-values and <strong>WIPP CH-TRAMPAC Rev 4</strong>.
            Takes any per-nuclide Bq inventory, applies matrix-dependent G(H₂), solves the drum gas balance for steady-state H₂ mole fraction, and screens against the
            <span className="font-mono"> 5 mol% TRAMPAC ceiling</span> and the <span className="font-mono"> 4 vol% hydrogen LFL</span>.
            Includes Pu-241 → Am-241 Bateman ingrowth, so H₂ correctly <em>rises</em> for the first ~75 yr in fresh Pu-241 inventories.
          </p>
        </div>

        {/* Inputs */}
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">

          {/* Unit + Age + Horizon */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Activity unit</Label>
              <Select value={unit} onValueChange={(v: any) => setUnit(v)}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bq">Becquerel (Bq)</SelectItem>
                  <SelectItem value="Ci">Curie (Ci)</SelectItem>
                  <SelectItem value="g_Pu239">g Pu-239 equivalent (Pu-239 row only)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Inventory age t₀ (yr)</Label>
              <Input type="number" min="0" step="any" value={t_offset_yr_str} onChange={e => setT_offset_str(e.target.value)} className="bg-background border-border h-9" />
              <p className="text-[10px] text-muted-foreground">Years already elapsed since the A₀ values were measured.</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Horizon (yr from now)</Label>
              <Input type="number" min="1" step="any" value={horizon_yr_str} onChange={e => setHorizonStr(e.target.value)} className="bg-background border-border h-9" />
            </div>
          </div>

          {/* Nuclide grid */}
          <div className="space-y-1">
            <Label className="text-xs">Per-nuclide initial activity A₀ ({unit === "Bq" ? "Bq" : unit === "Ci" ? "Ci" : "g (Pu-239) / Bq (others)"})</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-96 overflow-y-auto pr-1">
              {NUCLIDES.map(n => (
                <div key={n.key} className="flex items-center gap-2">
                  <span className={`text-xs font-mono w-20 shrink-0 ${n.isAlpha ? "text-foreground font-bold" : "text-muted-foreground"}`} title={n.notes}>
                    {n.key}
                    {!n.isAlpha && <span className="text-[9px] ml-1">(β/γ)</span>}
                  </span>
                  <Input
                    type="text"
                    value={A0Str[n.key] ?? "0"}
                    onChange={e => setA0Str(s => ({ ...s, [n.key]: e.target.value }))}
                    className="bg-background border-border h-7 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground">α-emitters (bold) drive H₂; β/γ-only nuclides are listed for completeness and contribute negligibly under the TRAMPAC α-only G(H₂) approximation.</p>
          </div>

          {/* Matrix + G */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Waste matrix (selects G(H₂))</Label>
              <Select value={matrixKey} onValueChange={setMatrixKey}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MATRICES.map(m => <SelectItem key={m.key} value={m.key}>{m.label} — G = {m.G}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">{matrix?.basis}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">G(H₂) [molec / 100 eV α]</Label>
              {matrixKey === "custom" ? (
                <Input type="number" min="0" step="any" value={customGStr} onChange={e => setCustomGStr(e.target.value)} className="bg-background border-border h-9 font-mono" />
              ) : (
                <Input type="text" readOnly value={G_H2.toString()} className="bg-muted border-border h-9 font-mono" />
              )}
            </div>
          </div>

          {/* Filter + k */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Drum vent / filter</Label>
              <Select value={filterKey} onValueChange={setFilterKey}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FILTERS.map(f => <SelectItem key={f.key} value={f.key}>{f.label} — k = {f.k_filter.toExponential(1)} mol/(s·x)</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">{filter?.basis}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">k_filter [mol/(s·mole-fraction)]</Label>
              {filterKey === "custom" ? (
                <Input type="text" value={customKStr} onChange={e => setCustomKStr(e.target.value)} className="bg-background border-border h-9 font-mono" />
              ) : (
                <Input type="text" readOnly value={k_filter.toExponential(2)} className="bg-muted border-border h-9 font-mono" />
              )}
            </div>
          </div>

          {/* Drum geometry */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Drum volume (L)</Label>
              <Input type="number" min="1" step="any" value={V_drum_L} onChange={e => setV_drum_L(e.target.value)} className="bg-background border-border h-9 font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Free-volume frac.</Label>
              <Input type="number" min="0" max="1" step="0.01" value={freeFrac} onChange={e => setFreeFrac(e.target.value)} className="bg-background border-border h-9 font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Drum T (°C)</Label>
              <Input type="number" step="any" value={T_drum_C} onChange={e => setT_drum_C(e.target.value)} className="bg-background border-border h-9 font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Drum P (atm)</Label>
              <Input type="number" min="0.1" step="any" value={P_drum_atm} onChange={e => setP_drum_atm(e.target.value)} className="bg-background border-border h-9 font-mono" />
            </div>
          </div>

          <Button onClick={() => setShown(true)} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Compute Radiolytic H₂ <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Results */}
        {result && result.ndot_now > 0 && (
          <div className="space-y-6">

            {/* Verdict */}
            {verdict && (
              <div className={`rounded-xl border-2 p-5 ${verdict.cls}`}>
                <div className="flex items-start gap-3">
                  {verdict.pass ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" /> : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                  <div className="flex-1">
                    <p className="text-xs font-mono uppercase tracking-widest opacity-80">Steady-state H₂ at t = {t_offset_yr.toFixed(1)} yr</p>
                    <p className="text-xl font-bold mt-0.5">
                      x<sub>H₂,ss</sub> = {isFinite(result.x_ss_now) ? fmtPct(result.x_ss_now) : "∞ (sealed)"} — {verdict.tag}
                    </p>
                    <p className="text-xs opacity-80 mt-2">
                      ṅ<sub>gen</sub> = <span className="font-mono font-bold">{fmtMol(result.ndot_now)}</span> ·
                      α-power = <span className="font-mono">{result.W_alpha_total.toExponential(2)} W</span> ·
                      G(H₂) = <span className="font-mono">{G_H2}</span> ·
                      k<sub>filter</sub> = <span className="font-mono">{k_filter.toExponential(2)} mol/(s·x)</span> ·
                      N<sub>free</sub> = <span className="font-mono">{N_free_mol.toFixed(4)} mol</span>
                    </p>
                    {isFinite(result.t_TRAMPAC_s) && (
                      <p className="text-xs opacity-80 mt-1">
                        Unvented: time to TRAMPAC 5% = <span className="font-mono font-bold">{result.t_TRAMPAC_s < 3.156e7 ? `${(result.t_TRAMPAC_s / 86400).toFixed(1)} days` : `${(result.t_TRAMPAC_s / 3.156e7).toFixed(2)} yr`}</span>;
                        to LFL 4% = <span className="font-mono font-bold">{result.t_LFL_s < 3.156e7 ? `${(result.t_LFL_s / 86400).toFixed(1)} days` : `${(result.t_LFL_s / 3.156e7).toFixed(2)} yr`}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">H₂ gen rate</p>
                <p className="text-lg font-bold text-primary mt-1">{fmtMol(result.ndot_now)}</p>
                <p className="text-[10px] text-muted-foreground">α-radiolysis at t = {t_offset_yr.toFixed(1)} yr</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">SS mole frac.</p>
                <p className="text-lg font-bold text-foreground mt-1">{isFinite(result.x_ss_now) ? fmtPct(result.x_ss_now) : "∞"}</p>
                <p className="text-[10px] text-muted-foreground">limit: 5 mol% (TRAMPAC)</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Approach τ</p>
                <p className="text-lg font-bold text-foreground mt-1">{isFinite(result.tau_s) ? (result.tau_s < 86400 ? `${(result.tau_s / 3600).toFixed(1)} h` : `${(result.tau_s / 86400).toFixed(1)} d`) : "∞"}</p>
                <p className="text-[10px] text-muted-foreground">time to ~63% of SS</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Peak ṅ</p>
                <p className="text-lg font-bold text-foreground mt-1">{fmtMol(result.peak.ndot)}</p>
                <p className="text-[10px] text-muted-foreground">@ t = {result.peak.t.toFixed(1)} yr {result.risingH2 && "↑"}</p>
              </div>
            </div>

            {/* Pu-241 ingrowth alert */}
            {result.risingH2 && (
              <div className="rounded-xl border-2 border-orange-400/40 bg-orange-400/10 p-4 text-orange-400 text-xs flex gap-2">
                <Flame className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Rising-H₂ regime detected (Pu-241 → Am-241 ingrowth).</p>
                  <p className="opacity-80 mt-0.5">
                    Pu-241 is a soft β with near-zero α energy, but its daughter Am-241 is a 5.49 MeV α emitter. G(H₂) per Bq jumps by ~1000× as Pu-241 transmutes.
                    H₂ generation peaks at <span className="font-mono">{fmtMol(result.peak.ndot)}</span> around year {result.peak.t.toFixed(0)} — that's <span className="font-mono">{((result.peak.ndot / result.ndot_now - 1) * 100).toFixed(0)}%</span> above the current rate.
                    Specify the drum vent + matrix against the PEAK, not the current value.
                  </p>
                </div>
              </div>
            )}

            {/* H₂ rate chart */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider mb-2">H₂ generation rate vs storage time · log y</p>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                {(() => {
                  const ys = result.profile.map(p => Math.max(p.ndot, 1e-25));
                  const yMax = Math.max(...ys);
                  const yMin = Math.max(Math.min(...ys), yMax * 1e-6);
                  const logMax = Math.log10(yMax), logMin = Math.log10(yMin);
                  const xOf = (x: number) => padL + ((x - t_offset_yr) / horizon_yr) * plotW;
                  const yOf = (y: number) => padT + plotH - ((Math.log10(Math.max(y, yMin)) - logMin) / (logMax - logMin || 1)) * plotH;
                  const path = result.profile.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p.t).toFixed(1)} ${yOf(p.ndot).toFixed(1)}`).join(" ");
                  const xticks = [t_offset_yr, t_offset_yr + horizon_yr * 0.25, t_offset_yr + horizon_yr * 0.5, t_offset_yr + horizon_yr * 0.75, t_offset_yr + horizon_yr];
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
                          <text x={padL - 6} y={yOf(t) + 3} textAnchor="end" fontSize="9" className="fill-muted-foreground">{fmtMol(t).replace(" mol/yr", "")}</text>
                        </g>
                      ))}
                      <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
                      <text x={padL + plotW / 2} y={chartH - 6} textAnchor="middle" fontSize="10" className="fill-muted-foreground">storage time (yr)</text>
                      <text x={6} y={padT + plotH / 2} fontSize="9" className="fill-muted-foreground" transform={`rotate(-90 6 ${padT + plotH / 2})`}>mol/yr</text>
                    </>
                  );
                })()}
              </svg>
            </div>

            {/* SS mole fraction chart with limits */}
            {isFinite(k_filter) && k_filter > 0 && (
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider mb-2">Steady-state H₂ mole fraction vs storage time</p>
                <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                  {(() => {
                    const ys = result.profile.map(p => Math.max(p.x_ss, 1e-9));
                    const yMaxRaw = Math.max(...ys, LFL_H2 * 1.1);
                    const yMax = Math.min(yMaxRaw, 1.0);
                    const yMin = Math.max(Math.min(...ys) * 0.5, 1e-9);
                    const logMax = Math.log10(yMax), logMin = Math.log10(yMin);
                    const xOf = (x: number) => padL + ((x - t_offset_yr) / horizon_yr) * plotW;
                    const yOf = (y: number) => padT + plotH - ((Math.log10(Math.max(Math.min(y, yMax), yMin)) - logMin) / (logMax - logMin || 1)) * plotH;
                    const path = result.profile.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p.t).toFixed(1)} ${yOf(p.x_ss).toFixed(1)}`).join(" ");
                    const xticks = [t_offset_yr, t_offset_yr + horizon_yr * 0.25, t_offset_yr + horizon_yr * 0.5, t_offset_yr + horizon_yr * 0.75, t_offset_yr + horizon_yr];
                    const yticks = [1e-6, 1e-4, 1e-3, 1e-2, TRAMPAC_LIMIT, LFL_H2, 1e-1, 1].filter(v => v >= yMin * 0.5 && v <= yMax * 1.5);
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
                            <text x={padL - 6} y={yOf(t) + 3} textAnchor="end" fontSize="9" className="fill-muted-foreground">{(t * 100).toPrecision(2)}%</text>
                          </g>
                        ))}
                        <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                        <line x1={padL} y1={yOf(TRAMPAC_LIMIT)} x2={padL + plotW} y2={yOf(TRAMPAC_LIMIT)} strokeDasharray="4,3" stroke="currentColor" className="text-orange-400/80" />
                        <text x={padL + plotW - 4} y={yOf(TRAMPAC_LIMIT) - 4} textAnchor="end" fontSize="10" className="fill-orange-400">TRAMPAC 5%</text>
                        <line x1={padL} y1={yOf(LFL_H2)} x2={padL + plotW} y2={yOf(LFL_H2)} strokeDasharray="4,3" stroke="currentColor" className="text-red-400/80" />
                        <text x={padL + plotW - 4} y={yOf(LFL_H2) - 4} textAnchor="end" fontSize="10" className="fill-red-400">LFL 4%</text>
                        <path d={path} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
                        <text x={padL + plotW / 2} y={chartH - 6} textAnchor="middle" fontSize="10" className="fill-muted-foreground">storage time (yr)</text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}

            {/* Per-nuclide breakdown */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Per-nuclide H₂ generation at t = {t_offset_yr.toFixed(1)} yr</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Nuclide</th>
                      <th className="text-right px-3 py-2">A (Bq)</th>
                      <th className="text-right px-3 py-2">E_α (MeV)</th>
                      <th className="text-right px-3 py-2">α-power (W)</th>
                      <th className="text-right px-3 py-2">H₂ rate</th>
                      <th className="text-right px-3 py-2">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.per_now.filter(r => r.mol_per_s > 0).sort((a, b) => b.mol_per_s - a.mol_per_s).map(r => {
                      const n = NUCLIDES.find(x => x.key === r.key)!;
                      const A_now = result.A_now[r.key] ?? 0;
                      return (
                        <tr key={r.key} className="border-t border-border/40">
                          <td className="px-3 py-2 font-mono font-bold text-foreground">{r.key}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(A_now)}</td>
                          <td className="px-3 py-2 text-right font-mono">{n.E_alpha_MeV.toFixed(3)}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(r.W_alpha)}</td>
                          <td className="px-3 py-2 text-right font-mono text-primary">{fmtMol(r.mol_per_s)}</td>
                          <td className="px-3 py-2 text-right font-mono">{r.pct.toFixed(1)}%</td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-border bg-muted/20 font-bold">
                      <td className="px-3 py-2">TOTAL</td>
                      <td colSpan={2} />
                      <td className="px-3 py-2 text-right font-mono">{sci(result.W_alpha_total)}</td>
                      <td className="px-3 py-2 text-right font-mono text-primary">{fmtMol(result.ndot_now)}</td>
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
                <button onClick={() => navigate("/cask-decay-heat-thermal")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Companion thermal case</p>
                  <p className="text-sm font-bold text-foreground">Cask Decay Heat ↔</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Same Bq-vector, same α-energy database. Heat says <em>won't overheat</em>; this tool says <em>won't explode</em>. Both required for sealed-package SAR.</p>
                </button>
                <button onClick={() => navigate("/decay-class-demotion")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Aging</p>
                  <p className="text-sm font-bold text-foreground">Decay Class Demotion →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Pu-241 → Am-241 ingrowth drives both the H₂ peak (~yr 75) and the GTCC → Class C demotion. Pair to pick a shipment year that's H₂-safe AND class-compliant.</p>
                </button>
                <button onClick={() => navigate("/transport-index-calculator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Shipment</p>
                  <p className="text-sm font-bold text-foreground">Transport Index →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Once this tool clears the 5% H₂ ceiling, run the TI calculator for the surface-dose label class (49 CFR 173.403).</p>
                </button>
              </div>
            </div>

            {/* Engineering notes */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold mb-1">Engineering notes</p>
              <p>· <strong>α-only approximation</strong>: TRAMPAC §4.3 conservatively neglects β/γ contributions. In solid organic matrices G_β,γ(H₂) is ~5–10× smaller than G_α(H₂), and the α-emitters carry essentially all the H₂ generation for typical PuO₂-bearing CH-TRU. For aqueous waste or waste dominated by high-energy β (Sr-90/Y-90, Cs-137) the β/γ contribution may be added back per DOE-STD-5506 §6.3.</p>
              <p>· <strong>Pu-241 → Am-241 Bateman</strong>: Pu-241 is a soft β with E_avg ≈ 5.2 keV → q ≈ 3.4×10⁻⁵ W/Ci α-power, near-zero. Am-241 is a 5.49 MeV α-emitter → q ≈ 3.3×10⁻² W/Ci α-power. Per Bq, Am-241 generates ~1000× the H₂ of its parent. Fresh weapons-grade Pu (typ. 0.3–0.6% Pu-241) shows H₂ generation RISE for the first 75 yr before declining on the 432-yr Am-241 half-life.</p>
              <p>· <strong>G-value selection</strong>: choose the matrix giving the bounding G for the waste form. TRAMPAC default G = 1.6 is the WIPP bounding-mix surrogate for CH-TRU. For pure plastics (PE/PVC), use 4.0. Cellulosic-dominated (paper/cardboard) → 3.4. Per DOE-STD-5506 Table 6-1.</p>
              <p>· <strong>Drum gas balance</strong>: V<sub>free</sub>·(dx/dt) = ṅ<sub>gen</sub> − k<sub>filter</sub>·x  →  x<sub>ss</sub> = ṅ<sub>gen</sub> / k<sub>filter</sub>. Time constant τ = N<sub>free</sub> / k<sub>filter</sub>. For NucFil-013DS on a standard 55-gal drum at 25 °C, τ is on the order of hours to days.</p>
              <p>· <strong>Filter rates</strong>: tabulated k_filter is the nominal release coefficient at STP; actual release is filter-, T-, P-, gas-mix-, and aging-dependent. For SARP defensibility use vendor-certified data for the specific filter lot and account for plugging margins per TRAMPAC §4.3.</p>
              <p>· <strong>Sealed package</strong> (k_filter = 0) violates 10 CFR 71.43(d) once x exceeds the explosive threshold (4% LFL). Either vent the drum or reduce inventory / G-value matrix.</p>
              <p>· <strong>Validation cross-check</strong>: 1 g WG-Pu (94% Pu-239, 6% Pu-240) in cellulosic matrix ≈ 0.030 W α + 0.030 W = 0.06 W/g α-power; with G = 3.4 → ṅ ≈ 6.2×10⁻⁹ mol/s = 0.20 mol/yr per g WG-Pu. NucFil-013DS at k = 5.4×10⁻⁶ mol/(s·x) → x_ss ≈ 1.1×10⁻³ = 0.11 mol%. Matches the order-of-magnitude TRAMPAC Table 5.2-1 wattage limit for 200-g WG-Pu (~12 W per drum, ~22 mol%/yr → throttled by filter to ~0.1–0.5 mol% steady state).</p>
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
              calculator="tru-drum-h2-radiolysis"
              inputs={{
                activityUnit: unit,
                inventoryAge_yr: t_offset_yr,
                matrix: matrix?.label,
                G_H2,
                filter: filter?.label,
                k_filter,
                drum_V_L: parseFloat(V_drum_L),
                free_volume_frac: parseFloat(freeFrac),
                T_drum_C: parseFloat(T_drum_C),
                P_drum_atm: parseFloat(P_drum_atm),
                activity_Bq: Object.fromEntries(Object.entries(A0).filter(([, v]) => v > 0)),
              }}
              outputs={{
                ndot_H2_mol_per_s: result.ndot_now,
                ndot_H2_mol_per_yr: result.ndot_now * 3.156e7,
                x_steady_state_mole_frac: result.x_ss_now,
                x_steady_state_vol_pct: isFinite(result.x_ss_now) ? result.x_ss_now * 100 : null,
                exceeds_TRAMPAC_5pct: isFinite(result.x_ss_now) ? result.x_ss_now >= TRAMPAC_LIMIT : true,
                exceeds_LFL_4pct: isFinite(result.x_ss_now) ? result.x_ss_now >= LFL_H2 : true,
                approach_time_s: result.tau_s,
                time_to_LFL_unvented_s: result.t_LFL_s,
                time_to_TRAMPAC_unvented_s: result.t_TRAMPAC_s,
                alpha_power_W: result.W_alpha_total,
                rising_H2_due_to_Pu241_ingrowth: result.risingH2,
                peak_ndot_mol_per_s: result.peak.ndot,
                peak_ndot_yr: result.peak.t,
                per_nuclide: result.per_now.filter(r => r.mol_per_s > 0).sort((a, b) => b.mol_per_s - a.mol_per_s).map(r => ({ nuclide: r.key, mol_per_s: r.mol_per_s, share_pct: r.pct })),
              }}
            />
          </div>
        )}

        {result && result.ndot_now <= 0 && (
          <div className="rounded-xl border-2 border-green-400/40 bg-green-400/10 p-5 text-green-400 text-xs flex gap-2">
            <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">No detectable α-radiolytic H₂.</p>
              <p className="opacity-80 mt-0.5">Either no α-emitters present, G(H₂) = 0 (metal-only matrix), or all α activity has decayed away. Drum is H₂-safe by inspection.</p>
            </div>
          </div>
        )}

        {!result && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Activity className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Default: 50 g WG-Pu (Pu-239 + Pu-240) + 1 g fresh Pu-241 in a cellulosic-dominated CH-TRU drum, NucFil-013DS filter. Watch the H₂ generation curve <em>rise</em> for ~75 yr as Pu-241 transmutes into Am-241.</span>
          </div>
        )}

        <div className="text-[10px] text-muted-foreground/60 mt-4 flex items-center gap-1">
          <Wind className="w-3 h-3" /> H₂ molar volume @ STP: 22.414 L/mol · LFL in air 4 vol% · UFL 74 vol% · NFPA 497
        </div>

      </div>
    </>
  );
}
