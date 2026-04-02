import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Clock, CheckCircle, XCircle } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}takt-time-calculator`;

function Stat({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: "good" | "warn" | "bad" }) {
  const color = highlight === "good" ? "text-emerald-400" : highlight === "warn" ? "text-yellow-400" : highlight === "bad" ? "text-red-400" : "text-foreground";
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

export default function TaktTimeCalculator() {
  const [availTime,    setAvailTime]    = useState("450");
  const [demand,       setDemand]       = useState("350");
  const [cycleTime,    setCycleTime]    = useState("");
  const [numStations,  setNumStations]  = useState("");

  type Result = {
    taktTime: number; minStations: number; lineEff: number; idlePercent: number;
    balanceLoss: number; meetsDemand: boolean; throughput: number;
    stationIdleTimes: number[];
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const avail  = parseFloat(availTime);
    const dem    = parseFloat(demand);
    const ct     = parseFloat(cycleTime)   || 0;
    const ns     = parseInt(numStations)   || 0;

    if (!avail || avail <= 0) { setError("Available time must be > 0."); return; }
    if (!dem   || dem <= 0)   { setError("Customer demand must be > 0."); return; }

    const taktTime    = (avail / dem) * 60; // convert to seconds (avail in min, takt in sec)
    const minStations = ct > 0 ? Math.ceil(ct / taktTime) : null;

    let lineEff = 0, idlePercent = 0, balanceLoss = 0, meetsDemand = false, stationIdleTimes: number[] = [];

    if (ct > 0 && ns > 0) {
      lineEff = (ct / (ns * taktTime)) * 100;
      idlePercent = 100 - lineEff;
      balanceLoss = (ns * taktTime) - ct;
      meetsDemand = ct <= taktTime;
      stationIdleTimes = Array.from({ length: ns }, () => taktTime - (ct / ns));
    } else if (ct > 0) {
      meetsDemand = ct <= taktTime;
    }

    const throughput = (avail * 60) / (ct > 0 ? ct : taktTime); // parts per shift

    setResult({
      taktTime, minStations: minStations ?? 0, lineEff, idlePercent,
      balanceLoss, meetsDemand, throughput, stationIdleTimes,
    });
  }

  return (
    <>
      <SiteMeta
        title="Takt Time Calculator — Cycle Time, Line Efficiency, Station Count"
        description="Calculate takt time from available production time and customer demand. Check cycle time vs takt, minimum station count, and line balancing efficiency."
        keywords="takt time calculator, cycle time, line balancing, lean manufacturing, production rate, station count"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Takt Time Calculator", "applicationCategory": "Engineering",
          "description": "Takt time = Available time ÷ Customer demand. Free lean manufacturing calculator.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">Takt Time Calculator</h1>
              <span className="text-[10px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Free Tool</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Takt time = Available production time ÷ Customer demand. The heartbeat of lean production — pace every workstation to customer pull rate.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-3">Production Parameters</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Available Production Time (min / shift)</Label>
              <Input value={availTime} onChange={e => setAvailTime(e.target.value)} placeholder="e.g. 450 (7.5 hr shift)" />
              <p className="text-xs text-muted-foreground">Shift time minus scheduled breaks and lunch</p>
            </div>
            <div className="space-y-1.5">
              <Label>Customer Demand (units / shift)</Label>
              <Input value={demand} onChange={e => setDemand(e.target.value)} placeholder="e.g. 350" />
              <p className="text-xs text-muted-foreground">Daily / per-shift production target from customer pull</p>
            </div>
            <div className="space-y-1.5">
              <Label>Actual Cycle Time (sec / unit) — optional</Label>
              <Input value={cycleTime} onChange={e => setCycleTime(e.target.value)} placeholder="e.g. 72" />
              <p className="text-xs text-muted-foreground">Longest workstation cycle time; leave blank for takt only</p>
            </div>
            <div className="space-y-1.5">
              <Label>Number of Workstations — optional</Label>
              <Input value={numStations} onChange={e => setNumStations(e.target.value)} placeholder="e.g. 6" />
              <p className="text-xs text-muted-foreground">Required to calculate line balancing efficiency</p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate Takt Time
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="p-5 bg-lime-400/5 border border-lime-400/25 rounded-2xl text-center">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Takt Time</p>
              <p className="text-5xl font-mono font-bold text-lime-400">{result.taktTime.toFixed(1)}<span className="text-xl ml-1">sec</span></p>
              <p className="text-sm text-muted-foreground mt-1">One unit must leave the line every {result.taktTime.toFixed(1)} seconds to meet demand</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Stat label="Throughput Capacity" value={`${Math.floor(result.throughput)}`} sub="units / shift at takt" />
              {parseFloat(cycleTime) > 0 && (
                <Stat
                  label={parseFloat(cycleTime) <= result.taktTime ? "Cycle Time — OK" : "Cycle Time — EXCEEDS TAKT"}
                  value={`${parseFloat(cycleTime)} sec`}
                  highlight={parseFloat(cycleTime) <= result.taktTime ? "good" : "bad"}
                />
              )}
              {result.minStations > 0 && (
                <Stat label="Min. Workstations Required" value={String(result.minStations)} sub="⌈cycle time ÷ takt⌉" />
              )}
            </div>

            {parseFloat(cycleTime) > 0 && (
              <div className={`flex items-center gap-3 p-4 rounded-xl border ${parseFloat(cycleTime) <= result.taktTime ? "bg-emerald-400/10 border-emerald-400/30" : "bg-red-400/10 border-red-400/30"}`}>
                {parseFloat(cycleTime) <= result.taktTime
                  ? <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                  : <XCircle className="w-5 h-5 text-red-400 shrink-0" />}
                <div>
                  <p className={`font-semibold text-sm ${parseFloat(cycleTime) <= result.taktTime ? "text-emerald-400" : "text-red-400"}`}>
                    {parseFloat(cycleTime) <= result.taktTime ? "Cycle time is within takt — demand can be met" : `Cycle time exceeds takt by ${(parseFloat(cycleTime) - result.taktTime).toFixed(1)} sec — line cannot meet demand`}
                  </p>
                  {parseFloat(cycleTime) > result.taktTime && (
                    <p className="text-xs text-muted-foreground mt-0.5">Options: reduce cycle time, add a station, increase available time, or reduce demand target</p>
                  )}
                </div>
              </div>
            )}

            {result.lineEff > 0 && (
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Line Balancing</p>
                {[
                  { label: "Line Balancing Efficiency", value: `${result.lineEff.toFixed(1)}%` },
                  { label: "Idle Time per Cycle", value: `${result.idlePercent.toFixed(1)}%` },
                  { label: "Balance Loss (total idle sec)", value: `${result.balanceLoss.toFixed(1)} sec` },
                  { label: "Avg. Idle Time per Station", value: `${(result.balanceLoss / parseFloat(numStations)).toFixed(1)} sec` },
                ].map(r => (
                  <div key={r.label} className="flex justify-between text-sm py-1 border-b border-border/40 last:border-0">
                    <span className="text-muted-foreground text-xs">{r.label}</span>
                    <span className="font-mono font-semibold">{r.value}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-lime-400 text-[10px] uppercase tracking-widest">Standard Reference</p>
              <p>Takt time derived from Toyota Production System / JIT methodology. Line balancing efficiency = Σ(task times) ÷ (n × takt time). World-class line efficiency target: ≥ 85%. Use with OEE Calculator to understand total production system performance.</p>
            </div>
            <SaveToProject
              tool="takt-time"
              toolLabel="Takt Time Calculator"
              inputs={{ availTime, demand, cycleTime, numStations }}
              outputs={{ taktTime_s: +result.taktTime.toFixed(2), minStations: result.minStations, lineEff_pct: +(result.lineEff * 100).toFixed(1), meetsDemand: result.meetsDemand }}
              resultSummary={`Takt ${result.taktTime.toFixed(1)}s · ${result.minStations} stations · ${(result.lineEff * 100).toFixed(0)}% eff.`}
            />
          </div>
        )}
      </div>
    </>
  );
}
