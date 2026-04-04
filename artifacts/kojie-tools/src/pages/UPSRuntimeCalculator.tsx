import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Zap } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}ups-runtime-calculator`;

const CONFIGURATIONS = [
  { id: "48v",   label: "48V DC string (telecom/small UPS)",  voltage: 48  },
  { id: "120v",  label: "120V DC string (mid-range UPS)",     voltage: 120 },
  { id: "240v",  label: "240V DC string (large 3-phase UPS)", voltage: 240 },
  { id: "480v",  label: "480V DC string (utility-scale UPS)", voltage: 480 },
];

function ratingLabel(minutes: number) {
  if (minutes >= 60)  return { label: "Excellent", color: "text-emerald-400", desc: "Sufficient for graceful shutdown + extended generator start sequencing." };
  if (minutes >= 15)  return { label: "Good",       color: "text-orange-400",   desc: "Standard tier-3 bridge time. Adequate for generator transfer if generator is on-site." };
  if (minutes >= 5)   return { label: "Marginal",   color: "text-yellow-400", desc: "Minimal bridge time. Generator must start and transfer within this window." };
  return { label: "Insufficient", color: "text-red-400", desc: "Under 5 minutes. High risk of ungraceful shutdown before generator transfer. Increase battery capacity." };
}

export default function UPSRuntimeCalculator() {
  const [loadKw,   setLoadKw]   = useState("");
  const [ah,       setAh]       = useState("");
  const [strings,  setStrings]  = useState("1");
  const [effPct,   setEffPct]   = useState("95");
  const [config,   setConfig]   = useState("120v");
  const [result, setResult] = useState<null | {
    runtimeMin: number; runtimeSec: number; totalAh: number; totalWh: number; loadW: number;
  }>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError(""); setResult(null);
    const load    = parseFloat(loadKw) * 1000;
    const ahVal   = parseFloat(ah);
    const strVal  = parseInt(strings) || 1;
    const eff     = parseFloat(effPct) / 100;
    const volt    = CONFIGURATIONS.find(c => c.id === config)!.voltage;

    if (!load || load <= 0)     { setError("Enter a positive load in kW."); return; }
    if (!ahVal || ahVal <= 0)   { setError("Enter a positive battery capacity in Ah."); return; }
    if (eff <= 0 || eff > 1)    { setError("Efficiency must be between 1% and 100%."); return; }

    const totalAh   = ahVal * strVal;
    const totalWh   = totalAh * volt;
    const runtimeH  = (totalWh * eff) / load;
    const runtimeMin = runtimeH * 60;
    const runtimeSec = runtimeMin * 60;

    setResult({ runtimeMin, runtimeSec, totalAh, totalWh, loadW: load });
  }

  const rating = result ? ratingLabel(result.runtimeMin) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "UPS Battery Runtime Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate UPS battery runtime in minutes for data center UPS systems. Enter load (kW), battery Ah, voltage string configuration, and efficiency to get runtime.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "UPS Runtime Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you calculate UPS battery runtime?", "acceptedAnswer": { "@type": "Answer", "text": "UPS runtime (hours) = (Battery Ah × Battery Voltage × Efficiency) ÷ Load (watts). Example: 100 Ah × 120V × 0.95 efficiency ÷ 10,000W = 1.14 hours (68 minutes). Multiply by number of battery strings for parallel configurations." } },
          { "@type": "Question", "name": "What is a typical data center UPS runtime?", "acceptedAnswer": { "@type": "Answer", "text": "Most data center UPS systems are sized for 10–20 minutes of runtime at full load — enough to bridge from utility failure to generator transfer (typically 10–30 seconds) plus margin for generator warming and load transfer. Mission-critical facilities often target 15–30 minutes." } },
          { "@type": "Question", "name": "How many battery strings do I need for 15 minutes of runtime?", "acceptedAnswer": { "@type": "Answer", "text": "Use the formula: Ah required = (Load × minutes) ÷ (60 × Voltage × Efficiency). Example for 100 kW at 120V: (100,000 × 15) ÷ (60 × 120 × 0.95) = 219 Ah. If each string is 100 Ah, you need 3 strings." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="UPS Battery Runtime Calculator | Kojie"
        description="Calculate UPS battery runtime for data centers. Enter load (kW), Ah capacity, voltage string, and efficiency to get runtime in minutes — free, no login."
        keywords="UPS runtime calculator, UPS battery runtime, data center UPS sizing, battery runtime formula, UPS Ah calculator, kW to runtime"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            UPS Battery<br />
            <span className="text-primary">Runtime Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Enter your UPS load, battery bank capacity, voltage string configuration, and efficiency
            to calculate runtime in minutes and evaluate your generator bridge strategy.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">UPS Load (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 100"
                value={loadKw} onChange={e => setLoadKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">IT load the UPS must support during an outage.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Battery Capacity per String (Ah)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 100"
                value={ah} onChange={e => setAh(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Ah rating from battery spec sheet (typically at C10 or C8 rate).</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Number of Battery Strings</Label>
              <Input type="number" min="1" step="1" placeholder="e.g. 1"
                value={strings} onChange={e => setStrings(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Parallel strings multiply total Ah (not voltage).</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">UPS Efficiency (%)</Label>
              <Input type="number" min="1" max="100" step="any" placeholder="e.g. 95"
                value={effPct} onChange={e => setEffPct(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Typical: 92–96% at full load. Check UPS spec sheet.</p>
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Battery String Voltage Configuration</Label>
            <Select value={config} onValueChange={setConfig}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CONFIGURATIONS.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Runtime →
          </Button>
        </div>

        {result && rating && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${
              rating.label === "Excellent" ? "border-emerald-400/30 bg-emerald-400/10" :
              rating.label === "Good"      ? "border-orange-400/30 bg-orange-400/10" :
              rating.label === "Marginal"  ? "border-yellow-400/30 bg-yellow-400/10" :
                                             "border-red-400/30 bg-red-400/10"
            }`}>
              <p className={`text-xs font-mono uppercase tracking-widest mb-2 ${rating.color}`}>
                {rating.label} — {rating.label === "Insufficient" ? "Increase capacity" : "Generator bridge assessment"}
              </p>
              <div className="flex flex-wrap gap-8 mb-3">
                <div>
                  <div className="text-3xl font-bold text-foreground">{result.runtimeMin.toFixed(1)} min</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Runtime at specified load</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{Math.floor(result.runtimeSec / 3600)}h {Math.floor((result.runtimeSec % 3600) / 60)}m</div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Hours : Minutes</div>
                </div>
              </div>
              <p className={`text-sm ${rating.color}`}>{rating.desc}</p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Battery Bank Summary</p>
              <RowPlain label="Total bank capacity (Ah)"  value={`${result.totalAh.toLocaleString()} Ah`} />
              <RowPlain label="Total stored energy (Wh)"  value={`${result.totalWh.toLocaleString("en-US", { maximumFractionDigits: 0 })} Wh (${(result.totalWh / 1000).toFixed(1)} kWh)`} />
              <RowPlain label="Load at discharge"         value={`${(result.loadW / 1000).toFixed(1)} kW (${result.loadW.toLocaleString()} W)`} />
              <RowPlain label="String voltage"            value={`${CONFIGURATIONS.find(c => c.id === config)!.voltage}V DC`} />
              <RowPlain label="Strings"                   value={`${strings} parallel string${parseInt(strings) !== 1 ? "s" : ""}`} />
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Calculation assumes constant load and does not account for battery Peukert effect at high discharge rates. For runtime under 5 minutes, apply a 0.85 derating factor to account for high-rate discharge losses. Verify against UPS manufacturer runtime curves.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function RowPlain({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground">{value}</span>
    </div>
  );
}
