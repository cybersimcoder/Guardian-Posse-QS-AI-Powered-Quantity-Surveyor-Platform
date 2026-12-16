import { useState, useMemo } from "react";
import { Users, TrendingUp, Calendar, Plus, Trash2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

interface SprintRecord {
  id: number;
  planned: number;
  delivered: number;
}

interface TeamMember {
  id: number;
  name: string;
  daysOff: number;
  focusPct: number;
}

let nextMemberId = 4;
let nextSprintId = 5;

export default function SprintPlanner() {
  const [sprintDays, setSprintDays] = useState(10);
  const [velocityHistory, setVelocityHistory] = useState<SprintRecord[]>([
    { id: 1, planned: 40, delivered: 38 },
    { id: 2, planned: 42, delivered: 35 },
    { id: 3, planned: 38, delivered: 41 },
    { id: 4, planned: 44, delivered: 40 },
  ]);
  const [team, setTeam] = useState<TeamMember[]>([
    { id: 1, name: "Dev 1",    daysOff: 0, focusPct: 70 },
    { id: 2, name: "Dev 2",    daysOff: 1, focusPct: 70 },
    { id: 3, name: "QA",       daysOff: 0, focusPct: 50 },
  ]);
  const [backlogItems, setBacklogItems] = useState(120);
  const [avgItemSize, setAvgItemSize] = useState(3);

  const velocity = useMemo(() => {
    if (!velocityHistory.length) return 0;
    const avg = velocityHistory.reduce((s, v) => s + v.delivered, 0) / velocityHistory.length;
    return Math.round(avg);
  }, [velocityHistory]);

  const velocityTrend = useMemo(() => {
    if (velocityHistory.length < 2) return 0;
    const last = velocityHistory[velocityHistory.length - 1].delivered;
    const prev = velocityHistory[velocityHistory.length - 2].delivered;
    return last - prev;
  }, [velocityHistory]);

  const capacityPoints = useMemo(() => {
    let totalHours = 0;
    for (const m of team) {
      const workDays = sprintDays - m.daysOff;
      const hours = workDays * 8 * (m.focusPct / 100);
      totalHours += hours;
    }
    // 1 story point ≈ 4 hrs of focused work (industry average)
    return Math.round(totalHours / 4);
  }, [team, sprintDays]);

  const commitment = Math.min(velocity, Math.round(capacityPoints * 0.85));
  const sprintsToComplete = commitment > 0 ? Math.ceil((backlogItems * avgItemSize) / commitment) : Infinity;
  const weeksToComplete = sprintsToComplete * (sprintDays / 5);

  const addMember = () => setTeam(prev => [...prev, { id: nextMemberId++, name: `Dev ${nextMemberId}`, daysOff: 0, focusPct: 70 }]);
  const removeMember = (id: number) => setTeam(prev => prev.filter(m => m.id !== id));
  const updateMember = <K extends keyof TeamMember>(id: number, field: K, val: TeamMember[K]) =>
    setTeam(prev => prev.map(m => m.id === id ? { ...m, [field]: val } : m));

  const addSprint = () => setVelocityHistory(prev => [...prev, { id: nextSprintId++, planned: commitment, delivered: commitment }]);
  const removeSprint = (id: number) => setVelocityHistory(prev => prev.filter(s => s.id !== id));
  const updateSprint = <K extends keyof SprintRecord>(id: number, field: K, val: number) =>
    setVelocityHistory(prev => prev.map(s => s.id === id ? { ...s, [field]: val } : s));

  const trendColor = velocityTrend > 0 ? "text-green-400" : velocityTrend < 0 ? "text-red-400" : "text-muted-foreground";
  const trendLabel = velocityTrend > 0 ? `+${velocityTrend}` : String(velocityTrend);

  const statusColor = (pts: number) => {
    if (pts >= velocity * 0.9) return "text-green-400";
    if (pts >= velocity * 0.7) return "text-yellow-400";
    return "text-red-400";
  };

  return (
    <>
      <SiteMeta
        title="Sprint Velocity & Capacity Planner — Agile Story Points Calculator | Kojie.works"
        description="Calculate sprint velocity from historical data, team capacity from focus factor and time-off, sprint commitment, and backlog delivery forecast. Part of the commercially licensed calculator bundle."
        canonical="/sprint-planner"
      />
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 uppercase tracking-widest mb-3">
            <Users className="w-4 h-4" /> Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground mb-3">
            Sprint Velocity &amp; Capacity Planner
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Enter historical sprint data and team availability to get your recommended story point commitment,
            capacity vs velocity check, and backlog delivery forecast.
          </p>
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Avg Velocity",     val: velocity,        unit: "pts/sprint",    color: "text-foreground" },
            { label: "Velocity Trend",   val: trendLabel,      unit: "last vs prior", color: trendColor },
            { label: "Capacity (85%)",   val: commitment,      unit: "pts/sprint",    color: statusColor(commitment) },
            { label: "Backlog Forecast", val: sprintsToComplete < 1000 ? `${sprintsToComplete} sprints` : "∞",
              unit: sprintsToComplete < 1000 ? `~${weeksToComplete.toFixed(0)} weeks` : "backlog too large", color: "text-cyan-400" },
          ].map(k => (
            <div key={k.label} className="rounded-xl border border-border bg-card p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{k.label}</p>
              <p className={`text-2xl font-display font-bold mt-1 ${k.color}`}>{k.val}</p>
              <p className="text-[13px] text-muted-foreground mt-1">{k.unit}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Velocity history */}
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Velocity History</h2>
              </div>
              <button onClick={addSprint} className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 font-mono border border-cyan-500/30 px-2 py-1 rounded hover:bg-cyan-500/10 transition-all">
                <Plus className="w-3 h-3" /> Sprint
              </button>
            </div>

            <div className="space-y-2">
              {velocityHistory.map((s, i) => (
                <div key={s.id} className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground font-mono w-12">S{i + 1}</span>
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-xs text-muted-foreground w-14">Planned</span>
                    <input type="number" min={1} value={s.planned}
                      onChange={e => updateSprint(s.id, "planned", parseInt(e.target.value) || 0)}
                      className="w-16 bg-background border border-border rounded px-2 py-1 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50" />
                  </div>
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-xs text-muted-foreground w-16">Delivered</span>
                    <input type="number" min={0} value={s.delivered}
                      onChange={e => updateSprint(s.id, "delivered", parseInt(e.target.value) || 0)}
                      className="w-16 bg-background border border-border rounded px-2 py-1 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50" />
                  </div>
                  <span className={`text-xs font-mono w-8 text-right ${s.delivered >= s.planned ? "text-green-400" : "text-red-400"}`}>
                    {Math.round((s.delivered / Math.max(s.planned, 1)) * 100)}%
                  </span>
                  <button onClick={() => removeSprint(s.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Mini bar chart */}
            <div className="pt-2 border-t border-border">
              <div className="flex items-end gap-1.5 h-16">
                {velocityHistory.map((s, i) => {
                  const maxV = Math.max(...velocityHistory.map(x => x.delivered), 1);
                  const h = Math.round((s.delivered / maxV) * 100);
                  return (
                    <div key={s.id} className="flex-1 flex flex-col items-center gap-1">
                      <div className="w-full bg-cyan-500/30 rounded-t" style={{ height: `${h}%`, minHeight: 4 }} />
                      <span className="text-[13px] text-muted-foreground font-mono">S{i + 1}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Team capacity */}
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Team Capacity</h2>
              </div>
              <button onClick={addMember} className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 font-mono border border-cyan-500/30 px-2 py-1 rounded hover:bg-cyan-500/10 transition-all">
                <Plus className="w-3 h-3" /> Member
              </button>
            </div>

            <div className="flex items-center gap-3 pb-2 border-b border-border">
              <span className="text-xs text-muted-foreground">Sprint length</span>
              <input type="number" min={1} max={30} value={sprintDays} onChange={e => setSprintDays(parseInt(e.target.value) || 10)}
                className="w-16 bg-background border border-border rounded px-2 py-1 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50" />
              <span className="text-xs text-muted-foreground">working days</span>
            </div>

            <div className="space-y-3">
              {team.map(m => (
                <div key={m.id} className="flex items-center gap-3">
                  <input value={m.name} onChange={e => updateMember(m.id, "name", e.target.value)}
                    className="flex-1 bg-background border border-border rounded-lg px-2 py-1.5 text-xs font-mono text-foreground outline-none focus:border-cyan-500/50"
                    placeholder="Name" />
                  <div className="flex items-center gap-1">
                    <input type="number" min={0} max={sprintDays} value={m.daysOff}
                      onChange={e => updateMember(m.id, "daysOff", parseInt(e.target.value) || 0)}
                      className="w-10 bg-background border border-border rounded px-1.5 py-1.5 text-xs font-mono text-foreground outline-none" />
                    <span className="text-[13px] text-muted-foreground">off</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <input type="number" min={10} max={100} value={m.focusPct}
                      onChange={e => updateMember(m.id, "focusPct", parseInt(e.target.value) || 50)}
                      className="w-12 bg-background border border-border rounded px-1.5 py-1.5 text-xs font-mono text-foreground outline-none" />
                    <span className="text-[13px] text-muted-foreground">% focus</span>
                  </div>
                  <button onClick={() => removeMember(m.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 px-4 py-3 flex items-center justify-between">
              <span className="text-xs text-cyan-400 font-mono">Capacity (story points)</span>
              <span className="text-2xl font-display font-bold text-foreground">{capacityPoints}</span>
            </div>
          </div>
        </div>

        {/* Backlog forecast */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Backlog Delivery Forecast</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center gap-3">
              <label className="text-sm text-muted-foreground min-w-32">Backlog items</label>
              <input type="number" min={1} value={backlogItems} onChange={e => setBacklogItems(parseInt(e.target.value) || 0)}
                className="w-24 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50" />
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm text-muted-foreground min-w-32">Avg item size</label>
              <input type="number" min={1} max={100} value={avgItemSize} onChange={e => setAvgItemSize(parseInt(e.target.value) || 1)}
                className="w-24 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50" />
              <span className="text-sm text-muted-foreground">pts</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4 pt-2">
            {[
              { label: "Total Points", val: (backlogItems * avgItemSize).toLocaleString() },
              { label: "Sprints to Done", val: sprintsToComplete < 1000 ? sprintsToComplete : "—" },
              { label: "Weeks to Done", val: sprintsToComplete < 1000 ? `~${weeksToComplete.toFixed(0)}` : "—" },
            ].map(k => (
              <div key={k.label} className="rounded-lg border border-border bg-background p-4 text-center">
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{k.label}</p>
                <p className="text-2xl font-display font-bold text-foreground mt-1">{k.val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">FAQ</h2>
          {[
            { q: "What is sprint velocity?", a: "Velocity is the average number of story points completed per sprint over recent history. It's calculated from what was actually delivered, not what was planned. A 4-sprint rolling average is the most common approach." },
            { q: "What is focus factor?", a: "Focus factor (also called \"availability factor\") accounts for the percentage of a team member's day spent on sprint work vs. meetings, admin, and interruptions. 70% is a common default for developers; 50% for QA/architects with broader responsibilities." },
            { q: "Why commit to 85% of capacity?", a: "The 85% buffer accounts for unexpected interruptions, technical debt, and estimation error. Committing to 100% of capacity consistently leads to burnout and sprint failures. Teams that buffer 10–15% complete more reliably." },
            { q: "How do I improve velocity?", a: "Velocity improves by removing blockers, improving estimation accuracy, reducing meeting overhead, and reducing context-switching. Don't artificially inflate story point estimates — velocity numbers only help if they're honest." },
          ].map(({ q, a }) => (
            <div key={q} className="border-l-2 border-cyan-500/40 pl-4">
              <p className="text-sm font-medium text-foreground mb-1">{q}</p>
              <p className="text-xs text-muted-foreground">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
