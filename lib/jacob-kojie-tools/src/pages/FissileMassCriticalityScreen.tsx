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
  Atom,
  Activity,
  Sigma,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Fissile-Mass Criticality Screen (ANSI/ANS-8.1 single-parameter limits)
//
// SCREENING ONLY — this tool applies the published single-parameter
// subcritical limits from ANSI/ANS-8.1-2014 Table 1 (with companion limits
// from LA-10860-MS Paxton & Pruvost) and the standard sum-of-fractions
// rule of ANSI/ANS-8.1 §6.4.  It is NOT a substitute for a Monte Carlo
// criticality safety evaluation (CSE) — full licensing requires MCNP /
// KENO-V / SCALE 6.2 with code validation per ANSI/ANS-8.24.
//
// Math:
//   Single-parameter SOF (mass):       Σᵢ (mᵢ / m_lim,i) ≤ 1.0
//   Geometric SOF (cylinder dia):     d_actual / d_lim ≤ 1.0
//   Geometric SOF (slab):              t_actual / t_lim ≤ 1.0
//   Geometric SOF (volume):            V_actual / V_lim ≤ 1.0
//   Concentration SOF (solution):      c_actual / c_lim ≤ 1.0
//
//   Engineering practice (RG 3.71, LA-12808): apply a double-contingency
//   safety factor — design margin ≤ 0.8 of the single-parameter limit
//   (i.e. SOF ≤ 0.8 → SAFE; 0.8 < SOF < 1.0 → MARGINAL; ≥ 1.0 → EXCEEDS).
//
//   The single-parameter limits assume each is the ONLY controlled parameter
//   — they cannot be combined without an explicit CSE.  This tool flags
//   compliance against each independently.
//
//   Pu-240 is fertile (NOT fissile) but is a strong thermal absorber — it
//   adds margin to Pu systems.  This tool conservatively ignores that credit
//   and screens only on fissile mass (Pu-239, Pu-241, U-233, U-235).
//   Per ANSI/ANS-8.15 §4.1 Pu containing ≥ 5 wt% Pu-240 may use the higher
//   "Pu containing ≤ 5 wt% ²⁴⁰Pu" limits with credit, but that is a CSE
//   decision and not automated here.
//
// Data sources:
//   ANSI/ANS-8.1-2014 Table 1   — single-parameter subcritical limits
//                                  (uniform aqueous solutions, reflected)
//   ANSI/ANS-8.15-2014           — Pu, U-233, special actinides
//   LA-10860-MS (1986)           — Paxton & Pruvost critical-dimension
//                                  compilation (metal & solution, reflected
//                                  and unreflected geometries)
//   LA-12808                     — Nuclear Criticality Safety Guide (Pruvost)
// ─────────────────────────────────────────────────────────────────────────────

// ───────── Single-parameter subcritical limit library ──────────────────────
// All values are SUBCRITICAL LIMITS (not critical masses) per ANSI/ANS-8.1
// Table 1 / LA-10860-MS.  Reflector "water" = full-density water reflector
// (most restrictive practical case).  Metal & dry oxide use the same table.
//
// Geometry meaning:
//   mass_g           : single-parameter mass limit  [g fissile]
//   cyl_dia_cm       : infinite-cyl water-reflected diameter limit [cm]
//   slab_thickness_cm: infinite-slab water-reflected thickness limit [cm]
//   volume_L         : single-parameter volume limit [L of solution]
//   conc_g_per_L     : aqueous-solution concentration limit [g fissile / L]
//   metal_mass_g     : water-reflected metal-sphere subcritical mass [g]
//                      (separate parameter because metals are MUCH more
//                       reactive per unit mass than solutions)
interface FissileLimit {
  key: string;
  label: string;
  mass_g: number;          // ANSI/ANS-8.1 Table 1 — solution-form mass limit
  cyl_dia_cm: number;
  slab_thickness_cm: number;
  volume_L: number;
  conc_g_per_L: number;
  metal_mass_g: number;    // water-reflected metal sphere subcritical limit
  notes: string;
}

// Values from ANSI/ANS-8.1-2014 Table 1 (solution limits) and LA-10860-MS
// Tables 41–43 (metal-sphere water-reflected subcritical masses).
const FISSILE: FissileLimit[] = [
  {
    key: "U-235",
    label: "U-235 (HEU)",
    mass_g: 700,
    cyl_dia_cm: 13.7,
    slab_thickness_cm: 4.4,
    volume_L: 5.5,
    conc_g_per_L: 11.6,
    metal_mass_g: 20100,     // ~22 kg unreflected sphere; 20.1 kg water-refl
    notes: "ANSI/ANS-8.1 Table 1 — UO₂F₂ aqueous solution, water-reflected.  Metal sphere water-refl ~20.1 kg (LA-10860-MS Table 41).",
  },
  {
    key: "Pu-239",
    label: "Pu-239",
    mass_g: 450,
    cyl_dia_cm: 14.4,
    slab_thickness_cm: 4.4,
    volume_L: 7.3,
    conc_g_per_L: 7.0,
    metal_mass_g: 5000,      // δ-phase water-refl sphere ≈ 5 kg
    notes: "ANSI/ANS-8.1 Table 1 — Pu(NO₃)₄ aqueous solution, water-reflected.  Metal sphere δ-phase, water-refl ≈ 5 kg (LA-10860-MS Table 43).",
  },
  {
    key: "Pu-241",
    label: "Pu-241",
    mass_g: 450,
    cyl_dia_cm: 14.4,
    slab_thickness_cm: 4.4,
    volume_L: 7.3,
    conc_g_per_L: 7.0,
    metal_mass_g: 5000,
    notes: "Treated as Pu-239 equivalent (similar σ_f).  ANSI/ANS-8.15 §4 — Pu-241 contributes to fissile inventory.",
  },
  {
    key: "U-233",
    label: "U-233",
    mass_g: 500,
    cyl_dia_cm: 11.7,
    slab_thickness_cm: 2.5,
    volume_L: 2.8,
    conc_g_per_L: 10.8,
    metal_mass_g: 6000,      // ~6 kg water-refl sphere
    notes: "ANSI/ANS-8.1 Table 1 — UO₂(NO₃)₂ aqueous solution, water-reflected.  Metal sphere water-refl ≈ 6 kg (LA-10860-MS Table 42).",
  },
];

// Specific activity (Bq/g) for fissile + non-fissile actinides — used to
// import a Bq-vector from upstream tools and convert to grams.
const SP_ACT_BQ_PER_G: Record<string, number> = {
  "U-235":  79926,            // 7.99e4 Bq/g
  "U-233":  3.56e8,
  "U-238":  12446,
  "U-234":  2.30e8,
  "Pu-238": 6.34e11,
  "Pu-239": 2.295e9,
  "Pu-240": 8.40e9,
  "Pu-241": 3.83e12,           // very high
  "Pu-242": 1.46e8,
  "Am-241": 1.27e11,
  "Am-243": 7.39e9,
  "Cm-242": 1.22e14,
  "Cm-244": 3.00e12,
  "Np-237": 2.61e7,
};

// Non-fissile actinides displayed in the inventory for completeness
// (they affect H₂ / heat — for criticality screening they're inert here).
const NON_FISSILE_ACTINIDES = ["Pu-238", "Pu-240", "Pu-242", "U-234", "U-238", "Np-237", "Am-241", "Am-243", "Cm-242", "Cm-244"];

// ───────── Standards table ──────────────────────────────────────────────────
const STANDARDS = [
  { code: "ANSI/ANS-8.1-2014",   title: "Nuclear Criticality Safety in Operations with Fissile Materials Outside Reactors", relevance: "PRIMARY: defines the single-parameter subcritical limits (Table 1) and the sum-of-fractions rule (§6.4) this tool implements." },
  { code: "ANSI/ANS-8.3-1997",   title: "Criticality Accident Alarm System",                                                 relevance: "Required CAAS for areas where critical mass could be assembled — pairs with this screen." },
  { code: "ANSI/ANS-8.5-1996",   title: "Use of Borosilicate-Glass Raschig Rings as a Neutron Absorber",                     relevance: "Engineered absorber credit (not credited in this screen — adds margin)." },
  { code: "ANSI/ANS-8.6-1983",   title: "Safety in Conduct of Critical Experiments",                                          relevance: "Procedural framework for critical experiments." },
  { code: "ANSI/ANS-8.7-2017",   title: "Nuclear Criticality Safety in the Storage of Fissile Materials",                    relevance: "Storage-array spacing and SOF rules complementary to this single-unit screen." },
  { code: "ANSI/ANS-8.15-2014",  title: "Nuclear Criticality Control of Special Actinide Elements",                          relevance: "Pu / U-233 / Np-237 / Am specifics — Pu-241 fissile equivalence basis." },
  { code: "ANSI/ANS-8.17-2004",  title: "Criticality Safety Criteria for Handling, Storage, Transport of LWR Fuel",         relevance: "LWR-fuel-specific limits (k_eff ≤ 0.95)." },
  { code: "ANSI/ANS-8.19-2014",  title: "Administrative Practices for NCS",                                                  relevance: "Double-contingency principle — basis for the 0.8 SOF design margin." },
  { code: "ANSI/ANS-8.22-1997",  title: "NCS Based on Limiting and Controlling Moderators",                                  relevance: "Moderator control as compliance pathway." },
  { code: "ANSI/ANS-8.24-2017",  title: "Validation of Neutron Transport Methods for NCS",                                   relevance: "Validation methodology for full Monte Carlo CSE (required for licensing — beyond this screen)." },
  { code: "LA-10860-MS (1986)",  title: "Critical Dimensions of Systems Containing U-235, Pu-239, U-233",                   relevance: "Paxton & Pruvost — primary tabulation of critical and subcritical dimensions for metal and solution." },
  { code: "LA-12808 (1995)",     title: "Nuclear Criticality Safety Guide (Pruvost & Paxton)",                                relevance: "Working handbook — basis for the practical safety factors." },
  { code: "10 CFR 50.68",        title: "Criticality accident requirements (SFP, fuel handling)",                             relevance: "k_eff ≤ 0.95 SFP requirement (with 95/95 uncertainty)." },
  { code: "10 CFR 71.55",        title: "General requirements for fissile material packages",                                 relevance: "Type-B(F) fissile-package k_eff ≤ 0.95 under normal AND hypothetical-accident conditions." },
  { code: "10 CFR 71.59",        title: "Standards for fissile material exemption",                                           relevance: "Per-package fissile mass exemption (≤ 15 g most isotopes) — auto-flagged if applicable." },
  { code: "10 CFR 72.124",       title: "Criteria for nuclear criticality safety (ISFSI)",                                    relevance: "Cask/canister storage k_eff ≤ 0.95." },
  { code: "NUREG/CR-6504",       title: "MCNP Burnup Credit for Spent-Fuel Cask Design",                                      relevance: "Burnup-credit methodology — outside this screen's scope but referenced." },
  { code: "IAEA SSG-27",         title: "Criticality Safety in the Handling of Fissile Material",                             relevance: "International equivalent of ANSI/ANS-8 series." },
];

// ───────── helpers ──────────────────────────────────────────────────────────
function sci(n: number): string {
  if (n === 0) return "0";
  if (Math.abs(n) < 1e-3 || Math.abs(n) >= 1e5) return n.toExponential(2);
  return n.toPrecision(3);
}
function fmtMass(g: number): string {
  if (g <= 0) return "0 g";
  if (g >= 1000) return `${(g / 1000).toFixed(3)} kg`;
  if (g >= 1) return `${g.toFixed(2)} g`;
  return `${(g * 1000).toFixed(2)} mg`;
}

// ─────────────────────────────────────────────────────────────────────────────

type FormKind = "metal" | "solution";

export default function FissileMassCriticalityScreen() {
  const [, navigate] = useLocation();
  const [shown, setShown] = useState(true);

  // Inventory entry mode
  const [entryMode, setEntryMode] = useState<"grams" | "becquerels">("grams");

  // Per-isotope mass [g] or activity [Bq]
  const [invStr, setInvStr] = useState<Record<string, string>>({
    "U-235":  "0",
    "Pu-239": "188",
    "Pu-240": "12",      // 6% of WG-Pu — fertile, not fissile, but tracked
    "Pu-241": "0.6",
    "U-233":  "0",
    // non-fissile companions for clarity
    "Pu-238": "0",
    "Pu-242": "0",
    "U-234":  "0",
    "U-238":  "0",
    "Np-237": "0",
    "Am-241": "0.05",
    "Am-243": "0",
    "Cm-242": "0",
    "Cm-244": "0",
  });

  // Physical form & geometry to screen
  const [form, setForm] = useState<FormKind>("metal");
  const [geomKind, setGeomKind] = useState<"mass" | "cylinder" | "slab" | "volume" | "concentration">("mass");

  // Geometry actuals
  const [cyl_dia_cm, setCylDia] = useState<string>("8");
  const [slab_t_cm, setSlabT] = useState<string>("2");
  const [vol_L, setVolL] = useState<string>("4");
  const [conc_g_L, setConcGL] = useState<string>("5");

  // Reflector — informational only (limits in table are water-reflected,
  // which is the most restrictive practical reflector for screening).
  const [reflector, setReflector] = useState<string>("water");

  // Design margin (double-contingency safety factor)
  const [safetyFactor, setSF] = useState<string>("0.8");

  // Per-field parse validation — fail-closed for criticality screen.
  // Empty string and "0" are accepted as zero; everything else MUST parse to
  // a finite, non-negative number.  Any bad input blocks the verdict.
  const parseStrict = (s: string): { ok: boolean; value: number; reason?: string } => {
    const trimmed = (s ?? "").trim();
    if (trimmed === "") return { ok: true, value: 0 };
    // Strict-decimal full-string match: digits, optional decimal, optional scientific.
    // Rejects hex (0x..), binary (0b..), octal (0o..), commas, spaces, "Infinity", "NaN",
    // and any other non-canonical numeric literal that JS Number() would otherwise accept.
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
      return { ok: false, value: NaN, reason: "must be a decimal number (e.g. 12.3 or 1.2e-4)" };
    }
    const v = Number(trimmed);
    if (!Number.isFinite(v)) return { ok: false, value: NaN, reason: "overflow / not finite" };
    if (v < 0) return { ok: false, value: NaN, reason: "negative not allowed" };
    return { ok: true, value: v };
  };

  const parseResults = useMemo(() => {
    const out: Record<string, { ok: boolean; value: number; reason?: string }> = {};
    const all = [...FISSILE.map(f => f.key), ...NON_FISSILE_ACTINIDES];
    for (const k of all) out[k] = parseStrict(invStr[k] ?? "0");
    return out;
  }, [invStr]);

  // Strict parse for decision-driving non-inventory fields too.
  // For geometry inputs the "required" flag depends on the geomKind selection.
  const parseDecisionField = (s: string, required: boolean, label: string): { ok: boolean; value: number; reason?: string } => {
    const r = parseStrict(s);
    if (!r.ok) return { ok: false, value: NaN, reason: `${label}: ${r.reason}` };
    if (required && r.value <= 0) return { ok: false, value: r.value, reason: `${label}: must be > 0` };
    return r;
  };

  const cylRes  = parseDecisionField(cyl_dia_cm, geomKind === "cylinder",      "cylinder Ø");
  const slabRes = parseDecisionField(slab_t_cm,  geomKind === "slab",          "slab thickness");
  const volRes  = parseDecisionField(vol_L,      geomKind === "volume",        "volume");
  const concRes = parseDecisionField(conc_g_L,   geomKind === "concentration", "concentration");
  const sfRes   = (() => {
    const r = parseStrict(safetyFactor);
    if (!r.ok) return { ok: false, value: NaN, reason: `safety factor: ${r.reason}` };
    if (r.value <= 0 || r.value > 1) return { ok: false, value: r.value, reason: "safety factor: must be in (0, 1]" };
    return r;
  })();

  const inputErrors = useMemo(() => {
    const errs: Array<{ key: string; reason: string }> = [];
    for (const [k, r] of Object.entries(parseResults)) {
      if (!r.ok) errs.push({ key: k, reason: r.reason ?? "invalid" });
    }
    if (!cylRes.ok)  errs.push({ key: "cyl_dia_cm",   reason: cylRes.reason ?? "invalid" });
    if (!slabRes.ok) errs.push({ key: "slab_t_cm",    reason: slabRes.reason ?? "invalid" });
    if (!volRes.ok)  errs.push({ key: "vol_L",        reason: volRes.reason ?? "invalid" });
    if (!concRes.ok) errs.push({ key: "conc_g_L",     reason: concRes.reason ?? "invalid" });
    if (!sfRes.ok)   errs.push({ key: "safetyFactor", reason: sfRes.reason ?? "invalid" });
    return errs;
  }, [parseResults, cylRes.ok, cylRes.reason, slabRes.ok, slabRes.reason, volRes.ok, volRes.reason, concRes.ok, concRes.reason, sfRes.ok, sfRes.reason]);

  // Convert input to grams of each fissile isotope
  const massG: Record<string, number> = useMemo(() => {
    const out: Record<string, number> = {};
    const all = [...FISSILE.map(f => f.key), ...NON_FISSILE_ACTINIDES];
    for (const k of all) {
      const r = parseResults[k];
      if (!r.ok || r.value <= 0) { out[k] = 0; continue; }
      if (entryMode === "grams") {
        out[k] = r.value;
      } else {
        // Bq → g via specific activity
        const sa = SP_ACT_BQ_PER_G[k];
        out[k] = sa > 0 ? r.value / sa : 0;
      }
    }
    return out;
  }, [parseResults, entryMode]);

  // Entry-mode toggle: convert displayed numbers in place instead of reinterpreting.
  // (avoids silent unit reinterpretation hazard flagged in CSE review)
  const handleEntryModeChange = (nextMode: "grams" | "becquerels") => {
    if (nextMode === entryMode) return;
    setInvStr(prev => {
      const out: Record<string, string> = { ...prev };
      const all = [...FISSILE.map(f => f.key), ...NON_FISSILE_ACTINIDES];
      for (const k of all) {
        const r = parseStrict(prev[k] ?? "0");
        if (!r.ok || r.value <= 0) continue;
        const sa = SP_ACT_BQ_PER_G[k] ?? 0;
        if (sa <= 0) continue;
        const converted = nextMode === "becquerels"
          ? r.value * sa            // g → Bq
          : r.value / sa;            // Bq → g
        // Use exponential for very small/large numbers
        out[k] = (converted === 0)
          ? "0"
          : (Math.abs(converted) >= 1e5 || Math.abs(converted) < 1e-3)
            ? converted.toExponential(4)
            : converted.toPrecision(6);
      }
      return out;
    });
    setEntryMode(nextMode);
  };

  // Total fissile mass (Pu-239 + Pu-241 + U-235 + U-233)
  const totalFissile_g = useMemo(
    () => FISSILE.reduce((a, f) => a + (massG[f.key] ?? 0), 0),
    [massG]
  );

  // Sum-of-fractions (mass) per ANSI/ANS-8.1 §6.4
  const sofMass = useMemo(() => {
    let total = 0;
    const per: Array<{ key: string; m_g: number; m_lim: number; frac: number; basis: string }> = [];
    for (const f of FISSILE) {
      const m = massG[f.key] ?? 0;
      const m_lim = form === "metal" ? f.metal_mass_g : f.mass_g;
      const frac = m_lim > 0 ? m / m_lim : 0;
      per.push({ key: f.key, m_g: m, m_lim, frac, basis: form === "metal" ? "metal sphere, water-refl" : "aqueous soln, water-refl" });
      total += frac;
    }
    return { total, per };
  }, [massG, form]);

  // Geometric / concentration SOFs (independent, single-parameter each).
  // Uses strict-parsed values; if a field is unparsable it is treated as NaN
  // and its fraction becomes NaN — which the verdict gate (inputErrors > 0)
  // already blocks. We never silently substitute 0 for a bad geometry input.
  const geomSofs = useMemo(() => {
    const aCyl = cylRes.ok ? cylRes.value : NaN;
    const aSlab = slabRes.ok ? slabRes.value : NaN;
    const aVol = volRes.ok ? volRes.value : NaN;
    const aConc = concRes.ok ? concRes.value : NaN;
    const out: Array<{ kind: string; basis: string; per: Array<{ key: string; actual: number; limit: number; frac: number; unit: string }> }> = [];
    out.push({
      kind: "cyl",
      basis: "Cylinder diameter (infinite length, water-reflected aqueous soln)",
      per: FISSILE.map(f => ({ key: f.key, actual: aCyl, limit: f.cyl_dia_cm, frac: f.cyl_dia_cm > 0 ? aCyl / f.cyl_dia_cm : 0, unit: "cm" })),
    });
    out.push({
      kind: "slab",
      basis: "Slab thickness (infinite extent, water-reflected aqueous soln)",
      per: FISSILE.map(f => ({ key: f.key, actual: aSlab, limit: f.slab_thickness_cm, frac: f.slab_thickness_cm > 0 ? aSlab / f.slab_thickness_cm : 0, unit: "cm" })),
    });
    out.push({
      kind: "vol",
      basis: "Volume (water-reflected aqueous soln)",
      per: FISSILE.map(f => ({ key: f.key, actual: aVol, limit: f.volume_L, frac: f.volume_L > 0 ? aVol / f.volume_L : 0, unit: "L" })),
    });
    out.push({
      kind: "conc",
      basis: "Concentration (water-reflected aqueous soln)",
      per: FISSILE.map(f => ({ key: f.key, actual: aConc, limit: f.conc_g_per_L, frac: f.conc_g_per_L > 0 ? aConc / f.conc_g_per_L : 0, unit: "g/L" })),
    });
    return out;
  }, [cylRes.ok, cylRes.value, slabRes.ok, slabRes.value, volRes.ok, volRes.value, concRes.ok, concRes.value]);

  // 10 CFR 71.59 fissile exemption check (per package, per consignment)
  // §71.59(a)(1): 15 g of any combination of fissile nuclides per package
  // (with several conditions on H/X moderation ratio and packaging type)
  const exemption_71_59 = totalFissile_g <= 15;

  // Verdict — controlling SOF across the selected geometry kind + mass.
  // FAIL-CLOSED: any unparsable input blocks the verdict entirely.
  const verdict = useMemo(() => {
    if (!shown) return null;
    if (inputErrors.length > 0) return null;
    if (!sfRes.ok) return null;
    const sf = sfRes.value;
    const massControl = sofMass.total;
    // Select the chosen geometric parameter for primary verdict.
    // IMPORTANT: the geomSofs limits in this dataset are AQUEOUS-SOLUTION
    // single-parameter limits from ANSI/ANS-8.1 §6 (water-reflected aqueous
    // sphere/cylinder/slab/volume). They are NOT valid for metal-form fissile
    // material — metal mode has its own single-parameter limits (e.g. metal
    // sphere mass / diameter from LA-10860, ANS-8.1 Table 2 metal column). To
    // avoid the non-conservative outcome of comparing metal geometry against
    // aqueous limits, the geometry/concentration SOFs are EXCLUDED from the
    // verdict in metal mode — only the mass SOF (which has form-specific
    // limits at line 355) drives the result.
    let geomControl = 0;
    let geomLabel = "";
    if (form === "metal") {
      geomLabel = "n/a (metal — geometry/conc limits not in dataset)";
    } else if (geomKind === "cylinder") { geomControl = Math.max(...geomSofs[0].per.map(p => p.frac)); geomLabel = "cyl Ø"; }
    else if (geomKind === "slab") { geomControl = Math.max(...geomSofs[1].per.map(p => p.frac)); geomLabel = "slab t"; }
    else if (geomKind === "volume") { geomControl = Math.max(...geomSofs[2].per.map(p => p.frac)); geomLabel = "vol"; }
    else if (geomKind === "concentration") { geomControl = Math.max(...geomSofs[3].per.map(p => p.frac)); geomLabel = "conc"; }

    const driverByMass = massControl >= geomControl;
    const ctl = driverByMass ? massControl : geomControl;
    const tag = driverByMass ? "mass SOF" : geomLabel;

    if (ctl >= 1.0) {
      return { pass: false, cls: "border-red-500/40 bg-red-500/10 text-red-400", verdict: "EXCEEDS SINGLE-PARAMETER LIMIT", ctl, tag, sf };
    }
    if (ctl >= sf) {
      return { pass: false, cls: "border-yellow-400/40 bg-yellow-400/10 text-yellow-300", verdict: `MARGINAL — above ${sf.toFixed(2)} design-margin SOF`, ctl, tag, sf };
    }
    if (ctl >= 0.5 * sf) {
      return { pass: true, cls: "border-green-400/40 bg-green-400/10 text-green-400", verdict: "ACCEPTABLE — within design margin", ctl, tag, sf };
    }
    return { pass: true, cls: "border-green-400/40 bg-green-400/10 text-green-400", verdict: "PASS — well below limits", ctl, tag, sf };
  }, [shown, inputErrors.length, sofMass, geomSofs, geomKind, sfRes.ok, sfRes.value]);

  return (
    <>
      <SiteMeta
        title="Fissile-Mass Criticality Screen — ANSI/ANS-8.1 Single-Parameter Limits"
        description="Criticality screening calculator applying ANSI/ANS-8.1-2014 single-parameter subcritical limits (mass, cylinder diameter, slab thickness, volume, concentration) and the sum-of-fractions rule. Evaluates Pu-239, Pu-241, U-235, U-233 inventories in metal or solution form against the standard 0.8-SOF double-contingency design margin. Cross-references 10 CFR 71.55, 71.59, 72.124, 50.68, ANSI/ANS-8.15, LA-10860-MS."
        keywords="ANSI ANS 8.1, criticality safety, single-parameter limit, sum of fractions, Pu-239 critical mass, U-235 critical mass, 10 CFR 71.55, 10 CFR 50.68, LA-10860-MS, Paxton Pruvost, fissile package, ISFSI criticality"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Fissile-Mass Criticality Screen",
          applicationCategory: "EngineeringApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description: "Applies ANSI/ANS-8.1-2014 single-parameter subcritical limits and the sum-of-fractions rule to fissile inventories (Pu-239, Pu-241, U-235, U-233) in metal or aqueous-solution form, with double-contingency design margin (default 0.8 SOF). Screens against 10 CFR 71.55, 71.59, 72.124, and 50.68.",
        }}
      />

      <div className="container mx-auto px-4 sm:px-6 py-8 max-w-3xl space-y-6">

        {/* Header */}
        <div className="space-y-2">
          <button onClick={() => navigate("/")} className="text-xs text-muted-foreground hover:text-foreground transition-colors">← Back to tools</button>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">Fissile-Mass Criticality Screen</h1>
          <p className="text-sm text-muted-foreground">
            Applies <strong>ANSI/ANS-8.1-2014 Table 1</strong> single-parameter subcritical limits (mass · cylinder Ø · slab t · volume · concentration) and the
            <strong> §6.4 sum-of-fractions rule</strong> to a fissile inventory of Pu-239, Pu-241, U-235, U-233.
            Evaluates against the <strong>0.8-SOF double-contingency design margin</strong> (ANSI/ANS-8.19, RG 3.71). Flags 10 CFR 71.59 fissile-exemption when applicable.
          </p>
          <div className="rounded-md border border-yellow-400/30 bg-yellow-400/10 px-3 py-2 text-[11px] text-yellow-300 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span><strong>SCREENING ONLY.</strong> Licensing-grade Criticality Safety Evaluations require full Monte Carlo (MCNP / KENO-V / SCALE 6.2) with code validation per ANSI/ANS-8.24. This tool is the engineer's first-pass go/no-go.</span>
          </div>
        </div>

        {/* Inputs */}
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">

          {/* Entry mode + form + reflector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Inventory entry mode</Label>
              <Select value={entryMode} onValueChange={(v: any) => handleEntryModeChange(v)}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="grams">Mass (g of isotope)</SelectItem>
                  <SelectItem value="becquerels">Activity (Bq) — auto-converts via specific activity</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Physical form</Label>
              <Select value={form} onValueChange={(v: any) => setForm(v)}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="metal">Metal / dry oxide (use metal-sphere limit)</SelectItem>
                  <SelectItem value="solution">Aqueous solution (use Table 1 soln limit)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Reflector</Label>
              <Select value={reflector} onValueChange={setReflector}>
                <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="water">Water (bounding — limits assume this)</SelectItem>
                  <SelectItem value="concrete">Concrete (less reflective than water — adds margin)</SelectItem>
                  <SelectItem value="none">Bare / unreflected (significantly higher critical mass)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">Limits in this tool are water-reflected (most restrictive practical case).</p>
            </div>
          </div>

          {/* Inventory grid */}
          <div className="space-y-1">
            <Label className="text-xs">Per-isotope inventory ({entryMode === "grams" ? "g" : "Bq"})</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1">
              {[...FISSILE.map(f => f.key), ...NON_FISSILE_ACTINIDES].map(k => {
                const isFis = FISSILE.some(f => f.key === k);
                const pr = parseResults[k];
                const bad = !pr?.ok;
                return (
                  <div key={k} className="flex items-center gap-2">
                    <span className={`text-xs font-mono w-20 shrink-0 ${isFis ? "text-primary font-bold" : "text-muted-foreground"}`}>
                      {k}{!isFis && <span className="text-[9px] ml-1">(non-fissile)</span>}
                    </span>
                    <Input
                      type="text"
                      value={invStr[k] ?? "0"}
                      onChange={e => setInvStr(s => ({ ...s, [k]: e.target.value }))}
                      className={`bg-background h-7 text-xs font-mono ${bad ? "border-red-500 text-red-400" : "border-border"}`}
                      title={bad ? `Invalid: ${pr.reason}` : undefined}
                    />
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground">Fissile isotopes (highlighted) drive the SOF screen. Non-fissile actinides are listed for inventory completeness — Pu-240 is a strong absorber that adds margin (not credited here; that's a CSE decision per ANSI/ANS-8.15 §4.1).</p>
          </div>

          {/* Geometry choice */}
          <div className="space-y-1">
            <Label className="text-xs">Primary geometric parameter to screen against</Label>
            <Select value={geomKind} onValueChange={(v: any) => setGeomKind(v)}>
              <SelectTrigger className="bg-background border-border h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mass">Mass only (no geometric credit — use lump mass limit)</SelectItem>
                <SelectItem value="cylinder">Cylinder diameter (infinite-length pipe / column)</SelectItem>
                <SelectItem value="slab">Slab thickness (infinite-area shallow tray)</SelectItem>
                <SelectItem value="volume">Container volume (aqueous soln)</SelectItem>
                <SelectItem value="concentration">Solution concentration</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Geometric actuals */}
          {geomKind !== "mass" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {geomKind === "cylinder" && (
                <div className="space-y-1">
                  <Label className="text-xs">Cylinder Ø (cm)</Label>
                  <Input type="text" value={cyl_dia_cm} onChange={e => setCylDia(e.target.value)} className={`bg-background h-9 font-mono ${!cylRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!cylRes.ok ? cylRes.reason : undefined} />
                </div>
              )}
              {geomKind === "slab" && (
                <div className="space-y-1">
                  <Label className="text-xs">Slab thickness (cm)</Label>
                  <Input type="text" value={slab_t_cm} onChange={e => setSlabT(e.target.value)} className={`bg-background h-9 font-mono ${!slabRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!slabRes.ok ? slabRes.reason : undefined} />
                </div>
              )}
              {geomKind === "volume" && (
                <div className="space-y-1">
                  <Label className="text-xs">Volume (L)</Label>
                  <Input type="text" value={vol_L} onChange={e => setVolL(e.target.value)} className={`bg-background h-9 font-mono ${!volRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!volRes.ok ? volRes.reason : undefined} />
                </div>
              )}
              {geomKind === "concentration" && (
                <div className="space-y-1">
                  <Label className="text-xs">Concentration (g fissile / L)</Label>
                  <Input type="text" value={conc_g_L} onChange={e => setConcGL(e.target.value)} className={`bg-background h-9 font-mono ${!concRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!concRes.ok ? concRes.reason : undefined} />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Design margin (SOF cap)</Label>
                <Input type="text" value={safetyFactor} onChange={e => setSF(e.target.value)} className={`bg-background h-9 font-mono ${!sfRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!sfRes.ok ? sfRes.reason : undefined} />
                <p className="text-[10px] text-muted-foreground">0.8 = ANSI/ANS-8.19 double-contingency default. Must be in (0, 1].</p>
              </div>
            </div>
          )}

          {geomKind === "mass" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Design margin (SOF cap)</Label>
                <Input type="text" value={safetyFactor} onChange={e => setSF(e.target.value)} className={`bg-background h-9 font-mono ${!sfRes.ok ? "border-red-500 text-red-400" : "border-border"}`} title={!sfRes.ok ? sfRes.reason : undefined} />
                <p className="text-[10px] text-muted-foreground">0.8 = ANSI/ANS-8.19 double-contingency default. Must be in (0, 1].</p>
              </div>
            </div>
          )}

          <Button
            onClick={() => setShown(true)}
            disabled={inputErrors.length > 0}
            className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Run Criticality Screen <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Fail-closed input-error banner — required by CSE review */}
        {inputErrors.length > 0 && (
          <div className="rounded-xl border-2 border-red-500/50 bg-red-500/10 p-5 text-red-400 text-xs flex gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">VERDICT BLOCKED — {inputErrors.length} invalid input field{inputErrors.length === 1 ? "" : "s"}.</p>
              <p className="opacity-80 mt-1">Criticality screening is fail-closed: any unparsable inventory value blocks the verdict to prevent silent false-PASS results.</p>
              <ul className="mt-2 space-y-0.5">
                {inputErrors.map(e => (
                  <li key={e.key} className="font-mono">· <span className="font-bold">{e.key}</span>: {e.reason}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Results */}
        {shown && totalFissile_g > 0 && verdict && inputErrors.length === 0 && (
          <div className="space-y-6">

            {/* Verdict */}
            <div className={`rounded-xl border-2 p-5 ${verdict.cls}`}>
              <div className="flex items-start gap-3">
                {verdict.pass ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" /> : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-xs font-mono uppercase tracking-widest opacity-80">Controlling SOF ({verdict.tag})</p>
                  <p className="text-xl font-bold mt-0.5">Σf = {verdict.ctl.toFixed(3)} — {verdict.verdict}</p>
                  <p className="text-xs opacity-80 mt-2">
                    Total fissile = <span className="font-mono font-bold">{fmtMass(totalFissile_g)}</span> ·
                    Form = <span className="font-mono">{form === "metal" ? "metal/dry-oxide" : "aqueous soln"}</span> ·
                    Reflector = <span className="font-mono">{reflector}</span> ·
                    Margin cap = <span className="font-mono">{verdict.sf.toFixed(2)}</span>
                  </p>
                  {exemption_71_59 && (
                    <p className="text-xs opacity-80 mt-1">
                      <strong>10 CFR 71.59 fissile-exemption applies</strong> — total fissile ≤ 15 g per package (verify moderation-ratio and packaging conditions of §71.59(a)).
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Mass SOF table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border flex items-center gap-2">
                <Sigma className="w-4 h-4 text-primary" />
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">ANSI/ANS-8.1 §6.4 mass sum-of-fractions ({form === "metal" ? "metal sphere, water-refl" : "aqueous solution, water-refl"})</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Fissile isotope</th>
                      <th className="text-right px-3 py-2">m (g)</th>
                      <th className="text-right px-3 py-2">m_lim (g)</th>
                      <th className="text-right px-3 py-2">m / m_lim</th>
                      <th className="text-left px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sofMass.per.map(r => (
                      <tr key={r.key} className="border-t border-border/40">
                        <td className="px-3 py-2 font-mono font-bold text-foreground">{r.key}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtMass(r.m_g)}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtMass(r.m_lim)}</td>
                        <td className="px-3 py-2 text-right font-mono text-primary">{r.frac.toFixed(4)}</td>
                        <td className={`px-3 py-2 font-mono text-xs ${r.frac >= 1 ? "text-red-400" : r.frac >= 0.8 ? "text-yellow-300" : "text-green-400"}`}>
                          {r.frac >= 1 ? "EXCEEDS" : r.frac >= 0.8 ? "MARGINAL" : "OK"}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-border bg-muted/20 font-bold">
                      <td className="px-3 py-2">TOTAL Σ(m/m_lim)</td>
                      <td colSpan={2} />
                      <td className={`px-3 py-2 text-right font-mono ${sofMass.total >= 1 ? "text-red-400" : sofMass.total >= 0.8 ? "text-yellow-300" : "text-green-400"}`}>{sofMass.total.toFixed(4)}</td>
                      <td className={`px-3 py-2 font-mono ${sofMass.total >= 1 ? "text-red-400" : sofMass.total >= 0.8 ? "text-yellow-300" : "text-green-400"}`}>
                        {sofMass.total >= 1 ? "EXCEEDS 1.0" : sofMass.total >= 0.8 ? "≥ design margin" : "OK"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Geometric SOFs for the selected mode */}
            {geomKind !== "mass" && (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="p-3 border-b border-border">
                  <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">
                    Geometric / concentration single-parameter check —{" "}
                    {geomKind === "cylinder" && `cylinder Ø = ${cyl_dia_cm} cm`}
                    {geomKind === "slab" && `slab t = ${slab_t_cm} cm`}
                    {geomKind === "volume" && `volume = ${vol_L} L`}
                    {geomKind === "concentration" && `conc = ${conc_g_L} g/L`}
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/30 text-muted-foreground">
                      <tr>
                        <th className="text-left px-3 py-2">Fissile (limit assumes 100% this nuclide)</th>
                        <th className="text-right px-3 py-2">Actual</th>
                        <th className="text-right px-3 py-2">Limit</th>
                        <th className="text-right px-3 py-2">Actual / Limit</th>
                        <th className="text-left px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const sof = geomKind === "cylinder" ? geomSofs[0] : geomKind === "slab" ? geomSofs[1] : geomKind === "volume" ? geomSofs[2] : geomSofs[3];
                        return sof.per.map(p => (
                          <tr key={p.key} className="border-t border-border/40">
                            <td className="px-3 py-2 font-mono font-bold text-foreground">{p.key}</td>
                            <td className="px-3 py-2 text-right font-mono">{p.actual.toFixed(2)} {p.unit}</td>
                            <td className="px-3 py-2 text-right font-mono">{p.limit.toFixed(2)} {p.unit}</td>
                            <td className="px-3 py-2 text-right font-mono text-primary">{p.frac.toFixed(4)}</td>
                            <td className={`px-3 py-2 font-mono text-xs ${p.frac >= 1 ? "text-red-400" : p.frac >= 0.8 ? "text-yellow-300" : "text-green-400"}`}>
                              {p.frac >= 1 ? "EXCEEDS" : p.frac >= 0.8 ? "MARGINAL" : "OK"}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
                <p className="px-3 py-2 text-[10px] text-muted-foreground border-t border-border/40">
                  Single-parameter geometric limits are NOT additive (ANSI/ANS-8.1 §6.4) — each row asks "if this were the only fissile present, would this geometry be subcritical?". For a mixed inventory, the controlling row is the one with the highest fraction.
                </p>
              </div>
            )}

            {/* All single-parameter limits reference table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Single-parameter subcritical limits — ANSI/ANS-8.1-2014 Table 1 & LA-10860-MS</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Isotope</th>
                      <th className="text-right px-3 py-2">Soln mass</th>
                      <th className="text-right px-3 py-2">Metal mass</th>
                      <th className="text-right px-3 py-2">Cyl Ø</th>
                      <th className="text-right px-3 py-2">Slab t</th>
                      <th className="text-right px-3 py-2">Volume</th>
                      <th className="text-right px-3 py-2">Conc.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {FISSILE.map(f => (
                      <tr key={f.key} className="border-t border-border/40">
                        <td className="px-3 py-2 font-mono font-bold text-foreground">{f.key}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtMass(f.mass_g)}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtMass(f.metal_mass_g)}</td>
                        <td className="px-3 py-2 text-right font-mono">{f.cyl_dia_cm} cm</td>
                        <td className="px-3 py-2 text-right font-mono">{f.slab_thickness_cm} cm</td>
                        <td className="px-3 py-2 text-right font-mono">{f.volume_L} L</td>
                        <td className="px-3 py-2 text-right font-mono">{f.conc_g_per_L} g/L</td>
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
                <button onClick={() => navigate("/cask-decay-heat-thermal")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Thermal envelope</p>
                  <p className="text-sm font-bold text-foreground">Cask Decay Heat ↔</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Same inventory — heat says <em>won't overheat</em>, this screen says <em>won't go critical</em>. Both required for sealed-cask SAR.</p>
                </button>
                <button onClick={() => navigate("/tru-drum-h2-radiolysis")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Pressure envelope</p>
                  <p className="text-sm font-bold text-foreground">TRU Drum H₂ ↔</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Same Pu/Am inventory — H₂ tool says <em>won't explode</em>. Heat + H₂ + criticality = complete sealed-package safety case.</p>
                </button>
                <button onClick={() => navigate("/transport-index-calculator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Shipment</p>
                  <p className="text-sm font-bold text-foreground">Transport Index →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Once subcritical (k_eff &lt; 0.95) cleared, run TI for the surface-dose label class (49 CFR 173.403). Fissile-package CSI per 71.59 set automatically.</p>
                </button>
              </div>
            </div>

            {/* Engineering notes */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold mb-1">Engineering notes</p>
              <p>· <strong>Single-parameter limits assume one parameter at a time.</strong> Per ANSI/ANS-8.1 §6.4, you cannot combine a "subcritical-by-mass" claim with a "subcritical-by-geometry" claim without a Criticality Safety Evaluation. Each row of the reference table is an independent compliance pathway.</p>
              <p>· <strong>Sum-of-fractions (mass) rule</strong>: Σᵢ (mᵢ / m_lim,i) ≤ 1.0. This is the only additive rule in ANSI/ANS-8.1. Applies when ALL fissile species share the same physical form, moderation, and reflector.</p>
              <p>· <strong>Design margin (0.8)</strong> implements ANSI/ANS-8.19 double-contingency: TWO independent unlikely events must occur before criticality. The 0.8 cap on SOF leaves 20% margin for upset conditions. RG 3.71 and DOE-STD-3007 cite this convention.</p>
              <p>· <strong>Pu-240 (and Pu-242)</strong> are <em>not</em> fissile but are strong thermal-neutron absorbers — they REDUCE the reactivity of mixed-Pu inventories. ANSI/ANS-8.15 §4.1 allows higher mass limits for Pu containing ≥ 5 wt% Pu-240, but that requires an explicit CSE and is not credited here (conservative).</p>
              <p>· <strong>U-238</strong> is also non-fissile (fertile) and is a weak resonance absorber. Same treatment: tracked in inventory, no reactivity credit.</p>
              <p>· <strong>Metal vs. solution</strong>: dry metal/oxide critical mass is ~10× higher than aqueous-solution critical mass because solution moderation is near-optimal (H/Pu ≈ 5–10). The "metal" form selector applies the water-reflected metal-sphere limit (LA-10860-MS Tables 41–43).</p>
              <p>· <strong>Reflector</strong>: water is the bounding practical reflector for screening. Concrete is ~70% as reflective; bare/unreflected systems can have 2–3× higher critical mass. This tool uses water-reflected limits for all reflectors (conservative).</p>
              <p>· <strong>Burnup credit</strong> (used in spent-LWR-fuel transport casks per NUREG/CR-6504) is NOT applied here — fresh-fuel composition assumed. For irradiated fuel, separate ORIGEN/SCALE 6.2 isotopic depletion is required to credit fission-product poisons and Pu-240 build-up.</p>
              <p>· <strong>Validation cross-check</strong>: 200 g WG-Pu (188 g Pu-239 + 12 g Pu-240 + 0.6 g Pu-241 + trace Am-241) → fissile total = 188.6 g; metal mass-SOF = 188.6 / 5000 = 0.0377 (PASS, well under 0.8 margin). Matches TRAMPAC fissile-gram-equivalent limit of 200 g per CH-TRU drum.</p>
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
              calculator="fissile-mass-criticality-screen"
              inputs={{
                entry_mode: entryMode,
                form,
                reflector,
                geometry_mode: geomKind,
                cyl_dia_cm: cylRes.ok ? cylRes.value : null,
                slab_thickness_cm: slabRes.ok ? slabRes.value : null,
                volume_L: volRes.ok ? volRes.value : null,
                conc_g_per_L: concRes.ok ? concRes.value : null,
                safety_factor_SOF_cap: sfRes.ok ? sfRes.value : null,
                inventory_g: Object.fromEntries(Object.entries(massG).filter(([, v]) => v > 0)),
              }}
              outputs={{
                total_fissile_g: totalFissile_g,
                mass_sof_per_isotope: sofMass.per.map(p => ({ isotope: p.key, m_g: p.m_g, m_lim_g: p.m_lim, frac: p.frac })),
                mass_sof_total: sofMass.total,
                controlling_sof: verdict.ctl,
                controlling_parameter: verdict.tag,
                verdict: verdict.verdict,
                pass: verdict.pass,
                fissile_exemption_71_59: exemption_71_59,
                applicable_limits: FISSILE.map(f => ({
                  isotope: f.key, soln_mass_g: f.mass_g, metal_mass_g: f.metal_mass_g,
                  cyl_dia_cm: f.cyl_dia_cm, slab_t_cm: f.slab_thickness_cm,
                  volume_L: f.volume_L, conc_g_per_L: f.conc_g_per_L,
                })),
              }}
            />
          </div>
        )}

        {shown && totalFissile_g <= 0 && inputErrors.length === 0 && (
          <div className="rounded-xl border-2 border-green-400/40 bg-green-400/10 p-5 text-green-400 text-xs flex gap-2">
            <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">No fissile material in inventory.</p>
              <p className="opacity-80 mt-0.5">Pu-239 + Pu-241 + U-235 + U-233 total = 0 g — subcritical by inspection. 10 CFR 71.59 fissile-exemption applies.</p>
            </div>
          </div>
        )}

        {!shown && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Activity className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Default: representative WG-Pu inventory (188 g Pu-239 + 12 g Pu-240 + 0.6 g Pu-241 + 0.05 g Am-241), metal form, water reflector — should PASS comfortably (mass SOF ≈ 0.04 against the 5 kg metal-sphere limit).</span>
          </div>
        )}

        <div className="text-[10px] text-muted-foreground/60 mt-4 flex items-center gap-1">
          <Atom className="w-3 h-3" /> All limits water-reflected per ANSI/ANS-8.1-2014 Table 1 · double-contingency margin per ANSI/ANS-8.19 · screening only; full CSE requires ANSI/ANS-8.24-compliant Monte Carlo
        </div>

      </div>
    </>
  );
}
