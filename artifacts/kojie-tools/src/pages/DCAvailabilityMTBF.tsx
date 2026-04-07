import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, BarChart2, TrendingUp, Award } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-availability-mtbf`;

const DEFAULT_COMPONENTS = [
  { id: "utility",   name: "Utility Feed",         mtbfHr: 8_760,  mttrHr: 4,   parallel: false },
  { id: "ups",       name: "UPS System",            mtbfHr: 87_600, mttrHr: 2,   parallel: true  },
  { id: "generator", name: "Standby Generator",     mtbfHr: 43_800, mttrHr: 4,   parallel: true  },
  { id: "pdu",       name: "PDU / Switchgear",      mtbfHr: 175_200,mttrHr: 1,   parallel: false },
  { id: "cooling",   name: "Cooling System",        mtbfHr: 26_280, mttrHr: 3,   parallel: true  },
  { id: "network",   name: "Network / Comms",       mtbfHr: 87_600, mttrHr: 1,   parallel: false },
];

type Component = { id: string; name: string; mtbfHr: number; mttrHr: number; parallel: boolean };
type CompResult = { name: string; availability: number; annualDowntimeHr: number; parallel: boolean; contribution: number };

type Result = {
  components: CompResult[];
  systemAvailability: number;
  annualDowntimeHr: number;
  annualDowntimeCost: number;
  achievedTier: number;
  weakestLink: string;
};

const TIER_THRESHOLDS = [
  { tier: 4, uptime: 0.99995, label: "Tier IV — Fault Tolerant" },
  { tier: 3, uptime: 0.99982, label: "Tier III — Concurrently Maintainable" },
  { tier: 2, uptime: 0.99741, label: "Tier II — Redundant Components" },
  { tier: 1, uptime: 0.99671, label: "Tier I — Basic Infrastructure" },
  { tier: 0, uptime: 0,       label: "Below Tier I" },
];

function getTier(avail: number): { tier: number; label: string } {
  return TIER_THRESHOLDS.find(t => avail >= t.uptime) ?? TIER_THRESHOLDS[TIER_THRESHOLDS.length - 1];
}

export default function DCAvailabilityMTBF() {
  const [components, setComponents] = useState<Component[]>(DEFAULT_COMPONENTS.map(c => ({ ...c })));
  const [downtimeCostPerHr, setDowntimeCostPerHr] = useState("10000");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError]   = useState("");

  function updateComp(idx: number, field: keyof Component, val: string | boolean) {
    setComponents(prev => prev.map((c, i) => i === idx ? { ...c, [field]: typeof val === "boolean" ? val : parseFloat(val) || c[field] } : c));
  }

  function addComp() {
    setComponents(prev => [...prev, { id: `custom_${Date.now()}`, name: "Custom Component", mtbfHr: 50_000, mttrHr: 2, parallel: false }]);
  }

  function removeComp(idx: number) {
    setComponents(prev => prev.filter((_, i) => i !== idx));
  }

  function calculate() {
    setError(""); setResult(null);
    const costPerHr = parseFloat(downtimeCostPerHr) || 0;

    if (components.length === 0) { setError("Add at least one component."); return; }

    const compResults: CompResult[] = components.map(c => {
      const avail = c.mtbfHr / (c.mtbfHr + c.mttrHr);
      const annualDowntimeHr = (1 - avail) * 8_760;
      return { name: c.name, availability: avail, annualDowntimeHr, parallel: c.parallel, contribution: 1 - avail };
    });

    let sysAvail = 1;
    for (const c of compResults) {
      if (c.parallel) {
        sysAvail *= (1 - Math.pow(1 - c.availability, 2));
      } else {
        sysAvail *= c.availability;
      }
    }

    const annualDowntimeHr   = (1 - sysAvail) * 8_760;
    const annualDowntimeCost = annualDowntimeHr * costPerHr;
    const tierInfo           = getTier(sysAvail);
    const weakestLink        = compResults.filter(c => !c.parallel).sort((a, b) => b.contribution - a.contribution)[0]?.name ?? compResults[0].name;

    setResult({ components: compResults, systemAvailability: sysAvail, annualDowntimeHr, annualDowntimeCost, achievedTier: tierInfo.tier, weakestLink });
  }

  function fmtAvail(a: number): string { return (a * 100).toFixed(4) + "%"; }
  function fmtDowntime(hr: number): string {
    if (hr < 1) return `${(hr * 60).toFixed(0)} min`;
    return `${hr.toFixed(1)} hr`;
  }

  const tierColor = (tier: number) =>
    tier >= 4 ? "text-emerald-400" : tier === 3 ? "text-yellow-400" : tier === 2 ? "text-orange-400" : "text-red-400";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", "name": "Data Center System Availability & Downtime Cost Calculator", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "url": canonical, "description": "Calculate data center system availability from component MTBF/MTTR. Series and parallel topology, Uptime Institute tier mapping, annual downtime hours, and downtime cost per year.", "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" } },
      { "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" }, { "@type": "ListItem", "position": 2, "name": "DC Availability MTBF", "item": canonical }] },
      { "@type": "FAQPage", "mainEntity": [
        { "@type": "Question", "name": "How do you calculate data center system availability from component MTBF and MTTR?", "acceptedAnswer": { "@type": "Answer", "text": "Component availability A = MTBF ÷ (MTBF + MTTR). For series components (single path): A_system = A1 × A2 × ... × An. For parallel/redundant components (N+1 or 2N): A_parallel = 1 - (1 - A)². System availability multiplied by 8,760 hr/yr gives maximum annual downtime in hours. Compare against Uptime Institute Tier benchmarks: Tier I 99.671%, Tier II 99.741%, Tier III 99.982%, Tier IV 99.995%." } },
        { "@type": "Question", "name": "What is a typical data center downtime cost per hour?", "acceptedAnswer": { "@type": "Answer", "text": "According to Ponemon Institute research, the average cost of data center downtime is approximately $9,000–$17,000 per minute, or $540,000–$1,000,000 per hour for enterprise facilities. Edge/colocation facilities vary widely from $10,000–$100,000 per hour depending on SLA penalties, lost revenue, and recovery costs." } },
      ]},
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center System Availability & Downtime Cost Calculator — MTBF | Kojie"
        description="Calculate data center system availability from MTBF/MTTR. Series and parallel topology, Uptime Tier mapping, annual downtime hours, and annual downtime cost."
        keywords="data center availability, MTBF MTTR calculator, system availability, downtime cost, Uptime Institute tier, data center reliability"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <BarChart2 className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            System Availability &<br />
            <span className="text-primary">Downtime Cost</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Build your data center reliability model from component MTBF and MTTR values.
            Series and parallel topology, Uptime Institute tier mapping, and annual downtime cost.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Infrastructure Components</p>
              <button onClick={addComp} className="text-xs text-primary hover:underline flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> Add component
              </button>
            </div>

            <div className="rounded-xl border border-border overflow-hidden">
              <div className="grid grid-cols-12 gap-0 text-[10px] font-mono text-muted-foreground uppercase tracking-widest px-3 py-2 bg-muted/20 border-b border-border">
                <span className="col-span-3">Component</span>
                <span className="col-span-2 text-center">MTBF (hr)</span>
                <span className="col-span-2 text-center">MTTR (hr)</span>
                <span className="col-span-3 text-center">Topology</span>
                <span className="col-span-2 text-center">Remove</span>
              </div>
              {components.map((c, i) => (
                <div key={c.id} className="grid grid-cols-12 gap-1 items-center px-2 py-2 border-b border-border last:border-0">
                  <div className="col-span-3">
                    <input
                      className="w-full bg-transparent text-xs text-foreground focus:outline-none"
                      value={c.name}
                      onChange={e => updateComp(i, "name", e.target.value)}
                    />
                  </div>
                  <div className="col-span-2">
                    <input type="number" min="1" step="any"
                      className="w-full rounded bg-muted/30 text-xs text-foreground px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
                      value={c.mtbfHr}
                      onChange={e => updateComp(i, "mtbfHr", e.target.value)}
                    />
                  </div>
                  <div className="col-span-2">
                    <input type="number" min="0.1" step="0.1"
                      className="w-full rounded bg-muted/30 text-xs text-foreground px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
                      value={c.mttrHr}
                      onChange={e => updateComp(i, "mttrHr", e.target.value)}
                    />
                  </div>
                  <div className="col-span-3 flex justify-center">
                    <button
                      onClick={() => updateComp(i, "parallel", !c.parallel)}
                      className={`text-[10px] px-2 py-1 rounded transition-all ${c.parallel ? "bg-primary/20 text-primary border border-primary/40" : "bg-muted/30 text-muted-foreground border border-transparent"}`}
                    >
                      {c.parallel ? "Parallel (N+1)" : "Series"}
                    </button>
                  </div>
                  <div className="col-span-2 flex justify-center">
                    <button onClick={() => removeComp(i)} className="text-xs text-muted-foreground hover:text-red-400 transition-colors">✕</button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground">Series = single path, failure affects system. Parallel = N+1/2N redundant, modeled as 1-(1-A)².</p>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Downtime Cost ($/hr)</Label>
            <Input type="number" min="0" step="any" placeholder="e.g. 10000"
              value={downtimeCostPerHr} onChange={e => setDowntimeCostPerHr(e.target.value)} />
            <p className="text-[10px] text-muted-foreground mt-1">Ponemon: avg enterprise DC downtime ~$9,000–$17,000/min. Enter your SLA penalty + revenue loss per hour.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate System Availability →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${result.achievedTier >= 3 ? "border-primary/30 bg-primary/10" : result.achievedTier === 2 ? "border-orange-400/30 bg-orange-400/10" : "border-red-400/30 bg-red-400/10"}`}>
              <p className="text-xs font-mono uppercase tracking-widest mb-3 text-muted-foreground">System Availability Result</p>
              <div className="flex flex-wrap gap-8">
                <Stat label="System availability" value={fmtAvail(result.systemAvailability)} primary />
                <Stat label="Annual downtime" value={fmtDowntime(result.annualDowntimeHr)} />
                <Stat label="Achieved tier" value={`Tier ${result.achievedTier}`} colorClass={tierColor(result.achievedTier)} />
              </div>
              {result.annualDowntimeCost > 0 && (
                <p className="text-sm font-bold text-primary mt-3">
                  Annual downtime cost: ${result.annualDowntimeCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card/60 overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Component Breakdown</p>
              </div>
              <div className="divide-y divide-border">
                {result.components.map(c => (
                  <div key={c.name} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <span className="text-sm font-semibold text-foreground">{c.name}</span>
                      <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded ${c.parallel ? "bg-primary/10 text-primary" : "bg-muted/30 text-muted-foreground"}`}>
                        {c.parallel ? "Parallel" : "Series"}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-bold ${(1 - c.availability) * 100 < 0.01 ? "text-emerald-400" : (1 - c.availability) * 100 < 0.1 ? "text-yellow-400" : "text-red-400"}`}>
                        {fmtAvail(c.availability)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">{fmtDowntime(c.annualDowntimeHr)}/yr</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Tier Benchmark Comparison</p>
              {TIER_THRESHOLDS.slice(0, 4).map(t => (
                <div key={t.tier} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${result.systemAvailability >= t.uptime ? "bg-emerald-400" : "bg-muted-foreground/30"}`} />
                    <span className="text-muted-foreground">{t.label}</span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-foreground">{(t.uptime * 100).toFixed(3)}%</span>
                </div>
              ))}
              <div className="pt-2 border-t border-border">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground font-semibold">Your system</span>
                  <span className={`font-mono text-sm font-bold ${tierColor(result.achievedTier)}`}>{fmtAvail(result.systemAvailability)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2">Weakest Link</p>
              <p className="text-sm text-foreground">
                <span className="font-bold text-primary">{result.weakestLink}</span> is the highest-impact single-path component. Converting this to a parallel/redundant architecture would have the greatest effect on improving system availability.
              </p>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              A_component = MTBF ÷ (MTBF + MTTR). Series: A_sys = ∏ Aᵢ. Parallel (N+1): A_sub = 1 − (1−A)². Annual downtime = (1 − A_sys) × 8,760 hr. Uptime Institute Tier benchmarks (2022). MTBF values are industry reference figures — use actual manufacturer MTBF from component specifications for final analysis.
            </div>
            <div className="rounded-xl border border-secondary/20 bg-secondary/5 px-4 py-3 text-xs text-muted-foreground flex items-start gap-2.5">
              <Award className="w-3.5 h-3.5 mt-0.5 shrink-0 text-secondary" />
              <span>Process flow methodology contributed by <span className="text-foreground font-semibold">Amir Olajuwon</span>, CPMP · LEED CIPP US — Integrated Infrastructure &amp; Data Center Systems SME.</span>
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
      <div className={`text-xl font-bold ${colorClass ?? (primary ? "text-primary" : "text-foreground")}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}
