import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Layers, Plus, Trash2 } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}line-balancing`;

interface Task { id: number; name: string; time: string; }

export default function LineBalancing() {
  const [tasks,     setTasks]    = useState<Task[]>([
    { id: 1, name: "Task A", time: "45" },
    { id: 2, name: "Task B", time: "30" },
    { id: 3, name: "Task C", time: "55" },
    { id: 4, name: "Task D", time: "25" },
    { id: 5, name: "Task E", time: "40" },
  ]);
  const [taktTime,  setTaktTime] = useState("60");
  const [nextId,    setNextId]   = useState(6);

  type Station = { id: number; tasks: string[]; totalTime: number; idle: number; };
  type Result = {
    stations: Station[]; minStations: number; efficiency: number;
    totalTaskTime: number; totalIdleTime: number; takt: number;
    bottleneck: string; bottleneckTime: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function addTask() {
    setTasks(prev => [...prev, { id: nextId, name: `Task ${String.fromCharCode(64 + nextId)}`, time: "" }]);
    setNextId(n => n + 1);
  }

  function removeTask(id: number) {
    setTasks(prev => prev.filter(t => t.id !== id));
  }

  function updateTask(id: number, field: "name" | "time", value: string) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
  }

  function calculate() {
    setError(""); setResult(null);
    const takt = parseFloat(taktTime);
    if (!takt || takt <= 0) { setError("Takt time must be > 0."); return; }

    const parsed = tasks.map(t => ({ name: t.name || `Task ${t.id}`, time: parseFloat(t.time) || 0 })).filter(t => t.time > 0);
    if (parsed.length === 0) { setError("Enter at least one task with a valid time."); return; }

    const overTask = parsed.find(t => t.time > takt);
    if (overTask) { setError(`"${overTask.name}" (${overTask.time}s) exceeds takt time (${takt}s). This task must be split or the takt time increased.`); return; }

    const totalTaskTime = parsed.reduce((s, t) => s + t.time, 0);
    const minStations   = Math.ceil(totalTaskTime / takt);

    // Largest Task Rule (greedy heuristic)
    const sorted = [...parsed].sort((a, b) => b.time - a.time);
    const stations: Station[] = [];
    for (const task of sorted) {
      let placed = false;
      for (const station of stations) {
        if (station.totalTime + task.time <= takt) {
          station.tasks.push(task.name);
          station.totalTime += task.time;
          station.idle = takt - station.totalTime;
          placed = true; break;
        }
      }
      if (!placed) {
        stations.push({ id: stations.length + 1, tasks: [task.name], totalTime: task.time, idle: takt - task.time });
      }
    }

    const totalIdleTime  = stations.reduce((s, st) => s + st.idle, 0);
    const efficiency     = (totalTaskTime / (stations.length * takt)) * 100;
    const bottleneck     = parsed.reduce((a, b) => a.time > b.time ? a : b);

    setResult({ stations, minStations, efficiency, totalTaskTime, totalIdleTime, takt, bottleneck: bottleneck.name, bottleneckTime: bottleneck.time });
  }

  const effColor = (v: number) => v >= 90 ? "text-emerald-400" : v >= 75 ? "text-yellow-400" : "text-red-400";

  return (
    <>
      <SiteMeta
        title="Assembly Line Balancing Calculator — Station Assignment, Efficiency, Takt Time"
        description="Calculate assembly line balancing efficiency, minimum number of workstations, idle time, and station assignments from task times and takt time. Licensed lean IE tool."
        keywords="line balancing calculator, assembly line balancing, workstation assignment, takt time, lean manufacturing, industrial engineering"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Assembly Line Balancing Calculator", "applicationCategory": "Engineering",
          "description": "Free line balancing calculator — minimum stations, efficiency, idle time, and Largest Task Rule assignment from task times and takt time.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">Assembly Line Balancing</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Calculates minimum workstation count, line balancing efficiency, idle time per station, and task assignments using the Largest Task Rule heuristic.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="space-y-1.5">
            <Label>Takt Time (sec)</Label>
            <Input value={taktTime} onChange={e => setTaktTime(e.target.value)} placeholder="e.g. 60" className="max-w-xs" />
            <p className="text-xs text-muted-foreground">Use the Takt Time Calculator to derive this from demand and available time</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Work Elements</p>
              <button onClick={addTask} className="flex items-center gap-1 text-xs text-lime-400 hover:text-lime-300 font-mono font-bold">
                <Plus className="w-3 h-3" /> Add Task
              </button>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-wider px-1">
                <span className="col-span-7">Task Name</span>
                <span className="col-span-4">Time (sec)</span>
                <span className="col-span-1"></span>
              </div>
              {tasks.map(task => (
                <div key={task.id} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-7 h-9 text-sm" value={task.name} onChange={e => updateTask(task.id, "name", e.target.value)} placeholder="Task name" />
                  <Input className="col-span-4 h-9 text-sm font-mono" value={task.time} onChange={e => updateTask(task.id, "time", e.target.value)} placeholder="sec" />
                  <button onClick={() => removeTask(task.id)} className="col-span-1 flex justify-center text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Balance the Line
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.efficiency >= 90 ? "bg-emerald-400/10 border-emerald-400/30" : result.efficiency >= 75 ? "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                {result.efficiency >= 90 ? "Excellent balance" : result.efficiency >= 75 ? "Acceptable — review idle stations" : "Poor balance — reorder tasks or reduce takt"}
              </p>
              <p className={`text-5xl font-mono font-bold ${effColor(result.efficiency)}`}>{result.efficiency.toFixed(1)}%</p>
              <p className="text-sm text-muted-foreground mt-1">Line Balancing Efficiency = {result.totalTaskTime}s ÷ ({result.stations.length} stations × {result.takt}s takt)</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className="text-2xl font-mono font-bold">{result.stations.length}</p>
                <p className="text-xs text-muted-foreground/60 font-mono">min {result.minStations}</p>
                <p className="text-xs text-muted-foreground mt-1">Workstations (heuristic)</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className="text-2xl font-mono font-bold">{result.totalIdleTime.toFixed(0)} s</p>
                <p className="text-xs text-muted-foreground/60 font-mono">{(result.totalIdleTime / (result.stations.length * result.takt) * 100).toFixed(1)}% idle</p>
                <p className="text-xs text-muted-foreground mt-1">Total Idle Time / Cycle</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className="text-2xl font-mono font-bold">{result.totalTaskTime} s</p>
                <p className="text-xs text-muted-foreground mt-1">Total Work Content</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className="text-2xl font-mono font-bold text-yellow-400">{result.bottleneckTime} s</p>
                <p className="text-xs text-muted-foreground/60 font-mono">{result.bottleneck}</p>
                <p className="text-xs text-muted-foreground mt-1">Bottleneck Task</p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Station Assignments — Largest Task Rule</p>
              {result.stations.map(st => (
                <div key={st.id} className="flex items-start gap-3 py-2 border-b border-border/40 last:border-0">
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-lime-400/10 border border-lime-400/20 flex items-center justify-center text-xs font-mono font-bold text-lime-400">
                    {st.id}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      {st.tasks.map(t => (
                        <span key={t} className="text-xs bg-card border border-border rounded-full px-2 py-0.5 font-medium">{t}</span>
                      ))}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground font-mono">
                      <span>Load: <span className="text-foreground font-semibold">{st.totalTime.toFixed(0)}s</span> / {result.takt}s takt</span>
                      <span className={st.idle < result.takt * 0.1 ? "text-emerald-400" : "text-yellow-400"}>Idle: {st.idle.toFixed(0)}s ({(st.idle / result.takt * 100).toFixed(0)}%)</span>
                    </div>
                    <div className="mt-1.5 h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-lime-400 rounded-full" style={{ width: `${Math.min(st.totalTime / result.takt * 100, 100)}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-lime-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Line balancing efficiency = Σ(task times) ÷ (n × takt time). Minimum stations = ⌈Σ(task times) ÷ takt⌉. Largest Task Rule is a greedy heuristic — not guaranteed optimal but fast and practical. For precedence-constrained assembly, apply Ranked Positional Weight (Helgeson-Birnie) or Kilbridge-Wester method manually.</p>
            </div>
            <SaveToProject
              tool="line-balancing"
              toolLabel="Assembly Line Balancing"
              inputs={{ taktTime, taskCount: tasks.length, totalTaskTime: result.totalTaskTime }}
              outputs={{ efficiency_pct: +(result.efficiency * 100).toFixed(1), stations: result.stations.length, minStations: result.minStations, takt_s: result.takt, bottleneck: result.bottleneck }}
              resultSummary={`${result.stations.length} stations · ${(result.efficiency * 100).toFixed(0)}% eff. · Takt ${result.takt}s`}
            />
          </div>
        )}
      </div>
    </>
  );
}
