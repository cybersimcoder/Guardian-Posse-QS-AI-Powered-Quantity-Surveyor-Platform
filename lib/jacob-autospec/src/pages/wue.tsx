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
// Data-Center Water Usage Effectiveness (WUE) + Compliance Reporter
// Math grounded in:
//   • ISO/IEC 30134-9:2022 — Data centres KPI Part 9: Water Usage Effectiveness
//   • The Green Grid, WP#35 "Water Usage Effectiveness (WUE): A Green Grid
//       Data Center Sustainability Metric" (site WUE & source WUE / EWIF)
//   • EU Directive (EU) 2023/1791 (EED recast) + Commission Delegated
//       Regulation (EU) 2024/1364 — common EU rating scheme & reporting
//       obligations for data centres ≥ 500 kW installed IT power
//   • Cooling-tower water balance: Makeup = Evaporation + Blowdown + Drift,
//       Blowdown = Evaporation / (CoC − 1)   (ASHRAE / CTI practice)
//   • Latent-heat evaporation: 1 kWh_th ÷ 2400 kJ/kg ≈ 1.5 L evaporated
// All client-side; no API calls. Screening/reporting tool — official EU
// reporting requires measured (metered) annual data, not modeled estimates.
// ─────────────────────────────────────────────────────────────────────────────

type CoolingType = "openTower" | "hybridAdiabatic" | "directEvap" | "airCooled" | "liquidDryCooler";
type WaterSource = "potable" | "reclaimed" | "surface" | "groundwater" | "desalinated" | "rainwater";

interface CoolingPreset {
  label: string;
  evapFraction: number;     // fraction of rejected heat removed as latent (evaporation)
  towerHeatFactor: number;  // rejected heat ÷ IT heat (≈ 1 + 1/COP for chillers)
  defaultPUE: number;
  usesCoC: boolean;         // whether a cooling-tower blowdown balance applies
  note: string;
}

const COOLING: Record<CoolingType, CoolingPreset> = {
  openTower:       { label: "Open cooling tower (water-cooled chiller)", evapFraction: 0.90, towerHeatFactor: 1.15, defaultPUE: 1.30, usesCoC: true,  note: "Fully evaporative. Lowest PUE, highest water. The default for large hyperscale cooling." },
  hybridAdiabatic: { label: "Hybrid / adiabatic (free-cooling + spray)",  evapFraction: 0.35, towerHeatFactor: 1.10, defaultPUE: 1.25, usesCoC: true,  note: "Dry most of the year; sprays only on hot hours. evapFraction ≈ wetted-hour share — tune to climate." },
  directEvap:      { label: "Direct/indirect evaporative (no chiller)",   evapFraction: 0.70, towerHeatFactor: 1.00, defaultPUE: 1.15, usesCoC: true,  note: "Air handled directly across a wetted media. Low energy, moderate water; climate-limited." },
  airCooled:       { label: "Air-cooled chiller (dry)",                   evapFraction: 0.00, towerHeatFactor: 1.00, defaultPUE: 1.50, usesCoC: false, note: "Near-zero on-site water — but higher energy raises source WUE and carbon. The water-vs-energy trade." },
  liquidDryCooler: { label: "Liquid cooling → dry cooler (closed loop)",  evapFraction: 0.00, towerHeatFactor: 1.00, defaultPUE: 1.10, usesCoC: false, note: "Direct-to-chip / immersion rejected through dry coolers. Very low water and energy where ambient allows." },
};

const WATER_SOURCES: Record<WaterSource, { label: string; note: string; potableOffset: boolean }> = {
  potable:     { label: "Municipal potable",                 note: "Counts fully against drinking-water supply — the figure regulators scrutinize most.", potableOffset: false },
  reclaimed:   { label: "Reclaimed / recycled (Title 22)",   note: "CA Title 22 (22 CCR) tertiary recycled water. Offsets potable demand — a primary conservation lever.", potableOffset: true },
  surface:     { label: "Surface water (permitted intake)",  note: "Clean Water Act §316(b) intake screening may apply; subject to withdrawal permits / drought curtailment.", potableOffset: true },
  groundwater: { label: "Groundwater (well)",                note: "Often capped by state groundwater management (AZ/TX/CA) — verify sustainable yield & permitting.", potableOffset: true },
  desalinated: { label: "Desalinated (on-site RO)",          note: "Removes potable draw entirely; adds brine disposal (NPDES) & energy. See the RO Desalination Plant Sizer.", potableOffset: true },
  rainwater:   { label: "Harvested rainwater / stormwater",  note: "Non-potable makeup; intermittent. Good for partial offset and LEED water-efficiency credit.", potableOffset: true },
};

const EWIF_PRESETS: Record<string, { label: string; value: number }> = {
  usAvg:       { label: "US grid average (≈ 1.8 L/kWh)",        value: 1.8 },
  usThermo:    { label: "US thermoelectric-heavy (≈ 3.1 L/kWh)", value: 3.1 },
  lowCarbon:   { label: "Low-carbon / hydro-light grid (≈ 0.5)", value: 0.5 },
  renewable:   { label: "Mostly wind/solar (≈ 0.1 L/kWh)",       value: 0.1 },
};

// 1 kWh thermal removed by evaporation ÷ latent heat (2400 kJ/kg at ~30 °C tower)
//   = 3600 kJ ÷ 2400 kJ/kg = 1.5 kg ≈ 1.5 L
const EVAP_L_PER_KWH = 1.5;

interface WueResult {
  totalFacilityKW: number;
  annualITkWh: number;
  annualFacilitykWh: number;
  annualHeatRejectedkWh: number;
  // Water (L/yr)
  evapL: number;
  blowdownL: number;
  makeupL: number;
  // Per-IT-kWh
  siteWUE: number;        // L/kWh
  sourceWUE: number;      // L/kWh
  offSiteWUE: number;     // EWIF × PUE
  // Annual volumes
  makeupM3: number;
  makeupGal: number;
  evapM3: number;
  blowdownM3: number;
  // Context
  homesEquivalent: number;
  warnings: string[];
}

function computeWUE(args: {
  itPowerKW: number;
  pue: number;
  uptime: number;
  cooling: CoolingType;
  coc: number;
  evapFractionOverride: number;
  ewif: number;
}): WueResult {
  const warnings: string[] = [];
  const c = COOLING[args.cooling];

  const totalFacilityKW = args.itPowerKW * args.pue;
  const annualITkWh = args.itPowerKW * 8760 * args.uptime;
  const annualFacilitykWh = totalFacilityKW * 8760 * args.uptime;

  // Heat rejected through the evaporative/heat-rejection plant (kWh thermal)
  const annualHeatRejectedkWh = annualITkWh * c.towerHeatFactor;

  const evapFraction = args.evapFractionOverride;
  const evapL = annualHeatRejectedkWh * EVAP_L_PER_KWH * evapFraction;

  // Cooling-tower blowdown from cycles of concentration
  const blowdownL = c.usesCoC && evapL > 0 && args.coc > 1
    ? evapL / (args.coc - 1)
    : 0;
  const makeupL = evapL + blowdownL;

  const siteWUE = annualITkWh > 0 ? makeupL / annualITkWh : 0;
  const offSiteWUE = args.ewif * args.pue;          // off-site water per IT kWh
  const sourceWUE = siteWUE + offSiteWUE;

  const makeupM3 = makeupL / 1000;
  const makeupGal = makeupL * 0.264172;
  const evapM3 = evapL / 1000;
  const blowdownM3 = blowdownL / 1000;

  // US household ≈ 300 gal/day ≈ 414 m³/yr
  const homesEquivalent = makeupM3 / 414;

  if (c.usesCoC && args.coc > 8) {
    warnings.push(`Cycles of concentration ${args.coc.toFixed(1)} is aggressive — scaling/corrosion control (antiscalant, side-stream filtration) usually required above ~6–8.`);
  }
  if (c.usesCoC && args.coc < 3) {
    warnings.push(`Low cycles of concentration ${args.coc.toFixed(1)} wastes water to blowdown. Raising CoC toward 5–6 is often the cheapest conservation move.`);
  }
  if (siteWUE > 2.2) {
    warnings.push(`Site WUE ${siteWUE.toFixed(2)} L/kWh is above the evaporative-cooling industry norm (~1.8). Review CoC, free-cooling hours, or makeup source.`);
  }
  if (args.cooling === "airCooled" || args.cooling === "liquidDryCooler") {
    warnings.push(`Dry cooling shifts the burden to energy: PUE rises, so source WUE (off-site power-plant water) and carbon go up even as on-site water approaches zero.`);
  }
  if (args.pue < 1.05) {
    warnings.push(`PUE ${args.pue.toFixed(2)} is below practical limits for an operating facility — verify the input.`);
  }

  return {
    totalFacilityKW, annualITkWh, annualFacilitykWh, annualHeatRejectedkWh,
    evapL, blowdownL, makeupL,
    siteWUE, sourceWUE, offSiteWUE,
    makeupM3, makeupGal, evapM3, blowdownM3,
    homesEquivalent, warnings,
  };
}

function fmtInt(v: number): string {
  return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

export default function Wue() {
  useEffect(() => { trackCalcUse("wue"); }, []);

  const [itPowerKW, setItPowerKW] = useState(1000);   // 1 MW IT
  const [cooling, setCooling] = useState<CoolingType>("openTower");
  const [pue, setPue] = useState(COOLING.openTower.defaultPUE);
  const [uptime, setUptime] = useState(0.95);
  const [coc, setCoc] = useState(5);
  const [evapFraction, setEvapFraction] = useState(COOLING.openTower.evapFraction);
  const [waterSource, setWaterSource] = useState<WaterSource>("potable");
  const [ewifPreset, setEwifPreset] = useState<string>("usAvg");
  const [ewif, setEwif] = useState(EWIF_PRESETS.usAvg.value);

  const [formulaOpen, setFormulaOpen] = useState(false);

  function handleCoolingChange(t: CoolingType) {
    setCooling(t);
    const p = COOLING[t];
    setPue(p.defaultPUE);
    setEvapFraction(p.evapFraction);
  }

  function handleEwifChange(k: string) {
    setEwifPreset(k);
    const p = EWIF_PRESETS[k];
    if (p) setEwif(p.value);
  }

  const result = useMemo(() => computeWUE({
    itPowerKW, pue, uptime, cooling, coc, evapFractionOverride: evapFraction, ewif,
  }), [itPowerKW, pue, uptime, cooling, coc, evapFraction, ewif]);

  function handleReset() {
    setItPowerKW(1000);
    handleCoolingChange("openTower");
    setUptime(0.95);
    setCoc(5);
    setWaterSource("potable");
    handleEwifChange("usAvg");
  }

  const siteBand =
    result.siteWUE < 0.2 ? "text-green-400" :
    result.siteWUE < 1.0 ? "text-primary" :
    result.siteWUE < 2.0 ? "text-yellow-400" : "text-red-400";

  const sourceBand =
    result.sourceWUE < 1.0 ? "text-green-400" :
    result.sourceWUE < 3.0 ? "text-primary" :
    result.sourceWUE < 5.0 ? "text-yellow-400" : "text-red-400";

  const src = WATER_SOURCES[waterSource];
  const cool = COOLING[cooling];
  const euInScope = itPowerKW >= 500;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold uppercase flex items-center gap-3">
            <Droplets className="w-7 h-7 text-primary" />
            Data-Center WUE &amp; Compliance Reporter
          </h1>
          <p className="text-muted-foreground font-mono text-sm mt-1 border-l-2 border-primary pl-3">
            Water Usage Effectiveness per ISO/IEC 30134-9 — site &amp; source WUE, cooling-tower water balance, EU 2024/1364 reporting fields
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
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Facility Load</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">IT Power — installed (kW)</Label>
                <Input type="number" min={10} step={50} value={itPowerKW} onChange={e => setItPowerKW(+e.target.value)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">1,000 kW = 1 MW IT. EU 2024/1364 reporting applies at ≥ 500 kW.</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">PUE (Power Usage Effectiveness)</Label>
                <Input type="number" min={1.01} max={3} step={0.01} value={pue} onChange={e => setPue(+e.target.value)} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">Total facility energy ÷ IT energy. Evaporative ≈ 1.2–1.4 · dry ≈ 1.4–1.7.</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Uptime (annual operating fraction)</Label>
                <Input type="number" min={0.5} max={1} step={0.01} value={uptime} onChange={e => setUptime(+e.target.value)} className="font-mono" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Cooling System</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Heat-Rejection Type</Label>
                <Select value={cooling} onValueChange={v => handleCoolingChange(v as CoolingType)}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(COOLING).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="font-mono">{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground font-mono">{cool.note}</p>
              </div>
              {cool.evapFraction >= 0 && (cooling !== "airCooled" && cooling !== "liquidDryCooler") && (
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Evaporative Fraction (wetted share)</Label>
                  <Input type="number" min={0} max={1} step={0.05} value={evapFraction} onChange={e => setEvapFraction(+e.target.value)} className="font-mono" />
                  <p className="text-[10px] text-muted-foreground font-mono">Share of heat rejected as evaporation. Open tower ≈ 0.9 · adiabatic ≈ 0.2–0.4 (climate-driven).</p>
                </div>
              )}
              {cool.usesCoC && (
                <div className="space-y-1">
                  <Label className="font-mono text-xs">Cycles of Concentration (CoC)</Label>
                  <Input type="number" min={1.5} max={15} step={0.5} value={coc} onChange={e => setCoc(+e.target.value)} className="font-mono" />
                  <p className="text-[10px] text-muted-foreground font-mono">Blowdown = Evaporation ÷ (CoC − 1). Higher CoC = less blowdown, more scaling risk.</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Water &amp; Grid Source</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Makeup Water Source</Label>
                <Select value={waterSource} onValueChange={v => setWaterSource(v as WaterSource)}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(WATER_SOURCES).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="font-mono">{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground font-mono">{src.note}</p>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">Grid Water Intensity (EWIF)</Label>
                <Select value={ewifPreset} onValueChange={handleEwifChange}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(EWIF_PRESETS).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="font-mono">{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-xs">EWIF — off-site water (L/kWh)</Label>
                <Input type="number" min={0} step={0.1} value={ewif} onChange={e => { setEwif(+e.target.value); setEwifPreset("custom"); }} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">Water consumed to generate 1 kWh at your grid (The Green Grid EWIF).</p>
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
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Site WUE</p>
                <p className={`text-4xl font-mono font-bold ${siteBand}`}>{result.siteWUE.toFixed(2)}</p>
                <p className="text-xs font-mono text-muted-foreground mt-1">L / kWh (IT)  ·  ISO/IEC 30134-9</p>
              </CardContent>
            </Card>
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="pt-5 text-center">
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Source WUE</p>
                <p className={`text-4xl font-mono font-bold ${sourceBand}`}>{result.sourceWUE.toFixed(2)}</p>
                <p className="text-xs font-mono text-muted-foreground mt-1">L / kWh  ·  incl. off-site power water</p>
              </CardContent>
            </Card>
          </div>

          {/* Water balance */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Annual Water Balance</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-xs font-mono">
                <tbody>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Evaporation (consumptive)</td><td className="text-right text-foreground">{fmtInt(result.evapM3)} m³</td><td className="text-right text-muted-foreground">{fmtInt(result.evapL * 0.264172)} gal</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Blowdown (discharge)</td><td className="text-right text-foreground">{fmtInt(result.blowdownM3)} m³</td><td className="text-right text-muted-foreground">CoC {cool.usesCoC ? coc.toFixed(1) : "n/a"}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-foreground font-bold">Total makeup (withdrawal)</td><td className="text-right text-foreground font-bold">{fmtInt(result.makeupM3)} m³</td><td className="text-right text-muted-foreground">{fmtInt(result.makeupGal)} gal</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Source</td><td className="text-right text-foreground" colSpan={2}>{src.label}{src.potableOffset ? " — offsets potable" : ""}</td></tr>
                  <tr><td className="py-1.5 text-muted-foreground">≈ Equivalent US households</td><td className="text-right text-foreground" colSpan={2}>{fmtInt(result.homesEquivalent)} homes/yr</td></tr>
                </tbody>
              </table>
              {result.blowdownM3 > 0 && (
                <p className="text-[10px] text-muted-foreground font-mono mt-2 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-green-400" />
                  Blowdown is concentrated by {coc.toFixed(1)}× and is the NPDES-permitted discharge stream — TDS/biocide limits apply.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Energy & WUE derivation */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Energy &amp; WUE Path</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-xs font-mono">
                <tbody>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Total facility power (PUE × IT)</td><td className="text-right text-foreground">{fmtInt(result.totalFacilityKW)} kW</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual IT energy</td><td className="text-right text-foreground">{fmtInt(result.annualITkWh)} kWh</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual facility energy</td><td className="text-right text-foreground">{fmtInt(result.annualFacilitykWh)} kWh</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Heat rejected at plant</td><td className="text-right text-foreground">{fmtInt(result.annualHeatRejectedkWh)} kWh_th</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Site WUE (on-site water ÷ IT)</td><td className="text-right text-foreground">{result.siteWUE.toFixed(3)} L/kWh</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Off-site WUE (EWIF × PUE)</td><td className="text-right text-foreground">{result.offSiteWUE.toFixed(3)} L/kWh</td></tr>
                  <tr><td className="py-1.5 text-foreground font-bold">Source WUE</td><td className="text-right text-foreground font-bold">{result.sourceWUE.toFixed(3)} L/kWh</td></tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Compliance / reporting card */}
          <Card className="border-primary/25 bg-primary/5">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Regulatory Reporting Fields</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className={`text-xs font-mono px-3 py-2 rounded-md border ${euInScope ? "border-yellow-500/40 bg-yellow-500/5 text-yellow-300" : "border-border bg-card/40 text-muted-foreground"}`}>
                {euInScope
                  ? "IN SCOPE — ≥ 500 kW IT: EU Delegated Regulation (EU) 2024/1364 requires annual reporting of energy, PUE, water, and WUE to the European database."
                  : "Below the 500 kW EU reporting threshold — KPIs still recommended for ESG / ISO/IEC 30134-9 disclosure."}
              </div>
              <table className="w-full text-xs font-mono">
                <tbody>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Installed IT power</td><td className="text-right text-foreground">{fmtInt(itPowerKW)} kW</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual energy (total facility)</td><td className="text-right text-foreground">{fmtInt(result.annualFacilitykWh / 1000)} MWh</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">PUE (30134-2)</td><td className="text-right text-foreground">{pue.toFixed(2)}</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">WUE site (30134-9)</td><td className="text-right text-foreground">{result.siteWUE.toFixed(2)} L/kWh</td></tr>
                  <tr className="border-b border-border/40"><td className="py-1.5 text-muted-foreground">Annual water input</td><td className="text-right text-foreground">{fmtInt(result.makeupM3)} m³</td></tr>
                  <tr><td className="py-1.5 text-muted-foreground">Water source class</td><td className="text-right text-foreground">{src.label}</td></tr>
                </tbody>
              </table>
              <p className="text-[10px] text-muted-foreground font-mono">
                Official EU submission requires metered annual data per Annex of (EU) 2024/1364 — these modeled values are for screening, target-setting, and gap analysis only.
              </p>
            </CardContent>
          </Card>

          {/* Formula reference */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — ISO/IEC 30134-9 / The Green Grid / EU 2024/1364
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border/50 bg-card/50 mt-2">
                <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
                  <div><p className="text-foreground mb-1">Water Usage Effectiveness</p><p>WUE_site = annual site water (L) ÷ annual IT energy (kWh)   [L/kWh]   (ISO/IEC 30134-9:2022)</p><p>WUE_source = WUE_site + EWIF × PUE   (The Green Grid WP#35)</p></div>
                  <div><p className="text-foreground mb-1">Cooling-tower water balance</p><p>Makeup = Evaporation + Blowdown + Drift</p><p>Blowdown = Evaporation ÷ (CoC − 1)   |   CoC = makeup TDS ÷ blowdown TDS</p></div>
                  <div><p className="text-foreground mb-1">Evaporation from heat rejected</p><p>V_evap = Q_reject(kWh) × 1.5 L/kWh × evap-fraction</p><p>1.5 L/kWh = 3600 kJ ÷ 2400 kJ/kg latent heat (≈ 30 °C tower)</p></div>
                  <div><p className="text-foreground mb-1">Heat rejected</p><p>Q_reject = E_IT × tower-heat-factor   where factor ≈ 1 + 1/COP for water-cooled chillers (compressor heat), ≈ 1.0 for chiller-less evaporative</p></div>
                  <div><p className="text-foreground mb-1">EWIF (Energy Water Intensity Factor)</p><p>Water consumed per kWh of generated electricity. US grid average ≈ 1.8 L/kWh; wind/solar ≈ 0.1; thermoelectric-heavy ≈ 3+.</p></div>
                  <div><p className="text-foreground mb-1">The water–energy trade</p><p>Dry cooling drives WUE_site → 0 but raises PUE, which raises both WUE_source and carbon. Optimize the pair, not water alone.</p></div>
                  <div><p className="text-foreground mb-1">Scope</p><p>Screening tool. Real WUE for EU 2024/1364 / ISO reporting must use metered annual water and energy. Drift (~0.002% of circulation) and humidification/landscape water are not modeled here.</p></div>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>

          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="Data-Center WUE & Compliance Reporter"
              standard="ISO/IEC 30134-9:2022 — Water Usage Effectiveness"
              standardCode="ISO/IEC 30134-9 / The Green Grid WP#35 / EU Delegated Regulation 2024/1364"
              calcSummary={`${fmtInt(itPowerKW)} kW IT, PUE ${pue.toFixed(2)}, ${cool.label}. Site WUE ${result.siteWUE.toFixed(2)} L/kWh, source WUE ${result.sourceWUE.toFixed(2)} L/kWh, makeup ${fmtInt(result.makeupM3)} m³/yr (${WATER_SOURCES[waterSource].label}).`}
            />
          </div>
        </div>
      </div>

      <AutoSpecAIPanel
        toolId="wue"
        context={`Data-center WUE: ${fmtInt(itPowerKW)} kW IT, PUE ${pue.toFixed(2)}, ${cool.label}, CoC ${cool.usesCoC ? coc.toFixed(1) : "n/a"}, source ${WATER_SOURCES[waterSource].label}, EWIF ${ewif} L/kWh. Result: site WUE ${result.siteWUE.toFixed(2)} L/kWh, source WUE ${result.sourceWUE.toFixed(2)} L/kWh, annual makeup ${fmtInt(result.makeupM3)} m³ (evap ${fmtInt(result.evapM3)} m³ + blowdown ${fmtInt(result.blowdownM3)} m³). EU 2024/1364 ${euInScope ? "in scope" : "below threshold"}.`}
      />
    </div>
  );
}
