import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Activity, CheckCircle, AlertCircle, Award } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-commissioning-planner`;

const FACILITY_TYPES = [
  { id: "hyperscale",  label: "Hyperscale / Campus (>10 MW)",   tauMin: 120, desc: "Large thermal mass. Long time to equilibrium. Allow 2+ hrs per step." },
  { id: "enterprise",  label: "Enterprise Data Center (1–10 MW)", tauMin: 60,  desc: "Medium thermal mass. Allow 1–2 hrs per step for accurate readings." },
  { id: "edge",        label: "Edge / Colocation (<1 MW)",       tauMin: 30,  desc: "Low thermal mass. Smaller spaces equilibrate faster — 30–60 min per step." },
  { id: "custom",      label: "Custom τ (thermal time constant)", tauMin: 0,   desc: "Enter your facility's measured or calculated thermal time constant." },
];

type StepRow = {
  step: number;
  pctLoad: number;
  loadKw: number;
  holdMin: number;
  steadyStateMin: number;
  coolingHeadroomKw: number;
  coolingStatus: "OK" | "WARN" | "FAIL";
  cumTimeMin: number;
};

type Result = {
  steps: StepRow[];
  tau: number;
  totalDurationMin: number;
  coolingOk: boolean;
  thermalEquilibriumMin: number;
};

export default function DCCommissioningPlanner() {
  const [itLoadKw,    setItLoadKw]    = useState("");
  const [coolingKw,   setCoolingKw]   = useState("");
  const [startPct,    setStartPct]    = useState("25");
  const [stepPct,     setStepPct]     = useState("25");
  const [facilityType,setFacilityType]= useState("enterprise");
  const [customTau,   setCustomTau]   = useState("");
  const [holdMultiple,setHoldMultiple]= useState("2");
  const [result, setResult]           = useState<Result | null>(null);
  const [error,  setError]            = useState("");

  function calculate() {
    setError(""); setResult(null);
    const it     = parseFloat(itLoadKw);
    const cool   = parseFloat(coolingKw);
    const start  = parseFloat(startPct);
    const step   = parseFloat(stepPct);
    const fType  = FACILITY_TYPES.find(f => f.id === facilityType)!;
    const tau    = facilityType === "custom" ? parseFloat(customTau) : fType.tauMin;
    const holdMult = parseFloat(holdMultiple) || 2;

    if (!it || it <= 0)   { setError("Enter the full IT load in kW."); return; }
    if (!cool || cool <= 0) { setError("Enter total cooling capacity in kW."); return; }
    if (start <= 0 || start > 100) { setError("Starting load % must be 1–100."); return; }
    if (step  <= 0 || step  > 50)  { setError("Step size must be 1–50%."); return; }
    if (!tau  || tau <= 0) { setError("Enter a valid thermal time constant."); return; }

    const stepsArr: StepRow[] = [];
    let cum = 0;

    for (let pct = start; pct <= 100 + 0.01; pct += step) {
      const p      = Math.min(Math.round(pct), 100);
      const loadKw = it * (p / 100);
      const steadyMin = 3 * tau;
      const holdMin   = Math.max(steadyMin * holdMult, 30);
      const headroomKw = cool - loadKw;
      const coolingStatus: "OK" | "WARN" | "FAIL" =
        headroomKw >= cool * 0.15 ? "OK" :
        headroomKw >= 0            ? "WARN" :
        "FAIL";

      cum += holdMin;
      stepsArr.push({ step: stepsArr.length + 1, pctLoad: p, loadKw, holdMin, steadyStateMin: steadyMin, coolingHeadroomKw: headroomKw, coolingStatus, cumTimeMin: cum });
      if (p >= 100) break;
    }

    const coolingOk = stepsArr.every(s => s.coolingStatus !== "FAIL");
    setResult({
      steps: stepsArr,
      tau,
      totalDurationMin: cum,
      coolingOk,
      thermalEquilibriumMin: 3 * tau,
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", "name": "Data Center Commissioning Load Step Planner", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "url": canonical, "description": "Plan data center commissioning load steps from L3 through L5. Calculate thermal time constant, hold times for equilibrium, cooling headroom per step, and total test duration.", "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" } },
      { "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" }, { "@type": "ListItem", "position": 2, "name": "DC Commissioning Planner", "item": canonical }] },
    ],
  };

  function fmtDuration(min: number): string {
    if (min < 60) return `${min.toFixed(0)} min`;
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    return `${h}h ${m}m`;
  }

  return (
    <>
      <SiteMeta
        title="Data Center Commissioning Load Step Planner | Kojie"
        description="Plan data center commissioning load steps (L3–L5). Calculate thermal time constant, hold times, cooling headroom per step, and total test duration — free."
        keywords="data center commissioning, load step plan, commissioning L3 L4 L5, thermal time constant, CRAC sizing, step load commissioning"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Activity className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Commissioning Load<br />
            <span className="text-primary">Step Planner</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            L3/L4/L5 commissioning tool. Build a step-load plan from initial energization through full load,
            with hold times based on thermal time constant τ and cooling headroom checks at every step.
          </p>
        </div>

        <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 px-4 py-3 text-xs text-muted-foreground mb-5 flex gap-2">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
          <span>Hold time at each step must reach 3τ (95% of thermal equilibrium) before stepping up. Premature step-up invalidates cooling performance readings and may trigger thermal protection.</span>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Full IT Load (kW)</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 2000"
                value={itLoadKw} onChange={e => setItLoadKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Total design IT load at 100% occupancy.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Total Cooling Capacity (kW)</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 2400"
                value={coolingKw} onChange={e => setCoolingKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Sum of all CRAC/CRAH/chiller kW (not tons).</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Starting Load (%)</Label>
              <Input type="number" min="5" max="50" step="5" placeholder="25"
                value={startPct} onChange={e => setStartPct(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Step Size (%)</Label>
              <Input type="number" min="5" max="50" step="5" placeholder="25"
                value={stepPct} onChange={e => setStepPct(e.target.value)} />
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Facility Type (sets thermal time constant τ)</Label>
            <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              value={facilityType} onChange={e => setFacilityType(e.target.value)}>
              {FACILITY_TYPES.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            <p className="text-[10px] text-muted-foreground mt-1">{FACILITY_TYPES.find(f => f.id === facilityType)?.desc}</p>
          </div>

          {facilityType === "custom" && (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Thermal Time Constant τ (minutes)</Label>
              <Input type="number" min="5" step="1" placeholder="e.g. 45"
                value={customTau} onChange={e => setCustomTau(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">τ = (thermal mass × Cp) ÷ cooling capacity. Contact facility commissioning engineer for measured value.</p>
            </div>
          )}

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Hold Time Multiplier (× 3τ)</Label>
            <Input type="number" min="1" max="4" step="0.5" placeholder="2"
              value={holdMultiple} onChange={e => setHoldMultiple(e.target.value)} />
            <p className="text-[10px] text-muted-foreground mt-1">Uptime Institute Cx: 1× (minimum). Conservative best practice: 2×. Set higher for large hyperscale facilities.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Generate Step Plan →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${result.coolingOk ? "border-primary/30 bg-primary/10" : "border-red-400/30 bg-red-400/10"}`}>
              <p className="text-xs font-mono uppercase tracking-widest mb-3 text-muted-foreground">Commissioning Summary</p>
              <div className="flex flex-wrap gap-8">
                <Stat label="Steps" value={`${result.steps.length}`} primary />
                <Stat label="τ (thermal)" value={`${result.tau} min`} />
                <Stat label="Total duration" value={fmtDuration(result.totalDurationMin)} />
                <Stat label="3τ equilibrium" value={`${result.thermalEquilibriumMin} min`} />
              </div>
              <p className={`text-xs mt-3 ${result.coolingOk ? "text-emerald-400" : "text-red-400"}`}>
                {result.coolingOk ? "✓ Cooling headroom adequate at all steps" : "✗ Cooling capacity insufficient at one or more steps — increase cooling before proceeding"}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Step-by-Step Load Plan</p>
              </div>
              <div className="divide-y divide-border">
                {result.steps.map(s => (
                  <div key={s.step} className="px-5 py-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {s.coolingStatus === "OK"   && <CheckCircle  className="w-4 h-4 text-emerald-400" />}
                        {s.coolingStatus === "WARN" && <AlertCircle  className="w-4 h-4 text-yellow-400" />}
                        {s.coolingStatus === "FAIL" && <AlertTriangle className="w-4 h-4 text-red-400" />}
                        <span className="text-sm font-bold text-foreground">
                          Step {s.step} — {s.pctLoad}% load ({s.loadKw.toFixed(0)} kW)
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">{fmtDuration(s.cumTimeMin)} elapsed</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="bg-muted/30 rounded px-2 py-1.5">
                        <div className="text-muted-foreground">Hold time</div>
                        <div className="font-semibold text-foreground">{fmtDuration(s.holdMin)}</div>
                      </div>
                      <div className="bg-muted/30 rounded px-2 py-1.5">
                        <div className="text-muted-foreground">3τ target</div>
                        <div className="font-semibold text-foreground">{fmtDuration(s.steadyStateMin)}</div>
                      </div>
                      <div className="bg-muted/30 rounded px-2 py-1.5">
                        <div className="text-muted-foreground">Cooling headroom</div>
                        <div className={`font-semibold ${s.coolingStatus === "OK" ? "text-emerald-400" : s.coolingStatus === "WARN" ? "text-yellow-400" : "text-red-400"}`}>
                          {s.coolingHeadroomKw.toFixed(0)} kW
                        </div>
                      </div>
                      <div className="bg-muted/30 rounded px-2 py-1.5">
                        <div className="text-muted-foreground">Cooling margin</div>
                        <div className={`font-semibold ${s.coolingStatus === "OK" ? "text-emerald-400" : s.coolingStatus === "WARN" ? "text-yellow-400" : "text-red-400"}`}>
                          {s.coolingHeadroomKw >= 0 ? `+${((s.coolingHeadroomKw / parseFloat(coolingKw)) * 100).toFixed(0)}%` : "OVER CAPACITY"}
                        </div>
                      </div>
                    </div>
                    {s.coolingStatus === "WARN" && <p className="text-xs text-yellow-400 mt-1">⚠ Cooling headroom {'<'} 15% — monitor supply/return temperatures closely before stepping up.</p>}
                    {s.coolingStatus === "FAIL" && <p className="text-xs text-red-400 mt-1">✗ Load exceeds cooling capacity — do not step up. Add cooling capacity or reduce IT load.</p>}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Thermal time constant τ based on facility type classification. Hold time = 3τ × multiplier (95% of thermal equilibrium). Cooling headroom {'<'} 15% triggers a WARN; {'<'} 0% is a FAIL. Uptime Institute Cx protocol requires steady-state temperature measurements before each step increment. Reference: ASHRAE TC9.9 Data Center Commissioning Guidelines.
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
