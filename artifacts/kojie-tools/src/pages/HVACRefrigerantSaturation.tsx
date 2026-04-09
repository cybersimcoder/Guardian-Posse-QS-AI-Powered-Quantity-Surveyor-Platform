import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── HVAC Refrigerant Saturation Properties & Superheat/Subcooling ────────────
// Reference: ASHRAE Refrigerant Safety Group · AHRI Standard 700 · EPA 608
// Saturation data from NIST/ASHRAE property tables (approximate, interpolated)
// Superheat (suction line) = suction line temp − sat temp at suction pressure
// Subcooling (liquid line) = sat temp at liquid line pressure − liquid line temp

interface SatPoint {
  tempF:    number;
  pressurePsig: number;
}

const REFRIGERANTS: {
  name: string;
  type: string;
  gwp: number;
  ashrae: string;
  safetyClass: string;
  phaseOut: string;
  data: SatPoint[];
}[] = [
  {
    name: "R-410A",
    type: "HFC blend (R-32/R-125 50/50)",
    gwp: 2088,
    ashrae: "A1",
    safetyClass: "Non-flammable, low toxicity",
    phaseOut: "AIM Act phasedown — residential 2025+",
    data: [
      { tempF: -40, pressurePsig: 13.9 },
      { tempF: -30, pressurePsig: 22.5 },
      { tempF: -20, pressurePsig: 34.6 },
      { tempF: -10, pressurePsig: 49.8 },
      { tempF:   0, pressurePsig: 68.6 },
      { tempF:  10, pressurePsig: 92.0 },
      { tempF:  20, pressurePsig: 119.5 },
      { tempF:  30, pressurePsig: 152.0 },
      { tempF:  40, pressurePsig: 190.0 },
      { tempF:  50, pressurePsig: 234.2 },
      { tempF:  60, pressurePsig: 285.0 },
      { tempF:  70, pressurePsig: 343.0 },
      { tempF:  80, pressurePsig: 409.0 },
      { tempF:  90, pressurePsig: 482.0 },
      { tempF: 100, pressurePsig: 564.0 },
      { tempF: 110, pressurePsig: 654.0 },
      { tempF: 120, pressurePsig: 754.0 },
      { tempF: 130, pressurePsig: 860.0 },
    ],
  },
  {
    name: "R-22",
    type: "HCFC (Chlorodifluoromethane)",
    gwp: 1810,
    ashrae: "A1",
    safetyClass: "Non-flammable, low toxicity",
    phaseOut: "Banned new production (US) since 2020. Reclaimed only.",
    data: [
      { tempF: -40, pressurePsig:  0.5 },
      { tempF: -30, pressurePsig:  5.0 },
      { tempF: -20, pressurePsig: 11.2 },
      { tempF: -10, pressurePsig: 20.0 },
      { tempF:   0, pressurePsig: 30.0 },
      { tempF:  10, pressurePsig: 42.0 },
      { tempF:  20, pressurePsig: 57.0 },
      { tempF:  30, pressurePsig: 75.0 },
      { tempF:  40, pressurePsig: 96.0 },
      { tempF:  50, pressurePsig: 120.0 },
      { tempF:  60, pressurePsig: 148.0 },
      { tempF:  70, pressurePsig: 181.0 },
      { tempF:  80, pressurePsig: 218.0 },
      { tempF:  90, pressurePsig: 260.0 },
      { tempF: 100, pressurePsig: 307.0 },
      { tempF: 110, pressurePsig: 359.0 },
      { tempF: 120, pressurePsig: 418.0 },
      { tempF: 130, pressurePsig: 483.0 },
    ],
  },
  {
    name: "R-32",
    type: "HFC (Difluoromethane)",
    gwp: 675,
    ashrae: "A2L",
    safetyClass: "Mildly flammable — EPA approval required for service",
    phaseOut: "Lower GWP replacement for R-410A",
    data: [
      { tempF: -40, pressurePsig: 18.0 },
      { tempF: -30, pressurePsig: 29.0 },
      { tempF: -20, pressurePsig: 44.0 },
      { tempF: -10, pressurePsig: 62.0 },
      { tempF:   0, pressurePsig: 85.0 },
      { tempF:  10, pressurePsig: 113.0 },
      { tempF:  20, pressurePsig: 146.0 },
      { tempF:  30, pressurePsig: 186.0 },
      { tempF:  40, pressurePsig: 232.0 },
      { tempF:  50, pressurePsig: 285.0 },
      { tempF:  60, pressurePsig: 346.0 },
      { tempF:  70, pressurePsig: 415.0 },
      { tempF:  80, pressurePsig: 492.0 },
      { tempF:  90, pressurePsig: 578.0 },
      { tempF: 100, pressurePsig: 672.0 },
      { tempF: 110, pressurePsig: 775.0 },
      { tempF: 120, pressurePsig: 888.0 },
    ],
  },
  {
    name: "R-134a",
    type: "HFC (Tetrafluoroethane)",
    gwp: 1430,
    ashrae: "A1",
    safetyClass: "Non-flammable, low toxicity",
    phaseOut: "Phased out of new auto AC (EU 2017). Chillers, refrigeration continue.",
    data: [
      { tempF: -40, pressurePsig:  0.0 },
      { tempF: -30, pressurePsig:  3.2 },
      { tempF: -20, pressurePsig:  7.6 },
      { tempF: -10, pressurePsig: 14.0 },
      { tempF:   0, pressurePsig: 21.9 },
      { tempF:  10, pressurePsig: 32.0 },
      { tempF:  20, pressurePsig: 44.3 },
      { tempF:  30, pressurePsig: 59.4 },
      { tempF:  40, pressurePsig: 77.3 },
      { tempF:  50, pressurePsig: 98.5 },
      { tempF:  60, pressurePsig: 123.0 },
      { tempF:  70, pressurePsig: 151.0 },
      { tempF:  80, pressurePsig: 183.0 },
      { tempF:  90, pressurePsig: 219.0 },
      { tempF: 100, pressurePsig: 259.0 },
      { tempF: 110, pressurePsig: 304.0 },
      { tempF: 120, pressurePsig: 354.0 },
      { tempF: 130, pressurePsig: 410.0 },
    ],
  },
  {
    name: "R-454B (Puron Advance™)",
    type: "HFO blend — R-32/R-1234yf",
    gwp: 467,
    ashrae: "A2L",
    safetyClass: "Mildly flammable (A2L) — approved R-410A replacement",
    phaseOut: "Primary R-410A replacement for residential 2025+",
    data: [
      { tempF: -30, pressurePsig: 18.0 },
      { tempF: -20, pressurePsig: 28.5 },
      { tempF: -10, pressurePsig: 42.0 },
      { tempF:   0, pressurePsig: 58.5 },
      { tempF:  10, pressurePsig: 78.5 },
      { tempF:  20, pressurePsig: 103.0 },
      { tempF:  30, pressurePsig: 131.0 },
      { tempF:  40, pressurePsig: 163.0 },
      { tempF:  50, pressurePsig: 200.0 },
      { tempF:  60, pressurePsig: 243.0 },
      { tempF:  70, pressurePsig: 291.0 },
      { tempF:  80, pressurePsig: 346.0 },
      { tempF:  90, pressurePsig: 408.0 },
      { tempF: 100, pressurePsig: 476.0 },
      { tempF: 110, pressurePsig: 551.0 },
      { tempF: 120, pressurePsig: 634.0 },
    ],
  },
];

function interpolateSat(data: SatPoint[], input: number, inputIsTemp: boolean): number {
  for (let i = 0; i < data.length - 1; i++) {
    const a = data[i], b = data[i + 1];
    const [aIn, bIn, aOut, bOut] = inputIsTemp
      ? [a.tempF, b.tempF, a.pressurePsig, b.pressurePsig]
      : [a.pressurePsig, b.pressurePsig, a.tempF, b.tempF];
    if (input >= Math.min(aIn, bIn) && input <= Math.max(aIn, bIn)) {
      const t = (input - aIn) / (bIn - aIn);
      return aOut + t * (bOut - aOut);
    }
  }
  return NaN;
}

type InputMode = "pressure" | "temperature";

export default function HVACRefrigerantSaturation() {
  const [refIdx,      setRefIdx]      = useState(0);
  const [mode,        setMode]        = useState<InputMode>("pressure");
  const [inputVal,    setInputVal]    = useState(125.0); // psig
  const [suctionTemp, setSuctionTemp] = useState(50.0);
  const [suctionPres, setSuctionPres] = useState(125.0);
  const [liquidTemp,  setLiquidTemp]  = useState(90.0);
  const [liquidPres,  setLiquidPres]  = useState(300.0);

  const ref = REFRIGERANTS[refIdx];

  const satResult = useMemo(() => {
    const isTemp = mode === "temperature";
    const out = interpolateSat(ref.data, inputVal, isTemp);
    return isTemp ? out : out;
  }, [ref, mode, inputVal]);

  // Superheat/subcooling
  const satAtSuction = useMemo(() => interpolateSat(ref.data, suctionPres, false), [ref, suctionPres]);
  const satAtLiquid  = useMemo(() => interpolateSat(ref.data, liquidPres, false),  [ref, liquidPres]);
  const superheat    = useMemo(() => suctionTemp - satAtSuction, [suctionTemp, satAtSuction]);
  const subcooling   = useMemo(() => satAtLiquid - liquidTemp,   [satAtLiquid, liquidTemp]);

  const shOk  = superheat >= 5  && superheat <= 20;
  const scOk  = subcooling >= 8 && subcooling <= 18;

  return (
    <>
      <SiteMeta
        title="HVAC Refrigerant Saturation Chart — Superheat & Subcooling | Kojie Tools"
        description="HVAC refrigerant saturation temperature-pressure chart for R-410A, R-22, R-32, R-134a, R-454B. Superheat and subcooling calculator for field HVAC diagnostics. EPA 608 compliance reference."
        slug="hvac-refrigerant-saturation"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <span className="text-xs font-mono tracking-widest text-orange-400 uppercase">Sheet Metal & HVAC</span>
          <h1 className="text-3xl font-bold font-display mt-2">Refrigerant Saturation Properties</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Saturation temp/pressure lookup · superheat · subcooling — R-410A, R-22, R-32, R-134a, R-454B
          </p>
        </div>

        {/* Refrigerant selector */}
        <div className="flex flex-wrap gap-2">
          {REFRIGERANTS.map((r, i) => (
            <button key={i} onClick={() => setRefIdx(i)}
              className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                i === refIdx
                  ? "bg-orange-500/20 border-orange-500/50 text-orange-300"
                  : "bg-background border-border text-foreground/60 hover:border-orange-500/30"
              }`}>
              {r.name}
            </button>
          ))}
        </div>

        {/* Refrigerant info */}
        <div className="bg-card border border-border rounded-xl p-4 grid md:grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-foreground/60">Type</p>
            <p className="text-muted-foreground font-semibold">{ref.type}</p>
          </div>
          <div>
            <p className="text-foreground/60">Safety class / GWP</p>
            <p className="text-muted-foreground font-semibold">{ref.ashrae} · GWP {ref.gwp.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-foreground/60">Status</p>
            <p className="text-orange-300 font-semibold">{ref.phaseOut}</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Saturation lookup */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Saturation Lookup</h2>

            <div className="flex gap-2">
              {([["pressure", "Pressure → Temp"], ["temperature", "Temp → Pressure"]] as [InputMode, string][]).map(([v, l]) => (
                <button key={v} onClick={() => setMode(v)}
                  className={`flex-1 text-xs py-2 rounded border transition-colors ${
                    mode === v ? "bg-orange-500/20 border-orange-500/50 text-orange-200" : "bg-background border-border text-foreground/60"
                  }`}>{l}</button>
              ))}
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {mode === "pressure" ? "Gauge Pressure (psig)" : "Temperature (°F)"}
              </label>
              <input type="number" step={mode === "pressure" ? 1 : 1} value={inputVal}
                onChange={e => setInputVal(Number(e.target.value))}
                className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-4 text-center">
              <p className="text-xs text-foreground/60 mb-1">
                Saturation {mode === "pressure" ? "Temperature" : "Pressure"}
              </p>
              {isNaN(satResult) ? (
                <p className="text-base text-orange-400">Out of table range</p>
              ) : (
                <>
                  <p className="text-3xl font-bold font-mono text-orange-200">
                    {satResult.toFixed(1)}{mode === "pressure" ? "°F" : " psig"}
                  </p>
                  {mode === "temperature" && (
                    <p className="text-xs text-foreground/60 mt-1">{(satResult + 14.696).toFixed(1)} psia</p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Superheat / Subcooling */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Superheat / Subcooling</h2>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Suction pressure (psig)</label>
                <input type="number" min={0} max={800} value={suctionPres}
                  onChange={e => setSuctionPres(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1 text-sm text-right" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Suction line temp (°F)</label>
                <input type="number" min={-40} max={120} value={suctionTemp}
                  onChange={e => setSuctionTemp(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1 text-sm text-right" />
              </div>
            </div>

            <div className={`rounded-lg p-3 border ${shOk ? "bg-green-500/10 border-green-500/30" : "bg-red-500/10 border-red-500/30"}`}>
              <div className="flex justify-between">
                <p className="text-xs text-foreground/60">Sat temp at suction</p>
                <p className="text-xs font-mono">{isNaN(satAtSuction) ? "—" : `${satAtSuction.toFixed(1)}°F`}</p>
              </div>
              <p className={`text-lg font-bold font-mono ${shOk ? "text-green-300" : "text-red-300"}`}>
                Superheat = {isNaN(superheat) ? "—" : `${superheat.toFixed(1)}°F`}
              </p>
              <p className="text-xs text-foreground/60">Target: 5–20°F (TXV) / use OEM chart for fixed orifice {shOk ? "✓" : "✗"}</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Liquid line pressure (psig)</label>
                <input type="number" min={0} max={900} value={liquidPres}
                  onChange={e => setLiquidPres(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1 text-sm text-right" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Liquid line temp (°F)</label>
                <input type="number" min={40} max={150} value={liquidTemp}
                  onChange={e => setLiquidTemp(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1 text-sm text-right" />
              </div>
            </div>

            <div className={`rounded-lg p-3 border ${scOk ? "bg-green-500/10 border-green-500/30" : "bg-red-500/10 border-red-500/30"}`}>
              <div className="flex justify-between">
                <p className="text-xs text-foreground/60">Sat temp at liquid</p>
                <p className="text-xs font-mono">{isNaN(satAtLiquid) ? "—" : `${satAtLiquid.toFixed(1)}°F`}</p>
              </div>
              <p className={`text-lg font-bold font-mono ${scOk ? "text-green-300" : "text-red-300"}`}>
                Subcooling = {isNaN(subcooling) ? "—" : `${subcooling.toFixed(1)}°F`}
              </p>
              <p className="text-xs text-foreground/60">Target: 8–18°F (TXV) / per OEM spec {scOk ? "✓" : "✗"}</p>
            </div>
          </div>
        </div>

        {/* Saturation table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400 mb-3">
            {ref.name} Saturation Table
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-right py-1 pr-8">Temp (°F)</th>
                  <th className="text-right py-1">Pressure (psig)</th>
                </tr>
              </thead>
              <tbody>
                {ref.data.map(p => (
                  <tr key={p.tempF} className="border-b border-border/30 text-muted-foreground hover:bg-white/2">
                    <td className="py-1.5 pr-8 text-right">{p.tempF}</td>
                    <td className="py-1.5 text-right">{p.pressurePsig.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> ASHRAE Refrigerant Handbook · NIST REFPROP · AHRI Standard 700 · EPA 608 regulations</p>
          <p>Saturation data is approximate (interpolated). Use manufacturer datasheets and certified refrigerant gauges for precision field work.</p>
          <p>EPA Section 608 certification required to purchase and work with regulated refrigerants. R-22 purchase restricted to certified technicians.</p>
        </div>
      </div>
    </>
  );
}
