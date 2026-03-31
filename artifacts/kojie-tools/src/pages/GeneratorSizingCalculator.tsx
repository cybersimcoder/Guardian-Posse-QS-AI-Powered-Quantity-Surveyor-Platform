import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Zap, CheckCircle } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}generator-sizing-calculator`;

const STANDARD_SIZES_KVA = [20, 30, 45, 60, 80, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000];

function nextStandardSize(kva: number): number {
  return STANDARD_SIZES_KVA.find(s => s >= kva) ?? kva * 1.25;
}

const FUEL_LB_PER_GAL = 6.76;
const BTU_PER_GAL_DIESEL = 137_000;
const DIESEL_KWH_EFFICIENCY = 0.35;
const KWH_PER_GAL = BTU_PER_GAL_DIESEL * DIESEL_KWH_EFFICIENCY / 3_412;

export default function GeneratorSizingCalculator() {
  const [itKw,      setItKw]      = useState("");
  const [coolingKw, setCoolingKw] = useState("");
  const [otherKw,   setOtherKw]   = useState("");
  const [surgeFactor, setSurgeFactor] = useState("1.25");
  const [pf,        setPf]        = useState("0.8");
  const [tankGal,   setTankGal]   = useState("");

  const [result, setResult] = useState<null | {
    totalKw: number; surgeKw: number; requiredKva: number; standardKva: number;
    standardKw: number; fuelGphAtLoad: number; fuelGphAtFull: number;
    runtimeHours: number | null; loadPct: number;
  }>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError(""); setResult(null);
    const it      = parseFloat(itKw)      || 0;
    const cool    = parseFloat(coolingKw) || 0;
    const other   = parseFloat(otherKw)   || 0;
    const surge   = parseFloat(surgeFactor);
    const pfVal   = parseFloat(pf);
    const tank    = parseFloat(tankGal)   || 0;

    if (it <= 0 && cool <= 0 && other <= 0) { setError("Enter at least one load."); return; }
    if (surge < 1 || surge > 3) { setError("Starting surge factor should be between 1.0 and 3.0."); return; }
    if (pfVal <= 0 || pfVal > 1) { setError("Power factor must be between 0.1 and 1.0."); return; }

    const totalKw     = it + cool + other;
    const surgeKw     = totalKw * surge;
    const requiredKva = surgeKw / pfVal;
    const standardKva = nextStandardSize(requiredKva);
    const standardKw  = standardKva * pfVal;
    const loadPct     = (totalKw / standardKw) * 100;
    const fuelGphAtLoad = totalKw / KWH_PER_GAL;
    const fuelGphAtFull = standardKw / KWH_PER_GAL;
    const runtimeHours = tank > 0 ? tank / fuelGphAtLoad : null;

    setResult({ totalKw, surgeKw, requiredKva, standardKva, standardKw, fuelGphAtLoad, fuelGphAtFull, runtimeHours, loadPct });
  }

  const loadColor = result
    ? result.loadPct < 50  ? "text-yellow-400"
    : result.loadPct < 85  ? "text-emerald-400"
    : "text-red-400"
    : "";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Data Center Generator Sizing Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate the correct standby generator size (kVA/kW) for your data center. Accounts for starting surge, power factor, fuel consumption rate, and tank runtime.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Generator Sizing Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you size a standby generator for a data center?", "acceptedAnswer": { "@type": "Answer", "text": "Add all loads (IT equipment, cooling, lighting, misc). Apply a starting surge factor (1.25–1.5×) to account for motor starting loads (CRAC compressors, chiller motors). Divide by power factor (typically 0.8) to get required kVA. Round up to the next standard generator size." } },
          { "@type": "Question", "name": "What power factor should I use for generator sizing?", "acceptedAnswer": { "@type": "Answer", "text": "Use 0.8 (80%) as the standard generator power factor — this is the rating convention used by most generator manufacturers. IT equipment typically presents a near-unity power factor, but CRAC/CRAH cooling units with compressor motors can be 0.85–0.9, and combined loads across a data center typically average 0.85–0.90." } },
          { "@type": "Question", "name": "How much fuel does a data center generator use per hour?", "acceptedAnswer": { "@type": "Answer", "text": "A diesel generator consumes approximately 0.05–0.07 gallons per kWh at typical load (based on 35% thermal efficiency for diesel at ~137,000 BTU/gallon). A 500 kW generator running at 70% load consumes approximately 24–28 gallons per hour. Size your day tank for at least 8 hours of runtime at full load." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center Generator Sizing Calculator | Kojie"
        description="Calculate standby generator size (kVA/kW) for your data center. Accounts for starting surge, power factor, fuel consumption, and tank runtime — free, no login."
        keywords="generator sizing calculator, data center generator kVA, standby generator sizing, generator kW calculator, diesel generator fuel consumption, data center backup power"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Generator Sizing<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Enter your data center loads to calculate required generator kVA, the next standard
            commercial generator size, fuel consumption rate, and tank runtime.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IT Equipment Load (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 500"
                value={itKw} onChange={e => setItKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Servers, storage, networking.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Cooling System Load (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 200"
                value={coolingKw} onChange={e => setCoolingKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">CRAC/CRAH, chillers, cooling tower.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Other Loads (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 20"
                value={otherKw} onChange={e => setOtherKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Lighting, security, misc.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Starting Surge Factor</Label>
              <Input type="number" min="1" max="3" step="0.05" placeholder="e.g. 1.25"
                value={surgeFactor} onChange={e => setSurgeFactor(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">1.25 = motors &lt;100 HP · 1.5 = large compressors/chillers.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Generator Power Factor</Label>
              <Input type="number" min="0.1" max="1" step="0.01" placeholder="e.g. 0.8"
                value={pf} onChange={e => setPf(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Standard generator rating PF = 0.8. Check spec sheet.</p>
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Day Tank Capacity (gallons) — optional</Label>
            <Input type="number" min="0" step="any" placeholder="e.g. 500"
              value={tankGal} onChange={e => setTankGal(e.target.value)} />
            <p className="text-[10px] text-muted-foreground mt-1">Leave blank to skip fuel runtime calculation.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Generator Size →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Recommended Generator</p>
              <div className="flex flex-wrap gap-8">
                <Stat label="Standard size" value={`${result.standardKva} kVA`} primary />
                <Stat label="Rated kW output" value={`${result.standardKw.toFixed(0)} kW`} />
                <Stat label="Design load" value={`${result.loadPct.toFixed(1)}%`} colorClass={loadColor} />
              </div>
              <p className={`text-xs mt-3 ${loadColor}`}>
                {result.loadPct < 50
                  ? "Running below 50% load — consider a smaller generator or confirm future growth plans. Diesel generators run inefficiently below 40% load."
                  : result.loadPct < 85
                  ? "Good operating range (50–85% load). Generator will run efficiently with adequate surge headroom."
                  : "Approaching generator nameplate limit — reduce surge factor assumptions or step up to the next size."}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Load Summary</p>
              <Row label="Total continuous load"   value={`${result.totalKw.toFixed(1)} kW`} />
              <Row label="Starting surge peak"     value={`${result.surgeKw.toFixed(1)} kW (${((parseFloat(surgeFactor)-1)*100).toFixed(0)}% surge applied)`} />
              <Row label="Required generator kVA"  value={`${result.requiredKva.toFixed(1)} kVA (min)`} />
              <Row label="Selected standard size"  value={`${result.standardKva} kVA / ${result.standardKw.toFixed(0)} kW`} highlight />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Fuel Consumption</p>
              <Row label="At operating load"       value={`${result.fuelGphAtLoad.toFixed(1)} gal/hr`} />
              <Row label="At full rated load"      value={`${result.fuelGphAtFull.toFixed(1)} gal/hr`} />
              {result.runtimeHours !== null && (
                <Row label={`Tank runtime (${tankGal} gal tank)`} value={`${result.runtimeHours.toFixed(1)} hrs (${(result.runtimeHours * 60).toFixed(0)} min)`} highlight />
              )}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Fuel consumption estimated at 35% thermal efficiency for diesel (≈ {KWH_PER_GAL.toFixed(1)} kWh/gal). NFPA 110 requires a minimum 8-hour fuel supply at full load for Level 1 emergency systems. Consult generator manufacturer load analysis for final sizing.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, primary, colorClass }: { label: string; value: string; primary?: boolean; colorClass?: string }) {
  return (
    <div>
      <div className={`text-2xl font-bold ${colorClass ?? (primary ? "text-primary" : "text-foreground")}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? "font-semibold text-primary" : "font-semibold text-foreground"}>{value}</span>
    </div>
  );
}
