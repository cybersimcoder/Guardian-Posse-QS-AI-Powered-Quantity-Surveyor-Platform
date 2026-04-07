import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Server, CheckCircle, Award } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-redundancy-sizing`;

const TIER_CONFIG = {
  2: { label: "Tier II — Redundant Components",    scheme: "N+1",  schemeFull: "N+1 redundancy",          uptime: "99.741%", downtime: "22.0 hr/yr", desc: "One extra unit beyond minimum (N+1). Lose one unit — load continues on remaining N units." },
  3: { label: "Tier III — Concurrently Maintainable", scheme: "N+1", schemeFull: "N+1 with concurrent maintainability", uptime: "99.982%", downtime: "1.6 hr/yr", desc: "N+1 with the ability to take any unit offline for maintenance without impacting load. Requires dual paths." },
  4: { label: "Tier IV — Fault Tolerant",          scheme: "2N",   schemeFull: "2N (fully redundant) or 2N+1", uptime: "99.995%", downtime: "0.4 hr/yr", desc: "Two complete, independent systems each capable of supporting 100% of IT load. Active-active or active-standby." },
};

type SubsystemResult = {
  name: string;
  unitCapacity: number;
  unit: string;
  n: number;
  n1: number;
  twoN: number;
  required: number;
  maintenanceCapacityN1: number;
  maintenanceCapacityPct: number;
  overprovisionKw: number;
};

type Result = {
  tier: 2 | 3 | 4;
  subsystems: SubsystemResult[];
  annualOverheadKwh: number;
  annualOverheadCost: number;
  tierUptime: string;
  tierDowntime: string;
};

export default function DCRedundancySizing() {
  const [itLoadKw,      setItLoadKw]      = useState("");
  const [upsModuleKw,   setUpsModuleKw]   = useState("");
  const [coolingTons,   setCoolingTons]   = useState("");
  const [coolingUnitTons,setCoolingUnitTons]=useState("");
  const [pduFeeds,      setPduFeeds]      = useState("");
  const [targetTier,    setTargetTier]    = useState<"2"|"3"|"4">("3");
  const [energyCost,    setEnergyCost]    = useState("0.12");
  const [result,        setResult]        = useState<Result | null>(null);
  const [error,         setError]         = useState("");

  function calculate() {
    setError(""); setResult(null);
    const it       = parseFloat(itLoadKw);
    const upsKw    = parseFloat(upsModuleKw);
    const coolTons = parseFloat(coolingTons);
    const unitTons = parseFloat(coolingUnitTons);
    const tier     = parseInt(targetTier) as 2 | 3 | 4;
    const costPerKwh = parseFloat(energyCost) || 0.12;

    if (!it    || it    <= 0) { setError("Enter total IT load in kW."); return; }
    if (!upsKw || upsKw <= 0) { setError("Enter UPS module rated kW."); return; }
    if (!coolTons || coolTons <= 0) { setError("Enter total cooling load in tons."); return; }
    if (!unitTons || unitTons <= 0) { setError("Enter capacity of one cooling unit in tons."); return; }

    const subsystems: SubsystemResult[] = [];

    const calcSub = (name: string, totalLoad: number, unitCap: number, unit: string): SubsystemResult => {
      const n    = Math.ceil(totalLoad / unitCap);
      const n1   = n + 1;
      const twoN = n * 2;
      const required = tier === 4 ? twoN : n1;
      const maintenanceCapacityN1  = (n1 - 1) * unitCap;
      const maintenanceCapacityPct = (maintenanceCapacityN1 / totalLoad) * 100;
      const overprovisionKw = (required * unitCap) - totalLoad;
      return { name, unitCapacity: unitCap, unit, n, n1, twoN, required, maintenanceCapacityN1, maintenanceCapacityPct, overprovisionKw };
    };

    subsystems.push(calcSub("UPS Modules", it, upsKw, "kW"));
    subsystems.push(calcSub("Cooling Units", coolTons, unitTons, "tons"));

    const annualOverheadKwh  = subsystems.reduce((sum, s) => sum + s.overprovisionKw * 8_760, 0);
    const annualOverheadCost = annualOverheadKwh * costPerKwh;
    const tierInfo = TIER_CONFIG[tier];

    setResult({ tier, subsystems, annualOverheadKwh, annualOverheadCost, tierUptime: tierInfo.uptime, tierDowntime: tierInfo.downtime });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", "name": "Data Center Power & Cooling Redundancy Sizing Calculator", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "url": canonical, "description": "Size UPS modules and cooling units for Tier II, III, or IV data center redundancy. Calculates N, N+1, and 2N module counts, concurrent maintenance headroom, and annual overhead cost.", "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" } },
      { "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" }, { "@type": "ListItem", "position": 2, "name": "DC Redundancy Sizing", "item": canonical }] },
      { "@type": "FAQPage", "mainEntity": [
        { "@type": "Question", "name": "What is the difference between N+1 and 2N redundancy in data centers?", "acceptedAnswer": { "@type": "Answer", "text": "N is the minimum number of units required to support the IT load. N+1 (Tier II/III) adds one extra unit — if any single unit fails, the remaining N units still support full load. 2N (Tier IV) doubles the entire system — two complete, independent paths each capable of 100% of load. 2N is 'fault tolerant' whereas N+1 is 'redundant' but not necessarily fault tolerant." } },
        { "@type": "Question", "name": "How do you calculate N for UPS sizing?", "acceptedAnswer": { "@type": "Answer", "text": "N = ceiling(IT load kW ÷ UPS module rated kW). For example, a 2,000 kW IT load with 500 kW modules requires N = ceiling(2000 ÷ 500) = 4 modules. For Tier II/III: deploy N+1 = 5 modules. For Tier IV: deploy 2N = 8 modules in two independent 4-module strings." } },
      ]},
    ],
  };

  return (
    <>
      <SiteMeta
        title="Data Center Power & Cooling Redundancy Sizing — N+1, 2N | Kojie"
        description="Size UPS modules and cooling units for Tier II, III, or IV redundancy. Calculates N, N+1, 2N module counts, concurrent maintenance headroom, and annual overhead cost."
        keywords="data center redundancy sizing, N+1 UPS modules, 2N redundancy, Tier III concurrent maintainable, data center cooling redundancy, UPS module count"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Server className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Power & Cooling<br />
            <span className="text-primary">Redundancy Sizing</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Uptime Institute Tier II / III / IV. Calculate N, N+1, and 2N module counts for UPS and cooling,
            concurrent maintenance capacity, overprovision overhead, and annual energy cost of redundancy.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Target Tier</Label>
            <div className="grid grid-cols-3 gap-2">
              {([2, 3, 4] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTargetTier(String(t) as "2"|"3"|"4")}
                  className={`rounded-xl border p-3 text-left transition-all ${targetTier === String(t) ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40"}`}
                >
                  <div className="text-sm font-bold text-foreground">Tier {t}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{TIER_CONFIG[t].scheme}</div>
                  <div className="text-[10px] text-primary mt-1">{TIER_CONFIG[t].uptime}</div>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">{TIER_CONFIG[parseInt(targetTier) as 2|3|4].desc}</p>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Total IT Load (kW)</Label>
            <Input type="number" min="1" step="any" placeholder="e.g. 2000"
              value={itLoadKw} onChange={e => setItLoadKw(e.target.value)} />
            <p className="text-[10px] text-muted-foreground mt-1">Design IT load at full occupancy (servers, storage, networking).</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">UPS Module Rated kW</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 500"
                value={upsModuleKw} onChange={e => setUpsModuleKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Single module kW at rated PF. E.g. Eaton 9395: 275–1100 kW.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Total Cooling Load (tons)</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 600"
                value={coolingTons} onChange={e => setCoolingTons(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Total cooling tons required at full IT load. 1 kW IT ≈ 0.29 tons.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Cooling Unit Capacity (tons each)</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 100"
                value={coolingUnitTons} onChange={e => setCoolingUnitTons(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Single CRAC/CRAH/chiller rated tons.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Energy Cost ($/kWh)</Label>
              <Input type="number" min="0.01" step="0.01" placeholder="0.12"
                value={energyCost} onChange={e => setEnergyCost(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Used to calculate annual cost of redundancy overhead.</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Redundancy Requirements →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">
                {TIER_CONFIG[result.tier].label}
              </p>
              <div className="flex flex-wrap gap-8">
                <Stat label="Target uptime" value={result.tierUptime} primary />
                <Stat label="Max downtime" value={result.tierDowntime} />
                <Stat label="Scheme" value={TIER_CONFIG[result.tier].scheme} />
              </div>
            </div>

            {result.subsystems.map(s => (
              <div key={s.name} className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">{s.name}</p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-muted/30 p-3 text-center">
                    <div className="text-xl font-bold text-foreground">{s.n}</div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider">N (minimum)</div>
                    <div className="text-[10px] text-muted-foreground">{(s.n * s.unitCapacity).toFixed(0)} {s.unit} total</div>
                  </div>
                  <div className="rounded-xl bg-muted/30 p-3 text-center">
                    <div className="text-xl font-bold text-yellow-400">{s.n1}</div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider">N+1 (Tier II/III)</div>
                    <div className="text-[10px] text-muted-foreground">{(s.n1 * s.unitCapacity).toFixed(0)} {s.unit} total</div>
                  </div>
                  <div className="rounded-xl bg-muted/30 p-3 text-center">
                    <div className="text-xl font-bold text-primary">{s.twoN}</div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider">2N (Tier IV)</div>
                    <div className="text-[10px] text-muted-foreground">{(s.twoN * s.unitCapacity).toFixed(0)} {s.unit} total</div>
                  </div>
                </div>
                <div className="pt-2 space-y-2">
                  <Row label={`Required (Tier ${result.tier})`} value={`${s.required} units`} highlight />
                  <Row label="Concurrent maintenance capacity (N+1)"
                    value={`${s.maintenanceCapacityN1.toFixed(0)} ${s.unit} (${s.maintenanceCapacityPct.toFixed(0)}% of load)`} />
                  {result.tier === 3 && (
                    <div className="flex items-start gap-1.5 text-xs mt-1">
                      {s.maintenanceCapacityPct >= 100
                        ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        : <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />}
                      <span className={s.maintenanceCapacityPct >= 100 ? "text-emerald-400" : "text-red-400"}>
                        Tier III concurrent maintainability: {s.maintenanceCapacityPct >= 100 ? "✓ Compliant — full load supported with one unit offline" : "✗ Non-compliant — taking one unit offline drops below full load"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-1">Annual Redundancy Overhead</p>
              <Row label="Overprovision capacity" value={`${result.subsystems.reduce((s, r) => s + r.overprovisionKw, 0).toFixed(0)} kW equivalent`} />
              <Row label="Annual idle energy" value={`${(result.annualOverheadKwh / 1000).toFixed(0)} MWh/yr`} />
              <Row label="Annual overhead cost" value={`$${result.annualOverheadCost.toLocaleString("en-US", { maximumFractionDigits: 0 })} / year`} highlight />
              <p className="text-xs text-muted-foreground">This is the cost of providing redundancy — the price of uptime insurance for {TIER_CONFIG[result.tier].uptime} availability.</p>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              N = ⌈load ÷ unit_capacity⌉. N+1 adds one unit; 2N doubles the entire system. Tier III concurrent maintainability requires N+1 with dual distribution paths (not just extra units). Uptime Institute Tier Standard (2022). Cooling conversion: 1 ton = 3.517 kW. Annual overhead assumes idle units still consume standby power — estimated at unit capacity × 8,760 hrs.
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

function Stat({ label, value, primary }: { label: string; value: string; primary?: boolean }) {
  return (
    <div>
      <div className={`text-xl font-bold ${primary ? "text-primary" : "text-foreground"}`}>{value}</div>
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
