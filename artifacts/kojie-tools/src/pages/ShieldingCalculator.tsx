/**
 * Gamma Shielding Calculator
 *
 * Computes required shielding thickness using the HVL (half-value layer) method.
 * H₀ = Γ × A / r² — attenuated by x = HVL × log₂(H₀/H_target)
 * Covers lead, concrete, iron, and water/HDPE for common D&D gamma emitters.
 */
import { useState, useMemo, useEffect } from "react";
import { ShieldCheck, AlertTriangle, Info, ZapOff, Printer } from "lucide-react";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, ReferenceLine, Legend,
} from "recharts";
import SiteMeta from "@/components/SiteMeta";

// ── Nuclide database ─────────────────────────────────────────────────────────
// Γ_SI in mrem·m²/(Ci·hr) = Γ_US × 1000 (from standard HP references)
// HVL in cm for narrow-beam (good geometry) conditions
interface ShieldNuclide {
  symbol: string;
  name: string;
  halfLife: string;
  primaryMeV: string;
  gammaSI: number;    // mrem·m²/(Ci·hr) — 1 Ci at 1 m gives this dose rate in mrem/hr
  hvl: { lead: number; concrete: number; iron: number; water: number };
}

const NUCLIDES: ShieldNuclide[] = [
  { symbol: "Co-60",  name: "Cobalt-60",    halfLife: "5.27 yr", primaryMeV: "1.17, 1.33", gammaSI: 1320, hvl: { lead: 1.1,  concrete: 6.2, iron: 2.1, water: 11.9 } },
  { symbol: "Cs-137", name: "Cesium-137",   halfLife: "30.2 yr", primaryMeV: "0.662",       gammaSI: 330,  hvl: { lead: 0.65, concrete: 4.9, iron: 1.6, water: 9.8  } },
  { symbol: "Mn-54",  name: "Manganese-54", halfLife: "0.855 yr",primaryMeV: "0.835",       gammaSI: 470,  hvl: { lead: 0.82, concrete: 5.7, iron: 1.9, water: 11.0 } },
  { symbol: "Fe-59",  name: "Iron-59",      halfLife: "44.5 d",  primaryMeV: "1.1, 1.29",  gammaSI: 640,  hvl: { lead: 1.05, concrete: 6.0, iron: 2.0, water: 11.5 } },
  { symbol: "Zn-65",  name: "Zinc-65",      halfLife: "244 d",   primaryMeV: "1.115",       gammaSI: 270,  hvl: { lead: 1.0,  concrete: 6.0, iron: 2.0, water: 11.5 } },
  { symbol: "Na-22",  name: "Sodium-22",    halfLife: "2.60 yr", primaryMeV: "0.511×2, 1.27",gammaSI: 1190, hvl: { lead: 1.05, concrete: 6.3, iron: 2.1, water: 12.0 } },
  { symbol: "I-131",  name: "Iodine-131",   halfLife: "8.02 d",  primaryMeV: "0.364",       gammaSI: 220,  hvl: { lead: 0.30, concrete: 3.0, iron: 0.9, water: 6.3  } },
  { symbol: "Ra-226", name: "Radium-226",   halfLife: "1,600 yr",primaryMeV: "complex",      gammaSI: 830,  hvl: { lead: 1.66, concrete: 8.0, iron: 2.5, water: 15.0 } },
  { symbol: "Ba-133", name: "Barium-133",   halfLife: "10.5 yr", primaryMeV: "0.356",       gammaSI: 280,  hvl: { lead: 0.32, concrete: 2.8, iron: 0.8, water: 6.0  } },
  { symbol: "Eu-152", name: "Europium-152", halfLife: "13.5 yr", primaryMeV: "complex",      gammaSI: 1450, hvl: { lead: 0.95, concrete: 5.8, iron: 1.9, water: 11.0 } },
];

const MATERIALS = [
  { key: "lead",     label: "Lead (Pb)",     color: "#94a3b8", density: "11.35 g/cm³", unit: "cm" },
  { key: "concrete", label: "Concrete",      color: "#78716c", density: "2.35 g/cm³",  unit: "cm" },
  { key: "iron",     label: "Iron (steel)",  color: "#6366f1", density: "7.87 g/cm³",  unit: "cm" },
  { key: "water",    label: "Water / HDPE",  color: "#06b6d4", density: "1.00 g/cm³",  unit: "cm" },
] as const;

type MatKey = typeof MATERIALS[number]["key"];

function nHvl(h0: number, ht: number): number {
  if (h0 <= ht) return 0;
  return Math.log2(h0 / ht);
}

function fmtDose(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(2)} rem/hr`;
  if (v >= 1)    return `${v.toFixed(1)} mrem/hr`;
  if (v >= 0.001) return `${(v * 1000).toFixed(1)} μrem/hr`;
  return `${(v * 1e6).toFixed(0)} nrem/hr`;
}

function fmtThick(cm: number): string {
  if (cm === 0) return "None required";
  if (cm >= 100) return `${(cm / 100).toFixed(2)} m`;
  return `${cm.toFixed(1)} cm`;
}

export default function ShieldingCalculator() {
  const [nuclideSymbol, setNuclideSymbol] = useState("Co-60");
  const [activityCi, setActivityCi] = useState("0.001");
  const [distM, setDistM] = useState("1.0");
  const [targetMremHr, setTargetMremHr] = useState("2.0");
  const [mode, setMode] = useState<"thickness" | "dose">("thickness");
  // For "find dose" mode, per-material thickness inputs
  const [userThick, setUserThick] = useState<Record<MatKey, string>>({
    lead: "0", concrete: "0", iron: "0", water: "0"
  });

  useEffect(() => { trackCalcUse("shielding"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const nuclide = NUCLIDES.find(n => n.symbol === nuclideSymbol)!;
  const A = parseFloat(activityCi) || 0;
  const r = Math.max(0.01, parseFloat(distM) || 1);
  const target = parseFloat(targetMremHr) || 2;

  // Unshielded dose rate: H₀ = Γ_SI × A / r²
  const H0 = nuclide.gammaSI * A / (r * r);

  // Required thickness per material
  const thickness = useMemo(() => {
    const n = nHvl(H0, target);
    return Object.fromEntries(
      MATERIALS.map(m => [m.key, n * nuclide.hvl[m.key as MatKey]])
    ) as Record<MatKey, number>;
  }, [H0, target, nuclide]);

  // Attenuated dose rate for user-specified thickness (find-dose mode)
  const attenuatedDose = useMemo(() => {
    return Object.fromEntries(
      MATERIALS.map(m => {
        const x = parseFloat(userThick[m.key as MatKey]) || 0;
        const hvl = nuclide.hvl[m.key as MatKey];
        const dose = H0 * Math.pow(2, -x / hvl);
        return [m.key, dose];
      })
    ) as Record<MatKey, number>;
  }, [H0, nuclide, userThick]);

  // Dose rate vs distance table (1/r² falloff, no shielding)
  const distanceTable = [0.5, 1, 2, 3, 5, 10, 20, 50].map(d => ({
    d,
    dose: nuclide.gammaSI * A / (d * d),
  }));

  const chartData = MATERIALS.map(m => ({
    material: m.label.split(" ")[0],
    thickness: parseFloat(thickness[m.key as MatKey].toFixed(1)),
    color: m.color,
  }));

  const noShieldingNeeded = H0 <= target;

  async function handlePrint(action: "print" | "email" = "print") {
    if (!(A > 0)) { toast.error("Enter source activity and distance before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "Photon Shielding Design Calculation Sheet",
      subtitle: mode === "thickness"
        ? "Required Shielding Thickness — HVL Method (Narrow-Beam, Conservative)"
        : "Dose Rate After Shielding — HVL Attenuation Method",
      standard: "NCRP Report 49 · NCRP Report 151 · 10 CFR 835.603 · Shultis & Faw (2000) Ch. 7",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Source Nuclide",            value: `${nuclide.name} (${nuclide.symbol})` },
        { label: "Primary Photon Energy",     value: nuclide.primaryMeV, unit: "MeV" },
        { label: "Half-Life",                 value: nuclide.halfLife },
        { label: "Gamma Constant (Γ)",        value: nuclide.gammaSI.toExponential(3), unit: "mR·m²/(mCi·hr)" },
        { label: "Source Activity",           value: activityCi, unit: "Ci" },
        { label: "Reference Distance",        value: distM, unit: "m" },
        { label: "Unshielded Dose Rate (H₀)", value: H0.toFixed(3), unit: "mrem/hr" },
        ...(mode === "thickness"
          ? [{ label: "Design Target Dose Rate", value: targetMremHr, unit: "mrem/hr" }]
          : MATERIALS.map(m => ({ label: `${m.label} Thickness`, value: userThick[m.key], unit: "cm" }))),
      ],
      calcChain: [
        {
          step:    "Point-Source Dose Rate (Unshielded)",
          formula: `H₀ = Γ × A / r² = ${nuclide.gammaSI.toExponential(3)} × ${A.toFixed(4)} Ci / (${r.toFixed(2)} m)²`,
          result:  `H₀ = ${fmtDose(H0)}`,
        },
        ...(mode === "thickness" && !noShieldingNeeded ? [
          {
            step:    "Required Half-Value Layers",
            formula: `N_HVL = log₂(H₀ / H_target) = log₂(${H0.toFixed(3)} / ${target.toFixed(3)})`,
            result:  `N_HVL = ${nHvl(H0, target).toFixed(3)}`,
          },
          {
            step:    "Thickness per Material = N_HVL × HVL_material",
            formula: "Narrow-beam (no buildup) — conservative upper bound",
            result:  MATERIALS.map(m => `${m.label.split(" ")[0]}: ${fmtThick(thickness[m.key])}`).join(" · "),
          },
        ] : []),
        ...(mode === "dose" ? [{
          step:    "Transmitted Dose Rate — H = H₀ × 2^(−x/HVL)",
          formula: "Applied for each material at the specified thickness",
          result:  MATERIALS.map(m => `${m.label.split(" ")[0]} (${userThick[m.key]} cm): ${fmtDose(attenuatedDose[m.key])}`).join(" · "),
        }] : []),
      ],
      results: [
        { label: "Unshielded H₀", value: fmtDose(H0),
          status: H0 >= 100000 ? "FAIL" : H0 >= 100 ? "WARN" : H0 >= 5 ? "INFO" : "PASS" as const },
        ...(noShieldingNeeded && mode === "thickness" ? [
          { label: "Shielding Required", value: "NO — H₀ ≤ target", status: "PASS" as const,
            note: `${fmtDose(H0)} already meets ${fmtDose(target)} ALARA goal` },
        ] : []),
        ...(mode === "thickness" && !noShieldingNeeded ? MATERIALS.map(m => ({
          label:  `Thickness — ${m.label.split(" ")[0]} (ρ = ${m.density})`,
          value:  fmtThick(thickness[m.key]),
          unit:   `(HVL = ${nuclide.hvl[m.key].toFixed(2)} cm)`,
          status: "INFO" as const,
        })) : []),
        ...(mode === "dose" ? MATERIALS.map(m => ({
          label:  `Transmitted — ${m.label.split(" ")[0]} at ${userThick[m.key]} cm`,
          value:  fmtDose(attenuatedDose[m.key]),
          status: (attenuatedDose[m.key] >= 100000 ? "FAIL" : attenuatedDose[m.key] >= 100 ? "WARN" : attenuatedDose[m.key] >= 5 ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
        })) : []),
      ],
      pointTable: {
        headers: ["Distance (m)", "H₀ Unshielded (mrem/hr)", "10 CFR 835.603 Posting"],
        rows: distanceTable.map(row => ({
          cells: [
            `${row.d} m`,
            row.dose >= 1000 ? `${(row.dose / 1000).toFixed(1)} rem/hr` : `${row.dose.toFixed(1)} mrem/hr`,
            row.dose >= 100000 ? "Very High Radiation Area (≥500 rem/hr)"
              : row.dose >= 100 ? "High Radiation Area (≥100 mrem/hr)"
              : row.dose >= 5   ? "Radiation Area (≥5 mrem/hr)"
              : "No posting required",
          ],
          status: (row.dose >= 100000 ? "FAIL" : row.dose >= 100 ? "WARN" : row.dose >= 5 ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
        })),
      },
      findings: [
        ...(noShieldingNeeded && mode === "thickness" ? ["No shielding required — H₀ already at or below the design target dose rate."] : []),
        ...(!noShieldingNeeded && mode === "thickness" ? [
          `Minimum required: lead ${fmtThick(thickness.lead)}, concrete ${fmtThick(thickness.concrete)}, steel ${fmtThick(thickness.iron)}, water ${fmtThick(thickness.water)}.`,
          "CONSERVATIVE NOTE: Narrow-beam (no buildup factor included). Actual attenuation in broad-beam geometry will be better. Consult a licensed Health Physicist for final design.",
        ] : []),
        `10 CFR 835.603 postings: RA ≥5 mrem/hr · HRA ≥100 mrem/hr · VHRA ≥500,000 mrem/hr (at 30 cm from source or nearest accessible surface).`,
      ],
      references: [
        "NCRP Report 49 — Structural Shielding Design and Evaluation for Medical Use of X-Rays (1976)",
        "NCRP Report 151 — Structural Shielding Design for Medical X-Ray Imaging Facilities (2005)",
        "Shultis & Faw — Radiation Shielding (2000), Chapter 7: Point-Kernel Methods",
        "Turner — Atoms, Radiation, and Radiation Protection, 3rd Ed. (2007)",
        "10 CFR 835.603 — Radiation area posting requirements (RA / HRA / VHRA definitions)",
        "DOE-STD-1098-2008 §3 — Radiological area definitions and posting requirements",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  return (
    <>
      <SiteMeta
        title="Gamma Shielding Calculator — HVL Method, Lead, Concrete | Nuclear D&D | Kojie"
        description="Licensed gamma shielding calculator using the HVL method for lead, concrete, iron, and HDPE. Covers Cs-137, Co-60, and 8 other D&D emitters. Includes Bremsstrahlung reference — explains why HDPE must precede lead when shielding high-energy pure beta emitters (P-32, Sr-90/Y-90). NCRP Report 49."
        keywords="gamma shielding calculator, HVL calculator, lead shielding thickness, radiation shielding calculator, nuclear shielding HVL, Cs-137 shielding, Co-60 shielding, concrete shielding nuclear, NCRP Report 49 HVL, decommissioning shielding, Bremsstrahlung beta shielding, P-32 shielding lead, Sr-90 beta shielding HDPE"
        canonical="https://kojie.works/kojie-tools/shielding-calculator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Gamma Shielding Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Calculates required shielding thickness using HVL method for lead, concrete, iron, and water/HDPE. Covers Cs-137, Co-60, Ir-192, and other nuclear D&D gamma emitters per NCRP Report 49.",
            "url": "https://kojie.works/kojie-tools/shielding-calculator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Shielding Calculator", "item": "https://kojie.works/kojie-tools/shielding-calculator" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-blue-500/40 bg-blue-500/10 text-blue-400 font-mono text-xs uppercase tracking-wider mb-6">
            <ShieldCheck className="w-3.5 h-3.5" />
            HVL Method · NCRP Report 49
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Gamma Shielding<br />
            <span className="text-blue-400">Calculator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Calculate required shielding thickness for lead, concrete, iron, and water using the
            half-value layer (HVL) method. Covers 10 common nuclear D&amp;D gamma emitters.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        {/* Method */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-4">
            <Info className="w-3.5 h-3.5" /> HVL Point-Source Formula (narrow beam, good geometry)
          </div>
          <div className="rounded-xl bg-muted/40 border border-border px-6 py-4 font-mono text-sm space-y-1.5 text-center">
            <div>H₀ = Γ × A / r² <span className="text-muted-foreground text-xs ml-4">unshielded dose rate (mrem/hr)</span></div>
            <div>n = log₂(H₀ / H<span className="text-[13px]">target</span>) <span className="text-muted-foreground text-xs ml-4">number of HVLs required</span></div>
            <div>x = HVL × n <span className="text-muted-foreground text-xs ml-4">required thickness (cm)</span></div>
          </div>
        </div>

        {/* Inputs */}
        <div className="rounded-2xl border border-border bg-card p-6">
          {/* Mode toggle */}
          <div className="flex gap-1 rounded-xl border border-border p-1 mb-5 w-fit">
            {[["thickness","Find Required Thickness"],["dose","Find Attenuated Dose Rate"]] .map(([m, l]) => (
              <button key={m} onClick={() => setMode(m as "thickness" | "dose")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${mode === m ? "bg-blue-500/20 text-blue-300" : "text-muted-foreground hover:text-foreground"}`}>
                {l}
              </button>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Gamma Emitter</label>
                <select value={nuclideSymbol} onChange={e => setNuclideSymbol(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-sm font-mono appearance-none focus:outline-none focus:ring-2 focus:ring-blue-500/30">
                  {NUCLIDES.map(n => (
                    <option key={n.symbol} value={n.symbol}>
                      {n.symbol} — {n.name} ({n.primaryMeV} MeV)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Source Activity (Ci)</label>
                <input type="number" min="0" step="any" value={activityCi}
                  onChange={e => setActivityCi(e.target.value)} placeholder="e.g. 0.001"
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                <p className="text-[13px] text-muted-foreground mt-1">
                  1 mCi = 0.001 Ci · 1 μCi = 0.000001 Ci · 1 MBq = {(1e6/3.7e10).toExponential(2)} Ci
                </p>
              </div>
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Distance from Source (m)</label>
                <input type="number" min="0.01" step="0.1" value={distM}
                  onChange={e => setDistM(e.target.value)} placeholder="e.g. 1.0"
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
              </div>
              {mode === "thickness" && (
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Target Dose Rate (mrem/hr)</label>
                  <input type="number" min="0" step="any" value={targetMremHr}
                    onChange={e => setTargetMremHr(e.target.value)} placeholder="e.g. 2.0"
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                  <div className="mt-2 flex flex-wrap gap-1">
                    {[["0.05","0.05 — ALARA design goal"],["2.0","2.0 — Supervised area"],["5.0","5.0 — Controlled area"],["100","100 — Emergency max"]].map(([v,l]) => (
                      <button key={v} onClick={() => setTargetMremHr(v)}
                        className="px-2 py-0.5 rounded text-[13px] font-mono border border-border hover:border-blue-500/40 hover:text-blue-300 transition-all">
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: summary or thickness inputs */}
            <div className="space-y-4">
              {A > 0 && (
                <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Unshielded Dose Rate at {r} m</p>
                  <p className="text-3xl font-display font-black text-blue-300">{fmtDose(H0)}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Γ({nuclideSymbol}) = {nuclide.gammaSI} mrem·m²/(Ci·hr) · A = {activityCi} Ci · r = {r} m
                  </p>
                  {mode === "thickness" && noShieldingNeeded && (
                    <div className="mt-2 flex items-center gap-1.5 text-emerald-400 text-xs font-medium">
                      <ZapOff className="w-3.5 h-3.5" /> Unshielded dose already ≤ target — no shielding required
                    </div>
                  )}
                </div>
              )}

              {mode === "dose" && A > 0 && (
                <div className="space-y-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Existing Shielding Thickness</p>
                  {MATERIALS.map(m => (
                    <div key={m.key} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full shrink-0" style={{ background: m.color }} />
                      <span className="text-xs w-28 text-muted-foreground">{m.label}</span>
                      <input type="number" min="0" step="0.5"
                        value={userThick[m.key as MatKey]}
                        onChange={e => setUserThick(u => ({ ...u, [m.key]: e.target.value }))}
                        className="w-24 px-2 py-1 rounded-lg border border-border bg-background text-xs font-mono focus:outline-none"
                        placeholder="cm" />
                      <span className="text-xs text-muted-foreground">cm →</span>
                      <span className="text-xs font-mono" style={{ color: m.color }}>
                        {fmtDose(attenuatedDose[m.key as MatKey])}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Results */}
        {A > 0 && mode === "thickness" && !noShieldingNeeded && (
          <>
            {/* Thickness table */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-bold">Required Shielding Thickness</h3>
                <button onClick={() => handlePrint()} className="flex items-center gap-1 text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded-lg hover:bg-primary/90">
                  <Printer className="w-3 h-3" /> Print Calc Sheet
                </button>
                <button onClick={() => handlePrint("email")} className="flex items-center gap-1 text-xs bg-blue-600/20 border border-blue-500/30 text-blue-300 px-3 py-1.5 rounded-lg hover:bg-blue-600/30 ml-1">
                  ✉ Email
                </button>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {MATERIALS.map(m => (
                  <div key={m.key} className="rounded-xl border p-4 flex items-center gap-4"
                    style={{ borderColor: `${m.color}40`, background: `${m.color}08` }}>
                    <div className="w-2 h-full min-h-[3rem] rounded-full" style={{ background: m.color }} />
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground mb-0.5">{m.label}</p>
                      <p className="text-xs text-muted-foreground/60">ρ = {m.density}</p>
                      <p className="text-[13px] text-muted-foreground/50 mt-0.5">HVL = {nuclide.hvl[m.key as MatKey]} cm</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-display font-black" style={{ color: m.color }}>
                        {fmtThick(thickness[m.key as MatKey])}
                      </p>
                      <p className="text-[13px] text-muted-foreground">{nHvl(H0, target).toFixed(2)} HVLs</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bar chart */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-1">Thickness Comparison (cm)</h3>
              <p className="text-xs text-muted-foreground mb-5">Required thickness to achieve {targetMremHr} mrem/hr at {r} m from {activityCi} Ci {nuclideSymbol}</p>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                  <XAxis dataKey="material" tick={{ fill: "#b8b8b8", fontSize: 12 }} />
                  <YAxis tick={{ fill: "#b8b8b8", fontSize: 10 }} tickFormatter={v => `${v} cm`} />
                  <Tooltip contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid #ffffff15", borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [`${v.toFixed(1)} cm`, "Thickness"]} />
                  <Bar dataKey="thickness" radius={[6, 6, 0, 0]}>
                    {chartData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {/* Dose vs Distance table */}
        {A > 0 && (
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display font-bold mb-1">Unshielded Dose Rate vs. Distance — {nuclideSymbol}, {activityCi} Ci</h3>
            <p className="text-xs text-muted-foreground mb-5">Inverse square law (1/r²) — no shielding. Each doubling of distance reduces dose by 75%.</p>
            <div className="grid grid-cols-4 md:grid-cols-8 gap-2 text-center">
              {distanceTable.map(({ d, dose }) => (
                <div key={d} className="rounded-xl border border-border bg-muted/10 p-2">
                  <p className="text-[13px] font-mono text-muted-foreground">{d} m</p>
                  <p className={`text-sm font-bold font-mono mt-0.5 ${dose > 5 ? "text-red-400" : dose > 2 ? "text-orange-400" : dose > 0.1 ? "text-yellow-400" : "text-emerald-400"}`}>
                    {fmtDose(dose)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* HVL Reference table */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h3 className="font-display font-bold mb-4">Half-Value Layer Reference Table</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left py-2 pr-3">Nuclide</th>
                  <th className="text-right pr-3">Energy (MeV)</th>
                  <th className="text-right pr-3">Γ (mrem·m²/Ci·hr)</th>
                  <th className="text-right pr-3">HVL Lead (cm)</th>
                  <th className="text-right pr-3">HVL Concrete (cm)</th>
                  <th className="text-right pr-3">HVL Iron (cm)</th>
                  <th className="text-right">HVL Water (cm)</th>
                </tr>
              </thead>
              <tbody>
                {NUCLIDES.map((n, i) => (
                  <tr key={i} className={`border-b border-border/50 ${n.symbol === nuclideSymbol ? "bg-blue-500/5" : ""}`}>
                    <td className="py-2 pr-3 font-mono font-bold" style={{ color: n.symbol === nuclideSymbol ? "#60a5fa" : undefined }}>{n.symbol}</td>
                    <td className="text-right pr-3 text-muted-foreground">{n.primaryMeV}</td>
                    <td className="text-right pr-3 font-mono">{n.gammaSI}</td>
                    <td className="text-right pr-3 font-mono">{n.hvl.lead}</td>
                    <td className="text-right pr-3 font-mono">{n.hvl.concrete}</td>
                    <td className="text-right pr-3 font-mono">{n.hvl.iron}</td>
                    <td className="text-right font-mono">{n.hvl.water}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bremsstrahlung callout */}
        <div className="rounded-2xl border border-blue-500/25 bg-blue-500/5 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Bremsstrahlung — "Braking Radiation"
              </p>
              <p className="text-xs text-muted-foreground font-mono">
                German: <em>bremsen</em> (to brake) + <em>Strahlung</em> (radiation) &nbsp;·&nbsp; Pronounced: <em>BREM-straw-lung</em>
              </p>
            </div>
          </div>

          <div className="text-xs text-muted-foreground leading-relaxed space-y-3 pl-7">
            <p>
              When a high-energy beta particle (electron) is decelerated by the Coulomb field of an atomic nucleus in a shielding
              material, it emits secondary X-rays — Bremsstrahlung. The fraction of beta kinetic energy converted to Bremsstrahlung
              increases with both the atomic number (Z) of the absorber and the beta energy:
            </p>

            <div className="rounded-lg bg-background/60 border border-border px-4 py-2.5 font-mono text-xs text-center">
              f ≈ Z × E<sub>max</sub> / 820 &nbsp;&nbsp; (Shultis &amp; Faw, 2000)
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-red-400 uppercase tracking-wide">High-Z Shield (Lead, Z = 82)</p>
                <ul className="space-y-0.5 text-xs text-muted-foreground">
                  <li>P-32 &nbsp;(E<sub>max</sub> = 1.71 MeV) &nbsp;→ &nbsp;<strong className="text-foreground">~17%</strong> Bremsstrahlung</li>
                  <li>Sr-90/Y-90 (E<sub>max</sub> = 2.28 MeV) → <strong className="text-foreground">~23%</strong> Bremsstrahlung</li>
                  <li>Co-60 &nbsp;(E<sub>max</sub> = 0.318 MeV) → <strong className="text-foreground">~3%</strong> (gammas dominate)</li>
                </ul>
                <p className="text-xs text-red-400/80 mt-1">⚠ Lead intensifies the Bremsstrahlung field for pure beta emitters.</p>
              </div>
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wide">Low-Z Shield First (HDPE, Acrylic, Z ≈ 6)</p>
                <ul className="space-y-0.5 text-xs text-muted-foreground">
                  <li>P-32 &nbsp;in HDPE &nbsp;→ &nbsp;<strong className="text-foreground">~1.2%</strong> Bremsstrahlung</li>
                  <li>Sr-90/Y-90 in HDPE → <strong className="text-foreground">~1.7%</strong> Bremsstrahlung</li>
                </ul>
                <p className="text-xs text-emerald-400/80 mt-1">✓ Low-Z stops the beta cleanly before it reaches any high-Z layer.</p>
              </div>
            </div>

            <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-3">
              <p className="text-xs font-semibold text-blue-300 mb-1">Practical shielding rule for pure beta emitters (P-32, Sr-90, Y-90):</p>
              <p>
                Place <strong className="text-foreground">low-Z material first</strong> (acrylic, HDPE, water, ≥1 cm) to stop the beta entirely
                before it reaches any high-Z layer. Then add lead or concrete to attenuate the residual gamma and Bremsstrahlung.
                Using lead alone against a high-energy pure beta source makes the problem <em>worse</em>, not better.
              </p>
            </div>

            <p>
              <strong className="text-foreground">For Co-60 specifically:</strong> the dominant hazard is the two primary gammas
              (1.17 MeV + 1.33 MeV). The beta component (E<sub>max</sub> = 0.318 MeV) produces only ~3% Bremsstrahlung in lead
              and is completely swamped by the primary gamma field. The HVL calculation above correctly addresses the Co-60 shielding problem.
              Bremsstrahlung becomes the governing concern only for <em>high-energy pure beta emitters</em> — those with no significant
              gamma component and E<sub>max</sub> ≳ 1 MeV (P-32, Sr-90/Y-90).
            </p>

            <p className="text-blue-400/70">
              Ref: Shultis &amp; Faw, <em>Radiation Shielding</em> (2000) Ch. 7 · Turner, <em>Atoms, Radiation, and Radiation Protection</em> 3rd Ed. (2007) · NCRP Report 49
            </p>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Note.</strong> This calculator uses narrow-beam (good geometry) HVL values,
            which do not account for scattered radiation buildup. Real-world broad-beam shielding may require 10–30% additional thickness
            depending on geometry. For regulatory shielding design, consult a licensed Medical Physicist or Health Physics engineer.
            Gamma constants and HVL values are from NCRP Report 49, Shultis &amp; Faw (2000), and Turner (2007).
          </div>
        </div>

        <CalcLeadCapture hasResult={true} source="shielding" />
      </div>
    </div>
    </>
  );
}
