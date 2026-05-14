import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Zap, CheckCircle, XCircle, Award } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-load-bank-sizing`;

const FUEL_BTU_PER_GAL = 137_000;
const DIESEL_EFFICIENCY = 0.35;
const KWH_PER_GAL = (FUEL_BTU_PER_GAL * DIESEL_EFFICIENCY) / 3_412;

type StepResult = {
  step: number;
  pct: number;
  loadKw: number;
  bankKw: number;
  bankKvar: number;
  fuelGph: number;
  holdMin: number;
  cumFuelGal: number;
  passFail: "PASS" | "FAIL" | "WARN";
  note: string;
};

type Result = {
  steps: StepResult[];
  totalFuel72h: number;
  finalLoadPct: number;
  bankSizeKw: number;
  bankPF: number;
  nfpa110Level: string;
  tankAdequate: boolean | null;
};

export default function DCLoadBankSizing() {
  const [genKw,      setGenKw]      = useState("");
  const [pf,         setPf]         = useState("0.8");
  const [protocol,   setProtocol]   = useState("nfpa110_l1");
  const [tankGal,    setTankGal]    = useState("");
  const [customSteps, setCustomSteps] = useState("25,50,75,100");

  const [result, setResult] = useState<Result | null>(null);
  const [error,  setError]  = useState("");

  const PROTOCOLS: Record<string, { label: string; steps: number[]; holdMin: number; desc: string }> = {
    nfpa110_l1: { label: "NFPA 110 Level 1 (Emergency)", steps: [25, 50, 100], holdMin: 30, desc: "Min. 2 hr test at ≥30% load. Step load: 25% → 50% → 100%, hold ≥30 min each per NFPA 110-2019 §8.4." },
    nfpa110_l2: { label: "NFPA 110 Level 2 (Standby)", steps: [30, 60, 100], holdMin: 20, desc: "Minimum 2 hr test at ≥30% load. Step load: 30% → 60% → 100%, hold ≥20 min each." },
    uptime_cx:  { label: "Uptime Institute Cx Protocol", steps: [25, 50, 75, 100], holdMin: 60, desc: "Four-step protocol per Uptime Institute Tier Certification. 60 min hold at each step to confirm thermal equilibrium." },
    custom:     { label: "Custom Step Plan", steps: [], holdMin: 30, desc: "Enter your own step percentages below." },
  };

  function parseCustomSteps(): number[] {
    return customSteps.split(",").map(s => parseFloat(s.trim())).filter(n => !isNaN(n) && n > 0 && n <= 100);
  }

  function calculate() {
    setError(""); setResult(null);
    const gKw  = parseFloat(genKw);
    const pfV  = parseFloat(pf);
    const tank = parseFloat(tankGal) || 0;

    if (!gKw || gKw <= 0)        { setError("Enter generator rated kW output."); return; }
    if (pfV <= 0 || pfV > 1)     { setError("Power factor must be between 0.1 and 1.0."); return; }

    const proto = PROTOCOLS[protocol];
    const steps = protocol === "custom" ? parseCustomSteps() : proto.steps;
    if (steps.length === 0)      { setError("Enter at least one step percentage for custom plan."); return; }
    if (Math.max(...steps) < 30) { setError("Final step must reach ≥30% load for NFPA 110 compliance."); return; }

    const holdMin = proto.holdMin;
    const bankPF  = pfV;
    const bankSizeKw = gKw * (Math.max(...steps) / 100);

    const stepResults: StepResult[] = [];
    let cumFuel = 0;

    steps.forEach((pct, i) => {
      const loadKw    = gKw * (pct / 100);
      const bankKw    = loadKw;
      const bankKvar  = bankKw * Math.sqrt(1 - bankPF ** 2) / bankPF;
      const fuelGph   = loadKw / KWH_PER_GAL;
      const stepFuel  = fuelGph * (holdMin / 60);
      cumFuel += stepFuel;

      let passFail: "PASS" | "FAIL" | "WARN" = "PASS";
      let note = `Hold for ${holdMin} min at ${pct}% (${loadKw.toFixed(0)} kW)`;

      if (pct < 25 && i === 0)     { passFail = "WARN"; note += " — below 25% first step; verify thermal loading"; }
      if (i === steps.length - 1 && pct < 30) { passFail = "FAIL"; note = "Final step below 30% — fails NFPA 110 minimum load test."; }
      if (loadKw > gKw)             { passFail = "FAIL"; note = "Load exceeds generator rated kW — reduce step %."; }

      stepResults.push({ step: i + 1, pct, loadKw, bankKw, bankKvar, fuelGph, holdMin, cumFuelGal: cumFuel, passFail, note });
    });

    const totalFuel72h = (gKw / KWH_PER_GAL) * 72;
    const finalLoadPct = steps[steps.length - 1];
    const nfpa110Level = finalLoadPct >= 100 ? "Full-load qualified" : finalLoadPct >= 75 ? "Acceptable (≥75%)" : finalLoadPct >= 30 ? "Minimum compliant (≥30%)" : "Non-compliant";
    const tankAdequate = tank > 0 ? tank >= totalFuel72h : null;

    setResult({ steps: stepResults, totalFuel72h, finalLoadPct, bankSizeKw, bankPF, nfpa110Level, tankAdequate });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", "name": "Generator Load Bank Sizing Calculator", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "url": canonical, "description": "Size a resistive/reactive load bank for NFPA 110 generator commissioning. Step-load plan with fuel consumption, hold times, and 72-hour test fuel requirement.", "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" }, "provider": { "@type": "Organization", "name": "Kojie.works" } },
      { "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" }, { "@type": "ListItem", "position": 2, "name": "Generator Load Bank Sizing", "item": canonical }] },
      { "@type": "FAQPage", "mainEntity": [
        { "@type": "Question", "name": "What load bank size is required for NFPA 110 testing?", "acceptedAnswer": { "@type": "Answer", "text": "NFPA 110 Level 1 requires a minimum 2-hour test at ≥30% of generator rated load. Industry best practice uses a full-rated load bank sized at 100% of the generator's kW rating at the specified power factor. Step-loading to 25%, 50%, then 100% with 30-minute holds at each step is the standard commissioning sequence." } },
        { "@type": "Question", "name": "How much fuel does a 72-hour generator commissioning test consume?", "acceptedAnswer": { "@type": "Answer", "text": "Fuel consumption depends on generator load. At 70% load, a diesel generator consumes approximately 0.068 gal/kWh. A 500 kW generator at 70% load (350 kW) burns ~24 gal/hr, or ~1,728 gallons over 72 hours. Size your storage tank for at least this volume plus 10% safety margin." } },
      ]},
    ],
  };

  return (
    <>
      <SiteMeta
        title="Generator Load Bank Sizing Calculator — NFPA 110 | Kojie"
        description="Size a resistive/reactive load bank for NFPA 110 generator commissioning. Step-load plan (25%→50%→100%), hold times, fuel per step, and 72-hr test fuel total."
        keywords="load bank sizing, generator commissioning, NFPA 110 load test, generator step load, 72 hour generator test, resistive load bank kW"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Zap className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Generator Load Bank<br />
            <span className="text-primary">Sizing Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            NFPA 110 commissioning L5 tool. Calculate load bank kW/kVAR per step, fuel consumption at each
            step, hold times, and total fuel for a 72-hour validation test.
          </p>
        </div>

        <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 px-4 py-3 text-xs text-muted-foreground mb-5 flex gap-2">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
          <span>Commissioning Level 5 — Full Load Testing. Per NFPA 110-2019 §8.4, Level 1 systems require a minimum 2-hour test at ≥30% rated load with documented step-loading.</span>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Generator Rated kW Output</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 1000"
                value={genKw} onChange={e => setGenKw(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Prime or standby kW from nameplate (not kVA).</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Generator Power Factor</Label>
              <Input type="number" min="0.6" max="1" step="0.01" placeholder="e.g. 0.8"
                value={pf} onChange={e => setPf(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Typically 0.8 — check generator nameplate.</p>
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Test Protocol</Label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              value={protocol} onChange={e => setProtocol(e.target.value)}
            >
              {Object.entries(PROTOCOLS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <p className="text-[13px] text-muted-foreground mt-1">{PROTOCOLS[protocol].desc}</p>
          </div>

          {protocol === "custom" && (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Step Percentages (comma-separated)</Label>
              <Input type="text" placeholder="e.g. 25,50,75,100"
                value={customSteps} onChange={e => setCustomSteps(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">Ascending order, max 100%. E.g. 25,50,75,100</p>
            </div>
          )}

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Day Tank Capacity (gallons) — optional</Label>
            <Input type="number" min="0" step="any" placeholder="e.g. 2000"
              value={tankGal} onChange={e => setTankGal(e.target.value)} />
            <p className="text-[13px] text-muted-foreground mt-1">Used to check adequacy for the 72-hour test.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Generate Load Step Plan →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Load Bank Summary</p>
              <div className="flex flex-wrap gap-8">
                <Stat label="Max bank size" value={`${result.bankSizeKw.toFixed(0)} kW`} primary />
                <Stat label="Bank PF" value={result.bankPF.toFixed(2)} />
                <Stat label="Final load" value={`${result.finalLoadPct}%`} />
              </div>
              <p className={`text-xs mt-3 ${result.finalLoadPct >= 100 ? "text-emerald-400" : result.finalLoadPct >= 30 ? "text-orange-400" : "text-red-400"}`}>
                NFPA 110 Status: {result.nfpa110Level}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Step-Load Test Plan</p>
              </div>
              <div className="divide-y divide-border">
                {result.steps.map(s => (
                  <div key={s.step} className="px-5 py-3 flex items-start gap-3">
                    <div className="shrink-0 mt-0.5">
                      {s.passFail === "PASS" && <CheckCircle className="w-4 h-4 text-emerald-400" />}
                      {s.passFail === "WARN" && <AlertTriangle className="w-4 h-4 text-yellow-400" />}
                      {s.passFail === "FAIL" && <XCircle className="w-4 h-4 text-red-400" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-foreground">Step {s.step} — {s.pct}% ({s.loadKw.toFixed(0)} kW)</span>
                        <span className={`text-xs font-mono px-2 py-0.5 rounded ${s.passFail === "PASS" ? "bg-emerald-400/10 text-emerald-400" : s.passFail === "WARN" ? "bg-yellow-400/10 text-yellow-400" : "bg-red-400/10 text-red-400"}`}>{s.passFail}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{s.note}</p>
                      <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                        <div><span className="text-muted-foreground">Bank kW: </span><span className="font-semibold text-foreground">{s.bankKw.toFixed(0)}</span></div>
                        <div><span className="text-muted-foreground">kVAR: </span><span className="font-semibold text-foreground">{s.bankKvar.toFixed(0)}</span></div>
                        <div><span className="text-muted-foreground">Fuel: </span><span className="font-semibold text-foreground">{s.fuelGph.toFixed(1)} gal/hr</span></div>
                      </div>
                      <p className="text-[13px] text-muted-foreground mt-1">Cumulative fuel at end of step: {s.cumFuelGal.toFixed(0)} gal</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">72-Hour Test Fuel Requirement</p>
              <Row label="Full-load fuel rate" value={`${(parseFloat(genKw) / KWH_PER_GAL).toFixed(1)} gal/hr`} />
              <Row label="72-hr test total" value={`${result.totalFuel72h.toFixed(0)} gallons`} highlight />
              <Row label="With 10% safety margin" value={`${(result.totalFuel72h * 1.1).toFixed(0)} gallons`} />
              {result.tankAdequate !== null && (
                <Row
                  label={`Tank adequacy (${tankGal} gal)`}
                  value={result.tankAdequate ? "✓ Adequate for 72-hr test" : "✗ Insufficient — increase tank or plan refueling"}
                  highlight
                />
              )}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Fuel estimated at 35% thermal efficiency for diesel ({KWH_PER_GAL.toFixed(2)} kWh/gal). kVAR calculated at bank PF = {parseFloat(pf).toFixed(2)}. NFPA 110 Level 1 minimum: 2 hr at ≥30% rated load with documented step-load sequence. Verify fuel delivery logistics for extended testing.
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
      <div className={`text-2xl font-bold ${primary ? "text-primary" : "text-foreground"}`}>{value}</div>
      <div className="text-[13px] text-muted-foreground uppercase tracking-wider">{label}</div>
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
