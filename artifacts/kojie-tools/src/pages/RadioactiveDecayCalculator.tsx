import { useState } from "react";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Radiation } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}radioactive-decay-calculator`;

type Isotope = { label: string; halfLife: number; unit: "s" | "min" | "hr" | "d" | "yr" };
const ISOTOPES: Isotope[] = [
  { label: "Custom",        halfLife: 0,         unit: "d"   },
  { label: "Tc-99m",        halfLife: 6.0072,    unit: "hr"  },
  { label: "Au-198",        halfLife: 2.6943,    unit: "d"   },
  { label: "I-131",         halfLife: 8.0252,    unit: "d"   },
  { label: "Tl-201",        halfLife: 3.0421,    unit: "d"   },
  { label: "Ir-192",        halfLife: 73.83,     unit: "d"   },
  { label: "Cr-51",         halfLife: 27.7025,   unit: "d"   },
  { label: "Mn-54",         halfLife: 312.03,    unit: "d"   },
  { label: "Co-57",         halfLife: 271.74,    unit: "d"   },
  { label: "Zn-65",         halfLife: 244.26,    unit: "d"   },
  { label: "Ba-133",        halfLife: 10.511,    unit: "yr"  },
  { label: "Cs-134",        halfLife: 2.0652,    unit: "yr"  },
  { label: "Eu-152",        halfLife: 13.517,    unit: "yr"  },
  { label: "H-3 (Tritium)", halfLife: 12.32,     unit: "yr"  },
  { label: "Na-22",         halfLife: 2.6019,    unit: "yr"  },
  { label: "Co-60",         halfLife: 5.2711,    unit: "yr"  },
  { label: "Sr-90",         halfLife: 28.80,     unit: "yr"  },
  { label: "Cs-137",        halfLife: 30.17,     unit: "yr"  },
  { label: "C-14",          halfLife: 5730,      unit: "yr"  },
  { label: "Ra-226",        halfLife: 1600,      unit: "yr"  },
  { label: "Am-241",        halfLife: 432.2,     unit: "yr"  },
  { label: "Pu-239",        halfLife: 24110,     unit: "yr"  },
  { label: "U-235",         halfLife: 703.8e6,   unit: "yr"  },
  { label: "U-238",         halfLife: 4.468e9,   unit: "yr"  },
  { label: "Th-232",        halfLife: 1.401e10,  unit: "yr"  },
];

type ActUnit = "Ci" | "mCi" | "uCi" | "nCi" | "Bq" | "kBq" | "MBq" | "GBq" | "dpm" | "pCi";
const ACT_UNITS: ActUnit[] = ["Ci","mCi","uCi","nCi","Bq","kBq","MBq","GBq","dpm","pCi"];

// Convert any unit to Bq
function toBq(val: number, unit: ActUnit): number {
  switch (unit) {
    case "Ci":  return val * 3.7e10;
    case "mCi": return val * 3.7e7;
    case "uCi": return val * 3.7e4;
    case "nCi": return val * 37;
    case "Bq":  return val;
    case "kBq": return val * 1e3;
    case "MBq": return val * 1e6;
    case "GBq": return val * 1e9;
    case "dpm": return val / 60;
    case "pCi": return val * 0.037;
  }
}
function fromBq(bq: number, unit: ActUnit): number {
  switch (unit) {
    case "Ci":  return bq / 3.7e10;
    case "mCi": return bq / 3.7e7;
    case "uCi": return bq / 3.7e4;
    case "nCi": return bq / 37;
    case "Bq":  return bq;
    case "kBq": return bq / 1e3;
    case "MBq": return bq / 1e6;
    case "GBq": return bq / 1e9;
    case "dpm": return bq * 60;
    case "pCi": return bq / 0.037;
  }
}

// Convert half-life to seconds
function hlToSeconds(hl: number, unit: string): number {
  switch (unit) {
    case "s":   return hl;
    case "min": return hl * 60;
    case "hr":  return hl * 3600;
    case "d":   return hl * 86400;
    case "yr":  return hl * 365.25 * 86400;
    default:    return hl * 86400;
  }
}

// Convert elapsed time to seconds
function elapsedToSec(val: number, unit: string): number {
  return hlToSeconds(val, unit);
}

const fmt = (n: number): string => {
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e9 || abs < 0.001) return n.toExponential(4);
  if (abs >= 1000) return n.toLocaleString("en-US", { maximumSignificantDigits: 6 });
  return n.toPrecision(6).replace(/\.?0+$/, "");
};

export default function RadioactiveDecayCalculator() {
  const [isotope,   setIsotope]   = useState("I-131");
  const [customHL,  setCustomHL]  = useState("");
  const [customUnit, setCustomUnit] = useState<string>("d");
  const [a0,        setA0]        = useState("");
  const [a0Unit,    setA0Unit]    = useState<ActUnit>("uCi");
  const [elapsed,   setElapsed]   = useState("");
  const [timeUnit,  setTimeUnit]  = useState("d");

  type Result = {
    A0_Bq: number; At_Bq: number; decayFactor: number; pctRemain: number;
    lambdaPerSec: number; t_half: number; t_tenth: number; t_hundredth: number;
    elapsedSec: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  const selectedIsotope = ISOTOPES.find(i => i.label === isotope)!;

  function getHalfLifeSec(): number {
    if (isotope === "Custom") {
      const hl = parseFloat(customHL);
      if (!hl || hl <= 0) return NaN;
      return hlToSeconds(hl, customUnit);
    }
    return hlToSeconds(selectedIsotope.halfLife, selectedIsotope.unit);
  }

  function calculate() {
    setError(""); setResult(null);
    const a0Val = parseFloat(a0);
    const tVal  = parseFloat(elapsed);
    if (!a0Val || a0Val <= 0)  { setError("Enter a positive initial activity."); return; }
    if (isNaN(tVal) || tVal < 0) { setError("Enter a non-negative elapsed time."); return; }

    const hlSec = getHalfLifeSec();
    if (isNaN(hlSec) || hlSec <= 0) { setError("Enter a valid half-life."); return; }

    const A0_Bq = toBq(a0Val, a0Unit);
    const elapsedSec = elapsedToSec(tVal, timeUnit);
    const lambda = Math.LN2 / hlSec;
    const decayFactor = Math.exp(-lambda * elapsedSec);
    const At_Bq = A0_Bq * decayFactor;

    const t_half      = hlSec;
    const t_tenth     = Math.log(10) / lambda;
    const t_hundredth = Math.log(100) / lambda;

    setResult({ A0_Bq, At_Bq, decayFactor, pctRemain: decayFactor * 100, lambdaPerSec: lambda, t_half, t_tenth, t_hundredth, elapsedSec });
  }

  function fmtTime(sec: number): string {
    if (sec < 120)       return `${sec.toFixed(1)} s`;
    if (sec < 7200)      return `${(sec/60).toFixed(2)} min`;
    if (sec < 172800)    return `${(sec/3600).toFixed(3)} hr`;
    if (sec < 365.25*86400*2) return `${(sec/86400).toFixed(2)} d`;
    return `${(sec/(365.25*86400)).toFixed(4)} yr`;
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Radioactive Decay Calculator",
        "applicationCategory": "UtilitiesApplication",
        "url": canonical,
        "description": "Calculate remaining radioactivity after any elapsed time using A(t) = A₀ × e^(-λt). Includes 24 common isotopes (H-3, C-14, I-131, Cs-137, Co-60, Tc-99m, Am-241, Pu-239 and more). Results in Ci, mCi, µCi, Bq, MBq, dpm, pCi.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Radioactive Decay Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you calculate radioactive decay?", "acceptedAnswer": { "@type": "Answer", "text": "A(t) = A₀ × e^(−λt), where A₀ is initial activity, λ is the decay constant (λ = ln(2) / t½), and t is elapsed time. The decay factor e^(−λt) equals (0.5)^(t/t½) — the activity halves every half-life." } },
          { "@type": "Question", "name": "How long does it take for radioactivity to reach 1% of its original value?", "acceptedAnswer": { "@type": "Answer", "text": "Time to 1% remaining = log(100) / λ = 6.644 × t½. For Cs-137 with a 30.17-year half-life: 6.644 × 30.17 = 200.5 years. For I-131 with an 8.025-day half-life: 6.644 × 8.025 = 53.3 days." } },
          { "@type": "Question", "name": "How many half-lives until a radioisotope is gone?", "acceptedAnswer": { "@type": "Answer", "text": "Radioactive decay is asymptotic — it never truly reaches zero. After 10 half-lives, 0.097% remains. After 20 half-lives, 0.0001% remains. NRC guidance for 'insignificant' residual activity generally uses 10 half-lives as a practical limit for short-lived isotopes, at which point less than 0.1% of the original activity remains." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Radioactive Decay Calculator — A(t) = A₀·e^(-λt) | Kojie"
        description="Calculate remaining activity after any elapsed time for 24 common isotopes including I-131, Cs-137, Co-60, Tc-99m, Am-241, H-3, C-14, Pu-239. Results in Ci, MBq, dpm, pCi. Free."
        keywords="radioactive decay calculator, half-life calculator, activity decay calculator, radioactive decay formula, nuclear decay calculator, isotope decay"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Radiation className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Radioactive Decay<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            A(t) = A₀ × e<sup>−λt</sup>. Enter initial activity, elapsed time, and select isotope.
            Outputs remaining activity in Ci, mCi, µCi, Bq, MBq, dpm, and pCi simultaneously.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Isotope</Label>
            <Select value={isotope} onValueChange={setIsotope}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ISOTOPES.map(i => (
                  <SelectItem key={i.label} value={i.label}>
                    {i.label === "Custom" ? "Custom isotope" : `${i.label} — t½ = ${i.halfLife.toLocaleString()} ${i.unit}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isotope === "Custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Half-Life Value</Label>
                <Input type="number" min="0" step="any" placeholder="e.g. 30.17"
                  value={customHL} onChange={e => setCustomHL(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Half-Life Unit</Label>
                <Select value={customUnit} onValueChange={setCustomUnit}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="s">Seconds</SelectItem>
                    <SelectItem value="min">Minutes</SelectItem>
                    <SelectItem value="hr">Hours</SelectItem>
                    <SelectItem value="d">Days</SelectItem>
                    <SelectItem value="yr">Years</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Initial Activity (A₀)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 10"
                value={a0} onChange={e => setA0(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Activity Units</Label>
              <Select value={a0Unit} onValueChange={v => setA0Unit(v as ActUnit)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ACT_UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Elapsed Time</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 30"
                value={elapsed} onChange={e => setElapsed(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Time Unit</Label>
              <Select value={timeUnit} onValueChange={setTimeUnit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="s">Seconds</SelectItem>
                  <SelectItem value="min">Minutes</SelectItem>
                  <SelectItem value="hr">Hours</SelectItem>
                  <SelectItem value="d">Days</SelectItem>
                  <SelectItem value="yr">Years</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Remaining Activity →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Remaining Activity after {elapsed} {timeUnit}</p>
              <div className="flex flex-wrap gap-6 mt-3">
                <div>
                  <div className="text-3xl font-bold text-primary">{result.pctRemain.toFixed(4)}%</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Fraction remaining</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{(result.decayFactor).toExponential(4)}</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Decay factor</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Remaining Activity — All Units</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-3 gap-x-4">
                {ACT_UNITS.map(u => (
                  <div key={u} className={u === a0Unit ? "text-primary font-semibold" : "text-foreground"}>
                    <div className="text-xs text-muted-foreground">{u}</div>
                    <div className="text-sm font-semibold">{fmt(fromBq(result.At_Bq, u))}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Decay Milestones</p>
              <Row label="Half-life (t½)"         value={fmtTime(result.t_half)} />
              <Row label="Time to 10% remaining (3.32 t½)"  value={fmtTime(result.t_tenth)} />
              <Row label="Time to 1% remaining (6.64 t½)"   value={fmtTime(result.t_hundredth)} />
              <Row label="Elapsed time"           value={fmtTime(result.elapsedSec)} />
              <Row label="Decay constant λ"       value={`${result.lambdaPerSec.toExponential(4)} s⁻¹`} />
              <Row label="Half-lives elapsed"     value={`${(result.elapsedSec / result.t_half).toFixed(3)}`} highlight />
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Simple exponential decay — single isotope, no ingrowth of progeny. For decay chain calculations (e.g. U-238 → Th-234 → Pa-234m, or Ra-226 → Rn-222 ingrowth) use the Bateman equations or ORIGEN/MicroShield.
            </div>
          </div>
        )}
        {result && (
          <NuclearAIPanel
            calculator="radioactive-decay-calculator"
            inputs={{ isotope, activityUnit: a0Unit, elapsedTime: elapsed, timeUnit }}
            outputs={{ percentRemaining: result.pctRemain, decayFactor: result.decayFactor, activityAt_Bq: result.At_Bq, halfLife_sec: result.t_half }}
          />
        )}
      </div>
    </>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm gap-4">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`font-semibold text-right ${highlight ? "text-primary" : "text-foreground"}`}>{value}</span>
    </div>
  );
}
