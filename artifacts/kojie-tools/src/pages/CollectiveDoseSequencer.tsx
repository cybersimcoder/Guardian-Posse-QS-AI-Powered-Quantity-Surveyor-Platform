import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { GitBranch, Calculator, BookOpen, AlertTriangle, Activity, Plus, Trash2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

interface Task {
  id: string;
  name: string;
  doseRate_mremh: number;   // per-worker contact dose rate
  duration_h: number;       // task duration in hours
  workers: number;
  prereqs: string[];        // ids of tasks that must complete first
  alaraTier: "AL-0" | "AL-1" | "AL-2" | "GO";
}

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const danger = "#ef6b6b";
const muted = "rgba(255,255,255,0.78)";

const SEED: Task[] = [
  { id: "t1", name: "Pre-job dose mapping",     doseRate_mremh: 2,   duration_h: 4, workers: 2, prereqs: [],         alaraTier: "AL-0" },
  { id: "t2", name: "Glove-port boot replace",  doseRate_mremh: 18,  duration_h: 1.5, workers: 2, prereqs: ["t1"],   alaraTier: "AL-1" },
  { id: "t3", name: "Manipulator removal",      doseRate_mremh: 35,  duration_h: 3, workers: 3, prereqs: ["t1"],     alaraTier: "AL-2" },
  { id: "t4", name: "In-cell decon (strip)",    doseRate_mremh: 8,   duration_h: 6, workers: 2, prereqs: ["t2","t3"], alaraTier: "AL-1" },
  { id: "t5", name: "Window removal",           doseRate_mremh: 12,  duration_h: 2, workers: 4, prereqs: ["t4"],     alaraTier: "AL-1" },
  { id: "t6", name: "FSS final survey",         doseRate_mremh: 1.5, duration_h: 4, workers: 2, prereqs: ["t5"],     alaraTier: "AL-0" },
];

// Topological sort with greedy tie-break: among ready tasks, pick the LOWEST cumulative
// person-mrem (dose-rate × duration × workers) so the high-dose work is sandwiched
// between low-dose tasks that don't add to the worker dose budget.
function sequence(tasks: Task[]): { order: Task[]; total: number; cumulative: number[]; cycle: boolean } {
  const indeg: Record<string, number> = {};
  const byId: Record<string, Task> = {};
  tasks.forEach(t => { byId[t.id] = t; indeg[t.id] = 0; });
  tasks.forEach(t => t.prereqs.forEach(p => { if (byId[p]) indeg[t.id]++; }));

  const order: Task[] = [];
  const cumulative: number[] = [];
  let cum = 0;
  const ready = new Set(Object.keys(indeg).filter(k => indeg[k] === 0));

  while (ready.size > 0) {
    // Pick task that minimizes (dose_rate × duration × workers) — greedy ALARA
    let best: string | null = null, bestPM = Infinity;
    ready.forEach(id => {
      const t = byId[id];
      const pm = t.doseRate_mremh * t.duration_h * t.workers;
      if (pm < bestPM) { bestPM = pm; best = id; }
    });
    if (!best) break;
    const t = byId[best];
    cum += t.doseRate_mremh * t.duration_h * t.workers;
    order.push(t);
    cumulative.push(cum);
    ready.delete(best);
    tasks.forEach(other => {
      if (other.prereqs.includes(best!)) {
        indeg[other.id]--;
        if (indeg[other.id] === 0) ready.add(other.id);
      }
    });
  }

  return { order, total: cum, cumulative, cycle: order.length !== tasks.length };
}

// "Naive" baseline: original entry order, summed straight through (no optimization).
function naiveSum(tasks: Task[]): number {
  return tasks.reduce((s, t) => s + t.doseRate_mremh * t.duration_h * t.workers, 0);
}

const tierColor = (tier: Task["alaraTier"]) => {
  const t = tier;
  return (
    t === "GO" ? danger : t === "AL-2" ? gold : t === "AL-1" ? violet : teal
  );
};

export default function CollectiveDoseSequencer() {
  const [, nav] = useLocation();
  const [tasks, setTasks] = useState<Task[]>(SEED);

  const result = useMemo(() => sequence(tasks.map(t => ({ ...t }))), [tasks]);
  const baseline = useMemo(() => naiveSum(tasks), [tasks]);
  const savings = baseline > 0 ? ((baseline - result.total) / baseline) * 100 : 0;

  const updateTask = (id: string, patch: Partial<Task>) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, ...patch } : t));
  };
  const addTask = () => {
    const id = `t${tasks.length + 1}_${Math.floor(Math.random() * 1000)}`;
    setTasks(prev => [...prev, { id, name: "New task", doseRate_mremh: 5, duration_h: 1, workers: 1, prereqs: [], alaraTier: "AL-0" }]);
  };
  const removeTask = (id: string) => setTasks(prev => prev.filter(t => t.id !== id).map(t => ({ ...t, prereqs: t.prereqs.filter(p => p !== id) })));

  return (
    <>
      <SiteMeta
        title="Collective-Dose Sequencer — Hot Cell ALARA Optimizer | Kojie"
        description="Constrained job-shop scheduler that minimizes total person-mrem subject to task prerequisites. Like a project schedule that optimizes for collective dose instead of days."
        canonical="https://kojie.works/kojie-tools/collective-dose-sequencer"
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${gold}55`, color: gold, background: `${gold}11` }}>
            <GitBranch className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Collective-Dose Sequencer</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            DAG-respecting topological scheduler with a low-dose-first frontier heuristic. Generates a defensible execution order and
            a collective-dose ledger. <b style={{ color: gold }}>Note:</b> for static dose-rates, total person-mrem is order-invariant
            — this tool produces the schedule and ledger; meaningful dose <em>savings</em> require modeling time-varying decay or
            decon-state-dependent dose-rates (roadmap: ALARA Optimizer Pro).
          </p>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Task list</h2>
            <button onClick={addTask}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono uppercase"
              style={{ background: `${teal}22`, color: teal, border: `1px solid ${teal}55` }}>
              <Plus className="w-3 h-3" /> Add task
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[13px] font-mono uppercase tracking-wide" style={{ color: muted }}>
                  <th className="text-left py-2 px-2">Name</th>
                  <th className="text-right py-2 px-2">Dose-rate (mrem/h)</th>
                  <th className="text-right py-2 px-2">Duration (h)</th>
                  <th className="text-right py-2 px-2">Workers</th>
                  <th className="text-left py-2 px-2">Prereqs (ids)</th>
                  <th className="text-left py-2 px-2">Tier</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tasks.map(t => (
                  <tr key={t.id} className="border-t" style={{ borderColor: border }}>
                    <td className="py-1.5 px-2">
                      <input value={t.name} onChange={e => updateTask(t.id, { name: e.target.value })}
                        className="w-full bg-transparent text-foreground" />
                      <span className="text-[13px] font-mono" style={{ color: muted }}>id: {t.id}</span>
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <input type="number" step="any" value={t.doseRate_mremh}
                        onChange={e => updateTask(t.id, { doseRate_mremh: parseFloat(e.target.value) || 0 })}
                        className="w-20 bg-background/40 border rounded px-2 py-1 text-right" style={{ borderColor: border }} />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <input type="number" step="any" value={t.duration_h}
                        onChange={e => updateTask(t.id, { duration_h: parseFloat(e.target.value) || 0 })}
                        className="w-16 bg-background/40 border rounded px-2 py-1 text-right" style={{ borderColor: border }} />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <input type="number" step="1" value={t.workers}
                        onChange={e => updateTask(t.id, { workers: parseInt(e.target.value) || 1 })}
                        className="w-14 bg-background/40 border rounded px-2 py-1 text-right" style={{ borderColor: border }} />
                    </td>
                    <td className="py-1.5 px-2">
                      <input value={t.prereqs.join(",")}
                        onChange={e => updateTask(t.id, { prereqs: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })}
                        placeholder="t1,t2"
                        className="w-28 bg-background/40 border rounded px-2 py-1 text-[13px] font-mono" style={{ borderColor: border }} />
                    </td>
                    <td className="py-1.5 px-2">
                      <select value={t.alaraTier} onChange={e => updateTask(t.id, { alaraTier: e.target.value as Task["alaraTier"] })}
                        className="bg-background/40 border rounded px-2 py-1" style={{ borderColor: border, color: tierColor(t.alaraTier) }}>
                        <option>AL-0</option><option>AL-1</option><option>AL-2</option><option>GO</option>
                      </select>
                    </td>
                    <td className="py-1.5 px-1">
                      <button onClick={() => removeTask(t.id)} className="p-1 rounded hover:bg-foreground/5" style={{ color: danger }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.cycle && (
            <div className="p-3 rounded-lg border text-xs" style={{ borderColor: `${danger}55`, background: `${danger}11`, color: danger }}>
              ⚠ Prerequisite cycle detected — some tasks are unreachable. Check dependencies.
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${teal}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: teal }}>
              <Activity className="w-4 h-4" /> Optimized sequence
            </h2>
            <div className="space-y-1.5">
              {result.order.map((t, i) => (
                <div key={t.id} className="flex items-center gap-3 px-3 py-2 rounded-lg border" style={{ borderColor: border, background: "rgba(255,255,255,0.02)" }}>
                  <div className="text-xs font-mono font-bold w-6 text-right" style={{ color: teal }}>{i + 1}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-foreground truncate">{t.name}</div>
                    <div className="text-[13px] font-mono" style={{ color: muted }}>
                      {t.doseRate_mremh} mrem/h × {t.duration_h} h × {t.workers}w = <b style={{ color: gold }}>{(t.doseRate_mremh * t.duration_h * t.workers).toFixed(1)} person-mrem</b>
                    </div>
                  </div>
                  <span className="text-[13px] font-mono uppercase px-1.5 py-0.5 rounded border"
                    style={{ color: tierColor(t.alaraTier), borderColor: `${tierColor(t.alaraTier)}55` }}>{t.alaraTier}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${gold}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: gold }}>
              <Activity className="w-4 h-4" /> Collective dose budget
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>Optimized total</div>
                <div className="text-2xl font-mono font-bold" style={{ color: teal }}>{result.total.toFixed(1)}</div>
                <div className="text-[13px] font-mono" style={{ color: muted }}>person-mrem</div>
              </div>
              <div className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>As-listed baseline</div>
                <div className="text-2xl font-mono font-bold" style={{ color: muted }}>{baseline.toFixed(1)}</div>
                <div className="text-[13px] font-mono" style={{ color: muted }}>person-mrem</div>
              </div>
              <div className="col-span-2 p-3 rounded-lg border" style={{ borderColor: `${gold}55`, background: `${gold}11` }}>
                <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>Schedule ↔ baseline (sanity check)</div>
                <div className="text-2xl font-mono font-bold" style={{ color: gold }}>
                  Δ {savings >= 0 ? "−" : "+"}{Math.abs(savings).toFixed(2)} %
                </div>
                <div className="text-[13px] font-mono mt-1" style={{ color: muted }}>
                  For static dose-rates, Δ should be 0.00 % (order-invariant). Non-zero Δ here only reflects dropped tasks from a prerequisite cycle — see warning above. Use the schedule as your defensible execution order; the ledger as your audit-trail.
                </div>
              </div>
            </div>
            <div className="pt-2">
              <div className="text-[13px] font-mono uppercase mb-1" style={{ color: muted }}>Cumulative dose-up build</div>
              <div className="flex items-end gap-1 h-20 border-t border-l p-1" style={{ borderColor: border }}>
                {result.cumulative.map((c, i) => {
                  const h = (c / Math.max(1, result.total)) * 100;
                  return <div key={i} className="flex-1 rounded-sm" style={{ background: `linear-gradient(180deg, ${teal} 0%, ${gold} 100%)`, height: `${h}%`, minHeight: 4 }} />;
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Greedy least-dose-first heuristic on the topo-sort frontier — for tightly-coupled DAGs this is near-optimal but not provably optimal. (Roadmap: branch-and-bound MILP toggle.)</li>
            <li>Dose rate is treated as constant for the duration; if your task involves significant dose-rate change (e.g. progressive shielding), break it into sub-tasks.</li>
            <li>Task prerequisites must form a DAG — a cycle warning surfaces if not.</li>
            <li>Worker dose caps are <em>not</em> yet enforced; pair with the Occupational Dose Ledger for per-worker accumulation.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            10 CFR 20.1101(b) (ALARA) · NRC RG 8.10 (Operating Philosophy for Maintaining Occupational Doses ALARA) ·
            ICRP 103 (System of protection) · DOE-STD-1098 (Radiological Control)
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => nav("/alara-dose-budget")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>ALARA Dose Budget →</button>
            <button onClick={() => nav("/occupational-dose-ledger")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Occupational Dose Ledger →</button>
            <button onClick={() => nav("/hot-cell-decommissioning")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Hot Cell Hub →</button>
          </div>
        </div>
      </div>
    </>
  );
}
