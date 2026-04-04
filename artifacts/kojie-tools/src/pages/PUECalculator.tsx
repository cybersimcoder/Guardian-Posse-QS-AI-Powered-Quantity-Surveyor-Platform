import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CheckCircle, AlertTriangle, XCircle, Info } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}pue-calculator`;

const RATINGS = [
  { max: 1.2,  label: "Excellent",  color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/30", Icon: CheckCircle,   note: "World-class efficiency — Google/Meta hyperscale tier." },
  { max: 1.5,  label: "Good",       color: "text-orange-400",    bg: "bg-orange-400/10 border-orange-400/30",       Icon: CheckCircle,   note: "Above average. Modern well-run enterprise data center." },
  { max: 2.0,  label: "Average",    color: "text-yellow-400",  bg: "bg-yellow-400/10 border-yellow-400/30",   Icon: AlertTriangle, note: "Industry average. Significant improvement is achievable." },
  { max: Infinity, label: "Poor",   color: "text-red-400",     bg: "bg-red-400/10 border-red-400/30",         Icon: XCircle,       note: "High overhead. Cooling or UPS inefficiency is likely the root cause." },
];

function getRating(pue: number) {
  return RATINGS.find(r => pue < r.max)!;
}

export default function PUECalculator() {
  const [itKw, setItKw]       = useState("");
  const [totalKw, setTotalKw] = useState("");
  const [rateUsd, setRateUsd] = useState("0.10");
  const [result, setResult]   = useState<null | {
    pue: number; overheadKw: number; overheadPct: number;
    annualItCost: number; annualTotalCost: number; annualOverheadCost: number;
  }>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError("");
    setResult(null);
    const it    = parseFloat(itKw);
    const total = parseFloat(totalKw);
    const rate  = parseFloat(rateUsd);
    if (!it || !total || it <= 0 || total <= 0) { setError("Enter positive values for both power fields."); return; }
    if (total < it) { setError("Total facility power must be ≥ IT equipment power."); return; }
    if (!rate || rate < 0) { setError("Enter a valid electricity rate ($/kWh)."); return; }
    const pue              = total / it;
    const overheadKw       = total - it;
    const overheadPct      = (overheadKw / total) * 100;
    const hoursPerYear     = 8_760;
    const annualTotalCost  = total  * hoursPerYear * rate;
    const annualItCost     = it     * hoursPerYear * rate;
    const annualOverheadCost = overheadKw * hoursPerYear * rate;
    setResult({ pue, overheadKw, overheadPct, annualItCost, annualTotalCost, annualOverheadCost });
  }

  const rating = result ? getRating(result.pue) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Data Center PUE Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate Power Usage Effectiveness (PUE) for your data center. Get ASHRAE efficiency rating, overhead power, and annual electricity cost breakdown.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "PUE Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is a good PUE for a data center?", "acceptedAnswer": { "@type": "Answer", "text": "A PUE of 1.2 or below is considered world-class (hyperscale tier). A PUE of 1.2–1.5 is good for an enterprise data center. The industry average is around 1.55–1.6. A PUE above 2.0 indicates significant cooling or power distribution inefficiency." } },
          { "@type": "Question", "name": "How is PUE calculated?", "acceptedAnswer": { "@type": "Answer", "text": "PUE = Total Facility Power ÷ IT Equipment Power. Total facility power includes IT load plus cooling, UPS losses, lighting, and other overhead. A perfect (theoretical) PUE is 1.0." } },
          { "@type": "Question", "name": "What causes a high PUE?", "acceptedAnswer": { "@type": "Answer", "text": "The most common causes are inefficient CRAC/CRAH cooling units, oversized UPS systems running at low load (poor partial-load efficiency), hot/cold aisle containment not implemented, and legacy computer room air conditioning (CRAC) units with low SCOP ratings." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center PUE Calculator | Kojie"
        description="Calculate your data center Power Usage Effectiveness (PUE). Get your ASHRAE efficiency rating, overhead power breakdown, and annual electricity cost in seconds."
        keywords="PUE calculator, power usage effectiveness, data center efficiency, data center PUE, ASHRAE PUE, data center energy cost"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Data Center<br />
            <span className="text-primary">PUE Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Enter your IT equipment load and total facility power to calculate Power Usage Effectiveness (PUE),
            your ASHRAE efficiency tier, and annual electricity cost breakdown.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IT Equipment Power (kW)</Label>
              <Input
                type="number" min="0" step="any" placeholder="e.g. 500"
                value={itKw} onChange={e => setItKw(e.target.value)}
              />
              <p className="text-[10px] text-muted-foreground mt-1">Servers, storage, networking — from PDU sub-metering or nameplate.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Total Facility Power (kW)</Label>
              <Input
                type="number" min="0" step="any" placeholder="e.g. 750"
                value={totalKw} onChange={e => setTotalKw(e.target.value)}
              />
              <p className="text-[10px] text-muted-foreground mt-1">Utility meter reading — includes cooling, UPS, lighting, and all overhead.</p>
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Electricity Rate ($/kWh)</Label>
            <Input
              type="number" min="0" step="any" placeholder="e.g. 0.10"
              value={rateUsd} onChange={e => setRateUsd(e.target.value)}
            />
            <p className="text-[10px] text-muted-foreground mt-1">US commercial average ≈ $0.08–$0.14/kWh. Check your utility bill for blended rate.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate PUE →
          </Button>
        </div>

        {result && rating && (() => {
          const { Icon } = rating;
          return (
            <div className="mt-6 space-y-4">
              <div className={`rounded-2xl border px-6 py-5 ${rating.bg}`}>
                <div className={`flex items-center gap-2 text-lg font-bold mb-1 ${rating.color}`}>
                  <Icon className="w-5 h-5" />
                  PUE: {result.pue.toFixed(3)} — {rating.label}
                </div>
                <p className="text-sm text-muted-foreground">{rating.note}</p>
              </div>

              <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Power Breakdown</p>
                <Row label="IT Equipment Load"       value={`${parseFloat(itKw).toFixed(1)} kW`}              />
                <Row label="Overhead (cooling + UPS + lighting)" value={`${result.overheadKw.toFixed(1)} kW (${result.overheadPct.toFixed(1)}% of total)`} />
                <Row label="Total Facility Power"    value={`${parseFloat(totalKw).toFixed(1)} kW`}           />
              </div>

              <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Annual Electricity Cost</p>
                <Row label="IT equipment cost"       value={`$${result.annualItCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}/yr`}      />
                <Row label="Overhead cost (wasted)"  value={`$${result.annualOverheadCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}/yr`} highlight />
                <Row label="Total facility cost"     value={`$${result.annualTotalCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}/yr`}   />
              </div>

              <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>Overhead cost = (PUE − 1) × IT cost. Reducing PUE from {result.pue.toFixed(2)} to 1.20 would save approximately <strong className="text-foreground">${((result.pue - 1.2) * parseFloat(itKw) * 8760 * parseFloat(rateUsd)).toLocaleString("en-US", { maximumFractionDigits: 0 })}/yr</strong>.</span>
              </div>
            </div>
          );
        })()}
      </div>
    </>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? "font-semibold text-yellow-400" : "font-semibold text-foreground"}>{value}</span>
    </div>
  );
}
