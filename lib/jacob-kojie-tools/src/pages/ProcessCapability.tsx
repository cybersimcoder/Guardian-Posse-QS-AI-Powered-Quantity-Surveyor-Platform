import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle, XCircle, Sigma } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}process-capability`;

// Approximate normal CDF for DPMO
function normalCDF(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.7814779 + t * (-1.8212560 + t * 1.3302744))));
  return z >= 0 ? 1 - p : p;
}

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

const capColor = (v: number) => v >= 1.67 ? "text-emerald-400" : v >= 1.33 ? "text-lime-400" : v >= 1.0 ? "text-yellow-400" : "text-red-400";
const capLabel = (v: number) => v >= 1.67 ? "Excellent (6σ)" : v >= 1.33 ? "Capable (4σ)" : v >= 1.0 ? "Marginal (3σ)" : "Incapable — action required";

export default function ProcessCapability() {
  const [mean,  setMean]  = useState("");
  const [sigma, setSigma] = useState("");
  const [usl,   setUSL]   = useState("");
  const [lsl,   setLSL]   = useState("");
  const [mode,  setMode]  = useState<"summary" | "data">("summary");
  const [rawData, setRawData] = useState("");

  type Result = {
    mean: number; sigma: number; cp: number; cpu: number; cpl: number; cpk: number;
    cpm: number | null; ppm_above: number; ppm_below: number; dpmo: number;
    sigmaLevel: number; yieldPct: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    let mu = 0, std = 0;

    if (mode === "data") {
      const vals = rawData.split(/[\s,;\n]+/).map(Number).filter(v => isFinite(v) && !isNaN(v));
      if (vals.length < 2) { setError("Enter at least 2 data points."); return; }
      mu  = vals.reduce((a, b) => a + b, 0) / vals.length;
      const variance = vals.reduce((a, b) => a + (b - mu) ** 2, 0) / (vals.length - 1);
      std = Math.sqrt(variance);
    } else {
      mu  = parseFloat(mean);
      std = parseFloat(sigma);
      if (!isFinite(mu))  { setError("Enter a valid process mean."); return; }
      if (!std || std <= 0) { setError("Standard deviation must be > 0."); return; }
    }

    const USL = parseFloat(usl);
    const LSL = parseFloat(lsl);
    const hasU = isFinite(USL), hasL = isFinite(LSL);
    if (!hasU && !hasL) { setError("Enter at least one spec limit (USL or LSL)."); return; }
    if (hasU && hasL && USL <= LSL) { setError("USL must be greater than LSL."); return; }

    const cp  = hasU && hasL ? (USL - LSL) / (6 * std) : NaN;
    const cpu = hasU ? (USL - mu) / (3 * std) : NaN;
    const cpl = hasL ? (mu - LSL) / (3 * std) : NaN;
    const cpk = isNaN(cpu) ? cpl : isNaN(cpl) ? cpu : Math.min(cpu, cpl);
    const cpm = hasU && hasL ? (USL - LSL) / (6 * Math.sqrt(std ** 2 + (mu - (USL + LSL) / 2) ** 2)) : null;

    const z_above = hasU ? (USL - mu) / std : Infinity;
    const z_below = hasL ? (mu - LSL) / std : Infinity;
    const ppm_above = hasU ? (1 - normalCDF(z_above)) * 1_000_000 : 0;
    const ppm_below = hasL ? normalCDF(-z_below) * 1_000_000 : 0;
    const dpmo = ppm_above + ppm_below;
    const sigmaLevel = 0.8406 + Math.sqrt(29.37 - 2.221 * Math.log(dpmo || 0.001));
    const yieldPct   = 100 - dpmo / 10000;

    setResult({ mean: mu, sigma: std, cp, cpu, cpl, cpk, cpm, ppm_above, ppm_below, dpmo, sigmaLevel, yieldPct });
  }

  return (
    <>
      <SiteMeta
        title="Process Capability Calculator — Cp, Cpk, Ppk, Sigma Level, DPMO"
        description="Calculate Cp, Cpk, Ppk, Cpm, sigma level, and DPMO from process mean, standard deviation, and spec limits. Licensed Six Sigma SPC tool."
        keywords="process capability calculator, Cpk calculator, Cp Ppk DPMO sigma level, Six Sigma, SPC"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Process Capability Calculator", "applicationCategory": "Engineering",
          "description": "Free Cp, Cpk, Ppk, Cpm, sigma level and DPMO calculator. Input summary stats or raw data.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <Sigma className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">Process Capability</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Cp, Cpk, Ppk, Cpm, sigma level, and DPMO from summary statistics or raw data. The core Six Sigma / SPC metric set — no subscription required.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2">
            {(["summary", "data"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${mode === m ? "bg-lime-400/20 text-lime-400 border border-lime-400/30" : "border border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "summary" ? "Summary Stats" : "Raw Data"}
              </button>
            ))}
          </div>

          {mode === "summary" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Process Mean (x̄)</Label>
                <Input value={mean} onChange={e => setMean(e.target.value)} placeholder="e.g. 25.02" />
              </div>
              <div className="space-y-1.5">
                <Label>Process Std. Deviation (σ)</Label>
                <Input value={sigma} onChange={e => setSigma(e.target.value)} placeholder="e.g. 0.15" />
                <p className="text-xs text-muted-foreground">Short-term within-subgroup σ for Cp/Cpk; long-term overall σ for Ppk</p>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Raw Data Values (comma, space, or newline separated)</Label>
              <textarea
                value={rawData} onChange={e => setRawData(e.target.value)}
                rows={5} placeholder="25.1, 24.9, 25.3, 24.8, 25.0, 25.2 ..."
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-mono resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <p className="text-xs text-muted-foreground">Mean and σ calculated automatically from your data (uses sample std dev, n−1)</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Upper Spec Limit (USL)</Label>
              <Input value={usl} onChange={e => setUSL(e.target.value)} placeholder="e.g. 25.5 — leave blank if one-sided" />
            </div>
            <div className="space-y-1.5">
              <Label>Lower Spec Limit (LSL)</Label>
              <Input value={lsl} onChange={e => setLSL(e.target.value)} placeholder="e.g. 24.5 — leave blank if one-sided" />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate Capability
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.cpk >= 1.33 ? "bg-emerald-400/10 border-emerald-400/30" : result.cpk >= 1.0 ? "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <div className="flex items-center justify-center gap-2 mb-1">
                {result.cpk >= 1.33 ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <XCircle className="w-5 h-5 text-red-400" />}
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">{capLabel(result.cpk)}</span>
              </div>
              <p className={`text-5xl font-mono font-bold ${capColor(result.cpk)}`}>Cpk = {result.cpk.toFixed(3)}</p>
              <p className="text-sm text-muted-foreground mt-1">Process mean: {result.mean.toFixed(4)}  ·  σ = {result.sigma.toFixed(4)}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {!isNaN(result.cp) && <Stat label="Cp (centered)" value={result.cp.toFixed(3)} color={capColor(result.cp)} />}
              {!isNaN(result.cpu) && <Stat label="Cpu (upper)" value={result.cpu.toFixed(3)} color={capColor(result.cpu)} />}
              {!isNaN(result.cpl) && <Stat label="Cpl (lower)" value={result.cpl.toFixed(3)} color={capColor(result.cpl)} />}
              {result.cpm !== null && <Stat label="Cpm (Taguchi)" value={result.cpm.toFixed(3)} color={capColor(result.cpm)} />}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Sigma Level" value={`${result.sigmaLevel.toFixed(2)}σ`} color={result.sigmaLevel >= 4 ? "text-emerald-400" : result.sigmaLevel >= 3 ? "text-yellow-400" : "text-red-400"} />
              <Stat label="DPMO" value={result.dpmo < 1 ? "<1" : result.dpmo.toFixed(0)} sub="defects per million" color={result.dpmo < 233 ? "text-emerald-400" : result.dpmo < 6210 ? "text-yellow-400" : "text-red-400"} />
              <Stat label="Process Yield" value={`${result.yieldPct.toFixed(4)}%`} color={result.yieldPct >= 99.977 ? "text-emerald-400" : "text-yellow-400"} />
              <Stat label="PPM out of spec" value={(result.ppm_above + result.ppm_below).toFixed(1)} color={(result.ppm_above + result.ppm_below) < 233 ? "text-emerald-400" : "text-red-400"} />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Capability Benchmarks</p>
              {[
                { label: "Cpk ≥ 1.67",  sigma: "5σ",  dpmo: "0.57",   rating: "Excellent — Six Sigma target" },
                { label: "Cpk ≥ 1.33",  sigma: "4σ",  dpmo: "63",     rating: "Capable — automotive / medical minimum" },
                { label: "Cpk ≥ 1.00",  sigma: "3σ",  dpmo: "2,700",  rating: "Marginal — process improvement recommended" },
                { label: "Cpk < 1.00",  sigma: "<3σ", dpmo: ">2,700", rating: "Incapable — immediate corrective action" },
              ].map(r => (
                <div key={r.label} className="grid grid-cols-4 gap-2 text-xs py-1 border-b border-border/40 last:border-0">
                  <span className="font-mono font-semibold">{r.label}</span>
                  <span className="text-muted-foreground">{r.sigma}</span>
                  <span className="text-muted-foreground">{r.dpmo} DPMO</span>
                  <span className="text-muted-foreground">{r.rating}</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-lime-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Cp/Cpk per AIAG SPC Manual 2nd Ed. Cpm per Taguchi (1986). Sigma level conversion assumes ±1.5σ long-term shift (Motorola convention). DPMO derived from normal distribution CDF. Ppk uses long-term overall σ — input overall σ for Ppk interpretation.</p>
            </div>
            <SaveToProject
              tool="process-capability"
              toolLabel="Process Capability Calculator"
              inputs={{ mean, sigma, usl, lsl, mode }}
              outputs={{ cp: +result.cp.toFixed(4), cpk: +result.cpk.toFixed(4), sigmaLevel: +result.sigmaLevel.toFixed(2), dpmo: +result.dpmo.toFixed(0), yieldPct: +result.yieldPct.toFixed(4) }}
              resultSummary={`Cpk ${result.cpk.toFixed(3)} · ${result.sigmaLevel.toFixed(1)}σ · ${result.dpmo.toFixed(0)} DPMO`}
            />
          </div>
        )}
      </div>
    </>
  );
}
