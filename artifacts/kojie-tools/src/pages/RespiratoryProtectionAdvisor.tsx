/**
 * Radiological Respiratory Protection Advisor
 *
 * Regulatory basis:
 *   OSHA 29 CFR 1910.134       — Respiratory Protection Standard; APF Table I
 *   10 CFR 20 Appendix B       — Annual Limits on Intake (ALI) and DAC values
 *   10 CFR 835.1502 (DOE)      — Respiratory protection triggers: 0.1 DAC monitoring level
 *   NRC Regulatory Guide 8.15  — Acceptable programs for respiratory protection
 *   ANSI Z88.2-2015            — American national standard for respiratory protection
 *
 * Calculation chain:
 *  1. Measured air concentration (μCi/mL) / DAC (μCi/mL) = DAC fraction
 *  2. DAC fraction × work hours = DAC-hours accumulated
 *  3. Required minimum APF = measured conc / (0.1 × DAC) [protection to 0.1 DAC inside mask]
 *  4. Select respirator class that meets or exceeds required APF
 *  5. Protection factor check: effective conc inside respirator = measured / APF
 *
 * DAC source: 10 CFR 20 Appendix B Table 1, Column 3 (Occupational, inhalation)
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { AlertTriangle, CheckCircle2, Info, ChevronDown, Wind, ShieldCheck, ShieldAlert, Activity, Copy } from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── DAC table — 10 CFR 20 Appendix B, Table 1, Col 3 (μCi/mL) ────────────────
// Values are occupational inhalation DAC for the most soluble or worst-case chemical form
const DAC_TABLE: { symbol: string; name: string; dac: number; form: string; note?: string }[] = [
  { symbol: "H-3 (HTO)",   name: "Hydrogen-3 (Tritiated Water Vapor)", dac: 1e-7,  form: "Water/vapor",    note: "Most restrictive H-3 form; transdermal absorption also occurs" },
  { symbol: "H-3 (OBT)",   name: "Hydrogen-3 (Organically Bound)",     dac: 4e-8,  form: "Organic",        note: "OBT in food; use HTO value for inhalation" },
  { symbol: "C-14",        name: "Carbon-14 (CO2)",                     dac: 1e-6,  form: "Inorganic gas",  note: "As CO2; organic form 2×10⁻⁷ μCi/mL" },
  { symbol: "P-32",        name: "Phosphorus-32",                       dac: 5e-9,  form: "Soluble",        note: "High energy beta; significant internal dose" },
  { symbol: "S-35",        name: "Sulfur-35",                           dac: 7e-7,  form: "Inorganic",      note: "Organic form is 3×10⁻⁸ μCi/mL" },
  { symbol: "Co-57",       name: "Cobalt-57",                           dac: 9e-7,  form: "Class W",        note: "Class D more restrictive (2×10⁻⁷ μCi/mL)" },
  { symbol: "Co-60",       name: "Cobalt-60",                           dac: 3e-8,  form: "Class W",        note: "Class D: 1×10⁻⁸ μCi/mL; class Y: 5×10⁻⁹ μCi/mL" },
  { symbol: "Ni-63",       name: "Nickel-63",                           dac: 7e-8,  form: "Class W",        note: "Inhalable form" },
  { symbol: "Sr-90",       name: "Strontium-90 (+ Y-90 in equilibrium)",dac: 3e-10, form: "Class Y",        note: "Bone-seeker; highest dose concern in D&D" },
  { symbol: "Nb-94",       name: "Niobium-94",                          dac: 4e-10, form: "Class Y",        note: "" },
  { symbol: "Tc-99",       name: "Technetium-99",                       dac: 5e-8,  form: "Class W",        note: "Class D: 1×10⁻⁷ μCi/mL" },
  { symbol: "I-125",       name: "Iodine-125",                          dac: 9e-9,  form: "Vapor (D)",      note: "Thyroid dose dominant; use activated carbon filters" },
  { symbol: "I-131",       name: "Iodine-131",                          dac: 2e-8,  form: "Vapor (D)",      note: "Activated carbon filter or silver zeolite required for vapours" },
  { symbol: "Cs-134",      name: "Cesium-134",                          dac: 4e-9,  form: "Class D",        note: "" },
  { symbol: "Cs-137",      name: "Cesium-137 (+ Ba-137m)",              dac: 6e-9,  form: "Class D",        note: "Dominant D&D fission product; particulate form" },
  { symbol: "Eu-152",      name: "Europium-152",                        dac: 7e-10, form: "Class Y",        note: "" },
  { symbol: "Eu-154",      name: "Europium-154",                        dac: 6e-10, form: "Class Y",        note: "" },
  { symbol: "Ra-226",      name: "Radium-226",                          dac: 3e-12, form: "Class Y",        note: "Bone-seeker; extremely restrictive DAC" },
  { symbol: "U-nat",       name: "Uranium — Natural (soluble)",         dac: 3e-11, form: "Class W",        note: "Chemical toxicity may be more limiting than radiation; 0.3 mg/m³ ACGIH TLV" },
  { symbol: "U-235",       name: "Uranium-235 (soluble)",               dac: 4e-11, form: "Class W",        note: "Enriched U more restrictive; chemical toxicity concurrent concern" },
  { symbol: "Pu-238",      name: "Plutonium-238",                       dac: 2e-13, form: "Class W",        note: "Class W; class Y is 6×10⁻¹⁴ μCi/mL" },
  { symbol: "Pu-239",      name: "Plutonium-239",                       dac: 3e-13, form: "Class W",        note: "Alpha emitter; lung dose dominant at low activity" },
  { symbol: "Am-241",      name: "Americium-241",                       dac: 3e-13, form: "Class W",        note: "Alpha emitter; same order of magnitude as Pu-239" },
];

// ── APF table — OSHA 29 CFR 1910.134 Table I ──────────────────────────────────
const RESPIRATORS = [
  {
    id: "ffp",
    name: "Filtering Facepiece (N95 / N100 / P100)",
    apf: 10,
    color: "text-green-400",
    bg: "bg-green-400/5 border-green-400/20",
    desc: "Disposable particulate respirator. APF = 10. Adequate for up to 10 × DAC. NOT suitable for vapors (I-125, I-131, H-3 vapour).",
    ref: "29 CFR 1910.134 Table I",
    notes: ["Not suitable for gas/vapor isotopes", "Must be fit-tested per 29 CFR 1910.134(f)", "Change-out schedule required per 1910.134(d)(3)(iii)"],
  },
  {
    id: "halfface",
    name: "Half-Face Elastomeric (Air-Purifying)",
    apf: 10,
    color: "text-green-400",
    bg: "bg-green-400/5 border-green-400/20",
    desc: "Reusable half-face respirator with cartridge(s). APF = 10. Better seal than FFP; suitable for low-level particulate and some vapors with correct cartridge.",
    ref: "29 CFR 1910.134 Table I",
    notes: ["Fit test required (qualitative or quantitative)", "Cartridge selection per NIOSH/manufacturer for specific hazard", "Medical evaluation required (29 CFR 1910.134(e))"],
  },
  {
    id: "fullface",
    name: "Full-Face Air-Purifying Respirator",
    apf: 50,
    color: "text-blue-400",
    bg: "bg-blue-400/5 border-blue-400/20",
    desc: "Full-face with cartridges. APF = 50. Provides eye protection and higher protection factor. Suitable for up to 50 × DAC.",
    ref: "29 CFR 1910.134 Table I",
    notes: ["Quantitative fit test preferred (QNFT)", "Combination organic vapour + HEPA cartridge common for D&D", "Communicating with full-face respirator reduces voice intelligibility — buddy system recommended"],
  },
  {
    id: "papr-half",
    name: "PAPR — Half-Face Hood (Powered Air)",
    apf: 50,
    color: "text-blue-400",
    bg: "bg-blue-400/5 border-blue-400/20",
    desc: "Powered Air Purifying Respirator, half-face configuration. APF = 50. Positive pressure reduces leakage. Good for heat stress and beard wearers.",
    ref: "29 CFR 1910.134 Table I",
    notes: ["Battery runtime typically 4-8 hrs; monitor charge", "Flow rate ≥ 115 L/min required for PAPR classification", "No fit test required for loose-fitting hood PAPRs"],
  },
  {
    id: "papr-full",
    name: "PAPR — Full-Face / Helmet Hood (Powered Air)",
    apf: 1000,
    color: "text-amber-400",
    bg: "bg-amber-400/5 border-amber-400/30",
    desc: "PAPR with hood or helmet. APF = 1,000. High protection factor from positive pressure and minimal face seal dependence. Preferred for heavy contamination work.",
    ref: "29 CFR 1910.134 Table I",
    notes: ["APF 1000 applies to loose-fitting, helmet, or hood configurations only", "Verify NIOSH-certified filter rating matches hazard", "Communication device recommended for extended work"],
  },
  {
    id: "scba",
    name: "SCBA — Self-Contained Breathing Apparatus",
    apf: 10000,
    color: "text-red-400",
    bg: "bg-red-400/10 border-red-400/30",
    desc: "Open-circuit positive-pressure SCBA. APF = 10,000. Required for IDLH atmospheres or concentrations above PAPR limits. Used in emergency response and high-contamination entry.",
    ref: "29 CFR 1910.134 Table I / NRC RG 8.15",
    notes: ["30-min or 60-min cylinders; track pressure and time", "SCBA entry requires 2-person buddy system", "500 DAC-hr/yr = potential IDLH; SCBA mandatory above 500 DAC"],
  },
];

// ── Determination logic ───────────────────────────────────────────────────────
function getProtectionLevel(dacFraction: number) {
  if (dacFraction < 0.1) return {
    required: false, level: "NO RESPIRATORY PROTECTION REQUIRED",
    minAPF: 0, color: "text-green-400", bg: "bg-green-400/10 border-green-400/30",
    rationale: "Measured air concentration < 0.1 × DAC. Below the mandatory use trigger per 10 CFR 835.1502 and NRC RG 8.15 §C.1. Continue area monitoring.",
    ref: "10 CFR 835.1502; NRC RG 8.15",
  };
  // Required APF to reduce effective dose to ≤ 0.1 × DAC inside respirator:
  // APF_required = measured / (0.1 × DAC) = dacFraction / 0.1 = dacFraction × 10
  const minAPF = Math.ceil(dacFraction * 10);
  if (dacFraction < 1.0) return {
    required: true, level: "RESPIRATORY PROTECTION REQUIRED",
    minAPF, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30",
    rationale: `DAC fraction = ${dacFraction.toFixed(3)}. Concentration ≥ 0.1 × DAC triggers mandatory program per 10 CFR 835.1502. Minimum APF = ${minAPF} required to reduce internal dose to < 0.1 DAC.`,
    ref: "10 CFR 835.1502; OSHA 29 CFR 1910.134",
  };
  if (dacFraction < 500) return {
    required: true, level: "RESPIRATORY PROTECTION REQUIRED — HIGH LEVEL",
    minAPF, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/30",
    rationale: `DAC fraction = ${dacFraction.toFixed(1)}. High concentration work. Required APF = ${minAPF}. PAPR or SCBA likely required. Individual bioassay and dosimetry review mandatory.`,
    ref: "10 CFR 835.1502; 29 CFR 1910.134; NRC RG 8.15",
  };
  return {
    required: true, level: "IDLH — SCBA REQUIRED",
    minAPF: 10000, color: "text-red-400", bg: "bg-red-400/10 border-red-400/40",
    rationale: `DAC fraction ≥ 500 — potential Immediately Dangerous to Life or Health (IDLH) per NRC definition. SCBA with positive pressure required. Emergency entry protocols apply.`,
    ref: "NRC RG 8.15 §C.5; 10 CFR 835.1202; OSHA 29 CFR 1910.134(d)(3)(i)",
  };
}

export default function RespiratoryProtectionAdvisor() {
  const [selectedNuclide, setSelectedNuclide] = useState("Cs-137");
  const [inputMode, setInputMode]             = useState<"conc" | "dacfrac">("conc");
  const [airConc, setAirConc]                 = useState("1.5e-8");  // μCi/mL
  const [dacFracInput, setDacFracInput]       = useState("2.5");
  const [workHours, setWorkHours]             = useState("4");
  const [formulaOpen, setFormulaOpen]         = useState(false);

  const dac = useMemo(() => DAC_TABLE.find(n => n.symbol === selectedNuclide), [selectedNuclide]);

  const result = useMemo(() => {
    if (!dac) return null;
    let dacFrac: number;
    if (inputMode === "conc") {
      const c = parseFloat(airConc);
      if (isNaN(c) || c < 0) return null;
      dacFrac = c / dac.dac;
    } else {
      dacFrac = parseFloat(dacFracInput);
      if (isNaN(dacFrac) || dacFrac < 0) return null;
    }

    const hrs = parseFloat(workHours);
    const dacHours = isNaN(hrs) ? null : dacFrac * hrs;
    const protection = getProtectionLevel(dacFrac);
    const suitableRespirators = RESPIRATORS.filter(r => r.apf >= protection.minAPF);

    // Effective concentrations inside each respirator
    const concInside = RESPIRATORS.map(r => ({
      ...r,
      effDacFrac: dacFrac / r.apf,
      effConc: inputMode === "conc" ? (parseFloat(airConc) / r.apf) : null,
    }));

    return { dacFrac, dacHours, protection, suitableRespirators, concInside, dacVal: dac.dac };
  }, [dac, inputMode, airConc, dacFracInput, workHours]);

  const dacDisplay = dac ? dac.dac.toExponential(1) : "—";
  const dacFracForContext = result ? result.dacFrac.toFixed(3) : "—";

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6 font-mono">
      <SiteMeta
        title="Radiological Respiratory Protection Advisor — OSHA 29 CFR 1910.134 | 10 CFR 20 DAC"
        description="Determine required APF, select respirator type (N95, full-face, PAPR, SCBA) from measured air concentration or DAC fraction. Built on OSHA 29 CFR 1910.134 and 10 CFR 20 Appendix B DAC values."
        url={`${PLATFORM_URL}/respiratory-protection-advisor`}
        keywords="respiratory protection calculator, APF calculator, DAC fraction respirator, OSHA 1910.134, nuclear air monitoring, PAPR SCBA selection, 10 CFR 20 DAC"
      />

      <CalcLeadCapture toolSlug="respiratory-protection-advisor" toolName="Radiological Respiratory Protection Advisor" />

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Wind className="w-4 h-4 text-primary" />
          <span className="uppercase tracking-widest">OSHA 29 CFR 1910.134 · 10 CFR 20 App B · NRC RG 8.15</span>
        </div>
        <h1 className="text-2xl font-bold font-display text-foreground">Radiological Respiratory Protection Advisor</h1>
        <p className="text-sm text-muted-foreground mt-1 border-l-2 border-primary/30 pl-3">
          Air concentration / DAC fraction → Required APF → Respirator selection (N95 / Half-face / Full-face / PAPR / SCBA). Built on 10 CFR 20 App B DAC table and OSHA 29 CFR 1910.134 Table I.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* LEFT — Inputs */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary">Air Monitoring Input</h2>

            {/* Nuclide selector */}
            <div>
              <label className="text-[11px] text-muted-foreground mb-1 block">Radionuclide (DAC from 10 CFR 20 App B)</label>
              <select
                value={selectedNuclide}
                onChange={e => { setSelectedNuclide(e.target.value); trackCalcUse("respiratory-protection-advisor"); }}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {DAC_TABLE.map(n => (
                  <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name}</option>
                ))}
              </select>
              {dac && (
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded border border-border/50 bg-background/50 px-2 py-1.5">
                    <div className="text-muted-foreground">DAC (10 CFR 20 App B)</div>
                    <div className="text-foreground font-bold">{dacDisplay} μCi/mL</div>
                  </div>
                  <div className="rounded border border-border/50 bg-background/50 px-2 py-1.5">
                    <div className="text-muted-foreground">Chemical form</div>
                    <div className="text-foreground font-bold">{dac.form}</div>
                  </div>
                  {dac.note && (
                    <div className="col-span-2 flex items-start gap-1.5 text-yellow-400/80">
                      <Info className="w-3 h-3 mt-0.5 shrink-0" />
                      <span>{dac.note}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Input mode toggle */}
            <div>
              <label className="text-[11px] text-muted-foreground mb-1.5 block">Input Method</label>
              <div className="flex rounded-lg border border-border overflow-hidden text-xs">
                <button
                  className={`flex-1 py-2 font-mono transition-colors ${inputMode === "conc" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-muted/20"}`}
                  onClick={() => setInputMode("conc")}
                >Air Concentration (μCi/mL)</button>
                <button
                  className={`flex-1 py-2 font-mono transition-colors ${inputMode === "dacfrac" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-muted/20"}`}
                  onClick={() => setInputMode("dacfrac")}
                >DAC Fraction (×DAC)</button>
              </div>
            </div>

            {inputMode === "conc" ? (
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Measured Air Concentration (μCi/mL)</label>
                <input
                  type="text" inputMode="decimal"
                  value={airConc}
                  onChange={e => setAirConc(e.target.value)}
                  placeholder="e.g. 1.5e-8"
                  className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <p className="text-[10px] text-muted-foreground mt-1">From Air Sample Calculator output or HP field badge pump result.</p>
              </div>
            ) : (
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">DAC Fraction (dimensionless × DAC)</label>
                <input
                  type="number" step="any" min="0"
                  value={dacFracInput}
                  onChange={e => setDacFracInput(e.target.value)}
                  placeholder="e.g. 2.5"
                  className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <p className="text-[10px] text-muted-foreground mt-1">1.0 = concentration equal to the DAC. From air sample report.</p>
              </div>
            )}

            <div>
              <label className="text-[11px] text-muted-foreground mb-1 block">Work Duration (hours)</label>
              <input
                type="number" step="0.5" min="0" max="24"
                value={workHours}
                onChange={e => setWorkHours(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <p className="text-[10px] text-muted-foreground mt-1">Used to calculate accumulated DAC-Hours per 10 CFR 835.209(c).</p>
            </div>
          </div>

          {/* DAC-Hours summary */}
          {result && result.dacHours !== null && (
            <div className="rounded-xl border border-border/50 bg-card/60 p-4 text-[11px] font-mono space-y-1">
              <div className="flex justify-between"><span className="text-muted-foreground">DAC Fraction</span><span className="text-foreground font-bold">{result.dacFrac.toFixed(4)} × DAC</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">DAC-Hours (without respirator)</span><span className={result.dacHours >= 12 ? "text-red-400 font-bold" : result.dacHours >= 2 ? "text-orange-400 font-bold" : "text-foreground font-bold"}>{result.dacHours.toFixed(3)} DAC-hr</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Annual budget used (2000 DAC-hr = 1 ALI)</span><span className="text-muted-foreground">{((result.dacHours / 2000) * 100).toFixed(3)}%</span></div>
              <p className="text-muted-foreground/70 border-t border-border/40 pt-1 mt-1">10 CFR 835.209(c): ≥ 0.3 DAC-hr/day → individual air monitoring required. ≥ 1 DAC-hr/day → assigned DAC-hours tracking required.</p>
            </div>
          )}
        </div>

        {/* RIGHT — Results */}
        <div className="space-y-4">
          {result ? (
            <>
              {/* Protection level determination */}
              <div className={`rounded-xl border p-5 space-y-2 ${result.protection.bg}`}>
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Protection Determination</h2>
                <div className={`text-lg font-bold font-mono leading-tight ${result.protection.color}`}>{result.protection.level}</div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{result.protection.rationale}</p>
                <p className="text-[10px] text-muted-foreground/60">{result.protection.ref}</p>
                {result.protection.required && (
                  <div className="mt-2 rounded border border-current/20 px-3 py-2 text-[11px]">
                    <span className="text-muted-foreground">Minimum required APF: </span>
                    <span className={`font-bold text-base ${result.protection.color}`}>{result.protection.minAPF}</span>
                  </div>
                )}
              </div>

              {/* Suitable respirators */}
              {result.protection.required && (
                <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Qualifying Respirators (APF ≥ {result.protection.minAPF})</h2>
                  <div className="space-y-2">
                    {result.suitableRespirators.map(r => (
                      <div key={r.id} className={`rounded-lg border p-3 space-y-1 ${r.bg}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold font-mono ${r.color}`}>{r.name}</span>
                          <span className={`text-xs font-mono ${r.color}`}>APF = {r.apf}</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground">{r.desc}</p>
                        <ul className="text-[10px] text-muted-foreground/70 space-y-0.5 mt-1">
                          {r.notes.map((n, i) => <li key={i}>• {n}</li>)}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Effective conc table */}
              <div className="rounded-xl border border-border/50 bg-card/50 p-4">
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Effective DAC Fraction Inside Each Respirator</h2>
                <div className="space-y-1 text-[11px] font-mono">
                  {result.concInside.map(r => {
                    const eff = r.effDacFrac;
                    const color = eff >= 1 ? "text-red-400" : eff >= 0.1 ? "text-orange-400" : eff >= 0.01 ? "text-yellow-400" : "text-green-400";
                    return (
                      <div key={r.id} className="flex items-center justify-between py-1 border-b border-border/30">
                        <span className="text-muted-foreground truncate w-48">{r.name}</span>
                        <span className="text-muted-foreground">APF {r.apf}</span>
                        <span className={`font-bold text-right ${color}`}>{eff < 0.001 ? eff.toExponential(1) : eff.toFixed(4)} × DAC</span>
                        <span>{eff < 0.1 ? <CheckCircle2 className="w-3 h-3 text-green-400" /> : <AlertTriangle className="w-3 h-3 text-red-400" />}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">Target: effective concentration inside respirator &lt; 0.1 × DAC (NRC RG 8.15 §C.1). ✓ = adequate protection for target level.</p>
              </div>

              <div className="flex justify-end">
                <button
                  className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-3 py-1.5 hover:bg-muted/20 transition-colors"
                  onClick={() => {
                    const txt = `Respiratory Protection Advisor — OSHA 29 CFR 1910.134 / 10 CFR 20 App B / NRC RG 8.15\nNuclide=${selectedNuclide} | DAC=${dacDisplay} μCi/mL | DAC fraction=${dacFracForContext} | Min APF=${result.protection.minAPF} | ${result.protection.level}\n${PLATFORM_URL}/kojie-tools/respiratory-protection-advisor`;
                    navigator.clipboard.writeText(txt);
                  }}
                >
                  <Copy className="w-3 h-3" /> Copy Citation
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-border/40 bg-card/50 p-8 text-center text-muted-foreground text-sm">
              Select a nuclide and enter air concentration or DAC fraction to get respirator guidance.
            </div>
          )}
        </div>
      </div>

      {/* Formula reference */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-5">
        <button
          className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground w-full"
          onClick={() => setFormulaOpen(v => !v)}
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          FORMULA & REGULATORY REFERENCE — OSHA 29 CFR 1910.134 / 10 CFR 20 App B
        </button>
        {formulaOpen && (
          <div className="mt-4 text-[11px] font-mono text-muted-foreground space-y-4">
            <div>
              <p className="text-foreground font-bold mb-1">DAC Fraction (10 CFR 20 App B)</p>
              <p>DAC fraction = measured air conc (μCi/mL) / DAC (μCi/mL)</p>
              <p>DAC-Hours = DAC fraction × exposure hours</p>
              <p>2000 DAC-Hours = 1 Annual Limit on Intake (ALI) = 5 rem committed effective dose</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Required APF (OSHA 29 CFR 1910.134)</p>
              <p>Required APF = measured conc / (acceptable conc inside mask)</p>
              <p>Target inside mask: ≤ 0.1 × DAC per NRC RG 8.15 / 10 CFR 835.1502</p>
              <p>Therefore: Required APF = DAC fraction / 0.1 = DAC fraction × 10</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">APF Table — OSHA 29 CFR 1910.134 Table I</p>
              <p>Filtering Facepiece (N95/P100):         APF = 10</p>
              <p>Half-face elastomeric (AP):             APF = 10</p>
              <p>Full-face (AP):                         APF = 50</p>
              <p>PAPR (half-face or hood ≥115 L/min):   APF = 50</p>
              <p>PAPR (hood/helmet, loose-fitting):      APF = 1,000</p>
              <p>SCBA (open circuit, positive pressure): APF = 10,000</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Trigger Levels — 10 CFR 835.1502 (DOE) / NRC RG 8.15</p>
              <p>&lt; 0.1 DAC:    No respiratory protection required</p>
              <p>0.1–1.0 DAC:    Mandatory respiratory program; minimum APF = 10</p>
              <p>1.0–50 DAC:     Full-face or PAPR hood required; APF ≥ 50–1,000</p>
              <p>&gt; 50 DAC:    SCBA or supplied air; APF ≥ 10,000</p>
              <p>≥ 500 DAC:      IDLH (Immediately Dangerous to Life or Health) — emergency protocols</p>
            </div>
          </div>
        )}
      </div>

      {/* Cross-links */}
      <div className="border-t border-border/40 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Related tools:</span>
        <a href={`${BASE}air-sample-calculator`} className="text-primary hover:underline">Air Sample Calculator →</a>
        <a href={`${BASE}dac-calculator`} className="text-primary hover:underline">DAC Calculator →</a>
        <a href={`${BASE}alara-calculator`} className="text-primary hover:underline">ALARA Dose Estimator →</a>
        <a href={`${BASE}dose-rate-stay-time`} className="text-primary hover:underline">Dose Rate & Stay Time →</a>
        <a href={`${BASE}transport-index-calculator`} className="text-primary hover:underline">RAM Transport Index →</a>
      </div>

      <NuclearAIPanel
        toolId="respiratory-protection-advisor"
        context={result ? `Nuclide=${selectedNuclide}, DAC=${dacDisplay} μCi/mL, DAC fraction=${dacFracForContext}, DAC-hrs=${result.dacHours?.toFixed(2) ?? "N/A"}, Required APF=${result.protection.minAPF}, Determination=${result.protection.level}.` : "No inputs yet."}
      />
    </div>
  );
}
