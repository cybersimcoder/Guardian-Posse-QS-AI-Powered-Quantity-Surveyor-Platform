/**
 * NESHAPs Radionuclide Stack Release Screener
 *
 * Regulatory basis:
 *   40 CFR 61 Subpart H  — National Emissions Standards for Radionuclides from DOE Facilities
 *                          10 mrem/yr EDE limit to the Maximally Exposed Individual (MEI)
 *   40 CFR 61 Subpart I  — National Emissions Standards for Radionuclides from NRC-Licensed Facilities
 *                          Same 10 mrem/yr EDE limit; requires COMPLY or CAP-88 annual compliance
 *   EPA Federal Guidance Report 12 (FGR-12, 1993)
 *                        — Inhalation dose coefficients (Sv/Bq), adult absorption types
 *   EPA Federal Guidance Report 13 (FGR-13, 1999)
 *                        — External exposure dose coefficients for ground-deposited radionuclides
 *   EPA CAP-88 PC         — Computer model used for annual compliance demonstration
 *
 * Model description (simplified screening — NOT a CAP-88 replacement):
 *   This tool implements the EPA-recommended screening methodology for determining
 *   whether a source CLEARLY meets or CLEARLY exceeds the 10 mrem/yr limit.
 *   Annual average χ/Q (s/m³) values from EPA AP-42 / COMPLY simplified Pasquill-Gifford
 *   model at specified downwind distances for D, E stability class mix (rural) and
 *   C, D mix (urban). Inhalation pathway uses FGR-12 Table 2.1 adult effective dose
 *   coefficients. Ground-shine pathway uses FGR-13 infinite flat-plane geometry.
 *
 * Math:
 *   EDE_inhale (mrem/yr) = Q (Ci/yr) × (χ/Q) (s/m³) × BR (m³/s) × DCF_inh (mrem/Ci·m³/s·... )
 *   Simplified:
 *     EDE_inhale = Q_Ci_yr × chiQ × BR_m3_s × DCF_inh_sv_Bq × UNIT_CONV
 *   where:
 *     Q_Ci_yr  = annual release rate (Ci/yr)
 *     chiQ     = annual average χ/Q at receptor (s/m³) — pre-computed per distance/terrain
 *     BR_m3_s  = breathing rate = 3.3×10⁻⁴ m³/s (EPA default outdoor adult, 20 m³/day)
 *     DCF_inh  = FGR-12 inhalation committed effective dose coefficient (Sv/Bq)
 *     UNIT_CONV = 3.7×10¹⁰ Bq/Ci × 100 mrem/mSv × 1000 mSv/Sv × (3.156×10⁷ s/yr)
 *              = 1.167×10²⁰ mrem·s/(Ci·yr·Sv·Bq⁻¹)
 *   Simplified to:
 *     EDE_inhale = Q × chiQ × DF_inh
 *   where DF_inh = DCF_inh × BR × 3.7e10 × 100 × 1000 × 3.156e7
 *
 *   Ground-shine pathway:
 *     EDE_gs = Q × chiQ × DCF_gs × (vd / lambdaR) × DF_gs_factor
 *   (simplified — see EPA CAP-88 for full ground-shine pathway)
 *
 * Conservative note:
 *   This screener is CONSERVATIVE (bounding). If EDE < 10 mrem/yr, the source is
 *   screened OUT and likely does not require CAP-88 modeling. If EDE > 10 mrem/yr,
 *   full CAP-88 modeling with site-specific meteorology is required before determining
 *   non-compliance. A single radionuclide release that clearly exceeds 10 mrem/yr
 *   requires annual COMPLY/CAP-88 modeling and NESHAPs compliance demonstration.
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import {
  Wind, AlertTriangle, CheckCircle2, Copy, ChevronDown, Plus, Trash2, Info
} from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── FGR-12 Inhalation Dose Coefficients (Sv/Bq, adult, representative absorption types)
// Source: EPA FGR-12 (1993) Table 2.1, committed effective dose equivalent, Type F or
// published literature for D&D-relevant isotopes
const NUCLIDES: {
  name: string; symbol: string;
  dcinh: number;  // FGR-12 inhalation CED (Sv/Bq)
  dcgs: number;   // FGR-13 ground-shine (Sv·m²/Bq·s)
  absorpType: string;
}[] = [
  { name: "H-3 (HTO)",  symbol: "H-3",   dcinh: 1.8e-11, dcgs: 0,        absorpType: "F" },
  { name: "C-14",       symbol: "C-14",   dcinh: 5.8e-10, dcgs: 0,        absorpType: "F" },
  { name: "Co-57",      symbol: "Co-57",  dcinh: 2.1e-9,  dcgs: 2.76e-14, absorpType: "M" },
  { name: "Co-60",      symbol: "Co-60",  dcinh: 1.0e-8,  dcgs: 3.66e-13, absorpType: "M" },
  { name: "Ni-63",      symbol: "Ni-63",  dcinh: 1.5e-10, dcgs: 0,        absorpType: "F" },
  { name: "Sr-90",      symbol: "Sr-90",  dcinh: 2.4e-7,  dcgs: 4.8e-17,  absorpType: "M" },
  { name: "Tc-99",      symbol: "Tc-99",  dcinh: 2.2e-10, dcgs: 0,        absorpType: "F" },
  { name: "Cs-134",     symbol: "Cs-134", dcinh: 6.6e-9,  dcgs: 2.68e-13, absorpType: "F" },
  { name: "Cs-137",     symbol: "Cs-137", dcinh: 4.6e-9,  dcgs: 7.57e-14, absorpType: "F" },
  { name: "Eu-152",     symbol: "Eu-152", dcinh: 1.6e-8,  dcgs: 2.93e-13, absorpType: "M" },
  { name: "Ra-226",     symbol: "Ra-226", dcinh: 2.8e-6,  dcgs: 2.0e-14,  absorpType: "M" },
  { name: "Th-232",     symbol: "Th-232", dcinh: 2.3e-5,  dcgs: 1.4e-15,  absorpType: "M" },
  { name: "U-235",      symbol: "U-235",  dcinh: 8.0e-6,  dcgs: 4.0e-14,  absorpType: "M" },
  { name: "U-238",      symbol: "U-238",  dcinh: 8.0e-6,  dcgs: 1.7e-16,  absorpType: "M" },
  { name: "Pu-238",     symbol: "Pu-238", dcinh: 3.3e-5,  dcgs: 1.7e-16,  absorpType: "M" },
  { name: "Pu-239",     symbol: "Pu-239", dcinh: 3.6e-5,  dcgs: 1.2e-16,  absorpType: "M" },
  { name: "Pu-241",     symbol: "Pu-241", dcinh: 4.8e-7,  dcgs: 3.0e-18,  absorpType: "M" },
  { name: "Am-241",     symbol: "Am-241", dcinh: 2.7e-5,  dcgs: 2.0e-15,  absorpType: "M" },
  { name: "Ni-59",      symbol: "Ni-59",  dcinh: 9.5e-11, dcgs: 0,        absorpType: "F" },
  { name: "Fe-55",      symbol: "Fe-55",  dcinh: 3.8e-10, dcgs: 0,        absorpType: "F" },
  { name: "I-131",      symbol: "I-131",  dcinh: 7.4e-9,  dcgs: 5.52e-14, absorpType: "F" },
  { name: "I-129",      symbol: "I-129",  dcinh: 3.6e-8,  dcgs: 2.0e-15,  absorpType: "F" },
];

// ── Annual-average χ/Q values (s/m³) — EPA COMPLY simplified Pasquill-Gifford
// Based on a ground-level release (10 m effective stack height) with uniform wind direction,
// D/E stability weighting for rural and C/D for urban terrain.
// Reference: EPA Guidance on the Application of Refined Dispersion Models for Air Toxics Releases
const CHI_Q_TABLE: Record<string, Record<number, number>> = {
  // distance_m → χ/Q (s/m³)
  rural: {
    100:  2.0e-4,
    200:  5.5e-5,
    500:  1.2e-5,
    1000: 4.0e-6,
    2000: 1.5e-6,
    5000: 4.0e-7,
  },
  urban: {
    100:  6.0e-5,
    200:  2.0e-5,
    500:  5.5e-6,
    1000: 2.0e-6,
    2000: 8.0e-7,
    5000: 2.5e-7,
  },
};

const DISTANCES = [100, 200, 500, 1000, 2000, 5000];

// Physical constants
const BQ_PER_CI    = 3.7e10;   // Bq/Ci
const S_PER_YR     = 3.156e7;  // s/yr
const MREM_PER_SV  = 1e5;      // mrem/Sv  (1 Sv = 100 rem = 100,000 mrem)
const BR_M3_S      = 3.47e-4;  // m³/s (adult outdoor EPA default: 30 m³/day = 3.47×10⁻⁴ m³/s)

// Ground-shine: deposition velocity vd = 1×10⁻³ m/s (EPA default), radioactive decay negligible
// EDE_gs ≈ Q × chiQ × vd × DCF_gs × occupancyFactor (0.5 outdoor) × UNIT_CONV
// Simplified: factor in ratio for long-lived nuclides
const VD_M_S       = 1e-3;     // deposition velocity m/s
const OCC_FACTOR   = 0.5;      // outdoor occupancy fraction

interface ReleaseEntry {
  id: string;
  nuclideIdx: number;
  releaseCiYr: string;
}

export default function NeshapsStackScreener() {
  const [terrain, setTerrain] = useState<"rural" | "urban">("rural");
  const [distance, setDistance] = useState<number>(500);
  const [stackHeight, setStackHeight] = useState("10");
  const [facilityName, setFacilityName] = useState("");
  const [subpart, setSubpart] = useState<"H" | "I">("I");
  const [releases, setReleases] = useState<ReleaseEntry[]>([
    { id: crypto.randomUUID(), nuclideIdx: 9, releaseCiYr: "" },
  ]);
  const [copied, setCopied] = useState(false);

  function addRelease() {
    setReleases(prev => [...prev, { id: crypto.randomUUID(), nuclideIdx: 0, releaseCiYr: "" }]);
  }
  function removeRelease(id: string) {
    setReleases(prev => prev.length > 1 ? prev.filter(r => r.id !== id) : prev);
  }
  function updateRelease(id: string, patch: Partial<ReleaseEntry>) {
    setReleases(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));
    trackCalcUse("neshaps-stack-screener");
  }

  // Stack height correction: for elevated releases, χ/Q is reduced.
  // Simplified Gaussian: H > 10 m → correction factor ≈ exp(-H²/(2σz²)) ≈ exp(-((H-10)/20)²)
  const stackHm = Math.max(0, parseFloat(stackHeight) || 10);
  const stackCorr = Math.exp(-Math.pow(Math.max(0, stackHm - 10) / 25, 2));

  const baseChiQ = CHI_Q_TABLE[terrain][distance] ?? 1.2e-5;
  const effectiveChiQ = baseChiQ * stackCorr;

  const results = useMemo(() => {
    return releases.map(r => {
      const q_ci_yr = parseFloat(r.releaseCiYr) || 0;
      if (q_ci_yr <= 0) return null;
      const nuc = NUCLIDES[r.nuclideIdx];
      const q_bq_s = q_ci_yr * BQ_PER_CI / S_PER_YR;

      // Inhalation pathway
      const chi_bq_m3 = q_bq_s * effectiveChiQ;           // Bq/m³ at receptor
      const ede_inhale_sv = chi_bq_m3 * BR_M3_S * S_PER_YR * nuc.dcinh; // Sv/yr
      const ede_inhale_mrem = ede_inhale_sv * MREM_PER_SV;

      // Ground-shine pathway (non-zero for gamma emitters)
      let ede_gs_mrem = 0;
      if (nuc.dcgs > 0) {
        // Deposition rate at receptor: Qdep = chi × vd (Bq/m²/s)
        const dep_rate = chi_bq_m3 * VD_M_S;
        // Surface concentration at secular equilibrium (no decay for screening): Cs ≈ dep_rate × T_resident
        // Screening: assume 1 yr of deposition before occupancy, Cs = dep_rate × 3.156e7
        const cs_bq_m2 = dep_rate * S_PER_YR;
        const ede_gs_sv = cs_bq_m2 * nuc.dcgs * OCC_FACTOR * S_PER_YR;
        ede_gs_mrem = ede_gs_sv * MREM_PER_SV;
      }

      const total_mrem = ede_inhale_mrem + ede_gs_mrem;
      const margin = 10 / total_mrem;
      const status: "SCREENED_OUT" | "LIKELY_OK" | "MARGINAL" | "EXCEEDS" = total_mrem < 1 ? "SCREENED_OUT" : total_mrem < 10 ? "LIKELY_OK" : total_mrem < 50 ? "MARGINAL" : "EXCEEDS";

      return {
        nuc,
        q_ci_yr,
        ede_inhale_mrem,
        ede_gs_mrem,
        total_mrem,
        margin,
        status,
        chi_bq_m3,
      };
    }).filter((r): r is NonNullable<typeof r> => r !== null);
  }, [releases, effectiveChiQ]);

  const totalEde = results.reduce((s, r) => s + r.total_mrem, 0);
  const worstStatus = results.reduce<"SCREENED_OUT" | "LIKELY_OK" | "MARGINAL" | "EXCEEDS">((worst, r) => {
    const order = ["SCREENED_OUT", "LIKELY_OK", "MARGINAL", "EXCEEDS"];
    return order.indexOf(r.status) > order.indexOf(worst) ? r.status : worst;
  }, "SCREENED_OUT");

  const statusColors = {
    SCREENED_OUT: "text-emerald-400",
    LIKELY_OK:    "text-yellow-400",
    MARGINAL:     "text-orange-400",
    EXCEEDS:      "text-red-400",
  };
  const statusLabels = {
    SCREENED_OUT: "Screened Out — < 1 mrem/yr (< 10% limit) — CAP-88 not required",
    LIKELY_OK:    "1–10 mrem/yr — Likely compliant — CAP-88 recommended for annual demonstration",
    MARGINAL:     "10–50 mrem/yr — Potential exceedance — Full CAP-88 modeling required",
    EXCEEDS:      "Screening EDE EXCEEDS 10 mrem/yr — CAP-88 required; NESHAPs compliance action",
  };

  function copyCitation() {
    const lines = [
      `NESHAPs RADIONUCLIDE STACK RELEASE SCREENER — 40 CFR 61 Subpart ${subpart}`,
      `Facility: ${facilityName || "Unnamed"} | Date: ${new Date().toISOString().slice(0,10)}`,
      `Terrain: ${terrain} | Receptor Distance: ${distance} m | Stack Height: ${stackHm} m`,
      `Annual Average χ/Q: ${effectiveChiQ.toExponential(2)} s/m³ (stack correction: ${stackCorr.toFixed(3)})`,
      `NESHAPs Limit: 10 mrem/yr EDE to MEI — 40 CFR 61 Subpart ${subpart}`,
      `---`,
      ...results.map(r =>
        `${r.nuc.symbol}: Q = ${r.q_ci_yr} Ci/yr | χ = ${r.chi_bq_m3.toExponential(2)} Bq/m³ | Inh: ${r.ede_inhale_mrem.toFixed(3)} mrem/yr | GS: ${r.ede_gs_mrem.toFixed(3)} mrem/yr | Total: ${r.total_mrem.toFixed(3)} mrem/yr | ${statusLabels[r.status]}`
      ),
      `---`,
      `TOTAL EDE (all nuclides): ${totalEde.toFixed(3)} mrem/yr — ${totalEde >= 10 ? "EXCEEDS LIMIT" : "Within Limit"}`,
      `Overall Screening Status: ${statusLabels[worstStatus]}`,
      `NOTE: This is a SCREENING calculation. Results > 10 mrem/yr require site-specific CAP-88/COMPLY modeling.`,
      `FGR-12 inhalation dose coefficients; simplified Pasquill-Gifford χ/Q; EPA BR = 30 m³/day (adult outdoor).`,
      `Generated by Kojie Tools — kojie.works`,
    ];
    navigator.clipboard.writeText(lines.join("\n")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="NESHAPs Radionuclide Stack Release Screener — 40 CFR 61 Subpart H/I"
        description="Simplified screening-level EDE calculation for radionuclide airborne stack releases. FGR-12 inhalation dose coefficients, EPA χ/Q dispersion factors. Compare to 10 mrem/yr NESHAPs limit (40 CFR 61 Subpart H/I)."
        canonical={`${PLATFORM_URL}${BASE}neshaps-stack-screener`}
      />
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-widest">
            <Wind className="w-3.5 h-3.5 text-primary" />
            40 CFR 61 SUBPART H/I · EPA FGR-12 · NESHAPs · NUCLEAR AIR EMISSIONS
          </div>
          <h1 className="text-2xl font-display font-bold">NESHAPs Radionuclide Stack Release Screener</h1>
          <p className="text-sm text-muted-foreground font-mono leading-relaxed">
            Screening-level EDE calculation for airborne radionuclide releases.
            Inhalation (FGR-12) + ground-shine (FGR-13) pathways. Compare to the
            <span className="text-primary font-bold"> 10 mrem/yr EDE limit</span> per 40 CFR 61 Subpart H (DOE) / Subpart I (NRC-licensed).
          </p>
        </div>

        {/* Disclaimer */}
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 flex items-start gap-2">
          <Info className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
            <span className="font-bold text-yellow-400">SCREENING TOOL ONLY.</span> This is a conservative bounding calculation using simplified Pasquill-Gifford χ/Q values and EPA FGR-12 dose coefficients.
            Results below 1 mrem/yr can be used to screen out the need for CAP-88 modeling. Results above 10 mrem/yr require site-specific CAP-88 or COMPLY modeling with
            actual hourly meteorological data before a NESHAPs compliance determination can be made. This tool does NOT replace an annual CAP-88 compliance demonstration.
          </p>
        </div>

        {/* Site parameters */}
        <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
          <p className="text-xs font-bold font-mono text-muted-foreground uppercase tracking-widest">Site &amp; Dispersion Parameters</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Facility Name</label>
              <input className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="e.g. Unit 1 HVAC Stack" value={facilityName} onChange={e => setFacilityName(e.target.value)} />
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">NESHAPs Subpart</label>
              <select className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" value={subpart} onChange={e => setSubpart(e.target.value as "H" | "I")}>
                <option value="I">Subpart I — NRC-Licensed Facility</option>
                <option value="H">Subpart H — DOE Facility</option>
              </select>
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Terrain Type</label>
              <select className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" value={terrain} onChange={e => setTerrain(e.target.value as "rural" | "urban")}>
                <option value="rural">Rural / Open terrain</option>
                <option value="urban">Urban / Built-up</option>
              </select>
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Stack / Vent Height (m)</label>
              <input type="number" min="0" className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="10" value={stackHeight} onChange={e => setStackHeight(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-2">Receptor Distance from Stack (m)</label>
            <div className="flex gap-2 flex-wrap">
              {DISTANCES.map(d => (
                <button key={d} onClick={() => setDistance(d)} className={`px-3 py-1.5 rounded-lg text-[13px] font-mono font-bold transition-colors ${distance === d ? "bg-primary text-primary-foreground" : "bg-muted/30 text-muted-foreground hover:bg-muted/60"}`}>
                  {d >= 1000 ? `${d/1000} km` : `${d} m`}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-lg bg-muted/20 p-2 text-[13px] font-mono text-muted-foreground">
            Annual avg χ/Q at {distance} m ({terrain}): <span className="font-bold text-foreground">{effectiveChiQ.toExponential(2)} s/m³</span>
            {stackHm > 10 && <span className="ml-2 text-yellow-400">Stack correction factor: {stackCorr.toFixed(3)} (H = {stackHm} m)</span>}
          </div>
        </div>

        {/* Radionuclide releases */}
        <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold font-mono text-muted-foreground uppercase tracking-widest">Radionuclide Releases</p>
            <button onClick={addRelease} className="flex items-center gap-1 text-[13px] font-mono text-primary hover:text-primary/80 transition-colors">
              <Plus className="w-3.5 h-3.5" /> Add Nuclide
            </button>
          </div>
          {releases.map((r, i) => (
            <div key={r.id} className="flex items-center gap-2">
              <span className="text-[13px] font-mono text-muted-foreground/50 w-4">{i+1}</span>
              <select
                className="bg-background border border-border/50 rounded-lg px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-primary/50 flex-1"
                value={r.nuclideIdx}
                onChange={e => updateRelease(r.id, { nuclideIdx: parseInt(e.target.value) })}
              >
                {NUCLIDES.map((n, idx) => (
                  <option key={idx} value={idx}>{n.name} (FGR-12 {n.absorpType}, DCF: {n.dcinh.toExponential(1)} Sv/Bq)</option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="w-32 bg-background border border-border/50 rounded-lg px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-primary/50"
                  placeholder="Ci/yr"
                  value={r.releaseCiYr}
                  onChange={e => updateRelease(r.id, { releaseCiYr: e.target.value })}
                />
                <span className="text-[13px] font-mono text-muted-foreground">Ci/yr</span>
              </div>
              {releases.length > 1 && (
                <button onClick={() => removeRelease(r.id)} className="text-muted-foreground/40 hover:text-red-400 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Results */}
        {results.length > 0 && (
          <div className="space-y-3">
            {/* Per-nuclide rows */}
            <div className="rounded-xl border border-border/50 bg-card overflow-hidden">
              <div className="p-3 border-b border-border/30">
                <p className="text-xs font-bold font-mono text-muted-foreground uppercase tracking-widest">EDE at Receptor ({distance} m, {terrain})</p>
              </div>
              <div className="divide-y divide-border/30">
                {results.map((r, i) => (
                  <div key={i} className="p-3 grid grid-cols-5 gap-2 items-center">
                    <div>
                      <p className="text-xs font-bold font-mono text-foreground">{r.nuc.symbol}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/60">{r.q_ci_yr} Ci/yr</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[13px] font-mono text-muted-foreground">Inhalation</p>
                      <p className="text-xs font-mono font-bold text-foreground">{r.ede_inhale_mrem < 0.001 ? r.ede_inhale_mrem.toExponential(2) : r.ede_inhale_mrem.toFixed(4)}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/50">mrem/yr</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[13px] font-mono text-muted-foreground">Ground-Shine</p>
                      <p className="text-xs font-mono font-bold text-foreground">{r.ede_gs_mrem < 0.001 ? r.ede_gs_mrem.toExponential(2) : r.ede_gs_mrem.toFixed(4)}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/50">mrem/yr</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[13px] font-mono text-muted-foreground">Total EDE</p>
                      <p className={`text-sm font-bold font-mono ${statusColors[r.status]}`}>{r.total_mrem < 0.001 ? r.total_mrem.toExponential(2) : r.total_mrem.toFixed(4)}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/50">mrem/yr</p>
                    </div>
                    <div className="text-right">
                      <p className={`text-[13px] font-mono font-bold ${statusColors[r.status]}`}>{r.status.replace("_", " ")}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/50">
                        {r.total_mrem > 0 ? `${(10 / r.total_mrem).toFixed(1)}× margin` : "—"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Total EDE banner */}
            <div className={`rounded-xl border p-5 space-y-3 ${totalEde >= 10 ? "border-red-500/50 bg-red-500/10" : totalEde >= 1 ? "border-yellow-500/30 bg-yellow-500/5" : "border-emerald-500/30 bg-emerald-500/5"}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Total Cumulative EDE at {distance} m — 40 CFR 61 Subpart {subpart}</p>
                  <div className="flex items-center gap-3 mt-1">
                    {totalEde >= 10 ? <AlertTriangle className="w-7 h-7 text-red-400" /> : <CheckCircle2 className="w-7 h-7 text-emerald-400" />}
                    <div>
                      <p className={`text-3xl font-bold font-display ${totalEde >= 10 ? "text-red-400" : totalEde >= 1 ? "text-yellow-400" : "text-emerald-400"}`}>
                        {totalEde < 0.001 ? totalEde.toExponential(2) : totalEde.toFixed(4)} <span className="text-base font-normal text-muted-foreground">mrem/yr</span>
                      </p>
                      <p className={`text-xs font-mono ${statusColors[worstStatus]}`}>{statusLabels[worstStatus]}</p>
                    </div>
                  </div>
                </div>
                <button onClick={copyCitation} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary/10 text-primary text-[13px] font-mono font-bold hover:bg-primary/20 transition-colors">
                  <Copy className="w-3.5 h-3.5" /> {copied ? "Copied!" : "Copy Report"}
                </button>
              </div>

              {/* Progress bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[13px] font-mono text-muted-foreground">
                  <span>0</span>
                  <span>1 mrem/yr (screening threshold)</span>
                  <span className="text-red-400">10 mrem/yr LIMIT (40 CFR 61 Subpart {subpart})</span>
                </div>
                <div className="h-3 bg-muted/30 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${totalEde >= 10 ? "bg-red-500" : totalEde >= 1 ? "bg-yellow-500" : "bg-emerald-500"}`}
                    style={{ width: `${Math.min(totalEde / 10 * 100, 100)}%` }}
                  />
                </div>
              </div>

              {totalEde >= 10 && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs font-mono space-y-1">
                  <p className="font-bold text-red-400">Action Required — 40 CFR 61 Subpart {subpart}</p>
                  <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                    <li>Conduct full CAP-88 PC v4 or COMPLY 3.10 modeling with site-specific hourly meteorological data</li>
                    <li>Identify and implement emission control options (HEPA, activated charcoal, scrubbers)</li>
                    <li>File Subpart {subpart} annual report with {subpart === "H" ? "DOE field office" : "NRC and EPA Region"} if above 10 mrem/yr</li>
                    <li>Non-compliance ({'>'} 10 mrem/yr) requires NRC/EPA notification and a compliance schedule</li>
                  </ul>
                </div>
              )}
            </div>

            {/* Methodology note */}
            <div className="rounded-xl border border-border/30 bg-card/50 p-3 text-[13px] font-mono text-muted-foreground space-y-1">
              <p className="font-bold text-foreground text-xs">Methodology & References</p>
              <p>χ/Q: EPA simplified Pasquill-Gifford annual average, D/E stability (rural) or C/D (urban). Stack correction: Gaussian plume H-factor. Inhalation pathway: FGR-12 (1993) Table 2.1 committed effective dose coefficients (Type F/M adult). Ground-shine pathway: FGR-13 (1999) infinite plane source geometry; v_d = 1×10⁻³ m/s; occupancy = 0.5. Breathing rate: 30 m³/day (3.47×10⁻⁴ m³/s) EPA outdoor adult default. Ingestion and other pathways NOT included — add 10–30% for ingestion at long distances.</p>
            </div>
          </div>
        )}

        <CalcLeadCapture hasResult={results.length > 0} source="neshaps-stack-screener" />

        {/* Cross-links */}
        <div className="rounded-xl border border-border/30 bg-card/50 p-4">
          <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-3">Pair with:</p>
          <div className="flex flex-wrap gap-2">
            {[
              { href: `${BASE}air-sample-calculator`, label: "Air Sample Calculator (DAC/DAC-hrs)" },
              { href: `${BASE}occupational-dose-ledger`, label: "Occupational Dose Ledger" },
              { href: `${BASE}dac-calculator`, label: "DAC Calculator (10 CFR 20 App B)" },
              { href: `${BASE}shielding-calculator`, label: "Shielding Calculator" },
              { href: `${BASE}groundwater-dose-model`, label: "Groundwater Dose Model" },
            ].map(l => (
              <a key={l.href} href={l.href} className="px-2 py-1 rounded bg-muted/30 text-[13px] font-mono text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors">
                {l.label} →
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
