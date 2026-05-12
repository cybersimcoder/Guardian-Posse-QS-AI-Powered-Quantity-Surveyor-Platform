import { useState, useRef, useCallback } from "react";
import { useRoute } from "wouter";
import {
  BarChart2, TrendingUp, TrendingDown, Minus, Loader2, Play,
  AlertTriangle, CheckCircle2, Info, Shield, DollarSign,
  Calendar, Zap, Upload, FileCode2, Database, RotateCcw,
  Target, Activity, ChevronDown, ChevronUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";
import AIInsightPanel from "@/components/AIInsightPanel";
import { RegContextPanel } from "@/components/RegContextPanel";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, Cell, ReferenceLine, Legend,
} from "recharts";

const API_BASE = getApiBase();

const fmt$ = (v: number | null | undefined, short = false) => {
  if (v == null) return "—";
  if (short && Math.abs(v) >= 1_000_000) return "$" + (v / 1_000_000).toFixed(2) + "M";
  if (short && Math.abs(v) >= 1_000)    return "$" + (v / 1_000).toFixed(1) + "k";
  return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
};
const fmtDays = (v: number | null | undefined) =>
  v == null ? "—" : v.toFixed(0) + " days";
const fmtPct  = (v: number) => v.toFixed(1) + "%";

// ── Data quality indicator ────────────────────────────────────────────────────
function QualityPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border",
      ok
        ? "bg-green-500/10 text-green-400 border-green-500/20"
        : "bg-yellow-500/10 text-yellow-300 border-yellow-500/20"
    )}>
      {ok ? <CheckCircle2 className="w-2.5 h-2.5" /> : <AlertTriangle className="w-2.5 h-2.5" />}
      {label}
    </span>
  );
}

// ── Percentile badge ──────────────────────────────────────────────────────────
function PctBadge({ label, recommended }: { label: string; recommended?: boolean }) {
  return (
    <span className={cn(
      "text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border",
      recommended
        ? "bg-primary/15 text-primary border-primary/30"
        : "bg-muted/10 text-muted-foreground border-muted/20"
    )}>
      {label}
    </span>
  );
}

// ── Tornado type colours ──────────────────────────────────────────────────────
const TORNADO_COLORS: Record<string, string> = {
  risk:    "#f97316",
  cpi:     "#00ffc8",
  spi:     "#22d3ee",
  change:  "#a78bfa",
  boq:     "#facc15",
};

interface MonteCarloResult {
  projectId:       number;
  projectName:     string;
  runAt:           string;
  iterations:      number;
  inputs: {
    BAC:              number;
    AC:               number;
    EV:               number;
    PV:               number;
    earnedPct:        number;
    remainingWork:    number;
    remainingDays:    number;
    currentCPI:       number | null;
    detEAC:           number | null;
    cpiDist:          { min: number; mode: number; max: number; source: string; n: number };
    spiDist:          { min: number; mode: number; max: number; source: string; n: number };
    openRiskCount:    number;
    pendingChangeCount: number;
    boqItemCount:     number;
    evmPeriodCount:   number;
    boqVariancePct:   number;
  };
  costPercentiles:  Record<string, number>;
  schedPercentiles: Record<string, number>;
  costMean:         number;
  costStd:          number;
  schedMean:        number;
  schedStd:         number;
  costSCurve:       { cost: number; prob: number }[];
  schedSCurve:      { days: number; prob: number }[];
  tornado: {
    label:       string;
    type:        string;
    costStd:     number;
    schedStd:    number;
    firedRate?:  number;
  }[];
  dataQuality: {
    score:          number;
    hasEVM:         boolean;
    hasRisks:       boolean;
    hasBOQ:         boolean;
    hasBACValue:    boolean;
    hasTargetDate:  boolean;
    missingData:    { field: string; question: string; impact: "high" | "medium" | "low" }[];
  };
}

export default function MonteCarloAnalysis() {
  const [, params] = useRoute("/projects/:id/monte-carlo");
  const projectId = params?.id ?? "1";

  const [iterations, setIterations] = useState<10000 | 25000 | 50000>(10000);
  const [running, setRunning]   = useState(false);
  const [result, setResult]     = useState<MonteCarloResult | null>(null);
  const [error, setError]       = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"cost" | "schedule" | "tornado" | "inputs">("cost");

  // ── Upload supplementary doc ────────────────────────────────────────────
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const runSimulation = useCallback(async () => {
    setRunning(true);
    setError(null);
    try {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/monte-carlo`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ iterations }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j?.message ?? `HTTP ${r.status}`);
      }
      const data: MonteCarloResult = await r.json();
      setResult(data);
      setActiveTab("cost");
    } catch (e: any) {
      setError(e.message ?? "Simulation failed");
    } finally {
      setRunning(false);
    }
  }, [projectId, iterations]);

  const handleUpload = useCallback(async (file: File) => {
    setUploading(true);
    setUploadMsg(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      let resp: any;
      if (ext === "xer") {
        const text = await file.text();
        const r = await fetch(`${API_BASE}/api/documents/parse-xer?filename=${encodeURIComponent(file.name)}`, {
          method: "POST", headers: { ...apiHeaders(), "Content-Type": "text/plain" }, body: text,
        });
        resp = await r.json();
      } else {
        const fd = new FormData();
        fd.append("file", file);
        const r = await fetch(`${API_BASE}/api/documents/parse-universal`, {
          method: "POST", headers: apiHeaders(), body: fd,
        });
        resp = await r.json();
      }
      const activity = resp?.activities?.length ?? resp?.projectSummary?.activities?.length ?? 0;
      setUploadMsg(`Parsed: ${activity} schedule activities found. Re-run simulation to incorporate.`);
    } catch (e: any) {
      setUploadMsg("Parse failed: " + (e.message ?? "unknown error"));
    } finally {
      setUploading(false);
    }
  }, []);

  const dq = result?.dataQuality;

  // ── Tornado normalisation — scale cost std to 0-100 ───────────────────────
  const tornadoMax = result?.tornado?.length ? Math.max(...result.tornado.map(t => t.costStd + t.schedStd), 1) : 1;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-20">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/5 p-7">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/8 via-transparent to-transparent" />
        <div className="relative flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
                <BarChart2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-foreground tracking-wide">
                  Monte Carlo Risk Analysis
                </h1>
                <p className="text-xs font-mono text-muted-foreground">
                  All distributions derived from your real project data · AACE TCM 42.2
                </p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground max-w-xl leading-relaxed">
              Every input to this simulation is derived exclusively from your live EVM snapshots, Risk Register, BOQ,
              and Change Log — no guesses, no assumptions. The engine builds triangular probability distributions from
              your actual CPI and SPI history, then runs {iterations.toLocaleString()} iterations to produce cost and schedule
              confidence curves.
            </p>
          </div>

          {/* Controls */}
          <div className="shrink-0 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider whitespace-nowrap">Iterations</span>
              <div className="flex rounded-lg border border-border overflow-hidden">
                {([10000, 25000, 50000] as const).map(n => (
                  <button
                    key={n}
                    onClick={() => setIterations(n)}
                    className={cn(
                      "px-3 py-1.5 text-xs font-mono transition-colors",
                      iterations === n
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/10"
                    )}
                  >
                    {n === 10000 ? "10k" : n === 25000 ? "25k" : "50k"}
                  </button>
                ))}
              </div>
            </div>
            <Button
              onClick={runSimulation}
              disabled={running}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-2"
            >
              {running
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Running…</>
                : result
                  ? <><RotateCcw className="w-4 h-4" /> Re-Run Simulation</>
                  : <><Play className="w-4 h-4" /> Run Simulation</>
              }
            </Button>
            {result && (
              <p className="text-[10px] font-mono text-muted-foreground text-right">
                {result.iterations.toLocaleString()} iterations · {new Date(result.runAt).toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── Data quality panel ─────────────────────────────────────────────── */}
      {result && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">Data Quality</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-32 h-2 rounded-full bg-muted/20 overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all",
                    dq!.score >= 80 ? "bg-green-500" : dq!.score >= 50 ? "bg-yellow-500" : "bg-red-500"
                  )}
                  style={{ width: `${dq!.score}%` }}
                />
              </div>
              <span className={cn("text-sm font-bold font-mono",
                dq!.score >= 80 ? "text-green-400" : dq!.score >= 50 ? "text-yellow-400" : "text-red-400"
              )}>{dq!.score}/100</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <QualityPill ok={dq!.hasBACValue}    label={`BAC: ${fmt$(result.inputs.BAC, true)}`} />
            <QualityPill ok={dq!.hasEVM}          label={`${result.inputs.evmPeriodCount} EVM periods`} />
            <QualityPill ok={dq!.hasRisks}        label={`${result.inputs.openRiskCount} open risks`} />
            <QualityPill ok={dq!.hasBOQ}          label={`${result.inputs.boqItemCount} BOQ items`} />
            <QualityPill ok={dq!.hasTargetDate}   label={`${result.inputs.remainingDays}d remaining`} />
            {result.inputs.pendingChangeCount > 0 && (
              <QualityPill ok={true} label={`${result.inputs.pendingChangeCount} pending changes`} />
            )}
          </div>
          {/* Distribution sources */}
          <div className="flex flex-wrap gap-4 pt-1 border-t border-border/40 text-[11px] font-mono text-muted-foreground">
            <span>
              <span className="text-primary">CPI dist:</span>{" "}
              [{result.inputs.cpiDist.min.toFixed(2)}, {result.inputs.cpiDist.mode.toFixed(2)}, {result.inputs.cpiDist.max.toFixed(2)}]
              &nbsp;·&nbsp;{result.inputs.cpiDist.source}
            </span>
            <span>
              <span className="text-cyan-400">SPI dist:</span>{" "}
              [{result.inputs.spiDist.min.toFixed(2)}, {result.inputs.spiDist.mode.toFixed(2)}, {result.inputs.spiDist.max.toFixed(2)}]
              &nbsp;·&nbsp;{result.inputs.spiDist.source}
            </span>
          </div>

          {/* Missing data questions */}
          {dq!.missingData.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border/40">
              <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">To improve confidence:</p>
              {dq!.missingData.map((m, i) => (
                <div key={i} className={cn(
                  "flex items-start gap-2.5 p-2.5 rounded-lg border",
                  m.impact === "high"
                    ? "bg-red-500/5 border-red-500/15 text-red-300"
                    : "bg-yellow-500/5 border-yellow-500/15 text-yellow-300"
                )}>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase">{m.field}</span>
                    <p className="text-xs leading-snug mt-0.5 opacity-80">{m.question}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Error ──────────────────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">Simulation error</p>
            <p className="text-xs mt-0.5 opacity-80">{error}</p>
          </div>
        </div>
      )}

      {/* ── Running indicator ──────────────────────────────────────────────── */}
      {running && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-6 flex flex-col items-center justify-center gap-3">
          <div className="flex gap-1">
            {[0,1,2,3,4].map(i => (
              <div
                key={i}
                className="w-1.5 h-8 rounded-full bg-primary/40 animate-pulse"
                style={{ animationDelay: `${i * 0.15}s`, animationDuration: "1s" }}
              />
            ))}
          </div>
          <p className="text-sm font-mono text-primary">
            Running {iterations.toLocaleString()} iterations…
          </p>
          <p className="text-xs text-muted-foreground">Sampling CPI, SPI, risk events, pending changes</p>
        </div>
      )}

      {/* ── Results ────────────────────────────────────────────────────────── */}
      {result && !running && (
        <>
          {/* ── P-value summary cards ──────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "P50 Cost (Likely)",       value: fmt$(result.costPercentiles.P50, true),  sub: "50% confidence EAC",    color: "text-foreground",    recommended: false },
              { label: "P80 Cost (Budget)",        value: fmt$(result.costPercentiles.P80, true),  sub: "80% — budget this",     color: "text-yellow-400",    recommended: false },
              { label: "P85 Cost (Nuclear Target)",value: fmt$(result.costPercentiles.P85, true),  sub: "DOE/NNSA target level", color: "text-primary",       recommended: true  },
              { label: "P95 Cost (Contingency)",   value: fmt$(result.costPercentiles.P95, true),  sub: "95% — max contingency", color: "text-red-400",       recommended: false },
            ].map(c => (
              <div key={c.label} className={cn(
                "rounded-xl border bg-card p-4",
                c.recommended ? "border-primary/30 shadow-[0_0_0_1px_rgba(0,255,200,0.1)]" : "border-border"
              )}>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider leading-tight">{c.label}</p>
                  {c.recommended && <span className="text-[9px] font-mono bg-primary/10 text-primary px-1.5 py-0.5 rounded border border-primary/20">Recommended</span>}
                </div>
                <p className={cn("text-2xl font-display font-bold font-mono", c.color)}>{c.value}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{c.sub}</p>
              </div>
            ))}
          </div>

          {/* Deterministic vs P50 comparison */}
          {result.inputs.detEAC != null && (
            <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card text-sm">
              <Info className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="text-muted-foreground">
                Deterministic EAC (current CPI {result.inputs.currentCPI?.toFixed(3)}):
                <span className="text-foreground font-mono font-semibold ml-1">{fmt$(result.inputs.detEAC, true)}</span>
                &nbsp;·&nbsp;
                Monte Carlo P50:
                <span className="text-primary font-mono font-semibold ml-1">{fmt$(result.costPercentiles.P50, true)}</span>
                &nbsp;·&nbsp;
                <span className={cn(result.costPercentiles.P50 > result.inputs.detEAC ? "text-red-400" : "text-green-400")}>
                  {result.costPercentiles.P50 > result.inputs.detEAC
                    ? `+${fmt$(result.costPercentiles.P50 - result.inputs.detEAC, true)} upside risk`
                    : `${fmt$(result.inputs.detEAC - result.costPercentiles.P50, true)} downside opportunity`
                  }
                </span>
              </span>
            </div>
          )}

          {/* ── Contingency Gap Analysis ─────────────────────────────────────── */}
          {(() => {
            const p85 = result.costPercentiles.P85;
            const p50 = result.costPercentiles.P50;
            const bac = result.inputs.BAC;
            const gapP85 = p85 - bac;
            const gapP50 = p50 - bac;
            const contingencyNeeded = Math.max(0, gapP85);
            const contingencyPct = bac > 0 ? (contingencyNeeded / bac) * 100 : 0;
            const rangeMin = result.costPercentiles.P10 ?? p50;
            const rangeMax = result.costPercentiles.P95;
            const rangeSpan = rangeMax - rangeMin || 1;
            const bacPos = Math.max(0, Math.min(100, ((bac - rangeMin) / rangeSpan) * 100));
            const p85Pos = Math.max(0, Math.min(100, ((p85 - rangeMin) / rangeSpan) * 100));
            return (
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-primary" />
                  <h3 className="text-sm font-semibold text-foreground">Contingency Gap Analysis</h3>
                  <span className="text-[10px] font-mono text-muted-foreground border border-border/50 rounded px-1.5 py-0.5">DOE O 413.3B · AACE RP 41R-08</span>
                </div>

                {/* Cost range ruler P10 → P95 */}
                <div className="space-y-2">
                  <div className="flex justify-between text-[9px] font-mono text-muted-foreground mb-1">
                    <span>P10 (optimistic)</span>
                    <span>P95 (worst case)</span>
                  </div>
                  <div className="relative h-4 bg-white/4 rounded-full overflow-visible">
                    {/* Gradient fill P10→P95 */}
                    <div className="absolute inset-0 rounded-full bg-gradient-to-r from-green-500/30 via-yellow-500/30 to-red-500/30" />
                    {/* BAC marker */}
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-0.5 h-6 bg-sky-400 z-10"
                      style={{ left: `${bacPos}%` }}
                      title={`BAC: ${fmt$(bac)}`}
                    />
                    {/* P85 marker */}
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-0.5 h-6 bg-primary z-10"
                      style={{ left: `${p85Pos}%` }}
                      title={`P85: ${fmt$(p85)}`}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono">
                    <span className="text-muted-foreground">{fmt$(rangeMin, true)}</span>
                    <div className="flex gap-3">
                      <span className="text-sky-400">▲ BAC {fmt$(bac, true)}</span>
                      <span className="text-primary">▲ P85 {fmt$(p85, true)}</span>
                    </div>
                    <span className="text-muted-foreground">{fmt$(rangeMax, true)}</span>
                  </div>
                </div>

                {/* Gap summary */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg border border-border bg-background/40 text-center">
                    <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">P50 vs BAC</p>
                    <p className={cn("text-lg font-mono font-bold", gapP50 > 0 ? "text-red-400" : "text-green-400")}>
                      {gapP50 >= 0 ? "+" : ""}{fmt$(gapP50, true)}
                    </p>
                    <p className="text-[9px] text-muted-foreground">50% exposure</p>
                  </div>
                  <div className="p-3 rounded-lg border border-primary/25 bg-primary/5 text-center">
                    <p className="text-[10px] font-mono text-primary uppercase mb-1">P85 vs BAC ★</p>
                    <p className={cn("text-lg font-mono font-bold", gapP85 > 0 ? "text-red-400" : "text-green-400")}>
                      {gapP85 >= 0 ? "+" : ""}{fmt$(gapP85, true)}
                    </p>
                    <p className="text-[9px] text-muted-foreground">DOE target</p>
                  </div>
                  <div className="p-3 rounded-lg border border-yellow-500/20 bg-yellow-500/5 text-center">
                    <p className="text-[10px] font-mono text-yellow-400 uppercase mb-1">Reserve Needed</p>
                    <p className="text-lg font-mono font-bold text-yellow-400">{fmt$(contingencyNeeded, true)}</p>
                    <p className="text-[9px] text-muted-foreground">{contingencyPct.toFixed(1)}% of BAC</p>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed border-t border-border/40 pt-3">
                  {contingencyNeeded > 0
                    ? `To fund at P85 confidence (DOE O 413.3B requirement), a contingency reserve of ${fmt$(contingencyNeeded, true)} (${contingencyPct.toFixed(1)}% of BAC) is needed above current budget. This should be held as management reserve and released only at formal CD gate review.`
                    : `Current BAC exceeds the P85 estimate — budget appears sufficient at 85% confidence. Continue monitoring CPI/SPI trends as the project progresses.`
                  }
                </p>
              </div>
            );
          })()}

          {/* ── Tabs ───────────────────────────────────────────────────────── */}
          <div className="flex gap-1 border border-border rounded-xl p-1 bg-card w-fit">
            {(["cost", "schedule", "tornado", "inputs"] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors capitalize",
                  activeTab === tab
                    ? "bg-primary/15 text-primary border border-primary/25"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab === "cost"     ? "Cost S-Curve"
                : tab === "schedule" ? "Schedule S-Curve"
                : tab === "tornado"  ? "Risk Tornado"
                :                     "Simulation Inputs"
                }
              </button>
            ))}
          </div>

          {/* ── Cost S-Curve ────────────────────────────────────────────────── */}
          {activeTab === "cost" && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Cost Confidence Curve (S-Curve)</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Cumulative probability that final cost ≤ shown value · {result.iterations.toLocaleString()} iterations</p>
                </div>
                <div className="flex gap-2">
                  {[
                    { label: "P50", val: result.costPercentiles.P50, color: "#94a3b8" },
                    { label: "P80", val: result.costPercentiles.P80, color: "#facc15" },
                    { label: "P85", val: result.costPercentiles.P85, color: "#00ffc8" },
                    { label: "P95", val: result.costPercentiles.P95, color: "#f97316" },
                  ].map(p => (
                    <div key={p.label} className="text-right">
                      <p className="text-[9px] font-mono text-muted-foreground">{p.label}</p>
                      <p className="text-xs font-mono font-bold" style={{ color: p.color }}>{fmt$(p.val, true)}</p>
                    </div>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={result.costSCurve} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#00ffc8" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#00ffc8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    dataKey="cost"
                    tickFormatter={v => fmt$(v, true)}
                    tick={{ fontSize: 10, fill: "#64748b", fontFamily: "monospace" }}
                  />
                  <YAxis
                    tickFormatter={v => v + "%"}
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: "#64748b", fontFamily: "monospace" }}
                  />
                  <Tooltip
                    formatter={(v: number, name: string) => [name === "prob" ? fmtPct(v) + " confidence" : fmt$(v, true), name === "prob" ? "Probability" : "Cost"]}
                    contentStyle={{ background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 11, fontFamily: "monospace" }}
                    labelFormatter={v => `EAC ≤ ${fmt$(Number(v))}`}
                  />
                  {/* Reference lines for key percentiles */}
                  <ReferenceLine y={50} stroke="#94a3b8" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <ReferenceLine y={80} stroke="#facc15" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <ReferenceLine y={85} stroke="#00ffc8" strokeDasharray="4 4" strokeOpacity={0.7} />
                  <Area type="monotone" dataKey="prob" stroke="#00ffc8" fill="url(#costGrad)" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
              {/* P-value table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/40">
                      <th className="text-left text-muted-foreground font-medium py-2 pr-4">Confidence</th>
                      {["P10","P25","P50","P75","P80","P85","P90","P95"].map(p => (
                        <th key={p} className="text-right text-muted-foreground font-medium py-2 px-2">
                          {p}
                          {p === "P85" && <span className="ml-1 text-primary">★</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border/20">
                      <td className="py-2 pr-4 text-muted-foreground">EAC ($)</td>
                      {["P10","P25","P50","P75","P80","P85","P90","P95"].map(p => (
                        <td key={p} className={cn("text-right py-2 px-2", p === "P85" ? "text-primary font-bold" : "text-foreground")}>
                          {fmt$(result.costPercentiles[p], true)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 text-muted-foreground">vs BAC</td>
                      {["P10","P25","P50","P75","P80","P85","P90","P95"].map(p => {
                        const v = result.costPercentiles[p];
                        const pct = result.inputs.BAC > 0 ? ((v - result.inputs.BAC) / result.inputs.BAC * 100) : 0;
                        return (
                          <td key={p} className={cn("text-right py-2 px-2 font-mono", pct > 10 ? "text-red-400" : pct > 0 ? "text-yellow-400" : "text-green-400")}>
                            {pct >= 0 ? "+" : ""}{pct.toFixed(1)}%
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Schedule S-Curve ────────────────────────────────────────────── */}
          {activeTab === "schedule" && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Schedule Confidence Curve</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Cumulative probability that remaining duration ≤ shown days</p>
                </div>
                <div className="flex gap-3">
                  {[
                    { label: "P50", val: result.schedPercentiles.P50, color: "#94a3b8" },
                    { label: "P80", val: result.schedPercentiles.P80, color: "#facc15" },
                    { label: "P85", val: result.schedPercentiles.P85, color: "#00ffc8" },
                  ].map(p => (
                    <div key={p.label} className="text-right">
                      <p className="text-[9px] font-mono text-muted-foreground">{p.label}</p>
                      <p className="text-xs font-mono font-bold" style={{ color: p.color }}>{fmtDays(p.val)}</p>
                    </div>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={result.schedSCurve} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="schedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#22d3ee" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    dataKey="days"
                    tickFormatter={v => v + "d"}
                    tick={{ fontSize: 10, fill: "#64748b", fontFamily: "monospace" }}
                  />
                  <YAxis
                    tickFormatter={v => v + "%"}
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: "#64748b", fontFamily: "monospace" }}
                  />
                  <Tooltip
                    formatter={(v: number) => [fmtPct(v) + " confidence", "Probability"]}
                    contentStyle={{ background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 11, fontFamily: "monospace" }}
                    labelFormatter={v => `Remaining ≤ ${v} days`}
                  />
                  <ReferenceLine y={50} stroke="#94a3b8" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <ReferenceLine y={80} stroke="#facc15" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <ReferenceLine y={85} stroke="#22d3ee" strokeDasharray="4 4" strokeOpacity={0.7} />
                  <Area type="monotone" dataKey="prob" stroke="#22d3ee" fill="url(#schedGrad)" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>

              {/* Schedule P-table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/40">
                      <th className="text-left text-muted-foreground font-medium py-2 pr-4">Confidence</th>
                      {["P50","P75","P80","P85","P90","P95"].map(p => (
                        <th key={p} className="text-right text-muted-foreground font-medium py-2 px-2">
                          {p}{p === "P85" && <span className="ml-1 text-cyan-400">★</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border/20">
                      <td className="py-2 pr-4 text-muted-foreground">Days remaining</td>
                      {["P50","P75","P80","P85","P90","P95"].map(p => (
                        <td key={p} className={cn("text-right py-2 px-2", p === "P85" ? "text-cyan-400 font-bold" : "text-foreground")}>
                          {fmtDays(result.schedPercentiles[p])}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 text-muted-foreground">Calendar finish</td>
                      {["P50","P75","P80","P85","P90","P95"].map(p => {
                        const days = result.schedPercentiles[p];
                        if (days == null) return <td key={p} className="text-right py-2 px-2 text-muted-foreground">—</td>;
                        const d = new Date(Date.now() + days * 86400000);
                        return (
                          <td key={p} className={cn("text-right py-2 px-2", p === "P85" ? "text-cyan-400 font-bold" : "text-muted-foreground")}>
                            {d.toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Completion date spotlight */}
              <div className="grid grid-cols-3 gap-3 pt-1">
                {[
                  { label: "P50 Finish (Likely)",        pKey: "P50", color: "text-foreground",   border: "border-border" },
                  { label: "P85 Finish (DOE Target) ★",  pKey: "P85", color: "text-cyan-400",     border: "border-cyan-500/30 bg-cyan-500/5" },
                  { label: "P95 Finish (Worst Case)",     pKey: "P95", color: "text-red-400",      border: "border-red-500/20" },
                ].map(({ label, pKey, color, border }) => {
                  const days = result.schedPercentiles[pKey];
                  const d = days != null ? new Date(Date.now() + days * 86400000) : null;
                  return (
                    <div key={pKey} className={cn("p-3 rounded-xl border text-center", border)}>
                      <p className="text-[10px] font-mono text-muted-foreground mb-1">{label}</p>
                      <p className={cn("text-base font-bold font-mono", color)}>
                        {d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
                      </p>
                      {days != null && <p className="text-[9px] text-muted-foreground mt-0.5">{fmtDays(days)} from today</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Tornado Chart ───────────────────────────────────────────────── */}
          {activeTab === "tornado" && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Sensitivity Tornado — Cost &amp; Schedule Risk Drivers</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Ranked by cost variance contribution · dual bars show cost (left) and schedule (right) σ impact
                  </p>
                </div>
                <div className="flex gap-3 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-2 rounded-sm bg-primary/70" />
                    <span className="text-[10px] font-mono text-muted-foreground">Cost σ</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-2 rounded-sm bg-cyan-400/50" />
                    <span className="text-[10px] font-mono text-muted-foreground">Schedule σ</span>
                  </div>
                </div>
              </div>

              {/* Column headers */}
              <div className="flex items-center gap-3 text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wider">
                <div className="w-44 text-right shrink-0">Driver</div>
                <div className="flex-1 text-center">← Cost Impact (1σ)</div>
                <div className="flex-1 text-center">Schedule Impact (1σ) →</div>
                <div className="w-8 shrink-0" />
              </div>

              <div className="space-y-2">
                {result.tornado.map((t, i) => {
                  const costMax  = Math.max(...result.tornado.map(x => x.costStd), 1);
                  const schedMax = Math.max(...result.tornado.map(x => x.schedStd), 1);
                  const costBarPct  = Math.max(Math.round((t.costStd / costMax) * 100), 1);
                  const schedBarPct = Math.max(Math.round((t.schedStd / schedMax) * 100), 1);
                  const color = TORNADO_COLORS[t.type] ?? "#64748b";
                  return (
                    <div key={i} className="flex items-center gap-3 group">
                      {/* Label */}
                      <div className="w-44 text-[11px] font-mono text-muted-foreground truncate text-right shrink-0 group-hover:text-foreground transition-colors">
                        {t.label}
                      </div>

                      {/* Cost bar — grows left-to-right, right-aligned so it looks like it expands toward center */}
                      <div className="flex-1 flex justify-end">
                        <div className="w-full relative h-6 bg-white/3 rounded-l-md overflow-hidden flex items-center justify-end pr-2">
                          <div
                            className="absolute top-0 right-0 h-full rounded-l-md transition-all duration-700"
                            style={{ width: `${costBarPct}%`, backgroundColor: color, opacity: 0.7 }}
                          />
                          <span className="relative text-[10px] font-mono font-bold z-10" style={{ color }}>
                            {fmt$(t.costStd, true)}
                          </span>
                        </div>
                      </div>

                      {/* Schedule bar — grows left-to-right from center */}
                      <div className="flex-1">
                        <div className="relative h-6 bg-white/3 rounded-r-md overflow-hidden flex items-center pl-2">
                          <div
                            className="absolute top-0 left-0 h-full rounded-r-md transition-all duration-700"
                            style={{ width: `${schedBarPct}%`, backgroundColor: "#22d3ee", opacity: 0.5 }}
                          />
                          <span className="relative text-[10px] font-mono text-cyan-400 z-10">
                            {t.schedStd.toFixed(0)}d σ
                          </span>
                          {t.firedRate != null && (
                            <span className="relative text-[9px] font-mono text-white/30 ml-2 z-10">{t.firedRate}%</span>
                          )}
                        </div>
                      </div>

                      <div className="w-8 text-right shrink-0">
                        <span className="text-[9px] font-mono text-muted-foreground/40">#{i + 1}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Type legend */}
              <div className="flex flex-wrap gap-3 pt-3 border-t border-border/40">
                {Object.entries(TORNADO_COLORS).map(([type, color]) => (
                  <div key={type} className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color }} />
                    <span className="text-[10px] font-mono capitalize text-muted-foreground">
                      {type === "cpi" ? "CPI efficiency" : type === "spi" ? "SPI efficiency" : type}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Simulation Inputs ───────────────────────────────────────────── */}
          {activeTab === "inputs" && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-5">
              <h3 className="text-sm font-semibold text-foreground">Simulation Inputs — All from Real Project Data</h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "BAC",          value: fmt$(result.inputs.BAC, true),       sub: "Budget at completion" },
                  { label: "AC (to date)", value: fmt$(result.inputs.AC, true),        sub: "Actual cost" },
                  { label: "EV (earned)",  value: fmt$(result.inputs.EV, true),        sub: `${result.inputs.earnedPct}% earned` },
                  { label: "Remaining $",  value: fmt$(result.inputs.remainingWork, true), sub: "BAC − EV" },
                ].map(s => (
                  <div key={s.label} className="p-3 rounded-lg border border-border bg-background/40">
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{s.label}</p>
                    <p className="text-lg font-mono font-bold text-foreground mt-1">{s.value}</p>
                    <p className="text-[10px] text-muted-foreground">{s.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* CPI Distribution */}
                <div className="p-4 rounded-lg border border-primary/20 bg-primary/5">
                  <p className="text-xs font-mono font-semibold text-primary uppercase tracking-wider mb-2">CPI Triangular Distribution</p>
                  <div className="flex justify-between text-xs font-mono">
                    <div><p className="text-muted-foreground">Pessimistic (min)</p><p className="text-red-400 font-bold">{result.inputs.cpiDist.min.toFixed(3)}</p></div>
                    <div className="text-center"><p className="text-muted-foreground">Most Likely (mode)</p><p className="text-foreground font-bold">{result.inputs.cpiDist.mode.toFixed(3)}</p></div>
                    <div className="text-right"><p className="text-muted-foreground">Optimistic (max)</p><p className="text-green-400 font-bold">{result.inputs.cpiDist.max.toFixed(3)}</p></div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground/60 mt-2">Source: {result.inputs.cpiDist.source}</p>
                </div>
                {/* SPI Distribution */}
                <div className="p-4 rounded-lg border border-cyan-500/20 bg-cyan-500/5">
                  <p className="text-xs font-mono font-semibold text-cyan-400 uppercase tracking-wider mb-2">SPI Triangular Distribution</p>
                  <div className="flex justify-between text-xs font-mono">
                    <div><p className="text-muted-foreground">Pessimistic (min)</p><p className="text-red-400 font-bold">{result.inputs.spiDist.min.toFixed(3)}</p></div>
                    <div className="text-center"><p className="text-muted-foreground">Most Likely (mode)</p><p className="text-foreground font-bold">{result.inputs.spiDist.mode.toFixed(3)}</p></div>
                    <div className="text-right"><p className="text-muted-foreground">Optimistic (max)</p><p className="text-green-400 font-bold">{result.inputs.spiDist.max.toFixed(3)}</p></div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground/60 mt-2">Source: {result.inputs.spiDist.source}</p>
                </div>
              </div>

              {/* Risk events — named list from tornado data */}
              <div>
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                  {result.inputs.openRiskCount} Risk Events Fed Into Simulation (Bernoulli Sampling)
                </p>
                {result.tornado.filter((t: any) => t.type === "risk").length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-border/50">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/40 bg-muted/10">
                          <th className="text-left px-3 py-2 text-muted-foreground font-medium">Risk Register Entry</th>
                          <th className="text-right px-3 py-2 text-muted-foreground font-medium w-24">Fired Rate</th>
                          <th className="text-right px-3 py-2 text-muted-foreground font-medium w-32">Cost Variance</th>
                          <th className="text-right px-3 py-2 text-muted-foreground font-medium w-32">Sched Variance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.tornado
                          .filter((t: any) => t.type === "risk")
                          .sort((a: any, b: any) => (b.costVariance + b.schedVariance) - (a.costVariance + a.schedVariance))
                          .map((t: any, i: number) => (
                          <tr key={i} className="border-b border-border/30 hover:bg-muted/10">
                            <td className="px-3 py-2 text-foreground/80">{t.label}</td>
                            <td className="px-3 py-2 text-right font-mono">
                              <span className={t.firedRate > 50 ? "text-red-400" : t.firedRate > 20 ? "text-amber-400" : "text-muted-foreground"}>
                                {t.firedRate != null ? `${t.firedRate.toFixed(1)}%` : "—"}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-violet-400">
                              {fmt$(Math.sqrt(t.costVariance), true)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-orange-400">
                              {t.schedVariance > 0 ? `${Math.sqrt(t.schedVariance).toFixed(0)} d` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Each open risk in the register is modelled as a discrete Bernoulli event, sampled at its probability score with cost impact derived from impact × category weight × remaining BAC.
                    Open the Risk Register to add risks.
                  </p>
                )}
                <p className="text-[10px] text-muted-foreground mt-2">
                  Fired rate = % of {result.iterations.toLocaleString()} iterations where the risk materialised.
                  Cost/schedule variance = σ of that risk's individual contribution across all runs.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Supplementary Document Upload ──────────────────────────────────── */}
      <div className="rounded-xl border border-border bg-card">
        <button
          onClick={() => setShowUpload(u => !u)}
          className="w-full flex items-center justify-between p-4 hover:bg-white/3 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Upload className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">Supplement with Schedule Document</span>
            <Badge className="text-[9px] bg-muted/10 text-muted-foreground border-muted/20">Optional</Badge>
          </div>
          {showUpload ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </button>
        {showUpload && (
          <div className="border-t border-border p-4 space-y-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Upload a P6 XER file, schedule PDF, or CSV to extract baseline duration and activity data.
              Accepted files are parsed for schedule context only — they do not override your EVM or risk data.
              Parsed results appear below; re-run the simulation after uploading.
            </p>
            <div
              className="border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:border-primary/40 transition-colors"
              onClick={() => fileRef.current?.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) handleUpload(file);
              }}
            >
              {uploading
                ? <Loader2 className="w-6 h-6 text-primary animate-spin mx-auto" />
                : <FileCode2 className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
              }
              <p className="text-xs text-muted-foreground mt-1">
                {uploading ? "Parsing document…" : "Drop P6 XER, PDF, CSV, or DOCX · or click to browse"}
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".xer,.csv,.xlsx,.xls,.txt,.pdf,.docx,.doc"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handleUpload(f); }}
              />
            </div>
            {uploadMsg && (
              <div className={cn(
                "flex items-start gap-2 p-2.5 rounded-lg text-xs",
                uploadMsg.includes("failed") ? "bg-red-500/10 text-red-400 border border-red-500/20" : "bg-green-500/10 text-green-400 border border-green-500/20"
              )}>
                {uploadMsg.includes("failed") ? <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                {uploadMsg}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Pre-run guidance ───────────────────────────────────────────────── */}
      {!result && !running && (
        <div className="rounded-xl border border-border bg-card/50 p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            {
              icon: Database,  color: "text-primary",
              title: "Built from real data",
              body: "CPI and SPI distributions are derived from your actual EVM period snapshots, not assumed ranges. More EVM history = tighter, more accurate distributions."
            },
            {
              icon: Shield,    color: "text-orange-400",
              title: "Risk events are live",
              body: "Every open risk in your Risk Register fires in the simulation as a discrete Bernoulli event — probability × category-weighted impact. Manage your risks to improve confidence."
            },
            {
              icon: Target,    color: "text-cyan-400",
              title: "P85 for nuclear projects",
              body: "DOE and NNSA guidance recommends P85 as the budget confidence level for nuclear decommissioning projects. P80 is the minimum. P50 is the deterministic equivalent."
            },
          ].map(c => (
            <div key={c.title} className="flex gap-3">
              <c.icon className={cn("w-4 h-4 mt-0.5 shrink-0", c.color)} />
              <div>
                <p className="text-xs font-semibold text-foreground mb-1">{c.title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{c.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <AIInsightPanel projectId={projectId} page="monte-carlo" />

      <RegContextPanel pageContext="monte-carlo" title="DOE Risk & Quantitative Analysis Regs" />
    </div>
  );
}
