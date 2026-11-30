import { useState, useMemo } from "react";
import { Server, AlertTriangle, CheckCircle2, Info, TrendingUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

/* ─── Jenkins Capacity Planner ──────────────────────────────────────────── */

interface Inputs {
  dailyBuilds: number;
  avgDuration: number;  // minutes
  peakHours: number;    // work hours per day builds are concentrated in
  peakFactor: number;   // what fraction of daily builds occur in peak window (0–1)
  executorOverhead: number; // % overhead per build (env setup, cleanup)
  targetUtilization: number; // target executor utilization % (80 typical)
}

interface Result {
  peakBuildsPerHour: number;
  totalBuildMinutesPerDay: number;
  rawExecutors: number;
  recommendedExecutors: number;
  utilization: number;
  maxThroughput: number;
  avgQueueTime: number;
  agentCores: number;
  agentRam: number;
  nodeCount: number;
}

function compute(inp: Inputs): Result {
  const { dailyBuilds, avgDuration, peakHours, peakFactor, executorOverhead, targetUtilization } = inp;
  const effectiveDuration = avgDuration * (1 + executorOverhead / 100);
  const peakBuilds = dailyBuilds * peakFactor;
  const peakBuildsPerHour = peakHours > 0 ? peakBuilds / peakHours : 0;

  // Executors needed to sustain peak throughput
  const rawExecutors = peakBuildsPerHour * (effectiveDuration / 60);
  const recommendedExecutors = Math.ceil(rawExecutors / (targetUtilization / 100));

  const actualUtilization = recommendedExecutors > 0
    ? (rawExecutors / recommendedExecutors) * 100
    : 0;

  const maxThroughput = recommendedExecutors > 0
    ? (recommendedExecutors * 60) / effectiveDuration
    : 0;

  // Estimated avg queue time (M/D/1 queue approximation)
  const rho = actualUtilization / 100;
  const avgQueueTime = rho < 1 ? (effectiveDuration * rho) / (1 - rho) : Infinity;

  // Agent sizing: 1 executor = ~2 cores, 4 GB RAM (Java/Node builds)
  const CORES_PER_EXEC = 2;
  const RAM_PER_EXEC = 4;
  const EXEC_PER_NODE = 4;
  const nodeCount = Math.ceil(recommendedExecutors / EXEC_PER_NODE);
  const agentCores = CORES_PER_EXEC * recommendedExecutors;
  const agentRam   = RAM_PER_EXEC   * recommendedExecutors;

  return {
    peakBuildsPerHour: Math.round(peakBuildsPerHour * 10) / 10,
    totalBuildMinutesPerDay: Math.round(dailyBuilds * effectiveDuration),
    rawExecutors: Math.round(rawExecutors * 10) / 10,
    recommendedExecutors,
    utilization: Math.round(actualUtilization),
    maxThroughput: Math.round(maxThroughput * 10) / 10,
    avgQueueTime: Math.min(avgQueueTime, 9999),
    agentCores,
    agentRam,
    nodeCount,
  };
}

function Stat({ label, value, sub, color = "" }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/60 p-3">
      <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide">{label}</div>
      <div className={`text-2xl font-display font-bold mt-0.5 ${color || "text-primary"}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, unit, hint }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; unit: string; hint?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono">{label}</label>
        <span className="text-sm font-mono font-bold text-foreground">{value}{unit}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className="w-full accent-primary"
      />
      {hint && <div className="text-xs text-muted-foreground mt-0.5">{hint}</div>}
    </div>
  );
}

function NumInput({ label, value, onChange, min = 0, unit }: { label: string; value: number; onChange: (v: number) => void; min?: number; unit?: string }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="number" value={value} min={min} step="1"
          onChange={e => onChange(Math.max(min, parseFloat(e.target.value) || 0))}
          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
        />
        {unit && <span className="text-sm text-muted-foreground shrink-0">{unit}</span>}
      </div>
    </div>
  );
}

export default function JenkinsCapacity() {
  const [dailyBuilds,      setDailyBuilds]      = useState(80);
  const [avgDuration,      setAvgDuration]       = useState(8);
  const [peakHours,        setPeakHours]         = useState(4);
  const [peakFactor,       setPeakFactor]        = useState(0.6);
  const [executorOverhead, setExecutorOverhead]  = useState(15);
  const [targetUtil,       setTargetUtil]        = useState(80);
  const [showRef,          setShowRef]           = useState(false);

  const result = useMemo<Result>(() => compute({
    dailyBuilds,
    avgDuration,
    peakHours,
    peakFactor,
    executorOverhead,
    targetUtilization: targetUtil,
  }), [dailyBuilds, avgDuration, peakHours, peakFactor, executorOverhead, targetUtil]);

  const utilizationColor = result.utilization < 70 ? "text-green-400" : result.utilization < 85 ? "text-yellow-400" : "text-red-400";
  const queueOk = result.avgQueueTime < avgDuration * 0.5;
  const jenkinsfileSnippet = `pipeline {
  agent none
  options { buildDiscarder(logRotator(numToKeepStr: '50')) }
  stages {
    stage('Build & Test') {
      parallel {
        stage('Build') {
          agent { label 'build-node' }
          steps { sh 'make build' }
        }
        stage('Lint') {
          agent { label 'build-node' }
          steps { sh 'make lint' }
        }
      }
    }
  }
}
// Recommended: ${result.recommendedExecutors} total executors
// Distributed across ${result.nodeCount} agent node(s), ${Math.ceil(result.recommendedExecutors / result.nodeCount)} executors each`;

  return (
    <>
      <SiteMeta
        title="Jenkins Capacity Planner — Executor Sizing, Queue & Throughput | Kojie"
        description="Plan Jenkins infrastructure capacity: input daily build count, average build duration, and peak load factor to calculate recommended executor count, queue wait time, agent node sizing (CPU/RAM), and target utilization. Includes sample Jenkinsfile snippet."
        keywords="Jenkins capacity planner, Jenkins executor sizing, Jenkins agent nodes, CI build throughput calculator, Jenkins queue time, Jenkins infrastructure planning, build farm sizing"
        canonical="https://kojie.works/kojie-tools/jenkins-capacity"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">

        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono uppercase tracking-widest mb-3">
            <Server className="w-3.5 h-3.5 text-primary" />
            Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Jenkins Capacity Planner</h1>
          <p className="mt-2 text-muted-foreground text-sm leading-relaxed max-w-2xl">
            Size your Jenkins build infrastructure: executors, agent nodes, CPU, and RAM. Input your real build load to calculate what you need to hit your target queue time without over-provisioning.
          </p>
        </div>

        {/* Inputs */}
        <div className="rounded-xl border border-border p-6 space-y-5">
          <h2 className="font-display font-semibold text-foreground">Build Load</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <NumInput label="Daily builds (all jobs combined)" value={dailyBuilds} onChange={setDailyBuilds} min={1} />
            <NumInput label="Average build duration" value={avgDuration} onChange={setAvgDuration} min={1} unit="min" />
          </div>
          <Slider label="Peak window" value={peakHours} min={1} max={8} step={0.5} onChange={setPeakHours} unit=" hr"
            hint={`${Math.round(peakFactor * 100)}% of builds happen in this ${peakHours}h window (e.g. after standup)`} />
          <Slider label="Fraction of builds in peak window" value={peakFactor} min={0.3} max={1} step={0.05} onChange={setPeakFactor} unit=""
            hint={`${Math.round(result.peakBuildsPerHour * 10) / 10} builds/hr peak demand`} />
          <Slider label="Executor overhead (env setup + cleanup)" value={executorOverhead} min={0} max={50} step={5} onChange={setExecutorOverhead} unit="%"
            hint={`Effective build duration: ${Math.round(avgDuration * (1 + executorOverhead / 100))} min`} />
          <Slider label="Target executor utilization" value={targetUtil} min={50} max={95} step={5} onChange={setTargetUtil} unit="%"
            hint="80% is the safe operating point — above 85% queues grow exponentially" />
        </div>

        {/* Results */}
        <div className="space-y-4">
          <h2 className="font-display font-semibold text-foreground">Capacity Recommendation</h2>

          {/* Primary result */}
          <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-6 flex items-center justify-between gap-6 flex-wrap">
            <div>
              <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide mb-1">Recommended Executors</div>
              <div className="text-5xl font-display font-black text-primary">{result.recommendedExecutors}</div>
              <div className="text-sm text-muted-foreground mt-1">
                Across {result.nodeCount} agent node{result.nodeCount !== 1 ? "s" : ""} · {Math.ceil(result.recommendedExecutors / result.nodeCount)} executors each
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide mb-1">Agent Sizing</div>
              <div className="font-mono font-bold text-foreground">{result.agentCores} vCPU · {result.agentRam} GB RAM</div>
              <div className="text-xs text-muted-foreground mt-1">total across all nodes</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Utilization" value={`${result.utilization}%`} sub="at peak" color={utilizationColor} />
            <Stat label="Max Throughput" value={result.maxThroughput} sub="builds/hr" />
            <Stat
              label="Avg Queue Time"
              value={result.avgQueueTime > 99 ? ">99 min" : `${result.avgQueueTime.toFixed(1)} min`}
              sub={queueOk ? "Acceptable" : "Too high — add executors"}
              color={queueOk ? "text-green-400" : "text-red-400"}
            />
            <Stat label="Build-min/day" value={result.totalBuildMinutesPerDay} sub="total compute" />
          </div>

          {/* Warnings */}
          {!queueOk && (
            <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
              <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              <p className="text-sm text-muted-foreground">
                Average queue time exceeds 50% of build duration — developers are waiting. Increase executor count or reduce peak build density by staggering CI triggers.
              </p>
            </div>
          )}
          {result.utilization < 50 && (
            <div className="flex items-start gap-3 rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-4">
              <Info className="w-4 h-4 text-yellow-400 mt-0.5 shrink-0" />
              <p className="text-sm text-muted-foreground">
                Utilization below 50% — you may be over-provisioned. Consider consolidating to fewer, larger nodes or reducing the target buffer.
              </p>
            </div>
          )}
        </div>

        {/* Sample Jenkinsfile */}
        <div className="rounded-xl border border-border p-6 space-y-3">
          <h2 className="font-display font-semibold text-foreground">Sample Jenkinsfile Pattern</h2>
          <pre className="font-mono text-xs bg-background border border-border rounded-lg p-4 overflow-x-auto text-primary leading-relaxed">{jenkinsfileSnippet}</pre>
          <p className="text-xs text-muted-foreground">Use <code className="font-mono text-primary">agent label</code> to route parallel stages to specific build nodes. Match node label to hardware tier.</p>
        </div>

        {/* Reference */}
        <div>
          <button onClick={() => setShowRef(r => !r)} className="flex items-center gap-2 text-sm font-medium text-primary hover:opacity-80">
            <Info className="w-4 h-4" />
            {showRef ? "Hide" : "Show"} Jenkins capacity rules of thumb
          </button>
          {showRef && (
            <div className="mt-4 rounded-xl border border-border p-5 space-y-3 text-sm text-muted-foreground">
              <p><strong className="text-foreground">Executor sizing rule:</strong> Start with 2 vCPU + 4 GB RAM per executor. Increase to 4 vCPU + 8 GB for build-heavy jobs (Maven, Gradle, Docker). Reduce for lightweight script jobs.</p>
              <p><strong className="text-foreground">The 80% rule:</strong> Target ≤ 80% average utilization. At 90% utilization, queue times grow non-linearly (queueing theory: M/M/c model — doubling executors at 90% cuts queue by 10×).</p>
              <p><strong className="text-foreground">Controller node:</strong> Never run builds on the Jenkins controller. The controller should have 4–8 GB RAM and dedicated disk for build history. Separate all build execution to agent nodes.</p>
              <p><strong className="text-foreground">Shared library cache:</strong> Use a shared NFS/S3-backed tool cache (Maven repository, npm cache, Docker layer cache) to reduce effective build duration by 20–40%.</p>
              <p><strong className="text-foreground">Build discarder:</strong> Set <code className="font-mono text-primary">logRotator(numToKeepStr: '50')</code> on all jobs. Unbounded log retention is the #1 Jenkins disk exhaustion cause.</p>
            </div>
          )}
        </div>

      </div>
    </>
  );
}
