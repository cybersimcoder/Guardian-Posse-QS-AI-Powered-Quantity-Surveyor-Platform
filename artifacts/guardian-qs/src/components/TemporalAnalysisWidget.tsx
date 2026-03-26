/**
 * TemporalAnalysisWidget — DCA-BiLSTM Radiation Time-Series Analyser
 * Trains and runs a Dual-path CNN + Attention + BiLSTM autoencoder in-browser
 * on actual survey measurement sequences, returning anomaly scores per reading.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Brain, Activity, TrendingUp, TrendingDown, Minus,
  Zap, AlertTriangle, CheckCircle2, Loader2, ChevronDown, ChevronUp,
  Info, FlaskConical, Layers, ArrowRight,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip as RechartsTooltip,
  ReferenceLine, Area, AreaChart, Cell, BarChart, Bar,
} from "recharts";
import { DCABiLSTMDetector, type AnomalyResult, type TrainingProgress } from "@/lib/dcaBiLSTM";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

interface TimeseriesReading {
  id: number;
  timestamp: string;
  value: number;
  rawValue: number;
  unit: string;
  measurementType: string;
  exceededDcglW: boolean;
  exceededDcglEmc: boolean;
}

interface SurveyUnitTS {
  id: number;
  name: string;
  classification: string;
  location: string | null;
  status: string;
  readings: TimeseriesReading[];
  readingCount: number;
  dcglW: number;
  dcglEmc: number;
}

interface TimeseriesPayload {
  surveyUnits: SurveyUnitTS[];
  totalReadings: number;
  dcglW: number;
  dcglEmc: number;
}

const MIN_SEQ = 10;   // Minimum readings to run the model
const SEQ_LEN  = 20;  // Window length fed to DCA-BiLSTM
const EPOCHS   = 40;

// ─── Architecture diagram ─────────────────────────────────────────────────────

function ArchDiagram({ expanded }: { expanded: boolean }) {
  const layers = DCABiLSTMDetector.layerSummary();
  if (!expanded) return null;

  return (
    <div className="mt-3 p-4 rounded-xl bg-background/60 border border-border/50 space-y-1">
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-2">Model Architecture</p>

      {/* Dual path split visual */}
      <div className="flex gap-2 items-start mb-2">
        <div className="flex-1 p-2 rounded-lg border border-blue-400/30 bg-blue-400/5">
          <p className="text-[10px] font-mono text-blue-400 font-bold">Path A — Short</p>
          <p className="text-[10px] text-muted-foreground">Conv1D k=3 · Local spikes</p>
        </div>
        <div className="flex-1 p-2 rounded-lg border border-violet-400/30 bg-violet-400/5">
          <p className="text-[10px] font-mono text-violet-400 font-bold">Path B — Long</p>
          <p className="text-[10px] text-muted-foreground">Conv1D k=7 · Drift patterns</p>
        </div>
      </div>

      <div className="space-y-0.5">
        {layers.slice(2).map((l, i) => (
          <div key={i} className="flex items-center gap-2">
            <ArrowRight className="w-3 h-3 text-border shrink-0" />
            <div className="flex-1 flex items-center justify-between gap-2">
              <span className={`text-xs font-mono font-semibold ${l.color}`}>{l.name}</span>
              <span className="text-[10px] font-mono text-muted-foreground/60">{l.shape}</span>
            </div>
            <span className="text-[10px] text-muted-foreground/50 hidden sm:block truncate max-w-48">{l.desc}</span>
          </div>
        ))}
      </div>

      <p className="text-[10px] text-muted-foreground/50 pt-1 border-t border-border/30">
        Training mode: unsupervised autoencoder — reconstruction error = anomaly score.
        No labelled data required.
      </p>
    </div>
  );
}

// ─── Anomaly chart ────────────────────────────────────────────────────────────

function AnomalyChart({
  readings, result, dcglW,
}: {
  readings: TimeseriesReading[];
  result: AnomalyResult;
  dcglW: number;
}) {
  const slice = readings.slice(-SEQ_LEN);
  const chartData = slice.map((r, i) => ({
    t: new Date(r.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    value: r.value,
    reconstructed: result.reconstructed[i] ?? r.value,
    anomalyScore: result.scores[i] ?? 0,
    attention: result.attentionWeights[i] ?? 0,
  }));

  return (
    <div className="space-y-4">
      {/* Measurement vs Reconstruction */}
      <div>
        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
          Measurement vs. Reconstruction
        </p>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} width={40} />
            <RechartsTooltip
              contentStyle={{ background: "#0d1117", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
              formatter={(v: number, name: string) => [v.toFixed(1), name === "value" ? "Measured" : "Reconstructed"]}
            />
            <ReferenceLine y={dcglW} stroke="#FF6B00" strokeDasharray="3 3" label={{ value: "DCGL_W", fill: "#FF6B00", fontSize: 9 }} />
            <Line dataKey="value" stroke="#00ffc8" strokeWidth={2} dot={false} name="Measured" />
            <Line dataKey="reconstructed" stroke="#d4a843" strokeWidth={1.5} dot={false} strokeDasharray="4 2" name="DCA-BiLSTM" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Anomaly score */}
      <div>
        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
          Anomaly Score (reconstruction error)
        </p>
        <ResponsiveContainer width="100%" height={80}>
          <BarChart data={chartData} margin={{ top: 0, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} />
            <YAxis domain={[0, 1]} tick={{ fontSize: 9, fill: "#666" }} tickLine={false} axisLine={false} width={30} />
            <RechartsTooltip
              contentStyle={{ background: "#0d1117", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
              formatter={(v: number) => [`${(v * 100).toFixed(0)}%`, "Anomaly"]}
            />
            <Bar dataKey="anomalyScore" radius={[2, 2, 0, 0]}>
              {chartData.map((d, i) => (
                <Cell key={i} fill={d.anomalyScore > 0.7 ? "#FF6B00" : d.anomalyScore > 0.4 ? "#d4a843" : "#00ffc8"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Attention heatmap */}
      <div>
        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
          Attention weights — which readings drove the result
        </p>
        <div className="flex gap-0.5 h-6">
          {chartData.map((d, i) => (
            <div
              key={i}
              className="flex-1 rounded-sm"
              title={`${d.t}: attention ${(d.attention * 100).toFixed(0)}%`}
              style={{
                background: `rgba(212, 168, 67, ${0.1 + d.attention * 0.9})`,
                border: d.attention > 0.7 ? "1px solid #d4a843" : "1px solid transparent",
              }}
            />
          ))}
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[9px] text-muted-foreground/50">Low attention</span>
          <span className="text-[9px] text-muted-foreground/50">High attention</span>
        </div>
      </div>
    </div>
  );
}

// ─── Per-unit panel ───────────────────────────────────────────────────────────

function SurveyUnitPanel({ unit }: { unit: SurveyUnitTS }) {
  const [phase, setPhase] = useState<"idle" | "training" | "done" | "insufficient">("idle");
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [result, setResult] = useState<AnomalyResult | null>(null);
  const [expanded, setExpanded] = useState(false);
  const detectorRef = useRef<DCABiLSTMDetector | null>(null);

  useEffect(() => {
    return () => { detectorRef.current?.dispose(); };
  }, []);

  const run = useCallback(async () => {
    const values = unit.readings.map(r => r.value).filter(v => isFinite(v) && v >= 0);
    if (values.length < MIN_SEQ) { setPhase("insufficient"); return; }

    setPhase("training");
    setResult(null);

    const seqLen = Math.min(SEQ_LEN, values.length);
    detectorRef.current?.dispose();
    const det = new DCABiLSTMDetector(seqLen);
    detectorRef.current = det;

    await det.train(values, EPOCHS, p => setProgress(p));
    const res = await det.analyse(values);
    setResult(res);
    setPhase("done");
  }, [unit]);

  const anomalyLabel = (score: number) =>
    score > 0.7 ? "High anomaly" : score > 0.4 ? "Moderate" : "Normal";
  const anomalyColor = (score: number) =>
    score > 0.7 ? "text-orange-400" : score > 0.4 ? "text-yellow-400" : "text-primary";
  const trendIcon = result?.trendDirection === "rising"
    ? TrendingUp : result?.trendDirection === "falling"
    ? TrendingDown : Minus;
  const TrendIcon = trendIcon;
  const trendColor = result?.trendDirection === "rising"
    ? "text-orange-400" : result?.trendDirection === "falling"
    ? "text-primary" : "text-muted-foreground";

  return (
    <div className="rounded-xl border border-border bg-card/60 p-4 space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-foreground truncate">{unit.name}</p>
            <span className="text-[10px] font-mono text-muted-foreground/50 uppercase bg-muted/30 px-1.5 py-0.5 rounded">
              {unit.classification.replace("_", " ")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {unit.readingCount} readings
            {unit.location ? ` · ${unit.location}` : ""}
            {unit.readingCount < MIN_SEQ && (
              <span className="text-yellow-400/80"> — needs ≥{MIN_SEQ} readings for DCA-BiLSTM</span>
            )}
          </p>
        </div>

        {phase === "idle" && unit.readingCount >= MIN_SEQ && (
          <button
            onClick={run}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/30 text-primary text-xs font-mono font-bold hover:bg-primary/20 transition-colors"
          >
            <Brain className="w-3.5 h-3.5" />Run Model
          </button>
        )}
        {phase === "training" && (
          <div className="shrink-0 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {progress ? `Epoch ${progress.epoch}/${progress.totalEpochs} · loss ${progress.loss.toFixed(4)}` : "Initialising…"}
          </div>
        )}
        {phase === "insufficient" && (
          <span className="text-xs text-yellow-400/60">Insufficient data</span>
        )}
      </div>

      {/* Training progress bar */}
      {phase === "training" && progress && (
        <div className="space-y-1">
          <div className="h-1 rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-200"
              style={{ width: `${(progress.epoch / progress.totalEpochs) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Results */}
      {phase === "done" && result && (
        <div className="space-y-4">
          {/* KPI row */}
          <div className="grid grid-cols-3 gap-3">
            <div className="text-center">
              <p className={`text-xl font-mono font-black ${anomalyColor(result.overallAnomalyScore)}`}>
                {(result.overallAnomalyScore * 100).toFixed(0)}%
              </p>
              <p className="text-[10px] font-mono text-muted-foreground uppercase">Anomaly</p>
              <p className={`text-[10px] ${anomalyColor(result.overallAnomalyScore)}`}>
                {anomalyLabel(result.overallAnomalyScore)}
              </p>
            </div>
            <div className="text-center">
              <div className={`flex items-center justify-center gap-1 ${trendColor}`}>
                <TrendIcon className="w-5 h-5" />
              </div>
              <p className="text-[10px] font-mono text-muted-foreground uppercase mt-1">Trend</p>
              <p className={`text-[10px] capitalize ${trendColor}`}>
                {result.trendDirection} · {(result.trendConfidence * 100).toFixed(0)}% conf.
              </p>
            </div>
            <div className="text-center">
              <p className="text-xl font-mono font-black text-foreground">
                {result.predictedNext.toFixed(0)}
              </p>
              <p className="text-[10px] font-mono text-muted-foreground uppercase">Predicted Next</p>
              <p className={`text-[10px] ${result.predictedNext > unit.dcglW ? "text-orange-400" : "text-muted-foreground"}`}>
                {result.predictedNext > unit.dcglW
                  ? `⚠ May exceed DCGL_W (${unit.dcglW.toLocaleString()})`
                  : `DCGL_W ${unit.dcglW.toLocaleString()}`}
              </p>
            </div>
          </div>

          {/* Charts */}
          <AnomalyChart readings={unit.readings} result={result} dcglW={unit.dcglW} />

          {/* Re-run button */}
          <button
            onClick={run}
            className="text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors"
          >
            Re-train model
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main widget ──────────────────────────────────────────────────────────────

export default function TemporalAnalysisWidget({ projectId }: { projectId: number }) {
  const [archOpen, setArchOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: [`/api/projects/${projectId}/measurements/timeseries`],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/api/projects/${projectId}/measurements/timeseries`);
      if (!res.ok) throw new Error("Failed to load timeseries");
      return res.json() as Promise<TimeseriesPayload>;
    },
    staleTime: 60000,
  });

  const eligibleUnits = (data?.surveyUnits ?? []).filter(u => u.readingCount >= MIN_SEQ);
  const allUnits = data?.surveyUnits ?? [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            <h3 className="text-base font-display font-bold text-foreground">
              DCA-BiLSTM Temporal Analysis
            </h3>
            <span className="text-[10px] font-mono text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full">
              in-browser ML
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Dual-path Convolutional Network + Bidirectional LSTM + Attention · Anomaly detection on radiation time-series
          </p>
        </div>
        <button
          onClick={() => setArchOpen(o => !o)}
          className="shrink-0 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary border border-border px-2.5 py-1.5 rounded-lg transition-colors"
        >
          <Layers className="w-3.5 h-3.5" />
          Architecture
          {archOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      <ArchDiagram expanded={archOpen} />

      {/* Info banner */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
        <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          The model trains unsupervised on each survey unit's measurement history — no labelled data needed.
          Reconstruction error reveals anomalous readings; attention weights show <em>which</em> time steps drove the result.
          Minimum {MIN_SEQ} readings per unit required.
        </p>
      </div>

      {/* Loading / error */}
      {isLoading && (
        <div className="flex items-center gap-2 py-6 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">Loading measurement sequences…</span>
        </div>
      )}

      {isError && (
        <div className="p-4 rounded-xl border border-red-400/20 bg-red-400/5 text-sm text-red-400">
          Could not load measurement data from the server.
        </div>
      )}

      {!isLoading && !isError && allUnits.length === 0 && (
        <div className="p-8 rounded-xl border border-border bg-card/40 text-center space-y-2">
          <FlaskConical className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="text-sm text-muted-foreground">No radiation measurements recorded yet.</p>
          <p className="text-xs text-muted-foreground/60">
            Add measurements to survey units in the MARSSIM tab to enable temporal analysis.
          </p>
        </div>
      )}

      {!isLoading && !isError && allUnits.length > 0 && eligibleUnits.length === 0 && (
        <div className="p-4 rounded-xl border border-yellow-400/20 bg-yellow-400/5">
          <p className="text-xs text-yellow-400">
            {allUnits.length} survey unit{allUnits.length > 1 ? "s" : ""} found but each needs at least {MIN_SEQ} readings for the DCA-BiLSTM model.
            Total readings so far: {data?.totalReadings ?? 0}.
          </p>
        </div>
      )}

      {/* Survey unit panels */}
      {eligibleUnits.map(unit => (
        <SurveyUnitPanel key={unit.id} unit={unit} />
      ))}

      {/* Units with insufficient data — show collapsed */}
      {allUnits.filter(u => u.readingCount < MIN_SEQ).map(unit => (
        <div key={unit.id} className="rounded-xl border border-border/40 bg-card/30 p-3 flex items-center gap-3">
          <Activity className="w-4 h-4 text-muted-foreground/30 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground/60 truncate">{unit.name}</p>
            <p className="text-[10px] text-muted-foreground/40">{unit.readingCount}/{MIN_SEQ} readings needed</p>
          </div>
          <div className="h-1 w-16 rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-muted-foreground/30 rounded-full"
              style={{ width: `${Math.min((unit.readingCount / MIN_SEQ) * 100, 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
