import { useState, useMemo } from "react";
import { Layers, Plus, Trash2, AlertTriangle, CheckCircle2, Zap, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

interface Stage {
  id: number;
  name: string;
  duration: string;
  parallel: boolean;
}

let _id = 1;
function newStage(name = "", duration = "", parallel = false): Stage {
  return { id: _id++, name, duration, parallel };
}

const DEFAULT_STAGES: Stage[] = [
  newStage("Checkout",      "0.5",  false),
  newStage("Install deps",  "2.0",  false),
  newStage("Lint",          "1.5",  true),
  newStage("Unit Tests",    "3.0",  true),
  newStage("Build",         "4.0",  false),
  newStage("Integration Tests", "5.0", false),
  newStage("Docker Build",  "3.5",  false),
  newStage("Deploy Staging","1.0",  false),
];

interface AnalysisResult {
  sequential: number;
  wallTime: number;
  saved: number;
  savingsPct: number;
  criticalPath: string[];
  bottleneck: Stage;
  groups: Stage[][];
}

function analyze(stages: Stage[]): AnalysisResult | null {
  if (stages.length === 0) return null;
  const sequential = stages.reduce((s, st) => s + (parseFloat(st.duration) || 0), 0);

  // Group stages into serial/parallel groups
  const groups: Stage[][] = [];
  let currentGroup: Stage[] = [];
  for (const st of stages) {
    if (!st.parallel || currentGroup.length === 0) {
      if (currentGroup.length > 0) groups.push(currentGroup);
      currentGroup = [st];
    } else {
      currentGroup.push(st);
    }
  }
  if (currentGroup.length > 0) groups.push(currentGroup);

  // Wall time = sum of max(group durations)
  const wallTime = groups.reduce((sum, g) => sum + Math.max(...g.map(s => parseFloat(s.duration) || 0)), 0);
  const saved = sequential - wallTime;
  const savingsPct = sequential > 0 ? (saved / sequential) * 100 : 0;

  // Critical path = stage with max duration in each group
  const criticalPath = groups.map(g => {
    const max = Math.max(...g.map(s => parseFloat(s.duration) || 0));
    return g.find(s => (parseFloat(s.duration) || 0) === max)!.name;
  });

  // Bottleneck = stage with longest individual duration
  const bottleneck = [...stages].sort((a, b) => (parseFloat(b.duration) || 0) - (parseFloat(a.duration) || 0))[0];

  return { sequential, wallTime, saved, savingsPct, criticalPath, bottleneck, groups };
}

function fmt(m: number): string {
  if (m < 1) return `${(m * 60).toFixed(0)}s`;
  return `${m.toFixed(1)} min`;
}

const COLOR_CYCLE = [
  "bg-primary/15 border-primary/30 text-primary",
  "bg-violet-500/15 border-violet-500/30 text-violet-400",
  "bg-orange-500/15 border-orange-500/30 text-orange-400",
  "bg-blue-500/15 border-blue-500/30 text-blue-400",
  "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
];

export default function CIPipelineAnalyzer() {
  const [stages, setStages] = useState<Stage[]>(DEFAULT_STAGES);
  const [showRef, setShowRef] = useState(false);

  const result = useMemo(() => analyze(stages), [stages]);

  function updateStage(id: number, field: keyof Stage, value: string | boolean) {
    setStages(ss => ss.map(s => s.id === id ? { ...s, [field]: value } : s));
  }

  function removeStage(id: number) {
    setStages(ss => ss.filter(s => s.id !== id));
  }

  function addStage() {
    setStages(ss => [...ss, newStage(`Stage ${ss.length + 1}`)]);
  }

  function moveUp(i: number) {
    if (i === 0) return;
    setStages(ss => { const a = [...ss]; [a[i-1], a[i]] = [a[i], a[i-1]]; return a; });
  }
  function moveDown(i: number) {
    setStages(ss => { if (i === ss.length - 1) return ss; const a = [...ss]; [a[i], a[i+1]] = [a[i+1], a[i]]; return a; });
  }

  const parallelGroupIndices: number[] = useMemo(() => {
    const groups: number[] = [];
    let gIdx = 0;
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i];
      if (!st.parallel || i === 0) { gIdx++; }
      groups.push(gIdx - 1);
    }
    return groups;
  }, [stages]);

  return (
    <>
      <SiteMeta
        title="CI/CD Pipeline Analyzer — Critical Path, Parallelization & Bottleneck | Kojie"
        description="Analyze CI/CD pipeline performance: define stages with durations and parallel flags, compute total wall time, critical path, time saved by parallelization, and identify the bottleneck stage. Supports Jenkins, GitHub Actions, GitLab CI, and CircleCI pipeline planning."
        keywords="CI CD pipeline analyzer, pipeline critical path calculator, Jenkins parallel stages, GitHub Actions job timing, pipeline bottleneck analysis, build time optimization, DevOps pipeline calculator"
        canonical="https://kojie.works/kojie-tools/ci-pipeline"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">

        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono uppercase tracking-widest mb-3">
            <Layers className="w-3.5 h-3.5 text-primary" />
            Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">CI/CD Pipeline Analyzer</h1>
          <p className="mt-2 text-muted-foreground text-sm leading-relaxed max-w-2xl">
            Map your pipeline stages, mark which run in parallel, and instantly see wall time, critical path, parallelization savings, and the bottleneck. Works for Jenkins, GitHub Actions, GitLab CI, and CircleCI.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Stage editor */}
          <div className="lg:col-span-3 space-y-3">
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display font-semibold text-foreground">Pipeline Stages</h2>
              <span className="text-xs text-muted-foreground">{stages.length} stages</span>
            </div>

            {/* Header */}
            <div className="grid grid-cols-12 gap-2 text-xs text-muted-foreground uppercase tracking-wide font-mono px-1">
              <span className="col-span-5">Stage Name</span>
              <span className="col-span-3">Duration (min)</span>
              <span className="col-span-2 text-center">Parallel</span>
              <span className="col-span-2"></span>
            </div>

            {stages.map((st, i) => {
              const gIdx = parallelGroupIndices[i];
              const colorCls = COLOR_CYCLE[gIdx % COLOR_CYCLE.length];
              const isBottleneck = result?.bottleneck.id === st.id;
              return (
                <div key={st.id} className={`grid grid-cols-12 gap-2 items-center rounded-lg border px-3 py-2.5 ${colorCls.split(" ")[1]} bg-background/60 ${isBottleneck ? "ring-1 ring-yellow-400/50" : ""}`}>
                  <input
                    type="text"
                    value={st.name}
                    onChange={e => updateStage(st.id, "name", e.target.value)}
                    className="col-span-5 bg-transparent text-sm text-foreground focus:outline-none"
                    placeholder="Stage name"
                  />
                  <div className="col-span-3 flex items-center gap-1">
                    <input
                      type="number" min="0.1" step="0.5"
                      value={st.duration}
                      onChange={e => updateStage(st.id, "duration", e.target.value)}
                      className="w-full bg-background/80 border border-border rounded px-2 py-1 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 flex justify-center">
                    <input
                      type="checkbox"
                      checked={st.parallel}
                      onChange={e => updateStage(st.id, "parallel", e.target.checked)}
                      className="w-4 h-4 accent-primary cursor-pointer"
                      title="Run in parallel with previous stage"
                    />
                  </div>
                  <div className="col-span-2 flex items-center gap-0.5 justify-end">
                    <button onClick={() => moveUp(i)}   disabled={i === 0}              className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 text-xs">▲</button>
                    <button onClick={() => moveDown(i)} disabled={i === stages.length-1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 text-xs">▼</button>
                    <button onClick={() => removeStage(st.id)} className="p-1 text-red-400/60 hover:text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {isBottleneck && (
                    <div className="col-span-12 text-xs text-yellow-400 flex items-center gap-1 mt-0.5">
                      <AlertTriangle className="w-3 h-3" /> Bottleneck — longest individual stage
                    </div>
                  )}
                </div>
              );
            })}

            <button
              onClick={addStage}
              className="flex items-center gap-2 text-sm text-primary hover:opacity-80 transition-opacity border border-dashed border-primary/30 rounded-lg px-4 py-2.5 w-full justify-center"
            >
              <Plus className="w-4 h-4" /> Add Stage
            </button>

            <p className="text-xs text-muted-foreground mt-1">
              ✓ Parallel = stage runs concurrently with the preceding group (like Jenkins parallel{} or GitHub Actions jobs).
            </p>
          </div>

          {/* Results */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-display font-semibold text-foreground">Analysis</h2>
            {result ? (
              <>
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
                  <div>
                    <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Wall Time</div>
                    <div className="text-3xl font-display font-black text-primary">{fmt(result.wallTime)}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-xs text-muted-foreground font-mono">Sequential</div>
                      <div className="font-bold text-foreground">{fmt(result.sequential)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground font-mono">Time Saved</div>
                      <div className={`font-bold ${result.saved > 0 ? "text-green-400" : "text-muted-foreground"}`}>
                        {fmt(result.saved)} ({result.savingsPct.toFixed(0)}%)
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border p-4 space-y-2">
                  <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Critical Path</div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.criticalPath.map((name, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <span className="px-2 py-0.5 rounded bg-background border border-border text-xs font-mono text-foreground">{name}</span>
                        {i < result.criticalPath.length - 1 && <span className="text-muted-foreground text-xs">→</span>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-4">
                  <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide mb-1">Bottleneck</div>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
                    <div>
                      <div className="font-semibold text-foreground text-sm">{result.bottleneck.name}</div>
                      <div className="text-xs text-muted-foreground">{fmt(parseFloat(result.bottleneck.duration) || 0)} · Parallelizing this has the highest ROI</div>
                    </div>
                  </div>
                </div>

                {result.groups.length > 0 && (
                  <div className="rounded-xl border border-border p-4 space-y-2">
                    <div className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Parallel Groups</div>
                    {result.groups.map((g, i) => (
                      <div key={i} className="text-xs">
                        <span className={`font-medium ${COLOR_CYCLE[i % COLOR_CYCLE.length].split(" ").pop()}`}>Group {i + 1}:</span>{" "}
                        <span className="text-muted-foreground">{g.map(s => s.name).join(" ‖ ")} ({fmt(Math.max(...g.map(s => parseFloat(s.duration) || 0)))})</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-border p-6 text-center text-muted-foreground text-sm">
                Add at least one stage to see analysis.
              </div>
            )}
          </div>
        </div>

        {/* Reference */}
        <div>
          <button onClick={() => setShowRef(r => !r)} className="flex items-center gap-2 text-sm font-medium text-primary hover:opacity-80">
            <Info className="w-4 h-4" />
            {showRef ? "Hide" : "Show"} parallelization guide (Jenkins, GitHub Actions, GitLab CI)
          </button>
          {showRef && (
            <div className="mt-4 rounded-xl border border-border p-5 space-y-4 text-sm text-muted-foreground">
              <div>
                <p className="font-semibold text-foreground mb-1">Jenkins Parallel</p>
                <pre className="font-mono text-xs bg-background border border-border rounded p-3 overflow-x-auto">{`parallel {
  stage('Lint') { steps { sh 'npm run lint' } }
  stage('Unit Tests') { steps { sh 'npm test' } }
}`}</pre>
              </div>
              <div>
                <p className="font-semibold text-foreground mb-1">GitHub Actions (jobs run in parallel by default)</p>
                <pre className="font-mono text-xs bg-background border border-border rounded p-3 overflow-x-auto">{`jobs:
  lint:
    runs-on: ubuntu-latest
    steps: [...]
  unit-tests:
    runs-on: ubuntu-latest
    steps: [...]
  build:
    needs: [lint, unit-tests]   # serial dependency
    steps: [...]`}</pre>
              </div>
              <div>
                <p className="font-semibold text-foreground mb-1">GitLab CI stages</p>
                <pre className="font-mono text-xs bg-background border border-border rounded p-3 overflow-x-auto">{`stages: [test, build, deploy]
# Jobs in the same stage run in parallel automatically`}</pre>
              </div>
            </div>
          )}
        </div>

      </div>
    </>
  );
}
