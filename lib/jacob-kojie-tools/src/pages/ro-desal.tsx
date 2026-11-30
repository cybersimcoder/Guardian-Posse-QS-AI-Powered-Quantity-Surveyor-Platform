import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, RotateCcw, Droplets } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ─────────────────────────────────────────────────────────────────────────────
// RO Desalination Plant Sizing & LCOW Calculator
// Math grounded in:
//   • DOW/DuPont FilmTec Reverse Osmosis Membrane Technical Manual (Form 609-00071)
//   • Van't Hoff osmotic pressure approximation for NaCl-dominant water:
//       π (bar) ≈ i · (TDS(g/L)/MW_NaCl) · R · T · φ    [≈ 0.79 bar per g/L at 25 °C]
//   • Specific Energy Consumption (SEC) per Stover (2007), Voutchkov (2018):
//       SEC = (Qf·Pf − Qc·Pc·η_erd) / (η_pump · Qp)     kWh/m³ permeate
//   • LCOW levelized: CRF · CAPEX + Σ OPEX / annual production
// All formulas client-side; no API calls. Educational/conceptual scoping
// tool — final plant design requires membrane projection software (WAVE,
// IMSDesign, ROSA) plus a hydraulics/chemistry review.
// ─────────────────────────────────────────────────────────────────────────────

type FeedSource = "seawater" | "brackish" | "wastewater";
type ERDType = "none" | "pelton" | "px";

interface SourcePreset {
  label: string;
  tdsDefault: number;          // mg/L
  recoveryDefault: number;     // fraction
  recoveryMax: number;         // fraction — scaling/osmotic ceiling
  ndpDefault: number;          // bar — net driving pressure target
  capexPerM3Day: number;       // USD per m³/day installed capacity (turnkey)
  membraneType: "SW" | "BW";
}

const SOURCES: Record<FeedSource, SourcePreset> = {
  seawater:   { label: "Seawater (open intake)",       tdsDefault: 35000, recoveryDefault: 0.45, recoveryMax: 0.55, ndpDefault: 25, capexPerM3Day: 1600, membraneType: "SW" },
  brackish:   { label: "Brackish well / inland",        tdsDefault: 3000,  recoveryDefault: 0.80, recoveryMax: 0.88, ndpDefault: 8,  capexPerM3Day: 700,  membraneType: "BW" },
  wastewater: { label: "Municipal wastewater (reuse)",  tdsDefault: 1200,  recoveryDefault: 0.75, recoveryMax: 0.85, ndpDefault: 6,  capexPerM3Day: 900,  membraneType: "BW" },
};

// Representative 8040 spiral-wound elements (public spec sheets)
interface MembraneSpec {
  id: string;
  label: string;
  type: "SW" | "BW";
  permeateFlowM3Day: number;   // nominal test flow
  saltRejection: number;       // fraction
  maxPressureBar: number;
  unitCostUSD: number;
}
const MEMBRANES: MembraneSpec[] = [
  { id: "swro-440i", label: "SWRO 8040 high-flow (≈ DuPont SW30HRLE-440i)", type: "SW", permeateFlowM3Day: 31.0, saltRejection: 0.9975, maxPressureBar: 83, unitCostUSD: 650 },
  { id: "swro-400",  label: "SWRO 8040 standard (≈ Hydranautics SWC5)",      type: "SW", permeateFlowM3Day: 28.0, saltRejection: 0.9980, maxPressureBar: 83, unitCostUSD: 580 },
  { id: "bwro-440",  label: "BWRO 8040 high-flow (≈ DuPont BW30HR-440)",     type: "BW", permeateFlowM3Day: 48.0, saltRejection: 0.9950, maxPressureBar: 41, unitCostUSD: 380 },
  { id: "bwro-400",  label: "BWRO 8040 standard (≈ Hydranautics ESPA2)",     type: "BW", permeateFlowM3Day: 41.6, saltRejection: 0.9930, maxPressureBar: 41, unitCostUSD: 320 },
];

const ERD_PRESETS: Record<ERDType, { label: string; eff: number; note: string }> = {
  none:   { label: "None",                              eff: 0,    note: "Brackish water plants often omit ERDs — low feed pressure makes payback marginal." },
  pelton: { label: "Pelton wheel turbine",              eff: 0.85, note: "Older / mid-size SWRO; ~85% transfer efficiency." },
  px:     { label: "Isobaric pressure exchanger (PX)",  eff: 0.96, note: "ERI PX / Flowserve DWEER class — dominant on modern SWRO; 95–97% transfer." },
};

// ── Math helpers ──────────────────────────────────────────────────────────────
// Osmotic pressure for NaCl-dominant water, van't Hoff with activity correction:
//   π = i · (TDS_gL / MW_NaCl) · R · T · φ
//   i = 2, MW = 58.44 g/mol, R = 0.08314 L·bar/mol·K, φ ≈ 0.93 (seawater activity)
//   →  coefficient = 2/58.44 · 0.08314 · 0.93 ≈ 0.00265 bar / (g/L · K)
// Reality check: 35 g/L at 293 K → ≈ 27.2 bar (matches Voutchkov 2018 ~28 bar
// and FilmTec rule-of-thumb 0.77–0.80 bar per g/L at 25 °C).
function osmoticPressureBar(tds_mgL: number, T_C: number): number {
  const tds_gL = tds_mgL / 1000;
  const T_K = T_C + 273.15;
  return 0.00265 * tds_gL * T_K;
}

// Temperature correction factor (TCF) for membrane flux — FilmTec form:
// TCF ≈ exp(2640 · (1/298 − 1/T_K))  → 1.0 @ 25 °C
function tempCorrection(T_C: number): number {
  const T_K = T_C + 273.15;
  return Math.exp(2640 * (1 / 298 - 1 / T_K));
}

interface SizingResult {
  // Flows (m³/h)
  Qp_m3h: number;
  Qf_m3h: number;
  Qc_m3h: number;
  // Concentrations
  permeateTDS_mgL: number;
  concentrateTDS_mgL: number;
  concFactor: number;
  // Pressures (bar)
  piFeed: number;
  piConc: number;
  piAvg: number;
  ndp: number;
  feedPressure: number;
  // Membrane count
  elementFluxRatio: number; // actual / nominal at test
  elementsNeeded: number;
  vessels: number;
  // Energy
  hydraulicPowerKW: number;
  netElectricalKW: number;
  sec_kWhPerM3: number;
  erdSavingsKW: number;
  // CAPEX/OPEX
  capexPlantUSD: number;
  capexMembraneUSD: number;
  capexTotalUSD: number;
  annualEnergyUSD: number;
  annualMembraneUSD: number;
  annualChemUSD: number;
  annualLaborUSD: number;
  annualOMUSD: number;
  annualProductionM3: number;
  crf: number;
  lcowPerM3: number;
  lcowPer1000gal: number;
  // Warnings
  warnings: string[];
}

function computeSizing(args: {
  source: FeedSource;
  feedTDS: number;            // mg/L
  feedTempC: number;          // °C
  permeateTargetM3Day: number;
  recovery: number;           // fraction
  membrane: MembraneSpec;
  erd: ERDType;
  pumpEff: number;            // fraction
  electricityUSDperKWh: number;
  capexPerM3DayUSD: number;
  membraneLifeYears: number;
  chemUSDperM3: number;
  laborUSDperM3: number;
  plantLifeYears: number;
  discountRate: number;       // fraction
  uptime: number;             // fraction (hours/year ÷ 8760)
}): SizingResult {
  const warnings: string[] = [];
  const src = SOURCES[args.source];

  const Qp_m3h = args.permeateTargetM3Day / 24;
  const Qf_m3h = Qp_m3h / Math.max(args.recovery, 0.01);
  const Qc_m3h = Qf_m3h - Qp_m3h;

  const concFactor = 1 / Math.max(1 - args.recovery, 0.01);
  const concentrateTDS_mgL = args.feedTDS * concFactor;
  const permeateTDS_mgL = args.feedTDS * (1 - args.membrane.saltRejection);

  const piFeed = osmoticPressureBar(args.feedTDS, args.feedTempC);
  const piConc = osmoticPressureBar(concentrateTDS_mgL, args.feedTempC);
  const piAvg = (piFeed + piConc) / 2;

  // Net driving pressure — preset by source, then sanity-check it covers
  // average osmotic pressure with margin (NDP ≥ ~10 bar above π_avg typical).
  const ndp = src.ndpDefault;
  const feedPressure = piAvg + ndp;

  if (args.recovery > src.recoveryMax) {
    warnings.push(`Recovery ${(args.recovery * 100).toFixed(0)}% exceeds typical ceiling ${(src.recoveryMax * 100).toFixed(0)}% for ${src.label.toLowerCase()} — scaling/osmotic limits likely.`);
  }
  if (feedPressure > args.membrane.maxPressureBar) {
    warnings.push(`Required feed pressure ${feedPressure.toFixed(0)} bar exceeds membrane max ${args.membrane.maxPressureBar} bar. Reduce recovery or split into two passes.`);
  }
  if (args.membrane.type !== src.membraneType) {
    warnings.push(`Membrane type (${args.membrane.type}) doesn't match source (${src.membraneType}). Pick a ${src.membraneType === "SW" ? "SWRO" : "BWRO"} element.`);
  }
  if (permeateTDS_mgL > 500) {
    warnings.push(`Permeate ${permeateTDS_mgL.toFixed(0)} mg/L exceeds WHO 500 mg/L potable target. Consider second-pass RO or higher-rejection membrane.`);
  }

  // Element count — derate nominal flow by temperature & average net flux,
  // assume each element averages ~80% of nominal in a real array.
  const tcf = tempCorrection(args.feedTempC);
  const nominalPerElement = args.membrane.permeateFlowM3Day * tcf * 0.80;
  const elementsNeeded = Math.ceil(args.permeateTargetM3Day / Math.max(nominalPerElement, 0.1));
  const elementFluxRatio = args.permeateTargetM3Day / (elementsNeeded * args.membrane.permeateFlowM3Day);
  const vessels = Math.ceil(elementsNeeded / 7); // 7-element pressure vessel standard

  // Energy — convert bar·(m³/h) to kW: 1 bar · 1 m³/h = 0.02778 kW (hydraulic)
  const BAR_M3H_TO_KW = 1 / 36;
  const hydraulicPowerKW = (Qf_m3h * feedPressure) * BAR_M3H_TO_KW;
  // ERD recovers Qc × (Pf − ~3 bar piping loss) × η_erd
  const erdInletPressure = Math.max(feedPressure - 3, 0);
  const erdSavingsKW = (Qc_m3h * erdInletPressure * ERD_PRESETS[args.erd].eff) * BAR_M3H_TO_KW;
  const netShaftKW = Math.max(hydraulicPowerKW - erdSavingsKW, 0.01);
  const netElectricalKW = netShaftKW / Math.max(args.pumpEff, 0.1);
  const sec_kWhPerM3 = netElectricalKW / Math.max(Qp_m3h, 0.001);

  // CAPEX
  const capexPlantUSD = args.capexPerM3DayUSD * args.permeateTargetM3Day;
  const capexMembraneUSD = elementsNeeded * args.membrane.unitCostUSD;
  const capexTotalUSD = capexPlantUSD + capexMembraneUSD;

  // OPEX
  const hoursPerYear = 8760 * args.uptime;
  const annualEnergyKWh = netElectricalKW * hoursPerYear;
  const annualEnergyUSD = annualEnergyKWh * args.electricityUSDperKWh;
  const annualMembraneUSD = capexMembraneUSD / Math.max(args.membraneLifeYears, 1);
  const annualProductionM3 = args.permeateTargetM3Day * 365 * args.uptime;
  const annualChemUSD = annualProductionM3 * args.chemUSDperM3;
  const annualLaborUSD = annualProductionM3 * args.laborUSDperM3;
  const annualOMUSD = annualEnergyUSD + annualMembraneUSD + annualChemUSD + annualLaborUSD;

  // Capital Recovery Factor
  const r = args.discountRate;
  const n = args.plantLifeYears;
  const crf = r > 0
    ? (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1)
    : 1 / n;

  const lcowPerM3 = (capexTotalUSD * crf + annualOMUSD) / Math.max(annualProductionM3, 1);
  const lcowPer1000gal = lcowPerM3 * 3.78541; // 1 m³ = 264.172 gal → ×1000/264.172 = ×3.78541

  return {
    Qp_m3h, Qf_m3h, Qc_m3h,
    permeateTDS_mgL, concentrateTDS_mgL, concFactor,
    piFeed, piConc, piAvg, ndp, feedPressure,
    elementFluxRatio, elementsNeeded, vessels,
    hydraulicPowerKW, netElectricalKW, sec_kWhPerM3, erdSavingsKW,
    capexPlantUSD, capexMembraneUSD, capexTotalUSD,
    annualEnergyUSD, annualMembraneUSD, annualChemUSD, annualLaborUSD,
    annualOMUSD, annualProductionM3, crf,
    lcowPerM3, lcowPer1000gal,
    warnings,
  };
}

function fmtUSD(v: number, digits = 0): string {
  return "$" + v.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export default function RoDesal() {
  useEffect(() => { trackCalcUse("ro-desal"); }, []);

  const [source, setSource] = useState<FeedSource>("seawater");
  const [feedTDS, setFeedTDS] = useState(SOURCES.seawater.tdsDefault);
  const [feedTempC, setFeedTempC] = useState(20);
  const [permeateTarget, setPermeateTarget] = useState(10000); // m³/day
  const [recovery, setRecovery] = useState(SOURCES.seawater.recoveryDefault);
  const [membraneId, setMembraneId] = useState<string>("swro-440i");
  const [erd, setErd] = useState<ERDType>("px");
  const [pumpEff, setPumpEff] = useState(0.82);
  const [elecPrice, setElecPrice] = useState(0.10);
  const [capexPerM3Day, setCapexPerM3Day] = useState(SOURCES.seawater.capexPerM3Day);
  const [membraneLife, setMembraneLife] = useState(5);
  const [chemPerM3, setChemPerM3] = useState(0.04);
  const [laborPerM3, setLaborPerM3] = useState(0.05);
  const [plantLife, setPlantLife] = useState(25);
  const [discountRate, setDiscountRate] = useState(0.08);
  const [uptime, setUptime] = useState(0.92);

  const [formulaOpen, setFormulaOpen] = useState(false);

  // Apply source preset on change
  function handleSourceChange(s: FeedSource) {
    setSource(s);
    const preset = SOURCES[s];
    setFeedTDS(preset.tdsDefault);
    setRecovery(preset.recoveryDefault);
    setCapexPerM3Day(preset.capexPerM3Day);
    // Auto-swap to a matching membrane
    const m = MEMBRANES.find(x => x.type === preset.membraneType);
    if (m) setMembraneId(m.id);
    if (s === "seawater") setErd("px"); else setErd("none");
  }

  const membrane = useMemo(
    () => MEMBRANES.find(m => m.id === membraneId) ?? MEMBRANES[0],
    [membraneId]
  );

  const result = useMemo(() => computeSizing({
    source, feedTDS, feedTempC, permeateTargetM3Day: permeateTarget, recovery,
    membrane, erd, pumpEff, electricityUSDperKWh: elecPrice,
    capexPerM3DayUSD: capexPerM3Day, membraneLifeYears: membraneLife,
    chemUSDperM3: chemPerM3, laborUSDperM3: laborPerM3,
    plantLifeYears: plantLife, discountRate, uptime,
  }), [source, feedTDS, feedTempC, permeateTarget, recovery, membrane, erd, pumpEff, elecPrice, capexPerM3Day, membraneLife, chemPerM3, laborPerM3, plantLife, discountRate, uptime]);

  function handleReset() {
    handleSourceChange("seawater");
    setFeedTempC(20); setPermeateTarget(10000);
    setPumpEff(0.82); setElecPrice(0.10);
    setMembraneLife(5); setChemPerM3(0.04); setLaborPerM3(0.05);
    setPlantLife(25); setDiscountRate(0.08); setUptime(0.92);
  }

  const secBand =
    result.sec_kWhPerM3 < 3 ? "text-green-400" :
    result.sec_kWhPerM3 < 5 ? "text-primary" :
    result.sec_kWhPerM3 < 8 ? "text-yellow-400" : "text-red-400";

  const lcowBand =
    result.lcowPerM3 < 0.5 ? "text-green-400" :
    result.lcowPerM3 < 1.0 ? "text-primary" :
    result.lcowPerM3 < 2.0 ? "text-yellow-400" : "text-red-400";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold uppercase flex items-center gap-3">
            <Droplets className="w-7 h-7 text-primary" />
            RO Desalination Plant Sizer
          </h1>
          <p className="text-muted-foreground font-mono text-sm mt-1 border-l-2 border-primary pl-3">
            Seawater · brackish · reuse — feed-to-LCOW with osmotic, energy recovery &amp; element count
          </p>
        </div>
        <button onClick={handleReset} className="mt-1 flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground border border-border/50 rounded-lg px-2.5 py-1.5 hover:bg-card transition-colors shrink-0">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* ── Inputs ── */}
        <div className="lg:col-span-4 space-y-5">
          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Feed Water</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Source</Label>
                <Select value={source} onValueChange={v => handleSourceChange(v as FeedSource)}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SOURCES).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="font-mono">{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Feed TDS (mg/L)</Label>
                <Input type="number" min={100} step={100} value={feedTDS} onChange={e => setFeedTDS(+e.target.value)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">SW ≈ 32,000–40,000 · BW ≈ 1,000–10,000</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Feed Temperature (°C)</Label>
                <Input type="number" min={5} max={45} step={1} value={feedTempC} onChange={e => setFeedTempC(+e.target.value)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">Cold water → lower flux (TCF). FilmTec normalized to 25 °C.</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Plant Sizing</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Permeate Target (m³/day)</Label>
                <Input type="number" min={10} step={100} value={permeateTarget} onChange={e => setPermeateTarget(+e.target.value)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">10,000 m³/d ≈ 2.64 MGD — small municipal</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">System Recovery (%)</Label>
                <Input type="number" min={10} max={90} step={1} value={Math.round(recovery * 100)} onChange={e => setRecovery(+e.target.value / 100)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">SW ≈ 40–50% · BW ≈ 75–85% · Reuse ≈ 70–85%</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Membrane Element</Label>
                <Select value={membraneId} onValueChange={setMembraneId}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MEMBRANES.map(m => (
                      <SelectItem key={m.id} value={m.id} className="font-mono">{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Energy &amp; Costs</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Energy Recovery Device</Label>
                <Select value={erd} onValueChange={v => setErd(v as ERDType)}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(ERD_PRESETS).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="font-mono">{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground font-mono">{ERD_PRESETS[erd].note}</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">High-Pressure Pump Efficiency</Label>
                <Input type="number" min={0.4} max={0.95} step={0.01} value={pumpEff} onChange={e => setPumpEff(+e.target.value)} className="font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Electricity Price ($/kWh)</Label>
                <Input type="number" min={0.01} step={0.01} value={elecPrice} onChange={e => setElecPrice(+e.target.value)} className="font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Plant CAPEX ($/m³·day capacity)</Label>
                <Input type="number" min={100} step={50} value={capexPerM3Day} onChange={e => setCapexPerM3Day(+e.target.value)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">Turnkey: SW $1,400–2,000 · BW $600–900 · Reuse $700–1,100</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Membrane Life (yr)</Label>
                  <Input type="number" min={2} max={10} step={1} value={membraneLife} onChange={e => setMembraneLife(+e.target.value)} className="font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Uptime</Label>
                  <Input type="number" min={0.5} max={1} step={0.01} value={uptime} onChange={e => setUptime(+e.target.value)} className="font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Chem ($/m³)</Label>
                  <Input type="number" min={0} step={0.01} value={chemPerM3} onChange={e => setChemPerM3(+e.target.value)} className="font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Labor ($/m³)</Label>
                  <Input type="number" min={0} step={0.01} value={laborPerM3} onChange={e => setLaborPerM3(+e.target.value)} className="font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Plant Life (yr)</Label>
                  <Input type="number" min={10} max={40} step={1} value={plantLife} onChange={e => setPlantLife(+e.target.value)} className="font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Discount Rate</Label>
                  <Input type="number" min={0} max={0.2} step={0.01} value={discountRate} onChange={e => setDiscountRate(+e.target.value)} className="font-mono" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── Results ── */}
        <div className="lg:col-span-8 space-y-5">

          {/* Warnings */}
          {result.warnings.map((w, i) => (
            <Card key={i} className="border-yellow-500/40 bg-yellow-500/5">
              <CardContent className="pt-5">
                <div className="flex items-start gap-2 text-yellow-400 font-mono text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="text-xs">{w}</div>
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Headline metrics */}
          <div className="grid grid-cols-2 gap-4">
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="pt-5 text-center">
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Specific Energy</p>
                <p className={`text-4xl font-mono font-bold ${secBand}`}>{result.sec_kWhPerM3.toFixed(2)}</p>
                <p className="text-xs font-mono text-muted-foreground mt-1">kWh / m³ permeate</p>
              </CardContent>
            </Card>
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="pt-5 text-center">
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">LCOW</p>
                <p className={`text-4xl font-mono font-bold ${lcowBand}`}>${result.lcowPerM3.toFixed(2)}</p>
                <p className="text-xs font-mono text-muted-foreground mt-1">/ m³  ·  ${result.lcowPer1000gal.toFixed(2)} / kgal</p>
              </CardContent>
            </Card>
          </div>

          {/* Flows & pressures */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Hydraulic Balance</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-xs font-mono">
                <tbody>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Feed flow</td><td className="text-right text-foreground">{result.Qf_m3h.toFixed(1)} m³/h</td><td className="text-right text-muted-foreground">{(result.Qf_m3h * 4.4).toFixed(0)} gpm</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Permeate (product)</td><td className="text-right text-foreground">{result.Qp_m3h.toFixed(1)} m³/h</td><td className="text-right text-muted-foreground">{(permeateTarget / 3785).toFixed(2)} MGD</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Concentrate (brine)</td><td className="text-right text-foreground">{result.Qc_m3h.toFixed(1)} m³/h</td><td className="text-right text-muted-foreground">CF = {result.concFactor.toFixed(2)}×</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Permeate TDS</td><td className="text-right text-foreground">{result.permeateTDS_mgL.toFixed(0)} mg/L</td><td className="text-right text-muted-foreground">rejection {(membrane.saltRejection * 100).toFixed(2)}%</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Concentrate TDS</td><td className="text-right text-foreground">{result.concentrateTDS_mgL.toFixed(0)} mg/L</td><td className="text-right text-muted-foreground">brine disposal driver</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Osmotic π (feed → conc)</td><td className="text-right text-foreground">{result.piFeed.toFixed(1)} → {result.piConc.toFixed(1)} bar</td><td className="text-right text-muted-foreground">avg {result.piAvg.toFixed(1)} bar</td></tr>
                  <tr><td className="py-1.5 text-muted-foreground">Required feed pressure</td><td className="text-right text-foreground font-bold">{result.feedPressure.toFixed(1)} bar</td><td className="text-right text-muted-foreground">{(result.feedPressure * 14.504).toFixed(0)} psi · NDP {result.ndp} bar</td></tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Energy breakdown */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Energy Path</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-xs font-mono">
                <tbody>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Hydraulic power (feed × P)</td><td className="text-right text-foreground">{result.hydraulicPowerKW.toFixed(0)} kW</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">ERD recovery ({ERD_PRESETS[erd].label})</td><td className="text-right text-green-400">− {result.erdSavingsKW.toFixed(0)} kW</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Pump losses (1/η_pump)</td><td className="text-right text-foreground">η = {(pumpEff * 100).toFixed(0)}%</td></tr>
                  <tr><td className="py-1.5 text-foreground font-bold">Net electrical draw</td><td className="text-right text-foreground font-bold">{result.netElectricalKW.toFixed(0)} kW</td></tr>
                </tbody>
              </table>
              {result.erdSavingsKW > 0 && (
                <p className="text-[10px] text-muted-foreground font-mono mt-2 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-green-400" />
                  ERD cuts shaft power {((result.erdSavingsKW / result.hydraulicPowerKW) * 100).toFixed(0)}% — typical SWRO savings range 30–45%.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Membrane count */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Membrane Array</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Elements</p>
                  <p className="text-3xl font-mono font-bold text-foreground">{result.elementsNeeded.toLocaleString()}</p>
                  <p className="text-[10px] font-mono text-muted-foreground mt-1">8″ × 40″ spiral wound</p>
                </div>
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Pressure Vessels</p>
                  <p className="text-3xl font-mono font-bold text-foreground">{result.vessels.toLocaleString()}</p>
                  <p className="text-[10px] font-mono text-muted-foreground mt-1">7 elements per vessel</p>
                </div>
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Avg Element Flux</p>
                  <p className="text-3xl font-mono font-bold text-foreground">{(result.elementFluxRatio * 100).toFixed(0)}%</p>
                  <p className="text-[10px] font-mono text-muted-foreground mt-1">of nominal @ 25 °C, TCF {tempCorrection(feedTempC).toFixed(2)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* CAPEX / OPEX / LCOW */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Economics</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-xs font-mono">
                <tbody>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Plant CAPEX</td><td className="text-right text-foreground">{fmtUSD(result.capexPlantUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Initial membrane fill</td><td className="text-right text-foreground">{fmtUSD(result.capexMembraneUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-foreground">Total CAPEX</td><td className="text-right text-foreground font-bold">{fmtUSD(result.capexTotalUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annualized CAPEX (CRF = {result.crf.toFixed(4)})</td><td className="text-right text-foreground">{fmtUSD(result.capexTotalUSD * result.crf)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual energy</td><td className="text-right text-foreground">{fmtUSD(result.annualEnergyUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual membrane replacement</td><td className="text-right text-foreground">{fmtUSD(result.annualMembraneUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual chemicals</td><td className="text-right text-foreground">{fmtUSD(result.annualChemUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual labor &amp; O&amp;M</td><td className="text-right text-foreground">{fmtUSD(result.annualLaborUSD)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-foreground">Total annual O&amp;M</td><td className="text-right text-foreground font-bold">{fmtUSD(result.annualOMUSD)}</td></tr>
                  <tr><td className="py-1.5 text-foreground font-bold">Annual production</td><td className="text-right text-foreground font-bold">{result.annualProductionM3.toLocaleString(undefined, { maximumFractionDigits: 0 })} m³</td></tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Formula reference */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — FilmTec / Voutchkov / Stover
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border/50 bg-card/50 mt-2">
                <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
                  <div><p className="text-foreground mb-1">Osmotic pressure (van't Hoff + activity)</p><p>π (bar) ≈ 0.00265 · TDS(g/L) · T(K)   →  ≈ 0.79 bar per g/L at 25 °C (NaCl-dominant, φ ≈ 0.93)</p><p>Seawater @ 35 g/L, 20 °C → π ≈ 27.2 bar (matches Voutchkov 2018)</p></div>
                  <div><p className="text-foreground mb-1">Mass balance</p><p>Q_f = Q_p / r   |   Q_c = Q_f − Q_p   |   TDS_c = TDS_f / (1 − r)   |   TDS_p = TDS_f · (1 − R_salt)</p></div>
                  <div><p className="text-foreground mb-1">Required feed pressure</p><p>P_feed = π_avg + NDP    where π_avg = (π_feed + π_conc) / 2</p></div>
                  <div><p className="text-foreground mb-1">Specific Energy Consumption</p><p>SEC = (Q_f · P_feed − Q_c · P_conc · η_erd) / (η_pump · Q_p)   [kWh/m³]</p><p>Theoretical SWRO minimum @ 50% recovery, 35 g/L: ≈ 1.06 kWh/m³ (Elimelech &amp; Phillip 2011). Modern SWRO with PX ERD: 2.5–4.0 kWh/m³.</p></div>
                  <div><p className="text-foreground mb-1">Temperature correction</p><p>TCF ≈ exp(2640 · (1/298 − 1/T_K))   (FilmTec Form 609-00071)</p></div>
                  <div><p className="text-foreground mb-1">LCOW</p><p>LCOW = (CRF · CAPEX + Σ OPEX_annual) / annual production</p><p>CRF = r·(1+r)ⁿ / ((1+r)ⁿ − 1)</p></div>
                  <div><p className="text-foreground mb-1">Scope</p><p>Conceptual sizing only. Final design requires membrane projection software (WAVE / IMSDesign / ROSA), site water chemistry (Ca/Mg/SiO₂/Ba scaling indices), and a hydraulic/CIP review. Brine disposal not modeled (ocean outfall vs ZLD changes CAPEX materially).</p></div>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>

          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="RO Desalination Plant Sizer"
              standard="FilmTec Reverse Osmosis Membrane Technical Manual"
              standardCode="DuPont Form 609-00071 / Voutchkov 2018 / Stover 2007"
              calcSummary={`Source=${source}, ${permeateTarget} m³/d, recovery=${(recovery * 100).toFixed(0)}%, SEC=${result.sec_kWhPerM3.toFixed(2)} kWh/m³, LCOW=$${result.lcowPerM3.toFixed(2)}/m³, ${result.elementsNeeded} elements in ${result.vessels} vessels.`}
            />
          </div>
        </div>
      </div>

      <AutoSpecAIPanel
        toolId="ro-desal"
        context={`RO desalination: source=${source}, TDS=${feedTDS} mg/L, ${permeateTarget} m³/day permeate at ${(recovery * 100).toFixed(0)}% recovery, ${membrane.label}, ${ERD_PRESETS[erd].label} ERD. Result: feed pressure ${result.feedPressure.toFixed(1)} bar, SEC ${result.sec_kWhPerM3.toFixed(2)} kWh/m³, ${result.elementsNeeded} elements in ${result.vessels} vessels, LCOW $${result.lcowPerM3.toFixed(2)}/m³.`}
      />
    </div>
  );
}
