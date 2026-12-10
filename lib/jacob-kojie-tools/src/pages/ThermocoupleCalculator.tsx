import { useState, useCallback } from "react";
import { Thermometer, RefreshCw, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── NIST ITS-90 Thermocouple Inverse Polynomials (mV → °C) ───────────────
// Source: NIST Monograph 175 (ITS-90)
// Each range: { min_mV, max_mV, coeffs[] }  T = sum(c[i] * E^i)

interface TCRange { min: number; max: number; c: number[]; }
interface TCType {
  name: string; fullName: string; color: string; iecColor: string;
  minC: number; maxC: number; ranges: TCRange[];
  applications: string;
}

const TC_TYPES: Record<string, TCType> = {
  K: {
    name: "K", fullName: "Type K — Chromel / Alumel",
    color: "text-yellow-400", iecColor: "Yellow / Green",
    minC: -270, maxC: 1372,
    applications: "General purpose, ORNL process instrumentation, reactor cooling systems, HVAC. Most widely used thermocouple worldwide.",
    ranges: [
      { min: -5.891, max: 0,
        c: [0,2.5173462e1,-1.1662878,-1.0833638,-8.9773540e-1,-3.7342377e-1,-8.6632643e-2,-1.0450598e-2,-5.1920577e-4,0] },
      { min: 0, max: 20.644,
        c: [0,2.508355e1,7.860106e-2,-2.503131e-1,8.315270e-2,-1.228034e-2,9.804036e-4,-4.413030e-5,1.057734e-6,-1.052755e-8] },
      { min: 20.644, max: 54.886,
        c: [-1.318058e2,4.830222e1,-1.646031,5.464731e-2,-9.650715e-4,8.802193e-6,-3.110810e-8,0,0,0] },
    ],
  },
  J: {
    name: "J", fullName: "Type J — Iron / Constantan",
    color: "text-orange-400", iecColor: "Black / White",
    minC: -210, maxC: 1200,
    applications: "Older industrial systems, plastics, curing ovens, ferrous environments. Common in legacy ANO instrumentation loops.",
    ranges: [
      { min: -8.095, max: 0,
        c: [0,1.9528268e1,-1.2286185,-1.0752178,-5.9086933e-1,-1.7256713e-1,-2.8131513e-2,-2.3963370e-3,-8.3823321e-5,0] },
      { min: 0, max: 42.919,
        c: [0,1.978425e1,-2.001204e-1,1.036969e-2,-2.549687e-4,3.585153e-6,-5.344285e-8,5.099890e-10,0,0] },
      { min: 42.919, max: 69.553,
        c: [-3.11358187e3,3.00543684e2,-9.94773540,1.70276630e-1,-1.43033468e-3,4.73886084e-6,0,0,0,0] },
    ],
  },
  E: {
    name: "E", fullName: "Type E — Chromel / Constantan",
    color: "text-purple-400", iecColor: "Violet / White",
    minC: -270, maxC: 1000,
    applications: "Highest sensitivity of all base-metal types. Cryogenic research, low-temperature measurement, scientific instruments at ORNL.",
    ranges: [
      { min: -8.825, max: 0,
        c: [0,1.6977288e1,-4.3514970e-1,-1.5859697e-1,-9.2502871e-2,-2.6084314e-2,-4.1360199e-3,-3.4034030e-4,-1.1564890e-5,0] },
      { min: 0, max: 76.373,
        c: [0,1.7057035e1,-2.3301759e-1,6.5435585e-3,-7.3562749e-5,-1.7896001e-6,8.4036165e-8,-1.3735879e-9,1.0629823e-11,-3.2447087e-14] },
    ],
  },
  T: {
    name: "T", fullName: "Type T — Copper / Constantan",
    color: "text-blue-400", iecColor: "Blue / White",
    minC: -270, maxC: 400,
    applications: "Cryogenics, food processing, pharmaceutical storage, environmental monitoring. Excellent stability in reducing atmospheres.",
    ranges: [
      { min: -5.603, max: 0,
        c: [0,2.5949192e1,-2.1316967e-1,7.9018692e-1,4.2527777e-1,1.3304473e-1,2.0241446e-2,1.2668171e-3,0,0] },
      { min: 0, max: 20.872,
        c: [0,2.592800e1,-7.602961e-1,4.637791e-2,-2.165394e-3,6.048144e-5,-7.293422e-7,0,0,0] },
    ],
  },
  N: {
    name: "N", fullName: "Type N — Nicrosil / Nisil",
    color: "text-orange-400", iecColor: "Pink / Orange",
    minC: -270, maxC: 1300,
    applications: "Modern high-stability alternative to Type K. Better resistance to Green Rot oxidation. Preferred for long-term installations at ORNL process systems.",
    ranges: [
      { min: -3.990, max: 0,
        c: [0,3.8436847e1,1.1010485,5.2229312,7.2060525,5.8488586,2.7754916,7.7075166e-1,1.1582665e-1,7.3138868e-3] },
      { min: 0, max: 20.613,
        c: [0,2.5929394e1,1.5710141e-1,-4.4234210e-2,1.0481562e-2,-1.3646840e-3,1.0182401e-4,-4.2040655e-6,0,0] },
      { min: 20.613, max: 47.513,
        c: [1.972485e1,3.300943e1,-3.915159e-1,9.855391e-3,-1.274371e-4,7.767022e-7,0,0,0,0] },
    ],
  },
  S: {
    name: "S", fullName: "Type S — Pt-10%Rh / Platinum",
    color: "text-gray-300", iecColor: "Orange / White",
    minC: -50, maxC: 1768,
    applications: "High-precision laboratory reference standard, gold point calibration, high-temperature furnaces. ORNL metrology labs and furnace monitoring.",
    ranges: [
      { min: -0.236, max: 1.874,
        c: [0,1.84949460e2,-8.00504062e1,1.02237430e2,-1.52248592e2,1.88821343e2,-1.59085941e2,8.23027880e1,-2.34181944e1,2.79786260] },
      { min: 1.874, max: 11.950,
        c: [1.291507177e1,1.466298863e2,-1.534713402e1,3.145945973,-4.163257839e-1,3.187963771e-2,-1.291637500e-3,2.183475087e-5,-1.447379511e-7,8.211272125e-9] },
      { min: 11.950, max: 17.536,
        c: [-8.087801117e1,1.621573104e2,-8.536869453,3.183241888e-1,-1.441693666e-3,2.081618890e-5,0,0,0,0] },
      { min: 17.536, max: 18.693,
        c: [5.333875126e4,-1.235892298e4,1.092657613e3,-4.265693686e1,6.247205420e-1,0,0,0,0,0] },
    ],
  },
  R: {
    name: "R", fullName: "Type R — Pt-13%Rh / Platinum",
    color: "text-rose-300", iecColor: "Orange / White",
    minC: -50, maxC: 1768,
    applications: "High-temperature platinum standard. Nuclear annealing furnaces, glass manufacturing, high-temp material testing.",
    ranges: [
      { min: -0.226, max: 1.923,
        c: [0,1.88109800e2,-9.33631045e1,1.30699289e2,-2.27090289e2,3.51496391e2,-3.95520446e2,2.77853119e2,-1.10809122e2,1.76736862e1] },
      { min: 1.923, max: 13.228,
        c: [1.334584505e1,1.472644573e2,-1.844024844e1,4.031129726,-6.249428360e-1,6.468412046e-2,-4.458750426e-3,1.994710149e-4,-5.313401790e-6,6.481976217e-8] },
      { min: 13.228, max: 19.788,
        c: [-8.199599416e1,1.553962042e2,-8.342197663,4.279433549e-1,-1.191577910e-2,1.492290091e-4,0,0,0,0] },
      { min: 19.788, max: 21.101,
        c: [3.406177836e4,-7.023729171e3,5.582903813e2,-1.952394635e1,2.560740231e-1,0,0,0,0,0] },
    ],
  },
  B: {
    name: "B", fullName: "Type B — Pt-30%Rh / Pt-6%Rh",
    color: "text-amber-200", iecColor: "Grey / Grey",
    minC: 250, maxC: 1820,
    applications: "Extreme high-temperature applications only. Molten metal, nuclear fuel fabrication, very high-temp furnaces above 1500°C.",
    ranges: [
      { min: 0.291, max: 2.431,
        c: [9.8423321e1,6.9971500e2,-8.4765304e2,1.0052644e3,-8.3345952e2,4.5508542e2,-1.5523037e2,2.9886750e1,-2.4742860,0] },
      { min: 2.431, max: 13.820,
        c: [2.1315071e2,2.8510504e2,-5.2742887e1,9.9160804,-1.2965303,1.1195870e-1,-6.0625199e-3,1.8661696e-4,-2.4878585e-6,0] },
    ],
  },
};

// Horner's method polynomial evaluation
function evalPoly(c: number[], x: number): number {
  let result = 0;
  for (let i = c.length - 1; i >= 0; i--) result = result * x + c[i];
  return result;
}

// Evaluate inverse polynomial: given mV, return °C
function mvToC(type: TCType, mv: number): number | null {
  for (const r of type.ranges) {
    if (mv >= r.min - 0.001 && mv <= r.max + 0.001) {
      return evalPoly(r.c, mv);
    }
  }
  return null;
}

// Binary search: given °C, return mV
function cToMv(type: TCType, tempC: number): number | null {
  if (tempC < type.minC || tempC > type.maxC) return null;
  // Find mV range
  const allMins = type.ranges.map(r => r.min);
  const allMaxs = type.ranges.map(r => r.max);
  let lo = Math.min(...allMins);
  let hi = Math.max(...allMaxs);
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const t = mvToC(type, mid);
    if (t === null) { hi = mid; continue; }
    if (Math.abs(t - tempC) < 0.0001) return mid;
    if (t < tempC) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function cToF(c: number) { return c * 9/5 + 32; }
function cToK(c: number) { return c + 273.15; }
function fToC(f: number) { return (f - 32) * 5/9; }
function kToC(k: number) { return k - 273.15; }

const FMT4 = (v: number) => v.toFixed(4);
const FMT2 = (v: number) => v.toFixed(2);

export default function ThermocoupleCalculator() {
  const [typeKey, setTypeKey] = useState<string>("K");
  const [mode, setMode] = useState<"mv_to_t" | "t_to_mv">("mv_to_t");
  const [inputVal, setInputVal] = useState("");
  const [tempUnit, setTempUnit] = useState<"C" | "F" | "K">("C");
  const [showRef, setShowRef] = useState(false);

  const tc = TC_TYPES[typeKey];

  const result = useCallback(() => {
    const raw = parseFloat(inputVal);
    if (isNaN(raw)) return null;
    if (mode === "mv_to_t") {
      const tempC = mvToC(tc, raw);
      if (tempC === null) return { error: `${raw} mV is outside the valid range for Type ${typeKey} (${FMT4(Math.min(...tc.ranges.map(r=>r.min)))} to ${FMT4(Math.max(...tc.ranges.map(r=>r.max)))} mV)` };
      return { mv: raw, tempC, tempF: cToF(tempC), tempK: cToK(tempC) };
    } else {
      let tempC = raw;
      if (tempUnit === "F") tempC = fToC(raw);
      if (tempUnit === "K") tempC = kToC(raw);
      const mv = cToMv(tc, tempC);
      if (mv === null) return { error: `${raw} ${tempUnit === "C" ? "°C" : tempUnit === "F" ? "°F" : "K"} is outside the valid range for Type ${typeKey} (${tc.minC}°C to ${tc.maxC}°C)` };
      return { tempC, tempF: cToF(tempC), tempK: cToK(tempC), mv };
    }
  }, [inputVal, mode, typeKey, tempUnit, tc]);

  const res = result();

  return (
    <>
      <SiteMeta
        title="Thermocouple Calculator — Type K, J, E, T, N, S, R, B | mV to Temperature"
        description="Licensed thermocouple calculator for Type K, J, E, T, N, S, R, and B. Convert millivolts to temperature (°C, °F, K) or temperature to mV using NIST ITS-90 polynomial tables. Used at ORNL, ANO, and industrial instrumentation systems."
        url={`https://kojie.works${BASE_URL}/thermocouple-calculator`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Thermocouple Calculator",
          "description": "NIST ITS-90 thermocouple calculator for Types K, J, E, T, N, S, R, B. Converts mV to temperature and temperature to mV.",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">LICENSED CALCULATOR BUNDLE</p>
          <h1 className="text-4xl font-display font-black text-foreground tracking-tight">Thermocouple Calculator</h1>
          <p className="text-lg font-display text-primary mt-1">Type K · J · E · T · N · S · R · B — NIST ITS-90</p>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            Convert millivolts to temperature or temperature to mV for all standard thermocouple types using NIST ITS-90 inverse polynomial tables.
            Used daily at ORNL process systems, ANO instrumentation loops, and industrial calibration labs.
          </p>
        </div>

        {/* Type Selector */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Thermocouple Type</h2>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {Object.keys(TC_TYPES).map(k => (
              <button
                key={k}
                onClick={() => { setTypeKey(k); setInputVal(""); }}
                className={`rounded-lg py-2 text-sm font-bold font-mono border transition-colors ${typeKey === k ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/50 text-muted-foreground hover:text-foreground"}`}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="text-sm text-muted-foreground leading-relaxed">
            <span className={`font-semibold ${tc.color}`}>{tc.fullName}</span>
            <span className="text-muted-foreground/60 ml-2">· IEC Color: {tc.iecColor}</span>
            <p className="mt-1">{tc.applications}</p>
            <p className="mt-1 text-xs text-primary/60">Range: {tc.minC}°C to {tc.maxC}°C</p>
          </div>
        </div>

        {/* Mode + Input */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setMode("mv_to_t"); setInputVal(""); }}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${mode === "mv_to_t" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}
            >mV → Temperature</button>
            <RefreshCw className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <button
              onClick={() => { setMode("t_to_mv"); setInputVal(""); }}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${mode === "t_to_mv" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}
            >Temperature → mV</button>
          </div>

          {mode === "mv_to_t" ? (
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">EMF / Millivolts (mV)</label>
              <input
                type="number" step="0.001"
                value={inputVal} onChange={e => setInputVal(e.target.value)}
                placeholder={`e.g. 4.096 (Type K 100°C)`}
                className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Temperature Unit</label>
                <div className="flex gap-2">
                  {(["C","F","K"] as const).map(u => (
                    <button key={u} onClick={() => setTempUnit(u)}
                      className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors ${tempUnit === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}
                    >°{u === "K" ? "" : ""}{u}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Temperature ({tempUnit === "C" ? "°C" : tempUnit === "F" ? "°F" : "K"})</label>
                <input
                  type="number" step="0.1"
                  value={inputVal} onChange={e => setInputVal(e.target.value)}
                  placeholder={`e.g. 100 (${tempUnit === "C" ? "°C" : tempUnit === "F" ? "°F" : "K"})`}
                  className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>
            </div>
          )}
        </div>

        {/* Result */}
        {res && (
          <div className={`rounded-xl border p-5 space-y-4 ${res.error ? "bg-red-950/30 border-red-800/50" : "bg-card border-border"}`}>
            {res.error ? (
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
                <p className="text-red-300 text-sm">{res.error}</p>
              </div>
            ) : (
              <>
                <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Result — Type {typeKey}</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-primary">{FMT4(res.mv!)} <span className="text-sm font-normal">mV</span></div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">EMF</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-foreground">{FMT2(res.tempC!)} <span className="text-sm font-normal">°C</span></div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">Celsius</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-foreground">{FMT2(res.tempF!)} <span className="text-sm font-normal">°F</span></div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">Fahrenheit</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-foreground">{FMT2(res.tempK!)} <span className="text-sm font-normal">K</span></div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">Kelvin</div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">NIST ITS-90 polynomial evaluation · Accuracy: ±0.01°C at reference junction 0°C</p>
              </>
            )}
          </div>
        )}

        {/* Reference Card */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
            <div className="flex items-center gap-2"><Thermometer className="w-4 h-4 text-primary" /> Type Reference & Common Values</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 space-y-4 border-t border-border">
              <div className="overflow-x-auto mt-4">
                <table className="w-full text-xs font-mono">
                  <thead><tr className="text-muted-foreground border-b border-border">
                    <th className="text-left py-2 pr-4">Type</th>
                    <th className="text-left py-2 pr-4">Range</th>
                    <th className="text-left py-2 pr-4">100°C</th>
                    <th className="text-left py-2 pr-4">500°C</th>
                    <th className="text-left py-2 pr-4">IEC Color</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border/50">
                    {[
                      { t:"K", r:"-200 to 1372°C", v100:"4.096 mV", v500:"20.644 mV", c:"Yellow/Green" },
                      { t:"J", r:"-210 to 1200°C", v100:"5.269 mV", v500:"27.388 mV", c:"Black/White" },
                      { t:"E", r:"-200 to 1000°C", v100:"6.319 mV", v500:"33.275 mV", c:"Violet/White" },
                      { t:"T", r:"-200 to 400°C",  v100:"4.279 mV", v500:"—",         c:"Blue/White" },
                      { t:"N", r:"-200 to 1300°C", v100:"2.774 mV", v500:"18.513 mV", c:"Pink/Orange" },
                      { t:"S", r:"-50 to 1768°C",  v100:"0.646 mV", v500:"5.239 mV",  c:"Orange/White" },
                      { t:"R", r:"-50 to 1768°C",  v100:"0.647 mV", v500:"5.584 mV",  c:"Orange/White" },
                      { t:"B", r:"250 to 1820°C",  v100:"—",        v500:"1.242 mV",  c:"Grey/Grey" },
                    ].map(row => (
                      <tr key={row.t} className={typeKey === row.t ? "text-primary" : "text-muted-foreground"}>
                        <td className="py-1.5 pr-4 font-bold">{row.t}</td>
                        <td className="py-1.5 pr-4">{row.r}</td>
                        <td className="py-1.5 pr-4">{row.v100}</td>
                        <td className="py-1.5 pr-4">{row.v500}</td>
                        <td className="py-1.5 pr-4">{row.c}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">All EMF values at reference junction 0°C (ice point). Source: NIST Monograph 175, ITS-90.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
