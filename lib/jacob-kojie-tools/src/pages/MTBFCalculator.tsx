import { useState, useEffect } from "react";
import { bridgeMtbf } from "@/lib/calcDataBridge";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Activity } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}mtbf-calculator`;

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

export default function MTBFCalculator() {
  const [totalTime,  setTotalTime]  = useState("");
  const [failures,   setFailures]   = useState("");
  const [downtime,   setDowntime]   = useState("");
  const [missionT,   setMissionT]   = useState("");
  const [mode, setMode] = useState<"count" | "direct">("count");
  const [mtbfDirect, setMtbfDirect] = useState("");
  const [mttrDirect, setMttrDirect] = useState("");

  type Result = {
    mtbf: number; mttr: number; availability: number; failureRate: number;
    reliability: number; missionTime: number; unavailability: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  useEffect(() => {
    if (!result) return;
    bridgeMtbf.save({
      availability_pct: result.availability * 100,
      mtbf_hr: result.mtbf,
      mttr_hr: result.mttr,
      failureRate: result.failureRate,
    });
  }, [result]);

  function calculate() {
    setError(""); setResult(null);
    let mtbf = 0, mttr = 0;

    if (mode === "count") {
      const tot = parseFloat(totalTime);
      const f   = parseFloat(failures);
      const dt  = parseFloat(downtime) || 0;
      if (!tot || tot <= 0)  { setError("Total observation time must be > 0."); return; }
      if (!f || f <= 0)      { setError("Number of failures must be > 0."); return; }
      if (dt >= tot)          { setError("Total downtime cannot be ≥ observation time."); return; }
      mtbf = (tot - dt) / f;
      mttr = dt / f;
    } else {
      mtbf = parseFloat(mtbfDirect);
      mttr = parseFloat(mttrDirect) || 0;
      if (!mtbf || mtbf <= 0) { setError("MTBF must be > 0."); return; }
    }

    const availability = mtbf / (mtbf + mttr);
    const failureRate  = 1 / mtbf;
    const mt           = parseFloat(missionT) || mtbf;
    const reliability  = Math.exp(-failureRate * mt);
    const unavailability = 1 - availability;

    setResult({ mtbf, mttr, availability, failureRate, reliability, missionTime: mt, unavailability });
  }

  const avColor = (v: number) => v >= 0.9999 ? "text-emerald-400" : v >= 0.999 ? "text-lime-400" : v >= 0.99 ? "text-yellow-400" : "text-red-400";
  const avLabel = (v: number) =>
    v >= 0.9999  ? "Five-nines — Fault Tolerant" :
    v >= 0.999   ? "Four-nines — High Availability" :
    v >= 0.99    ? "Two-nines — Carrier Grade" :
    v >= 0.95    ? "One-nine — Commercial" : "< 95% — Improvement needed";

  return (
    <>
      <SiteMeta
        title="MTBF / MTTR / Availability Calculator — Reliability Engineering"
        description="Calculate MTBF, MTTR, system availability, failure rate, and mission reliability from failure records or direct input. Licensed reliability engineering tool."
        keywords="MTBF calculator, MTTR calculator, system availability, failure rate, reliability engineering, MIL-HDBK-217"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "MTBF / MTTR / Availability Calculator", "applicationCategory": "Engineering",
          "description": "Free reliability calculator — MTBF, MTTR, availability, failure rate, and exponential mission reliability.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">MTBF / MTTR / Availability</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Mean Time Between Failures, Mean Time To Repair, system availability, failure rate (λ), and mission reliability from failure records or direct MTBF/MTTR input.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2">
            {(["count", "direct"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${mode === m ? "bg-lime-400/20 text-lime-400 border border-lime-400/30" : "border border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "count" ? "From Failure Records" : "Direct MTBF/MTTR"}
              </button>
            ))}
          </div>

          {mode === "count" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Total Observation Period (hrs)</Label>
                <Input value={totalTime} onChange={e => setTotalTime(e.target.value)} placeholder="e.g. 8760 (1 year)" />
              </div>
              <div className="space-y-1.5">
                <Label>Number of Failures</Label>
                <Input value={failures} onChange={e => setFailures(e.target.value)} placeholder="e.g. 12" />
              </div>
              <div className="space-y-1.5">
                <Label>Total Downtime (hrs) — optional</Label>
                <Input value={downtime} onChange={e => setDowntime(e.target.value)} placeholder="e.g. 36" />
                <p className="text-xs text-muted-foreground">Sum of all repair times; used for MTTR and availability</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>MTBF (hrs)</Label>
                <Input value={mtbfDirect} onChange={e => setMtbfDirect(e.target.value)} placeholder="e.g. 5000" />
              </div>
              <div className="space-y-1.5">
                <Label>MTTR (hrs) — optional</Label>
                <Input value={mttrDirect} onChange={e => setMttrDirect(e.target.value)} placeholder="e.g. 4" />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Mission Time (hrs) — optional, for reliability</Label>
            <Input value={missionT} onChange={e => setMissionT(e.target.value)} placeholder="e.g. 720 (30-day mission) — defaults to MTBF if blank" />
            <p className="text-xs text-muted-foreground">R(t) = e^(−λt) — probability of no failure in this duration</p>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate Reliability Metrics
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.availability >= 0.999 ? "bg-emerald-400/10 border-emerald-400/30" : result.availability >= 0.99 ? "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">{avLabel(result.availability)}</p>
              <p className={`text-5xl font-mono font-bold ${avColor(result.availability)}`}>{(result.availability * 100).toFixed(4)}%</p>
              <p className="text-sm text-muted-foreground mt-1">System Availability = MTBF ÷ (MTBF + MTTR)</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="MTBF" value={`${result.mtbf.toFixed(1)} hrs`} color="text-foreground" />
              <Stat label="MTTR" value={result.mttr > 0 ? `${result.mttr.toFixed(2)} hrs` : "—"} color="text-foreground" />
              <Stat label="Failure Rate λ" value={`${result.failureRate.toExponential(3)} /hr`} color="text-foreground" />
              <Stat label="Unavailability" value={`${(result.unavailability * 1e6).toFixed(0)} ppm`} color={result.unavailability < 0.001 ? "text-emerald-400" : "text-red-400"} />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Mission Reliability</p>
              <p className="text-sm text-muted-foreground">Probability of zero failures during a {result.missionTime.toFixed(0)}-hour mission (exponential distribution — constant failure rate)</p>
              <p className={`text-3xl font-mono font-bold ${result.reliability >= 0.99 ? "text-emerald-400" : result.reliability >= 0.9 ? "text-yellow-400" : "text-red-400"}`}>
                R({result.missionTime.toFixed(0)} hrs) = {(result.reliability * 100).toFixed(3)}%
              </p>
              <p className="text-xs text-muted-foreground font-mono">R(t) = e^(−λ × t) = e^(−{result.failureRate.toExponential(3)} × {result.missionTime.toFixed(0)})</p>
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Availability Tiers</p>
              {[
                { tier: "Five-nines (99.999%)", downtime: "~5 min/yr",   a: 0.99999 },
                { tier: "Four-nines (99.99%)",  downtime: "~53 min/yr",  a: 0.9999 },
                { tier: "Three-nines (99.9%)",  downtime: "~8.7 hrs/yr", a: 0.999 },
                { tier: "Two-nines (99%)",       downtime: "~87 hrs/yr",  a: 0.99 },
              ].map(r => (
                <div key={r.tier} className="flex justify-between text-xs py-1 border-b border-border/40 last:border-0">
                  <span className={result.availability >= r.a ? "text-emerald-400 font-semibold" : "text-muted-foreground"}>{r.tier}</span>
                  <span className="text-muted-foreground">{r.downtime}</span>
                  <span className={result.availability >= r.a ? "text-emerald-400 font-mono" : "text-muted-foreground/50"}>{result.availability >= r.a ? "✓ Met" : "—"}</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-lime-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>MTBF / MTTR per IEEE 762 (power system reliability) and IEC 60050-192. Reliability R(t) = e^(−λt) assumes constant hazard rate (exponential distribution) — appropriate for electronic equipment in useful life phase (IEC 61508). For wear-out or infant mortality, Weibull analysis applies.</p>
            </div>
            <SaveToProject
              tool="mtbf-calculator"
              toolLabel="MTBF / Reliability Calculator"
              inputs={{ mode, totalTime, failures, downtime, missionT, mtbfDirect, mttrDirect }}
              outputs={{ mtbf_hrs: +result.mtbf.toFixed(2), mttr_hrs: +result.mttr.toFixed(2), availability_pct: +(result.availability * 100).toFixed(4), reliability_pct: +(result.reliability * 100).toFixed(2) }}
              resultSummary={`MTBF ${result.mtbf.toFixed(0)} h · Avail ${(result.availability * 100).toFixed(3)}% · R(t) ${(result.reliability * 100).toFixed(1)}%`}
            />
          </div>
        )}
      </div>
    </>
  );
}
