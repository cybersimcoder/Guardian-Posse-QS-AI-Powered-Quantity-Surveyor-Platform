import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, AlertTriangle, BarChart2 } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}oee-calculator`;

function Stat({ label, value, sub, ok }: { label: string; value: string; sub?: string; ok?: boolean }) {
  const color = ok === undefined ? "text-foreground" : ok ? "text-emerald-400" : "text-red-400";
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

const WORLD_CLASS = { a: 90, p: 95, q: 99.9, oee: 85 };

export default function OEECalculator() {
  const [plannedTime,  setPlannedTime]  = useState("480");
  const [downtime,     setDowntime]     = useState("45");
  const [idealCycle,   setIdealCycle]   = useState("1.2");
  const [totalParts,   setTotalParts]   = useState("320");
  const [rejectParts,  setRejectParts]  = useState("8");

  type Result = {
    runTime: number; availability: number; performance: number; quality: number;
    oee: number; lostAvail: number; lostPerf: number; lostQuality: number;
    idealParts: number; goodParts: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const planned   = parseFloat(plannedTime);
    const dt        = parseFloat(downtime) || 0;
    const cycle     = parseFloat(idealCycle);
    const total     = parseFloat(totalParts);
    const rejects   = parseFloat(rejectParts) || 0;

    if (!planned || planned <= 0) { setError("Planned production time must be > 0."); return; }
    if (dt >= planned)             { setError("Downtime cannot be ≥ planned time."); return; }
    if (!cycle || cycle <= 0)      { setError("Ideal cycle time must be > 0."); return; }
    if (!total || total <= 0)      { setError("Total parts produced must be > 0."); return; }
    if (rejects > total)           { setError("Reject parts cannot exceed total parts."); return; }

    const runTime      = planned - dt;
    const availability = (runTime / planned) * 100;
    const idealParts   = runTime / cycle;
    const performance  = (total / idealParts) * 100;
    const goodParts    = total - rejects;
    const quality      = (goodParts / total) * 100;
    const oee          = (availability / 100) * (performance / 100) * (quality / 100) * 100;

    const lostAvail   = planned - runTime;
    const lostPerf    = (idealParts - total) * cycle;
    const lostQuality = (rejects / total) * runTime;

    setResult({ runTime, availability, performance, quality, oee, lostAvail, lostPerf, lostQuality, idealParts, goodParts });
  }

  const oeeColor = (v: number) => v >= WORLD_CLASS.oee ? "text-emerald-400" : v >= 65 ? "text-yellow-400" : "text-red-400";
  const metColor = (v: number, wc: number) => v >= wc ? "text-emerald-400" : v >= wc * 0.85 ? "text-yellow-400" : "text-red-400";

  return (
    <>
      <SiteMeta
        title="OEE Calculator — Overall Equipment Effectiveness | Availability × Performance × Quality"
        description="Calculate OEE (Overall Equipment Effectiveness) from planned time, downtime, ideal cycle time, and reject count. Benchmarks vs. world-class 85% OEE target."
        keywords="OEE calculator, overall equipment effectiveness, availability performance quality, lean manufacturing, TPM"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "OEE Calculator", "applicationCategory": "Engineering",
          "description": "OEE = Availability × Performance × Quality. Free lean manufacturing calculator with world-class benchmarks.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <BarChart2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">OEE Calculator</h1>
              <span className="text-[10px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Free Tool</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Overall Equipment Effectiveness = Availability × Performance × Quality. World-class target: ≥ 85%. Used in TPM, Lean, and Six Sigma programs.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-3">Shift / Run Data</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Planned Production Time (min)</Label>
              <Input value={plannedTime} onChange={e => setPlannedTime(e.target.value)} placeholder="e.g. 480 (8-hour shift)" />
              <p className="text-xs text-muted-foreground">Total scheduled shift minus planned breaks</p>
            </div>
            <div className="space-y-1.5">
              <Label>Unplanned Downtime (min)</Label>
              <Input value={downtime} onChange={e => setDowntime(e.target.value)} placeholder="e.g. 45" />
              <p className="text-xs text-muted-foreground">Equipment failures, changeovers, material waits</p>
            </div>
            <div className="space-y-1.5">
              <Label>Ideal Cycle Time (min / part)</Label>
              <Input value={idealCycle} onChange={e => setIdealCycle(e.target.value)} placeholder="e.g. 1.2" />
              <p className="text-xs text-muted-foreground">Theoretical fastest rate — nameplate or engineered rate</p>
            </div>
            <div className="space-y-1.5">
              <Label>Total Parts Produced</Label>
              <Input value={totalParts} onChange={e => setTotalParts(e.target.value)} placeholder="e.g. 320" />
              <p className="text-xs text-muted-foreground">All parts started, including rejects</p>
            </div>
            <div className="space-y-1.5">
              <Label>Reject / Scrap Parts</Label>
              <Input value={rejectParts} onChange={e => setRejectParts(e.target.value)} placeholder="e.g. 8" />
              <p className="text-xs text-muted-foreground">Parts that do not meet quality spec (first-pass only)</p>
            </div>
          </div>
          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate OEE
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* OEE headline */}
            <div className={`p-5 rounded-2xl border text-center ${result.oee >= 85 ? "bg-emerald-400/10 border-emerald-400/30" : result.oee >= 65 ? "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <div className="flex items-center justify-center gap-2 mb-1">
                {result.oee >= 85 ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <XCircle className="w-5 h-5 text-red-400" />}
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  {result.oee >= 85 ? "World-Class ≥ 85%" : result.oee >= 65 ? "Average (65–85%)" : "Below Average — investigate losses"}
                </span>
              </div>
              <p className={`text-5xl font-mono font-bold ${oeeColor(result.oee)}`}>{result.oee.toFixed(1)}%</p>
              <p className="text-sm text-muted-foreground mt-1">OEE = {result.availability.toFixed(1)}% × {result.performance.toFixed(1)}% × {result.quality.toFixed(1)}%</p>
            </div>

            {/* Three pillars */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className={`text-2xl font-mono font-bold ${metColor(result.availability, WORLD_CLASS.a)}`}>{result.availability.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground mt-1">Availability</p>
                <p className="text-[10px] text-muted-foreground/60 font-mono">WC ≥ {WORLD_CLASS.a}%</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className={`text-2xl font-mono font-bold ${metColor(result.performance, WORLD_CLASS.p)}`}>{result.performance.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground mt-1">Performance</p>
                <p className="text-[10px] text-muted-foreground/60 font-mono">WC ≥ {WORLD_CLASS.p}%</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className={`text-2xl font-mono font-bold ${metColor(result.quality, WORLD_CLASS.q)}`}>{result.quality.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground mt-1">Quality</p>
                <p className="text-[10px] text-muted-foreground/60 font-mono">WC ≥ {WORLD_CLASS.q}%</p>
              </div>
            </div>

            {/* Loss waterfall */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Six Big Losses Breakdown</p>
              {[
                { label: "Planned production time", value: `${parseFloat(plannedTime).toFixed(0)} min`, highlight: false },
                { label: "Availability loss (downtime)", value: `-${result.lostAvail.toFixed(1)} min`, highlight: true },
                { label: "Run time", value: `${result.runTime.toFixed(1)} min`, highlight: false },
                { label: "Performance loss (slow / minor stops)", value: `-${result.lostPerf.toFixed(1)} min equiv.`, highlight: true },
                { label: "Ideal parts in run time", value: `${result.idealParts.toFixed(0)} parts`, highlight: false },
                { label: "Actual parts produced", value: `${parseFloat(totalParts)} parts`, highlight: false },
                { label: "Quality loss (rejects)", value: `-${parseFloat(rejectParts)} parts / -${result.lostQuality.toFixed(1)} min equiv.`, highlight: true },
                { label: "Good parts (first-pass yield)", value: `${result.goodParts} parts`, highlight: false },
              ].map(r => (
                <div key={r.label} className={`flex justify-between items-center text-sm py-1 border-b border-border/40 last:border-0 ${r.highlight ? "text-red-400" : "text-foreground"}`}>
                  <span className="text-xs text-muted-foreground">{r.label}</span>
                  <span className="font-mono font-semibold">{r.value}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Stat label="Run Time" value={`${result.runTime.toFixed(0)} min`} sub="Planned − Downtime" />
              <Stat label="Ideal Parts (@ nameplate rate)" value={result.idealParts.toFixed(0)} sub="Run time ÷ ideal cycle time" />
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-lime-400 text-[10px] uppercase tracking-widest">Standard Reference</p>
              <p>OEE formula per SEMI E10 standard. World-class benchmarks from the OEE Industry Standard (Nakajima, 1988 TPM methodology). Availability loss = planned downtime + unplanned failures. Performance loss = speed losses + minor stoppages. Quality loss = scrap + rework.</p>
            </div>
            <SaveToProject
              tool="oee-calculator"
              toolLabel="OEE Calculator"
              inputs={{ plannedTime, downtime, idealCycle, totalParts, rejectParts }}
              outputs={{ availability_pct: +(result.availability * 100).toFixed(1), performance_pct: +(result.performance * 100).toFixed(1), quality_pct: +(result.quality * 100).toFixed(1), oee_pct: +(result.oee * 100).toFixed(1) }}
              resultSummary={`OEE ${(result.oee * 100).toFixed(1)}% · A=${(result.availability * 100).toFixed(0)}% P=${(result.performance * 100).toFixed(0)}% Q=${(result.quality * 100).toFixed(0)}%`}
            />
          </div>
        )}
      </div>
    </>
  );
}
