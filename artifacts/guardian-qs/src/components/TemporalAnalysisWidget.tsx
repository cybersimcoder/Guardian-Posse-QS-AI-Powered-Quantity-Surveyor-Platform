/**
 * TemporalAnalysisWidget — Unified Radiation Survey Analytics Dashboard
 *
 * Tab 1: Formula Signals — Rate of Change + Ulcer Index (instant, no training)
 * Tab 2: Neural Models  — DCA-BiLSTM · Bagging · CLAM (in-browser TF.js)
 * Tab 3: FSS Risk       — Random Forest FSS failure prediction (knowledge-seeded)
 */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Brain, Activity, TrendingUp, TrendingDown, Minus, Zap,
  AlertTriangle, CheckCircle2, Loader2, ChevronDown, ChevronUp,
  Info, FlaskConical, Layers, ArrowRight, BarChart2, Target, Shield,
  RefreshCw, GitBranch, Cpu,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  Tooltip as RechartsTooltip, ReferenceLine, BarChart, Bar, Cell, AreaChart, Area,
} from "recharts";

import { DCABiLSTMDetector, BaggingDCABiLSTM, type AnomalyResult, type BaggingResult } from "@/lib/dcaBiLSTM";
import { CLAMDetector } from "@/lib/clamModel";
import {
  calcRateOfChange, calcUlcerIndex, RandomForestClassifier,
  buildFeatureVector, type RoCResult, type UIResult, type RFRiskResult,
} from "@/lib/analyticsEngine";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

// ─── Types ────────────────────────────────────────────────────────────────────

interface TimeseriesReading {
  id: number; timestamp: string; value: number; rawValue: number;
  unit: string; measurementType: string; exceededDcglW: boolean; exceededDcglEmc: boolean;
}
interface SurveyUnitTS {
  id: number; name: string; classification: string; location: string | null;
  status: string; readings: TimeseriesReading[]; readingCount: number;
  dcglW: number; dcglEmc: number;
}
interface TimeseriesPayload {
  surveyUnits: SurveyUnitTS[]; totalReadings: number; dcglW: number; dcglEmc: number;
}

const rfClassifier = new RandomForestClassifier(50);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(v: number, d = 1) { return isFinite(v) ? v.toFixed(d) : "—"; }
function timeAgo(iso: string) {
  const d = Date.now() - new Date(iso).getTime();
  const h = Math.floor(d / 3600000);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
}

function RiskBadge({ label }: { label: "Low" | "Moderate" | "High" }) {
  const cls = label === "High" ? "bg-orange-400/10 text-orange-400 border-orange-400/30"
    : label === "Moderate" ? "bg-yellow-400/10 text-yellow-400 border-yellow-400/30"
    : "bg-primary/10 text-primary border-primary/30";
  return <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${cls}`}>{label}</span>;
}

function StressBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(value * 100, 100)}%` }} />
    </div>
  );
}

// ─── Tab 1: Formula Signals ───────────────────────────────────────────────────

function FormulaSignalsTab({ units }: { units: SurveyUnitTS[] }) {
  const computed = useMemo(() =>
    units.map(u => {
      const vals = u.readings.map(r => r.value).filter(v => isFinite(v) && v >= 0);
      return {
        unit: u,
        roc: calcRateOfChange(vals),
        ui: calcUlcerIndex(vals, u.dcglW),
      };
    }), [units]);

  if (!computed.length) {
    return (
      <div className="py-8 text-center">
        <Activity className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">No readings yet — add measurements to survey units.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Legend */}
      <div className="flex items-center gap-6 text-[10px] font-mono text-muted-foreground">
        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-primary/60 inline-block" /> Rate of Change</div>
        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-yellow-400/60 inline-block" /> Ulcer Index</div>
      </div>

      {computed.map(({ unit, roc, ui }) => {
        const rocColor = roc.direction === "rising" ? "text-orange-400" : roc.direction === "falling" ? "text-primary" : "text-muted-foreground";
        const RocIcon = roc.direction === "rising" ? TrendingUp : roc.direction === "falling" ? TrendingDown : Minus;
        const uiColor = ui.stressLevel === "severe" ? "bg-orange-400" : ui.stressLevel === "high" ? "bg-yellow-400" : ui.stressLevel === "moderate" ? "bg-primary/70" : "bg-primary/30";

        return (
          <div key={unit.id} className="rounded-xl border border-border bg-card/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">{unit.name}</p>
                <p className="text-[10px] text-muted-foreground">{unit.readingCount} readings · {unit.classification.replace("_", " ")}</p>
              </div>
              <div className={`flex items-center gap-1 text-xs font-mono font-bold ${rocColor}`}>
                <RocIcon className="w-4 h-4" />
                {roc.direction === "stable" ? "Stable" : `${roc.roc > 0 ? "+" : ""}${fmt(roc.roc, 1)}%`}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Rate of Change */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">Rate of Change</p>
                <div className="flex items-baseline gap-1.5">
                  <span className={`text-lg font-mono font-black ${rocColor}`}>
                    {roc.direction === "stable" ? "±0" : `${roc.roc > 0 ? "+" : ""}${fmt(roc.roc, 1)}%`}
                  </span>
                  <span className="text-[10px] text-muted-foreground">per {roc.windowReadings}-reading window</span>
                </div>
                <div className="text-[10px] text-muted-foreground/70">
                  {fmt(roc.previous)} → {fmt(roc.current)} dpm/100cm²
                </div>
                <StressBar value={Math.min(roc.absRoc / 50, 1)} color={roc.direction === "rising" ? "bg-orange-400" : "bg-primary"} />
              </div>

              {/* Ulcer Index */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">Ulcer Index</p>
                <div className="flex items-baseline gap-1.5">
                  <span className={`text-lg font-mono font-black ${ui.stressLevel === "severe" || ui.stressLevel === "high" ? "text-orange-400" : ui.stressLevel === "moderate" ? "text-yellow-400" : "text-primary"}`}>
                    {fmt(ui.normalised * 100, 0)}
                  </span>
                  <span className="text-[10px] text-muted-foreground">/ 100</span>
                </div>
                <div className={`text-[10px] capitalize font-mono ${ui.stressLevel === "severe" || ui.stressLevel === "high" ? "text-orange-400" : "text-muted-foreground/70"}`}>
                  {ui.stressLevel} stress
                </div>
                <StressBar value={ui.normalised} color={uiColor} />
              </div>
            </div>

            {/* Interpretation */}
            <p className="text-[10px] text-muted-foreground/60 leading-tight border-t border-border/40 pt-2">{ui.interpretation}</p>

            {/* Sparkline */}
            {unit.readings.length >= 3 && (
              <ResponsiveContainer width="100%" height={48}>
                <AreaChart data={unit.readings.slice(-20).map((r, i) => ({ i, v: r.value }))} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id={`sg-${unit.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00ffc8" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#00ffc8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <ReferenceLine y={unit.dcglW} stroke="#FF6B00" strokeDasharray="2 2" strokeOpacity={0.5} />
                  <Area dataKey="v" stroke="#00ffc8" strokeWidth={1.5} fill={`url(#sg-${unit.id})`} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Tab 2: Neural Models ─────────────────────────────────────────────────────

type NeuralMode = "dca" | "bagging" | "clam";

interface NeuralUnitState {
  phase: "idle" | "training" | "done" | "insufficient";
  progress: { epoch: number; totalEpochs: number; loss: number; estimator?: number } | null;
  result: AnomalyResult | BaggingResult | null;
  mode: NeuralMode;
}

function AnomalyCharts({ readings, result, dcglW, isBagging }: {
  readings: TimeseriesReading[]; result: AnomalyResult | BaggingResult; dcglW: number; isBagging: boolean;
}) {
  const br = isBagging ? (result as BaggingResult) : null;
  const seqLen = result.scores.length;
  const slice = readings.slice(-seqLen);

  const chartData = slice.map((r, i) => ({
    t: new Date(r.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    value: r.value,
    reconstructed: result.reconstructed[i] ?? r.value,
    score: result.scores[i] ?? 0,
    lower: br?.lowerBound[i] ?? result.scores[i] ?? 0,
    upper: br?.upperBound[i] ?? result.scores[i] ?? 0,
    attention: result.attentionWeights[i] ?? 0,
  }));

  return (
    <div className="space-y-3">
      <div>
        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Measurement vs Reconstruction</p>
        <ResponsiveContainer width="100%" height={120}>
          <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} width={38} />
            <RechartsTooltip contentStyle={{ background: "#0d1117", border: "1px solid #333", borderRadius: 8, fontSize: 10 }}
              formatter={(v: number, n: string) => [v.toFixed(1), n === "value" ? "Measured" : "Model"]} />
            <ReferenceLine y={dcglW} stroke="#FF6B00" strokeDasharray="3 2" label={{ value: "DCGL_W", fill: "#FF6B00", fontSize: 9 }} />
            <Line dataKey="value" stroke="#00ffc8" strokeWidth={2} dot={false} name="value" />
            <Line dataKey="reconstructed" stroke="#d4a843" strokeWidth={1.5} dot={false} strokeDasharray="4 2" name="reconstructed" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div>
        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">
          Anomaly Score{isBagging ? " ± Confidence Interval" : ""}
        </p>
        <ResponsiveContainer width="100%" height={70}>
          <BarChart data={chartData} margin={{ top: 0, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} />
            <YAxis domain={[0, 1]} tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} width={28} />
            <RechartsTooltip contentStyle={{ background: "#0d1117", border: "1px solid #333", borderRadius: 8, fontSize: 10 }}
              formatter={(v: number) => [`${(v * 100).toFixed(0)}%`, "Anomaly"]} />
            <Bar dataKey="score" radius={[2, 2, 0, 0]}>
              {chartData.map((d, i) => <Cell key={i} fill={d.score > 0.7 ? "#FF6B00" : d.score > 0.4 ? "#d4a843" : "#00ffc8"} />)}
            </Bar>
            {isBagging && <Bar dataKey="upper" fill="rgba(255,107,0,0.1)" radius={[2, 2, 0, 0]} />}
          </BarChart>
        </ResponsiveContainer>
        {isBagging && br && (
          <p className="text-[10px] text-muted-foreground/60 mt-1">
            Ensemble confidence: {(br.confidence * 100).toFixed(0)}% · 5 bootstrap models
          </p>
        )}
      </div>

      {/* Attention heatmap */}
      <div>
        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Attention weights</p>
        <div className="flex gap-0.5 h-5">
          {chartData.map((d, i) => (
            <div key={i} className="flex-1 rounded-sm" title={`${d.t}: ${(d.attention * 100).toFixed(0)}% attention`}
              style={{ background: `rgba(212,168,67,${0.1 + d.attention * 0.9})` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function NeuralModelsTab({ units }: { units: SurveyUnitTS[] }) {
  const [states, setStates] = useState<Map<number, NeuralUnitState>>(new Map());
  const detectorsRef = useRef<Map<number, DCABiLSTMDetector | BaggingDCABiLSTM | CLAMDetector>>(new Map());

  useEffect(() => {
    return () => { detectorsRef.current.forEach(d => d.dispose()); };
  }, []);

  const updateState = useCallback((id: number, patch: Partial<NeuralUnitState>) => {
    setStates(prev => {
      const next = new Map(prev);
      next.set(id, { ...({ phase: "idle", progress: null, result: null, mode: "dca" } as NeuralUnitState), ...prev.get(id), ...patch });
      return next;
    });
  }, []);

  const run = useCallback(async (unit: SurveyUnitTS, mode: NeuralMode) => {
    const vals = unit.readings.map(r => r.value).filter(v => isFinite(v) && v >= 0);

    detectorsRef.current.get(unit.id)?.dispose();
    updateState(unit.id, { phase: "training", progress: null, result: null, mode });

    try {
      if (mode === "dca") {
        const seqLen = Math.min(20, vals.length);
        const det = new DCABiLSTMDetector(seqLen);
        detectorsRef.current.set(unit.id, det);
        await det.train(vals, 40, p => updateState(unit.id, { progress: p }));
        const result = await det.analyse(vals);
        updateState(unit.id, { phase: result ? "done" : "insufficient", result });

      } else if (mode === "bagging") {
        const seqLen = Math.min(20, vals.length);
        const det = new BaggingDCABiLSTM(seqLen, 5);
        detectorsRef.current.set(unit.id, det);
        await det.train(vals, 25, p => updateState(unit.id, { progress: p }));
        const result = await det.analyse(vals);
        updateState(unit.id, { phase: result ? "done" : "insufficient", result });

      } else {
        const seqLen = Math.min(20, vals.length);
        const det = new CLAMDetector(seqLen);
        detectorsRef.current.set(unit.id, det);
        await det.train(vals, 30, p => updateState(unit.id, { progress: p }));
        const result = await det.analyse(vals);
        updateState(unit.id, { phase: result ? "done" : "insufficient", result });
      }
    } catch {
      updateState(unit.id, { phase: "idle" });
    }
  }, [updateState]);

  const eligible = units.filter(u => u.readingCount >= CLAMDetector.minReadings);
  const sparse   = units.filter(u => u.readingCount < CLAMDetector.minReadings);

  if (!units.length) return (
    <div className="py-8 text-center">
      <Brain className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
      <p className="text-sm text-muted-foreground">No survey units with readings yet.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Model selector legend */}
      <div className="flex flex-wrap gap-2 text-[10px]">
        {[
          { id: "dca", label: "DCA-BiLSTM", desc: "Dual CNN + BiLSTM", min: DCABiLSTMDetector.minReadings, color: "text-primary border-primary/30 bg-primary/5" },
          { id: "bagging", label: "Bagging ×5", desc: "5 bootstrap models", min: BaggingDCABiLSTM.minReadings, color: "text-violet-400 border-violet-400/30 bg-violet-400/5" },
          { id: "clam", label: "CLAM", desc: "Lighter, data-sparse", min: CLAMDetector.minReadings, color: "text-blue-400 border-blue-400/30 bg-blue-400/5" },
        ].map(m => (
          <div key={m.id} className={`px-2 py-1 rounded border ${m.color} font-mono`}>
            {m.label} — {m.desc} · min {m.min} readings
          </div>
        ))}
      </div>

      {eligible.map(unit => {
        const st = states.get(unit.id) ?? { phase: "idle", progress: null, result: null, mode: "dca" as NeuralMode };
        const vals = unit.readings.map(r => r.value).filter(v => isFinite(v) && v >= 0);
        const isBagging = st.mode === "bagging";
        const anomalyColor = (s: number) => s > 0.7 ? "text-orange-400" : s > 0.4 ? "text-yellow-400" : "text-primary";
        const TrendIcon = st.result?.trendDirection === "rising" ? TrendingUp : st.result?.trendDirection === "falling" ? TrendingDown : Minus;

        return (
          <div key={unit.id} className="rounded-xl border border-border bg-card/60 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="text-sm font-semibold text-foreground">{unit.name}</p>
                <p className="text-xs text-muted-foreground">{unit.readingCount} readings</p>
              </div>
              {st.phase === "idle" && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(["dca", "bagging", "clam"] as NeuralMode[]).map(m => {
                    const minMap = { dca: DCABiLSTMDetector.minReadings, bagging: BaggingDCABiLSTM.minReadings, clam: CLAMDetector.minReadings };
                    const disabled = vals.length < minMap[m];
                    const colorMap = { dca: "border-primary/40 text-primary hover:bg-primary/10", bagging: "border-violet-400/40 text-violet-400 hover:bg-violet-400/10", clam: "border-blue-400/40 text-blue-400 hover:bg-blue-400/10" };
                    return (
                      <button key={m} onClick={() => !disabled && run(unit, m)} disabled={disabled}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold transition-colors ${colorMap[m]} disabled:opacity-30 disabled:cursor-not-allowed`}
                        title={disabled ? `Needs ${minMap[m]} readings (have ${vals.length})` : ""}>
                        {m === "dca" ? "DCA-BiLSTM" : m === "bagging" ? "Bagging ×5" : "CLAM"}
                      </button>
                    );
                  })}
                </div>
              )}
              {st.phase === "training" && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {st.progress
                    ? `${st.mode === "bagging" ? `Estimator ${(st.progress as any).estimator ?? "?"}/5 · ` : ""}Epoch ${st.progress.epoch}/${st.progress.totalEpochs} · loss ${st.progress.loss.toFixed(4)}`
                    : "Initialising…"}
                </div>
              )}
            </div>

            {st.phase === "training" && st.progress && (
              <div className="h-1 rounded-full bg-border overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-150"
                  style={{ width: `${(st.progress.epoch / st.progress.totalEpochs) * 100}%` }} />
              </div>
            )}

            {st.phase === "done" && st.result && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="text-center">
                    <p className={`text-xl font-mono font-black ${anomalyColor(st.result.overallAnomalyScore)}`}>
                      {(st.result.overallAnomalyScore * 100).toFixed(0)}%
                    </p>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase">Anomaly</p>
                    {isBagging && (
                      <p className="text-[10px] text-violet-400">
                        conf. {((st.result as BaggingResult).confidence * 100).toFixed(0)}%
                      </p>
                    )}
                  </div>
                  <div className="text-center">
                    <TrendIcon className={`w-5 h-5 mx-auto ${st.result.trendDirection === "rising" ? "text-orange-400" : st.result.trendDirection === "falling" ? "text-primary" : "text-muted-foreground"}`} />
                    <p className="text-[10px] font-mono text-muted-foreground uppercase mt-1">Trend</p>
                    <p className="text-[10px] text-muted-foreground capitalize">{st.result.trendDirection}</p>
                  </div>
                  <div className="text-center">
                    <p className={`text-xl font-mono font-black ${st.result.predictedNext > unit.dcglW ? "text-orange-400" : "text-foreground"}`}>
                      {fmt(st.result.predictedNext, 0)}
                    </p>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase">Next</p>
                    {st.result.predictedNext > unit.dcglW && <p className="text-[10px] text-orange-400">⚠ DCGL risk</p>}
                  </div>
                </div>

                <AnomalyCharts readings={unit.readings} result={st.result} dcglW={unit.dcglW} isBagging={isBagging} />

                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-primary/60">
                    {st.mode === "dca" ? "DCA-BiLSTM" : st.mode === "bagging" ? "Bagging Ensemble" : "CLAM"}
                  </span>
                  <button onClick={() => updateState(unit.id, { phase: "idle", result: null })}
                    className="text-[10px] font-mono text-muted-foreground/40 hover:text-primary transition-colors flex items-center gap-1">
                    <RefreshCw className="w-2.5 h-2.5" /> Re-run
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {sparse.map(unit => (
        <div key={unit.id} className="rounded-xl border border-border/30 bg-card/20 p-3 flex items-center gap-3">
          <Cpu className="w-4 h-4 text-muted-foreground/30 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground/50 truncate">{unit.name}</p>
            <p className="text-[10px] text-muted-foreground/30">{unit.readingCount} readings — CLAM needs ≥{CLAMDetector.minReadings}</p>
          </div>
          <div className="h-1 w-14 rounded-full bg-border overflow-hidden">
            <div className="h-full bg-muted-foreground/20" style={{ width: `${Math.min((unit.readingCount / CLAMDetector.minReadings) * 100, 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Tab 3: FSS Risk (Random Forest) ─────────────────────────────────────────

function FSSRiskTab({ units }: { units: SurveyUnitTS[] }) {
  const [rfReady, setRfReady] = useState(false);

  useEffect(() => {
    // Train RF synchronously — it's fast (no neural network)
    rfClassifier.train();
    setRfReady(true);
  }, []);

  const predictions = useMemo(() => {
    if (!rfReady) return [];
    return units.map(u => {
      const vals = u.readings.map(r => r.value).filter(v => isFinite(v) && v >= 0);
      if (!vals.length) return { unit: u, features: null, risk: null };
      const features = buildFeatureVector(vals, u.dcglW, u.classification);
      const risk = rfClassifier.predict(features);
      return { unit: u, features, risk };
    }).sort((a, b) => (b.risk?.riskScore ?? 0) - (a.risk?.riskScore ?? 0));
  }, [rfReady, units]);

  if (!units.length) return (
    <div className="py-8 text-center">
      <Target className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
      <p className="text-sm text-muted-foreground">No survey units to classify yet.</p>
    </div>
  );

  const highCount = predictions.filter(p => p.risk?.riskLabel === "High").length;
  const modCount  = predictions.filter(p => p.risk?.riskLabel === "Moderate").length;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "High Risk", count: highCount, color: "text-orange-400 border-orange-400/20 bg-orange-400/5" },
          { label: "Moderate", count: modCount, color: "text-yellow-400 border-yellow-400/20 bg-yellow-400/5" },
          { label: "Low Risk", count: predictions.length - highCount - modCount, color: "text-primary border-primary/20 bg-primary/5" },
        ].map(s => (
          <div key={s.label} className={`rounded-xl border p-3 text-center ${s.color}`}>
            <p className="text-2xl font-mono font-black">{s.count}</p>
            <p className="text-[10px] font-mono uppercase">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="p-3 rounded-lg bg-card/40 border border-border/50">
        <p className="text-[10px] text-muted-foreground leading-relaxed">
          <span className="text-foreground font-semibold">Knowledge-seeded Random Forest</span> — 50 trees trained on 1,200 synthetic survey unit profiles
          derived from MARSSIM/NRC rules. Classifies each unit's likelihood of failing the Final Status Survey
          based on 9 features extracted from the reading history.
        </p>
      </div>

      {/* Unit list */}
      <div className="space-y-3">
        {predictions.map(({ unit, features, risk }) => {
          if (!risk || !features) return (
            <div key={unit.id} className="rounded-xl border border-border/30 p-3 flex items-center gap-3">
              <p className="text-xs text-muted-foreground/50">{unit.name} — no readings</p>
            </div>
          );

          return (
            <div key={unit.id} className="rounded-xl border border-border bg-card/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">{unit.name}</p>
                  <p className="text-[10px] text-muted-foreground">{unit.readingCount} readings · {unit.classification.replace("_", " ")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xl font-mono font-black ${risk.riskScore > 0.55 ? "text-orange-400" : risk.riskScore > 0.25 ? "text-yellow-400" : "text-primary"}`}>
                    {(risk.riskScore * 100).toFixed(0)}%
                  </span>
                  <RiskBadge label={risk.riskLabel} />
                </div>
              </div>

              {/* Probability bars */}
              <div className="space-y-1.5">
                {[
                  { label: "Low Risk (FSS pass)", p: risk.probability[0], color: "bg-primary" },
                  { label: "Moderate (borderline)", p: risk.probability[1], color: "bg-yellow-400" },
                  { label: "High Risk (FSS fail)", p: risk.probability[2], color: "bg-orange-400" },
                ].map(bar => (
                  <div key={bar.label} className="space-y-0.5">
                    <div className="flex justify-between text-[10px] text-muted-foreground/70">
                      <span>{bar.label}</span>
                      <span className="font-mono">{(bar.p * 100).toFixed(0)}%</span>
                    </div>
                    <div className="h-1 rounded-full bg-border overflow-hidden">
                      <div className={`h-full ${bar.color} rounded-full`} style={{ width: `${bar.p * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Top contributing features */}
              <div className="border-t border-border/30 pt-2 space-y-1">
                <p className="text-[10px] font-mono text-muted-foreground/60 uppercase">Top Risk Factors</p>
                {risk.topFactors.map((f, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-muted-foreground/70">{f.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-foreground">{fmt(f.value, 3)}</span>
                      <div className="w-12 h-1 rounded-full bg-border overflow-hidden">
                        <div className="h-full bg-orange-400 rounded-full" style={{ width: `${Math.min(f.weight * 100, 100)}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Widget ──────────────────────────────────────────────────────────────

type Tab = "signals" | "neural" | "risk";

export default function TemporalAnalysisWidget({ projectId }: { projectId: number }) {
  const [tab, setTab] = useState<Tab>("signals");

  const { data, isLoading, isError } = useQuery({
    queryKey: [`/api/projects/${projectId}/measurements/timeseries`],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/measurements/timeseries`);
      if (!res.ok) throw new Error("Failed to load timeseries");
      return res.json() as Promise<TimeseriesPayload>;
    },
    staleTime: 60000,
  });

  const units = data?.surveyUnits ?? [];

  const tabs: { id: Tab; label: string; icon: typeof BarChart2 }[] = [
    { id: "signals", label: "Formula Signals", icon: BarChart2 },
    { id: "neural",  label: "Neural Models",  icon: Brain },
    { id: "risk",    label: "FSS Risk",        icon: Target },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <Cpu className="w-5 h-5 text-primary" />
          <h3 className="text-base font-display font-bold text-foreground">Radiation Survey Analytics</h3>
          <span className="text-[10px] font-mono text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full">5 models</span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          RoC · Ulcer Index · DCA-BiLSTM · Bagging · CLAM · Random Forest FSS Risk
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 p-1 rounded-xl bg-background/60 border border-border/60">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-mono font-semibold transition-all ${
              tab === t.id ? "bg-primary/15 text-primary border border-primary/30" : "text-muted-foreground hover:text-foreground"
            }`}>
            <t.icon className="w-3.5 h-3.5" />
            <span className="hidden sm:block">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      {isLoading && (
        <div className="flex items-center gap-2 py-6 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">Loading measurement sequences…</span>
        </div>
      )}
      {isError && (
        <div className="p-4 rounded-xl border border-red-400/20 bg-red-400/5 text-sm text-red-400">
          Could not load measurement data.
        </div>
      )}
      {!isLoading && !isError && (
        <>
          {tab === "signals" && <FormulaSignalsTab units={units} />}
          {tab === "neural"  && <NeuralModelsTab  units={units} />}
          {tab === "risk"    && <FSSRiskTab        units={units} />}
        </>
      )}
    </div>
  );
}
