import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Thermometer } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}rtd-calculator`;

// IEC 60751 Callendar-Van Dusen coefficients
const A = 3.9083e-3;
const B = -5.775e-7;
const C = -4.183e-12;

function tempToResistance(T: number, R0: number): number {
  if (T >= 0) {
    return R0 * (1 + A * T + B * T * T);
  }
  return R0 * (1 + A * T + B * T * T + C * (T - 100) * T * T * T);
}

function resistanceToTemp(R: number, R0: number): number {
  if (R >= R0) {
    // Quadratic formula for T ≥ 0
    const disc = A * A - 4 * B * (1 - R / R0);
    if (disc < 0) return NaN;
    return (-A + Math.sqrt(disc)) / (2 * B);
  }
  // Newton-Raphson for T < 0
  let T = ((R / R0 - 1) / A); // linear initial guess
  for (let i = 0; i < 150; i++) {
    const Rc = R0 * (1 + A * T + B * T * T + C * (T - 100) * T * T * T);
    const dR = R0 * (A + 2 * B * T + C * (4 * T * T * T - 300 * T * T));
    if (Math.abs(dR) < 1e-15) break;
    const dT = (R - Rc) / dR;
    T += dT;
    if (Math.abs(dT) < 0.00001) break;
  }
  return T;
}

const cToF = (c: number) => c * 9 / 5 + 32;
const cToK  = (c: number) => c + 273.15;
const fToC  = (f: number) => (f - 32) * 5 / 9;

type Mode = "tempToR" | "rToTemp";

export default function RTDCalculator() {
  const [rtdType,   setRtdType]   = useState("PT100");
  const [mode,      setMode]      = useState<Mode>("tempToR");
  const [tempUnit,  setTempUnit]  = useState("C");
  const [tempInput, setTempInput] = useState("");
  const [rInput,    setRInput]    = useState("");

  type Result = {
    tempC: number; tempF: number; tempK: number; resistance: number;
    r0: number; pctChange: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  const R0 = rtdType === "PT100" ? 100 : 1000;

  function calculate() {
    setError(""); setResult(null);

    if (mode === "tempToR") {
      const raw = parseFloat(tempInput);
      if (isNaN(raw)) { setError("Enter a valid temperature."); return; }
      const tempC = tempUnit === "F" ? fToC(raw) : tempUnit === "K" ? raw - 273.15 : raw;
      if (tempC < -200 || tempC > 850) { setError("Temperature must be between −200 °C and 850 °C (IEC 60751 range)."); return; }
      const resistance = tempToResistance(tempC, R0);
      setResult({ tempC, tempF: cToF(tempC), tempK: cToK(tempC), resistance, r0: R0, pctChange: (resistance - R0) / R0 * 100 });
    } else {
      const R = parseFloat(rInput);
      if (isNaN(R) || R <= 0) { setError("Enter a positive resistance value."); return; }
      const minR = tempToResistance(-200, R0);
      const maxR = tempToResistance(850,  R0);
      if (R < minR || R > maxR) { setError(`Resistance out of range (${minR.toFixed(2)} – ${maxR.toFixed(2)} Ω for ${rtdType}).`); return; }
      const tempC = resistanceToTemp(R, R0);
      if (isNaN(tempC)) { setError("Could not converge — check input value."); return; }
      setResult({ tempC, tempF: cToF(tempC), tempK: cToK(tempC), resistance: R, r0: R0, pctChange: (R - R0) / R0 * 100 });
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "RTD Temperature Calculator (PT100 / PT1000)",
        "applicationCategory": "UtilitiesApplication",
        "url": canonical,
        "description": "Convert between temperature and resistance for PT100 and PT1000 RTDs using the IEC 60751 Callendar-Van Dusen equation. Bidirectional: enter temperature to get resistance, or resistance to get temperature.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "RTD Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you calculate PT100 resistance from temperature?", "acceptedAnswer": { "@type": "Answer", "text": "Use the IEC 60751 Callendar-Van Dusen equation. For T ≥ 0°C: R(T) = R₀ × (1 + A×T + B×T²). For T < 0°C: R(T) = R₀ × (1 + A×T + B×T² + C×(T-100)×T³). Coefficients: A = 3.9083×10⁻³, B = -5.775×10⁻⁷, C = -4.183×10⁻¹². At 100°C, a PT100 reads 138.51Ω." } },
          { "@type": "Question", "name": "What is the difference between PT100 and PT1000?", "acceptedAnswer": { "@type": "Answer", "text": "PT100 has a nominal resistance of 100Ω at 0°C. PT1000 has a nominal resistance of 1000Ω at 0°C. Both follow the same IEC 60751 Callendar-Van Dusen equation — only R₀ changes. PT1000 is preferred for long cable runs because the 10× higher base resistance means cable resistance is a smaller fraction of the total loop resistance, resulting in less measurement error." } },
        ],
      },
    ],
  };

  const R_0C   = R0;
  const R_100C = tempToResistance(100, R0);
  const R_n40C = tempToResistance(-40, R0);

  return (
    <>
      <SiteMeta
        title="RTD Calculator — PT100 / PT1000 Temperature to Resistance | Kojie"
        description="Convert temperature to resistance (and resistance to temperature) for PT100 and PT1000 RTDs using the IEC 60751 Callendar-Van Dusen equation. Bidirectional, °C/°F/K. Free."
        keywords="PT100 calculator, PT1000 calculator, RTD resistance temperature, Callendar-Van Dusen calculator, PT100 resistance table, IEC 60751 RTD"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Thermometer className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            RTD Calculator<br />
            <span className="text-primary">PT100 / PT1000</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            IEC 60751 Callendar-Van Dusen equation. Convert temperature → resistance or resistance →
            temperature for PT100 and PT1000 sensors. Accepts °C, °F, and K.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">RTD Type</Label>
              <Select value={rtdType} onValueChange={setRtdType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PT100">PT100 (R₀ = 100 Ω at 0°C)</SelectItem>
                  <SelectItem value="PT1000">PT1000 (R₀ = 1000 Ω at 0°C)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Conversion Direction</Label>
              <Select value={mode} onValueChange={v => { setMode(v as Mode); setResult(null); setError(""); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tempToR">Temperature → Resistance (Ω)</SelectItem>
                  <SelectItem value="rToTemp">Resistance (Ω) → Temperature</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {mode === "tempToR" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Temperature</Label>
                <Input type="number" step="any" placeholder="e.g. 100"
                  value={tempInput} onChange={e => setTempInput(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Unit</Label>
                <Select value={tempUnit} onValueChange={setTempUnit}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="C">°C (Celsius)</SelectItem>
                    <SelectItem value="F">°F (Fahrenheit)</SelectItem>
                    <SelectItem value="K">K (Kelvin)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Measured Resistance (Ω)</Label>
              <Input type="number" min="0" step="any" placeholder={`e.g. ${R_100C.toFixed(2)}`}
                value={rInput} onChange={e => setRInput(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">
                Valid range: {tempToResistance(-200, R0).toFixed(2)} Ω (−200°C) to {tempToResistance(850, R0).toFixed(2)} Ω (850°C)
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Convert →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Result</p>
              <div className="flex flex-wrap gap-8">
                {mode === "tempToR" ? (
                  <>
                    <Stat label={`${rtdType} Resistance`} value={`${result.resistance.toFixed(4)} Ω`} />
                    <Stat label="Change from R₀" value={`${result.pctChange >= 0 ? "+" : ""}${result.pctChange.toFixed(4)}%`} />
                  </>
                ) : (
                  <>
                    <Stat label="Temperature (°C)" value={`${result.tempC.toFixed(4)} °C`} />
                    <Stat label="Temperature (°F)" value={`${result.tempF.toFixed(4)} °F`} />
                    <Stat label="Temperature (K)"  value={`${result.tempK.toFixed(4)} K`} />
                  </>
                )}
              </div>
              {mode === "tempToR" && (
                <p className="text-xs text-muted-foreground mt-3">
                  Input: {result.tempC.toFixed(4)} °C = {result.tempF.toFixed(4)} °F = {result.tempK.toFixed(4)} K
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">
                {rtdType} Reference Points
              </p>
              {[
                { label: "−200 °C", r: tempToResistance(-200, R0) },
                { label: "−40 °C",  r: R_n40C },
                { label: "0 °C (R₀)", r: R_0C },
                { label: "100 °C",  r: R_100C },
                { label: "200 °C",  r: tempToResistance(200, R0) },
                { label: "500 °C",  r: tempToResistance(500, R0) },
                { label: "850 °C",  r: tempToResistance(850, R0) },
              ].map(p => (
                <div key={p.label} className={`flex justify-between text-sm py-1.5 border-b border-border/30 last:border-0 ${
                  Math.abs(p.r - result.resistance) < 0.005 ? "text-primary font-semibold" : "text-muted-foreground"
                }`}>
                  <span>{p.label}</span>
                  <span>{p.r.toFixed(3)} Ω</span>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              IEC 60751:2022 Callendar-Van Dusen. A = 3.9083×10⁻³, B = −5.775×10⁻⁷, C = −4.183×10⁻¹² (T &lt; 0°C only). Accuracy class B tolerance: ±(0.30 + 0.005|T|) °C. Does not include lead resistance correction — subtract 2-wire or 3-wire lead resistance as appropriate for your wiring configuration.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-2xl font-bold text-primary">{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}
