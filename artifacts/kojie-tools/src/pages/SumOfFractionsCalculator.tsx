/**
 * Sum of Fractions (SOF) Calculator
 *
 * Three regulatory modes:
 *  1. MARSSIM Survey Unit — SOF = Σ(C_i / DCGL_W_i) ≤ 1.0 to pass FSS
 *     Reference: NUREG-1575 Rev.1 §4.4.2; NUREG-1757 Vol.2
 *  2. Waste Classification — 10 CFR 61.55 Table 1 (short-lived) and Table 2 (long-lived)
 *     SOF_A, SOF_B, SOF_C all must be evaluated; lowest class where all SOFs ≤ 1.0 is assigned
 *     Reference: 10 CFR 61.55(a)(2)(iii), (a)(3)
 *  3. Mixed Airborne (DAC) — SOF_DAC = Σ(C_i / DAC_i) ≤ 1.0
 *     Reference: 10 CFR 835.209(c)
 */
import { useState, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import FailCTA from "@/components/FailCTA";
import { trackCalcUse } from "@/lib/calcTrack";
import { Plus, Trash2, AlertTriangle, CheckCircle2, FileText, Printer, Info, ChevronDown } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── MARSSIM DCGL_W reference values (dpm/100cm²) ────────────────────────────
// Source: NUREG-1757 Vol.2; generic values — site-specific values supersede.
const MARSSIM_NUCLIDES = [
  { id: "C-14",   label: "C-14",   dcglW: 5000,  unit: "dpm/100cm²" },
  { id: "H-3",    label: "H-3",    dcglW: 15000, unit: "dpm/100cm²" },
  { id: "Co-60",  label: "Co-60",  dcglW: 3700,  unit: "dpm/100cm²" },
  { id: "Cs-137", label: "Cs-137", dcglW: 8300,  unit: "dpm/100cm²" },
  { id: "Sr-90",  label: "Sr-90",  dcglW: 4200,  unit: "dpm/100cm²" },
  { id: "Tc-99",  label: "Tc-99",  dcglW: 1100,  unit: "dpm/100cm²" },
  { id: "Ni-63",  label: "Ni-63",  dcglW: 18000, unit: "dpm/100cm²" },
  { id: "Fe-55",  label: "Fe-55",  dcglW: 50000, unit: "dpm/100cm²" },
  { id: "Mn-54",  label: "Mn-54",  dcglW: 4000,  unit: "dpm/100cm²" },
  { id: "Eu-152", label: "Eu-152", dcglW: 2000,  unit: "dpm/100cm²" },
  { id: "Eu-154", label: "Eu-154", dcglW: 1000,  unit: "dpm/100cm²" },
  { id: "I-129",  label: "I-129",  dcglW: 30,    unit: "dpm/100cm²" },
  { id: "Ra-226", label: "Ra-226", dcglW: 1,     unit: "dpm/100cm²" },
  { id: "Th-232", label: "Th-232", dcglW: 1,     unit: "dpm/100cm²" },
  { id: "U-238",  label: "U-238",  dcglW: 15,    unit: "dpm/100cm²" },
  { id: "U-235",  label: "U-235",  dcglW: 31,    unit: "dpm/100cm²" },
  { id: "Pu-239", label: "Pu-239", dcglW: 3,     unit: "dpm/100cm²" },
  { id: "Pu-240", label: "Pu-240", dcglW: 3,     unit: "dpm/100cm²" },
  { id: "Am-241", label: "Am-241", dcglW: 1,     unit: "dpm/100cm²" },
];

// ── 10 CFR 61.55 waste classification limits (Ci/m³) ─────────────────────────
// Table 1: short-lived; Table 2: long-lived (Class C only)
// N/A = limit does not exist for that class at that table
// undefined = nuclide does not appear in this table
// TRU = governed by 100 nCi/g transuranic rule (10 CFR 61.55(a)(2)(iv))
interface WCNuclide {
  id: string;
  label: string;
  table: 1 | 2;
  classA?: number;  // Ci/m³ — undefined = no Class A limit for this nuclide
  classB?: number;  // Ci/m³
  classC?: number;  // Ci/m³
  isTRU?: boolean;  // subject to 100 nCi/g TRU rule (10 CFR 61.55(a)(2)(iv))
  note?: string;
}

const WC_NUCLIDES: WCNuclide[] = [
  // ── Table 1: Short-lived
  { id: "H-3",    label: "H-3",    table: 1, classA: 40,     classB: undefined, classC: undefined,  note: "Table 1. H-3 has only a Class A limit; no B or C limit specified — any concentration ≤ 40 Ci/m³ is Class A." },
  { id: "C-14",   label: "C-14",   table: 1, classA: 8,      classB: undefined, classC: undefined,  note: "Table 1. C-14 in activated metal is governed by Table 2 (limit: 8 Ci/m³ Class C). C-14 not in activated metal uses this Table 1 value." },
  { id: "Mn-54",  label: "Mn-54",  table: 1, classA: 1,      classB: undefined, classC: undefined },
  { id: "Fe-55",  label: "Fe-55",  table: 1, classA: 1000,   classB: undefined, classC: undefined },
  { id: "Co-58",  label: "Co-58",  table: 1, classA: 1,      classB: undefined, classC: undefined },
  { id: "Co-60",  label: "Co-60",  table: 1, classA: 700,    classB: undefined, classC: undefined },
  { id: "Ni-63",  label: "Ni-63",  table: 1, classA: 3.5,    classB: 70,        classC: 700 },
  { id: "Sr-90",  label: "Sr-90",  table: 1, classA: 0.04,   classB: 150,       classC: 7000 },
  { id: "Cs-137", label: "Cs-137", table: 1, classA: 1,      classB: 44,        classC: 4600 },
  // ── Table 2: Long-lived (Class C limits only)
  { id: "C-14m",  label: "C-14 (activated metal)", table: 2, classC: 8,   note: "C-14 in activated metal only (Table 2). Other C-14 forms use Table 1." },
  { id: "Ni-59",  label: "Ni-59",  table: 2, classC: 220 },
  { id: "Nb-94",  label: "Nb-94",  table: 2, classC: 0.02 },
  { id: "Tc-99",  label: "Tc-99",  table: 2, classC: 0.3 },
  { id: "I-129",  label: "I-129",  table: 2, classC: 0.008 },
  { id: "Ra-226", label: "Ra-226", table: 2, classC: 0.1,   note: "Natural series. 10 CFR 61.55(a)(2)(ii) also requires Ra-226 + Ra-228 combined limit." },
  { id: "Ra-228", label: "Ra-228", table: 2, classC: 0.2,   note: "Ra-228 measured at time of disposal; short-lived daughters included." },
  { id: "Th-230", label: "Th-230", table: 2, classC: 4 },
  { id: "Th-232", label: "Th-232", table: 2, classC: 0.1 },
  { id: "U-234",  label: "U-234",  table: 2, classC: 0.1,   note: "Soluble uranium. Also subject to 10 CFR 61.55(a)(2)(i) 0.1 Ci/m³ combined U limit." },
  { id: "U-235",  label: "U-235",  table: 2, classC: 0.1 },
  { id: "U-238",  label: "U-238",  table: 2, classC: 0.1 },
  { id: "Pu-241", label: "Pu-241", table: 2, classC: 3500,  isTRU: true, note: "Pu-241 TRU threshold: 3,500 nCi/g. If > 3,500 nCi/g → Greater than Class C (GTCC)." },
  // TRU nuclides — governed by 100 nCi/g rule, not standard concentration limits
  { id: "Pu-238", label: "Pu-238", table: 2, isTRU: true, note: "TRANSURANIC — 10 CFR 61.55(a)(2)(iv): if > 100 nCi/g → Greater than Class C (GTCC). Cannot be disposed at near-surface LLW facility." },
  { id: "Pu-239", label: "Pu-239", table: 2, isTRU: true, note: "TRANSURANIC — if > 100 nCi/g → GTCC. If ≤ 100 nCi/g, evaluate using waste stream SOF for remaining nuclides." },
  { id: "Pu-240", label: "Pu-240", table: 2, isTRU: true, note: "TRANSURANIC — if > 100 nCi/g → GTCC." },
  { id: "Am-241", label: "Am-241", table: 2, isTRU: true, note: "TRANSURANIC — if > 100 nCi/g → GTCC. Grows in from Pu-241 decay — track over time." },
  { id: "Am-243", label: "Am-243", table: 2, isTRU: true, note: "TRANSURANIC — if > 100 nCi/g → GTCC." },
  { id: "Cm-244", label: "Cm-244", table: 2, isTRU: true, note: "TRANSURANIC — if > 100 nCi/g → GTCC." },
  { id: "Np-237", label: "Np-237", table: 2, isTRU: true, note: "TRANSURANIC — if > 100 nCi/g → GTCC." },
];

// ── 10 CFR 835 Appendix A DAC values (μCi/mL) ───────────────────────────────
const DAC_NUCLIDES = [
  { id: "H-3",    label: "H-3 (HTO)",  dac: 2e-5  },
  { id: "H-3g",   label: "H-3 (gas)",  dac: 2e-3  },
  { id: "C-14",   label: "C-14 (CO₂)", dac: 9e-6  },
  { id: "Fe-55",  label: "Fe-55",       dac: 3e-6  },
  { id: "Mn-54",  label: "Mn-54",       dac: 3e-8  },
  { id: "Co-60",  label: "Co-60",       dac: 3e-8  },
  { id: "Ni-63",  label: "Ni-63",       dac: 9e-8  },
  { id: "Sr-90",  label: "Sr-90",       dac: 3e-9  },
  { id: "Nb-94",  label: "Nb-94",       dac: 2e-9  },
  { id: "Tc-99",  label: "Tc-99",       dac: 3e-8  },
  { id: "I-129",  label: "I-129",       dac: 1e-10 },
  { id: "I-131",  label: "I-131",       dac: 9e-10 },
  { id: "Cs-137", label: "Cs-137",      dac: 6e-8  },
  { id: "Ra-226", label: "Ra-226",      dac: 3e-11 },
  { id: "Th-232", label: "Th-232",      dac: 4e-13 },
  { id: "U-234",  label: "U-234",       dac: 3e-11 },
  { id: "U-235",  label: "U-235",       dac: 3e-11 },
  { id: "U-238",  label: "U-238",       dac: 3e-11 },
  { id: "Pu-238", label: "Pu-238",      dac: 2e-12 },
  { id: "Pu-239", label: "Pu-239",      dac: 2e-12 },
  { id: "Pu-240", label: "Pu-240",      dac: 2e-12 },
  { id: "Pu-241", label: "Pu-241",      dac: 8e-11 },
  { id: "Am-241", label: "Am-241",      dac: 9e-12 },
  { id: "Cm-244", label: "Cm-244",      dac: 3e-13 },
  { id: "Eu-152", label: "Eu-152",      dac: 4e-8  },
  { id: "Eu-154", label: "Eu-154",      dac: 4e-8  },
];

type Mode = "marssim" | "waste" | "dac";

interface Row {
  id: number;
  nuclideId: string;
  measured: string;
  customLimit: string;
  useCustom: boolean;
  // waste-specific
  truNciG?: string;  // nCi/g for TRU assessment
}

let _nextId = 1;
const newRow = (): Row => ({ id: _nextId++, nuclideId: "", measured: "", customLimit: "", useCustom: false });

function fmtSci(v: number, sig = 3): string {
  if (v === 0) return "0";
  if (!isFinite(v)) return "—";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const mantissa = v / Math.pow(10, exp);
  if (exp === 0) return mantissa.toFixed(sig);
  const supDigits = (n: number) => String(Math.abs(n)).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]).join("");
  return `${mantissa.toFixed(2)}×10${exp < 0 ? "⁻" : ""}${supDigits(exp)}`;
}

function fmtSOF(v: number): string {
  if (!isFinite(v) || v === 0) return "0.000";
  if (v < 0.001) return v.toExponential(3);
  return v.toFixed(4);
}

export default function SumOfFractionsCalculator() {
  const [mode, setMode]         = useState<Mode>("marssim");
  const [rows, setRows]         = useState<Row[]>([newRow(), newRow()]);
  const [facility, setFacility] = useState("");
  const [location, setLocation] = useState("");
  const [surveyDate, setSurveyDate] = useState(new Date().toISOString().slice(0, 10));
  const [surveyor, setSurveyor] = useState("");
  const [surveyUnit, setSurveyUnit] = useState("");
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => { trackCalcUse("sum-of-fractions"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const addRow = () => setRows(prev => [...prev, newRow()]);
  const removeRow = (id: number) => setRows(prev => prev.filter(r => r.id !== id));
  const updateRow = (id: number, patch: Partial<Row>) =>
    setRows(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));

  // ── MARSSIM calculations ───────────────────────────────────────────────────
  const marsRows = rows.map(r => {
    const nuclide = MARSSIM_NUCLIDES.find(n => n.id === r.nuclideId);
    const limit = r.useCustom ? parseFloat(r.customLimit) : nuclide?.dcglW ?? 0;
    const measured = parseFloat(r.measured) || 0;
    const fraction = limit > 0 && measured > 0 ? measured / limit : 0;
    return { ...r, nuclide, limit, measured, fraction };
  });
  const sofMars = marsRows.reduce((s, r) => s + r.fraction, 0);
  const marsPass = sofMars <= 1.0;

  // ── Waste Classification calculations ─────────────────────────────────────
  const wcRows = rows.map(r => {
    const nuclide = WC_NUCLIDES.find(n => n.id === r.nuclideId);
    const measured = parseFloat(r.measured) || 0;  // Ci/m³
    const truNciG = parseFloat(r.truNciG ?? "") || 0;
    const isTRU = nuclide?.isTRU ?? false;
    const isGTCC = isTRU && truNciG > 100;
    const fracA = !isTRU && nuclide?.classA && nuclide.classA > 0 ? measured / nuclide.classA : 0;
    const fracB = !isTRU && nuclide?.classB && nuclide.classB > 0 ? measured / nuclide.classB : 0;
    const fracC = !isTRU && nuclide?.classC && nuclide.classC > 0 ? measured / nuclide.classC : 0;
    return { ...r, nuclide, measured, truNciG, isTRU, isGTCC, fracA, fracB, fracC };
  });

  const sofA = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 1).reduce((s, r) => s + r.fracA, 0);
  // For class B: use B limit if it exists, otherwise A limit (nuclides with only A are included at their A limit for B evaluation)
  const sofB = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 1).reduce((s, r) => {
    const limit = r.nuclide?.classB ?? r.nuclide?.classA;
    return s + (limit && limit > 0 ? r.measured / limit : 0);
  }, 0);
  const sofC_t1 = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 1).reduce((s, r) => {
    const limit = r.nuclide?.classC ?? r.nuclide?.classB ?? r.nuclide?.classA;
    return s + (limit && limit > 0 ? r.measured / limit : 0);
  }, 0);
  const sofC_t2 = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 2).reduce((s, r) => s + r.fracC, 0);
  const hasGTCC = wcRows.some(r => r.isGTCC);

  // Classification determination
  const wcClass = (() => {
    if (hasGTCC) return "GTCC";
    if (sofA <= 1.0 && sofC_t2 <= 1.0) return "A";
    if (sofB <= 1.0 && sofC_t2 <= 1.0) return "B";
    if (sofC_t1 <= 1.0 && sofC_t2 <= 1.0) return "C";
    return "GTCC";
  })();

  // ── DAC / Airborne calculations ────────────────────────────────────────────
  const dacRows = rows.map(r => {
    const nuclide = DAC_NUCLIDES.find(n => n.id === r.nuclideId);
    const limit = r.useCustom ? parseFloat(r.customLimit) : nuclide?.dac ?? 0;
    const measured = parseFloat(r.measured) || 0;
    const fraction = limit > 0 && measured > 0 ? measured / limit : 0;
    return { ...r, nuclide, limit, measured, fraction };
  });
  const sofDac = dacRows.reduce((s, r) => s + r.fraction, 0);
  const dacPass = sofDac <= 1.0;

  const modeLabel: Record<Mode, string> = {
    marssim: "MARSSIM Survey Unit",
    waste:   "Waste Classification",
    dac:     "Mixed Airborne (DAC)",
  };

  const currentSOF = mode === "marssim" ? sofMars : mode === "dac" ? sofDac : sofC_t1 + sofC_t2;
  const currentPass = mode === "marssim" ? marsPass : mode === "dac" ? dacPass : wcClass !== "GTCC";

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Sum of Fractions Calculator — MARSSIM · Waste Class · DAC | Kojie"
        description="Multi-nuclide Sum of Fractions (SOF) calculator for MARSSIM final status surveys, 10 CFR 61.55 waste classification, and mixed airborne DAC per 10 CFR 835.209."
        keywords="sum of fractions nuclear, SOF calculator MARSSIM, multi-nuclide nuclear clearance, sum of fractions DCGL, nuclear decommissioning SOF test, 10 CFR 61 sum of fractions"
        canonical={`${PLATFORM_URL}/sum-of-fractions`}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Sum of Fractions Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Multi-nuclide Sum of Fractions (SOF = Σ C_i/L_i) calculator for MARSSIM FSS clearance, 10 CFR 61.55 waste classification, and mixed airborne DAC calculation per 10 CFR 835.209.",
            "url": "https://kojie.works/kojie-tools/sum-of-fractions",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Sum of Fractions", "item": "https://kojie.works/kojie-tools/sum-of-fractions" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What is the Sum of Fractions rule in MARSSIM?",
                "acceptedAnswer": { "@type": "Answer", "text": "The Sum of Fractions (SOF) rule applies when multiple radionuclides are present in a survey unit. SOF = Σ(C_i / DCGL_W_i), where C_i is the measured concentration of each isotope and DCGL_W_i is its DCGL_W. The survey unit passes clearance only if SOF ≤ 1.0. For a research lab with C-14 and H-3, SOF = (C_C14 / 5,000) + (C_H3 / 15,000). This ensures the combined dose from all isotopes does not exceed the 25 mrem/year limit under 10 CFR 20.1402." }
              },
              {
                "@type": "Question",
                "name": "When does Sum of Fractions apply versus individual isotope DCGLs?",
                "acceptedAnswer": { "@type": "Answer", "text": "Sum of Fractions applies whenever two or more radionuclides with independent dose contributions are present in the same survey unit. If only one isotope is present, individual DCGL comparison is sufficient. When both C-14 and H-3 are present — a common scenario in university and medical research facilities — the SOF test must be applied since both isotopes contribute to the 25 mrem/year dose criterion." }
              }
            ]
          }
        ]}
      />

      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <span className="font-bold">Σ</span>
            Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Sum of Fractions</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Multi-nuclide <strong className="text-foreground">SOF = Σ(C<sub>i</sub> / L<sub>i</sub>)</strong> calculator.
            SOF ≤ 1.0 passes the regulatory criterion.
            Covers MARSSIM final status surveys, 10 CFR 61.55 waste classification (Class A/B/C/GTCC),
            and mixed airborne DAC per 10 CFR 835.209(c).
          </p>
          <button
            onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary"
          >
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} regulatory background
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-2 max-w-3xl">
              <p><strong className="text-foreground">MARSSIM SOF</strong> — When a survey unit contains more than one COPC (constituent of potential concern), no single DCGL_W applies. Instead, each nuclide's measured concentration is divided by its own DCGL_W and the fractions are summed. If SOF ≤ 1.0 the combined dose from all nuclides is within the 25 mrem/yr limit. Reference: NUREG-1575 Rev.1 §4.4.2; NUREG-1757 Vol.2 §5.3.</p>
              <p><strong className="text-foreground">Waste Classification SOF</strong> — 10 CFR 61.55(a)(3): if a waste contains a mixture of nuclides, the sum of fractions of each nuclide's concentration to the applicable class concentration limit must not exceed 1.0 for the waste to qualify at that class. Evaluate Table 1 (short-lived) and Table 2 (long-lived) separately and combine for Class C. TRU nuclides (half-life &gt;5 yr, alpha-emitting) at &gt;100 nCi/g = Greater than Class C (GTCC) regardless of other SOF values.</p>
              <p><strong className="text-foreground">Mixed Airborne (DAC) SOF</strong> — 10 CFR 835.209(c): when more than one radionuclide is present in air, the combined radiological hazard is assessed by summing the ratio of each nuclide's concentration to its DAC. If SOF_DAC &gt; 1.0, the Airborne Radioactivity Area posting threshold and respiratory protection requirements apply to the combined mixture.</p>
            </div>
          )}
        </div>

        {/* Mode selector */}
        <div className="flex flex-wrap gap-2">
          {(["marssim", "waste", "dac"] as Mode[]).map(m => (
            <button
              key={m}
              onClick={() => { setMode(m); setRows([newRow(), newRow()]); }}
              className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                mode === m
                  ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20"
                  : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {m === "marssim" && "① MARSSIM Survey Unit"}
              {m === "waste"   && "② Waste Classification"}
              {m === "dac"     && "③ Mixed Airborne (DAC)"}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-5 gap-6">

          {/* LEFT: inputs (3 cols) */}
          <div className="lg:col-span-3 space-y-5">

            {/* Survey metadata */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-foreground">Survey / Waste Stream Identification</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Facility / Project</label>
                  <input value={facility} onChange={e => setFacility(e.target.value)} placeholder="e.g. KUMC Smith-East Lab"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                    {mode === "marssim" ? "Survey Unit ID" : mode === "waste" ? "Waste Stream / Container" : "Area / Room"}
                  </label>
                  <input value={surveyUnit} onChange={e => setSurveyUnit(e.target.value)}
                    placeholder={mode === "marssim" ? "SU-01" : mode === "waste" ? "Container 4A" : "Room 3017"}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Location / Description</label>
                  <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Level 3, Rm 317"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Date</label>
                  <input type="date" value={surveyDate} onChange={e => setSurveyDate(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Radiological Engineer / HP</label>
                  <input value={surveyor} onChange={e => setSurveyor(e.target.value)} placeholder="Name"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
              </div>
            </div>

            {/* Nuclide rows */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">
                  Nuclide Concentrations
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {mode === "marssim" && "dpm/100cm²"}
                    {mode === "waste"   && "Ci/m³ (or nCi/g for TRU)"}
                    {mode === "dac"     && "μCi/mL"}
                  </span>
                </h2>
                <button onClick={addRow}
                  className="flex items-center gap-1 text-xs text-primary border border-primary/30 px-2.5 py-1.5 rounded-lg hover:bg-primary/10 transition-colors">
                  <Plus className="w-3.5 h-3.5" /> Add nuclide
                </button>
              </div>

              <div className="space-y-2">
                {rows.map((row, idx) => {
                  const mNuclide = mode === "marssim" ? MARSSIM_NUCLIDES.find(n => n.id === row.nuclideId) : null;
                  const wNuclide = mode === "waste"   ? WC_NUCLIDES.find(n => n.id === row.nuclideId) : null;
                  const dNuclide = mode === "dac"     ? DAC_NUCLIDES.find(n => n.id === row.nuclideId) : null;
                  const isTRU = wNuclide?.isTRU ?? false;
                  const autoLimit = mode === "marssim" ? mNuclide?.dcglW : mode === "dac" ? dNuclide?.dac : null;

                  return (
                    <div key={row.id} className="space-y-2 pb-3 border-b border-border/40 last:border-0 last:pb-0">
                      <div className="flex gap-2 items-center">
                        <span className="text-[10px] font-mono text-muted-foreground w-5 text-right shrink-0">{idx + 1}</span>
                        {/* Nuclide selector */}
                        <div className="relative flex-1 min-w-0">
                          <select
                            value={row.nuclideId}
                            onChange={e => updateRow(row.id, { nuclideId: e.target.value, useCustom: false })}
                            className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground appearance-none pr-7"
                          >
                            <option value="">— Select nuclide —</option>
                            {mode === "marssim" && MARSSIM_NUCLIDES.map(n => (
                              <option key={n.id} value={n.id}>{n.label} (DCGL_W: {n.dcglW.toLocaleString()} dpm/100cm²)</option>
                            ))}
                            {mode === "waste" && (
                              <>
                                <optgroup label="── Table 1: Short-Lived">
                                  {WC_NUCLIDES.filter(n => n.table === 1).map(n => (
                                    <option key={n.id} value={n.id}>{n.label}</option>
                                  ))}
                                </optgroup>
                                <optgroup label="── Table 2: Long-Lived / TRU">
                                  {WC_NUCLIDES.filter(n => n.table === 2).map(n => (
                                    <option key={n.id} value={n.id}>{n.label}{n.isTRU ? " [TRU]" : ""}</option>
                                  ))}
                                </optgroup>
                              </>
                            )}
                            {mode === "dac" && DAC_NUCLIDES.map(n => (
                              <option key={n.id} value={n.id}>{n.label} (DAC: {fmtSci(n.dac)} μCi/mL)</option>
                            ))}
                          </select>
                          <ChevronDown className="absolute right-2 top-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                        </div>

                        {/* Measured value */}
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.measured}
                          onChange={e => updateRow(row.id, { measured: e.target.value })}
                          placeholder="Measured"
                          className="w-28 shrink-0 bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                        />

                        {rows.length > 1 && (
                          <button onClick={() => removeRow(row.id)} className="text-muted-foreground hover:text-destructive transition-colors shrink-0">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Auto-limit display or custom override */}
                      {row.nuclideId && (mode === "marssim" || mode === "dac") && (
                        <div className="flex items-center gap-3 ml-7 text-[10px]">
                          {!row.useCustom && autoLimit != null && (
                            <span className="text-muted-foreground">
                              {mode === "marssim" ? `DCGL_W = ${autoLimit.toLocaleString()} dpm/100cm²` : `DAC = ${fmtSci(autoLimit)} μCi/mL`}
                            </span>
                          )}
                          <button onClick={() => updateRow(row.id, { useCustom: !row.useCustom })}
                            className="text-primary/60 hover:text-primary underline underline-offset-2">
                            {row.useCustom ? "← use reference" : "override limit"}
                          </button>
                          {row.useCustom && (
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={row.customLimit}
                              onChange={e => updateRow(row.id, { customLimit: e.target.value })}
                              placeholder={`Site-specific ${mode === "marssim" ? "DCGL_W" : "DAC"}`}
                              className="w-40 bg-background/60 border border-primary/40 rounded px-2 py-1 text-xs text-foreground"
                            />
                          )}
                        </div>
                      )}

                      {/* Waste-specific: TRU nCi/g and limits display */}
                      {mode === "waste" && row.nuclideId && (
                        <div className="ml-7 space-y-1">
                          {isTRU ? (
                            <div className="flex items-center gap-3 text-[10px]">
                              <span className="text-red-400 font-bold">TRU — assess nCi/g:</span>
                              <input
                                type="number" step="any" min="0"
                                value={row.truNciG ?? ""}
                                onChange={e => updateRow(row.id, { truNciG: e.target.value })}
                                placeholder="nCi/g"
                                className="w-24 bg-background/60 border border-red-500/30 rounded px-2 py-1 text-xs text-foreground"
                              />
                              <span className="text-muted-foreground">&gt;100 nCi/g → GTCC</span>
                            </div>
                          ) : wNuclide && (
                            <div className="flex flex-wrap gap-4 text-[10px] text-muted-foreground">
                              {wNuclide.classA != null && <span>Class A limit: {wNuclide.classA} Ci/m³</span>}
                              {wNuclide.classB != null && <span>Class B limit: {wNuclide.classB} Ci/m³</span>}
                              {wNuclide.classC != null && <span>Class C limit: {wNuclide.classC} Ci/m³</span>}
                              {wNuclide.table === 2 && <span className="text-yellow-400/80">Table 2 (long-lived)</span>}
                            </div>
                          )}
                          {wNuclide?.note && (
                            <p className="text-[10px] text-muted-foreground/60 leading-relaxed">{wNuclide.note}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-[10px] text-muted-foreground">
                {mode === "marssim" && "Enter measured concentrations in dpm/100cm². DCGL_W values are generic NUREG-1757 values — use site-specific values when approved by RSO/NRC."}
                {mode === "waste"   && "Enter concentrations in Ci/m³. For TRU nuclides, enter nCi/g. SOF is computed for Table 1 and Table 2 nuclides separately."}
                {mode === "dac"     && "Enter measured air concentrations in μCi/mL. DAC values from 10 CFR 835 Appendix A (most restrictive form)."}
              </p>
            </div>
          </div>

          {/* RIGHT: results (2 cols) */}
          <div className="lg:col-span-2 space-y-4">

            {/* Primary SOF result */}
            <div className={`rounded-2xl border p-5 space-y-4 ${
              !currentPass ? "bg-red-500/10 border-red-500/30" : "bg-primary/10 border-primary/30"
            }`}>
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                {mode === "marssim" ? "MARSSIM SOF = Σ(C / DCGL_W)"
                  : mode === "dac" ? "DAC SOF = Σ(C / DAC)"
                  : "Waste Classification"}
              </p>

              {mode !== "waste" && (
                <>
                  <p className="text-5xl font-display font-bold text-foreground">{fmtSOF(currentSOF)}</p>
                  <div className="h-3 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${currentSOF > 1 ? "bg-red-500" : currentSOF > 0.75 ? "bg-yellow-500" : "bg-primary"}`}
                      style={{ width: `${Math.min(currentSOF * 100, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>0</span><span>0.5</span><span>1.0 LIMIT</span>
                  </div>
                  <div className={`flex items-center gap-2 text-sm font-bold ${currentPass ? "text-primary" : "text-red-400"}`}>
                    {currentPass
                      ? <><CheckCircle2 className="w-4 h-4" /> PASS — SOF ≤ 1.0</>
                      : <><AlertTriangle className="w-4 h-4" /> FAIL — SOF &gt; 1.0</>
                    }
                  </div>
                </>
              )}

              {/* Waste classification detail */}
              {mode === "waste" && (
                <div className="space-y-3">
                  <div className={`text-3xl font-display font-bold ${
                    wcClass === "A" ? "text-primary"
                    : wcClass === "B" ? "text-yellow-400"
                    : wcClass === "C" ? "text-orange-400"
                    : "text-red-400"
                  }`}>
                    Class {wcClass}
                  </div>
                  {hasGTCC && (
                    <div className="flex items-center gap-2 text-xs text-red-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      TRU nuclide(s) exceed 100 nCi/g → GTCC. Cannot be near-surface disposed.
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs">
                    {[
                      { label: "Table 1 SOF (Class A)",  val: sofA,   pass: sofA <= 1.0,    note: "Short-lived at Class A limits" },
                      { label: "Table 1 SOF (Class B)",  val: sofB,   pass: sofB <= 1.0,    note: "Short-lived at Class B limits" },
                      { label: "Table 1 SOF (Class C)",  val: sofC_t1,pass: sofC_t1 <= 1.0, note: "Short-lived at Class C limits" },
                      { label: "Table 2 SOF (Class C)",  val: sofC_t2,pass: sofC_t2 <= 1.0, note: "Long-lived at Class C limits" },
                    ].map(s => (
                      <div key={s.label} className="flex items-center justify-between gap-2 bg-background/30 rounded-lg px-3 py-2">
                        <div>
                          <p className="font-mono text-foreground">{s.label}</p>
                          <p className="text-[10px] text-muted-foreground">{s.note}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`font-mono font-bold ${s.val > 0 ? (s.pass ? "text-primary" : "text-red-400") : "text-muted-foreground"}`}>
                            {fmtSOF(s.val)}
                          </p>
                          <p className={`text-[10px] font-bold ${s.pass ? "text-primary" : "text-red-400"}`}>
                            {s.val > 0 ? (s.pass ? "PASS" : "FAIL") : "—"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Per-nuclide fractions */}
            <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-foreground">Individual Fractions</h3>
              <div className="space-y-2">
                {(mode === "marssim" ? marsRows : mode === "dac" ? dacRows : wcRows).map((r: any, idx) => {
                  const frac = mode === "marssim" ? r.fraction : mode === "dac" ? r.fraction : Math.max(r.fracA, r.fracB, r.fracC);
                  const nuclideLabel = r.nuclideId || `Row ${idx + 1}`;
                  const hasValue = r.measured > 0 && (r.nuclideId || r.useCustom);
                  return (
                    <div key={r.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className={`font-mono ${r.nuclideId ? "text-foreground" : "text-muted-foreground"}`}>
                          {nuclideLabel}
                        </span>
                        <span className={`font-mono font-bold ${frac > 1 ? "text-red-400" : frac > 0.5 ? "text-yellow-400" : frac > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                          {hasValue ? fmtSOF(frac) : "—"}
                        </span>
                      </div>
                      {hasValue && frac > 0 && (
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${frac > 1 ? "bg-red-500" : frac > 0.5 ? "bg-yellow-500" : "bg-primary"}`}
                            style={{ width: `${Math.min(frac * 100, 100)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {mode !== "waste" && (
                <div className="border-t border-border pt-3 flex justify-between items-center text-sm">
                  <span className="font-bold text-foreground">TOTAL SOF</span>
                  <span className={`font-display font-bold text-lg ${!currentPass ? "text-red-400" : currentSOF > 0.75 ? "text-yellow-400" : "text-primary"}`}>
                    {fmtSOF(currentSOF)}
                  </span>
                </div>
              )}
            </div>

            {/* Regulatory note */}
            <div className="bg-card border border-border rounded-xl p-3 text-[10px] text-muted-foreground space-y-1">
              {mode === "marssim" && <>
                <p className="font-bold text-foreground text-xs">NUREG-1575 Rev.1 §4.4.2</p>
                <p>SOF = Σ(C<sub>i</sub>/DCGL_W<sub>i</sub>) ≤ 1.0 required for survey unit to satisfy the 25 mrem/yr criterion when multiple COPCs are present.</p>
                <p className="mt-1">DCGL_W values shown are generic NUREG-1757 values. Site-specific values (from RESRAD or NRC-approved derivation) take precedence.</p>
              </>}
              {mode === "waste" && <>
                <p className="font-bold text-foreground text-xs">10 CFR 61.55(a)(2)(iii) and (a)(3)</p>
                <p>Evaluate Table 1 and Table 2 nuclides separately. If the sum of fractions for any nuclide class exceeds 1.0 at Class C, the waste is Greater than Class C (GTCC) and must go to a deep geologic repository.</p>
                <p className="mt-1">TRU rule: 10 CFR 61.55(a)(2)(iv) — alpha-emitting transuranic nuclides with T½ &gt; 5 yr at &gt;100 nCi/g = GTCC regardless of concentration limits.</p>
              </>}
              {mode === "dac" && <>
                <p className="font-bold text-foreground text-xs">10 CFR 835.209(c)</p>
                <p>For mixed airborne contamination, SOF_DAC = Σ(C<sub>i</sub>/DAC<sub>i</sub>) is used to assess combined radiological hazard. SOF_DAC ≥ 1.0 → combined exposure equals 1 ALI for a full working year.</p>
                <p className="mt-1">SOF_DAC ≥ 0.1 → Airborne Radioactivity Area posting threshold (10 CFR 835.603(d)).</p>
              </>}
            </div>
          </div>
        </div>

        {/* Printable Report */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">SOF Report</h2>
              <span className="text-xs text-muted-foreground font-mono">{modeLabel[mode]}</span>
            </div>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-3 py-2 rounded-lg font-bold hover:bg-primary/90 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
          </div>

          <div className="border border-border rounded-xl overflow-hidden text-xs">
            <div className="bg-muted/30 px-4 py-3 border-b border-border grid grid-cols-2 gap-x-8 gap-y-1">
              <div className="col-span-2 text-sm font-bold text-foreground mb-1">
                SUM OF FRACTIONS REPORT — {modeLabel[mode].toUpperCase()}
              </div>
              {[
                ["Facility / Project", facility || "—"],
                [mode === "marssim" ? "Survey Unit" : mode === "waste" ? "Waste Stream" : "Area", surveyUnit || "—"],
                ["Location / Description", location || "—"],
                ["Date", surveyDate],
                ["Radiological Engineer / HP", surveyor || "—"],
                ["Regulatory Basis", mode === "marssim" ? "NUREG-1575 Rev.1 §4.4.2; NUREG-1757 Vol.2" : mode === "waste" ? "10 CFR 61.55(a)(2)(iii), (a)(3)" : "10 CFR 835.209(c)"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-muted-foreground w-44 shrink-0">{k}:</span>
                  <span className="text-foreground font-medium">{v}</span>
                </div>
              ))}
            </div>

            {/* Nuclide table in report */}
            <div className="px-4 py-3 border-b border-border">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left font-mono text-muted-foreground pb-1.5 uppercase tracking-wide text-[9px] pr-4">Nuclide</th>
                    <th className="text-right font-mono text-muted-foreground pb-1.5 uppercase tracking-wide text-[9px] pr-4">Measured</th>
                    <th className="text-right font-mono text-muted-foreground pb-1.5 uppercase tracking-wide text-[9px] pr-4">Limit</th>
                    <th className="text-right font-mono text-muted-foreground pb-1.5 uppercase tracking-wide text-[9px]">Fraction (C/L)</th>
                  </tr>
                </thead>
                <tbody>
                  {(mode === "marssim" ? marsRows : mode === "dac" ? dacRows : wcRows).map((r: any) => {
                    const frac = mode === "marssim" ? r.fraction : mode === "dac" ? r.fraction : r.fracC;
                    const limitStr = mode === "marssim" ? (r.limit > 0 ? `${r.limit.toLocaleString()} dpm/100cm²` : "—")
                      : mode === "dac" ? (r.limit > 0 ? `${fmtSci(r.limit)} μCi/mL` : "—")
                      : r.isTRU ? `${r.truNciG || "—"} nCi/g (TRU: 100 nCi/g limit)` : `${r.nuclide?.classC ?? "—"} Ci/m³`;
                    return (
                      <tr key={r.id} className="border-b border-border/30">
                        <td className="py-1.5 pr-4 text-foreground font-medium">{r.nuclideId || "—"}</td>
                        <td className="py-1.5 pr-4 text-right font-mono">{r.measured > 0 ? r.measured : "—"}</td>
                        <td className="py-1.5 pr-4 text-right font-mono">{limitStr}</td>
                        <td className={`py-1.5 text-right font-mono font-bold ${frac > 1 ? "text-red-400" : "text-foreground"}`}>
                          {r.measured > 0 && r.nuclideId ? fmtSOF(frac) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border font-bold">
                    <td className="pt-2 text-foreground" colSpan={3}>
                      {mode === "waste" ? "Classification Result" : "TOTAL SOF = Σ(C/L)"}
                    </td>
                    <td className={`pt-2 text-right font-mono text-lg ${!currentPass ? "text-red-400" : "text-primary"}`}>
                      {mode === "waste" ? `Class ${wcClass}` : fmtSOF(currentSOF)}
                    </td>
                  </tr>
                  {mode !== "waste" && (
                    <tr>
                      <td colSpan={4} className={`pt-1 text-right text-xs font-bold ${currentPass ? "text-primary" : "text-red-400"}`}>
                        {currentPass ? "✓ PASS — SOF ≤ 1.0" : "✗ FAIL — SOF > 1.0"}
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>

            {/* Signature block */}
            <div className="px-4 py-3 grid grid-cols-3 gap-6 text-[11px]">
              {["Radiological Engineer / Date", "RP Supervisor Review / Date", "RSO Approval / Date"].map(label => (
                <div key={label} className="space-y-4">
                  <p className="text-muted-foreground">{label}:</p>
                  <div className="border-b border-border pt-6" />
                </div>
              ))}
            </div>
          </div>

          <p className="text-[10px] text-muted-foreground">
            Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()}
            <br />
            Reference values are generic. Verify against site-specific approved DCGLs, 10 CFR 61.55 current edition, and 10 CFR 835 Appendix A before use in official records.
          </p>
        </div>

        <FailCTA
          show={mode === "marssim" && sofMars > 1.0}
          context="The Sum of Fractions exceeds 1.0 — this survey unit fails MARSSIM clearance. Each contributing isotope must be remediated until Σ(C_i/DCGL_W_i) ≤ 1.0."
        />
        <CalcLeadCapture hasResult={rows.some(r => r.measured !== "")} source="sum-of-fractions" />
      </div>
    </div>
  );
}
