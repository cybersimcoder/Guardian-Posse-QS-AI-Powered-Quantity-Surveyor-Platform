import { useState, useMemo, useEffect } from "react";
import { Shield, Plus, Trash2, Copy, Check, TrendingUp } from "lucide-react";
import { bridgeSla } from "@/lib/calcDataBridge";
import SiteMeta from "@/components/SiteMeta";

const PERIODS = [
  { label: "Per Day",     minutes: 1440 },
  { label: "Per Week",    minutes: 10080 },
  { label: "Per Month",   minutes: 43800 },
  { label: "Per Quarter", minutes: 131400 },
  { label: "Per Year",    minutes: 525600 },
];

const NINES = [
  { pct: 90,     label: "One Nine (90%)" },
  { pct: 95,     label: "95%" },
  { pct: 99,     label: "Two Nines (99%)" },
  { pct: 99.5,   label: "99.5%" },
  { pct: 99.9,   label: "Three Nines (99.9%)" },
  { pct: 99.95,  label: "99.95%" },
  { pct: 99.99,  label: "Four Nines (99.99%)" },
  { pct: 99.999, label: "Five Nines (99.999%)" },
];

function fmtMinutes(m: number): string {
  if (m < 1) return `${(m * 60).toFixed(1)}s`;
  if (m < 60) return `${m.toFixed(2)} min`;
  const h = m / 60;
  if (h < 24) return `${h.toFixed(2)} hr`;
  const d = h / 24;
  return `${d.toFixed(2)} d`;
}

interface Service {
  id: number;
  name: string;
  sla: string;
}

let nextId = 2;

export default function SlaUptimeCalculator() {
  const [sla, setSla] = useState("99.9");
  const [services, setServices] = useState<Service[]>([
    { id: 1, name: "API Gateway", sla: "99.95" },
    { id: 2, name: "Database",    sla: "99.99" },
  ]);
  const [copied, setCopied] = useState(false);

  const pct = useMemo(() => Math.min(100, Math.max(0, parseFloat(sla) || 0)), [sla]);
  const downPct = 1 - pct / 100;

  useEffect(() => {
    if (!pct) return;
    bridgeSla.save({
      slaPercent: pct,
      downtimeYearMin: 525600 * (1 - pct / 100),
      downtimeMonthMin: 43800 * (1 - pct / 100),
    });
  }, [pct]);

  const rows = PERIODS.map(p => ({
    ...p,
    downtime: p.minutes * downPct,
  }));

  const compounded = useMemo(() => {
    let uptime = 1;
    for (const s of services) {
      const v = parseFloat(s.sla) || 0;
      uptime *= v / 100;
    }
    return uptime * 100;
  }, [services]);

  const compoundedRows = PERIODS.map(p => ({
    ...p,
    downtime: p.minutes * (1 - compounded / 100),
  }));

  const addService = () => {
    setServices(prev => [...prev, { id: nextId++, name: `Service ${nextId}`, sla: "99.9" }]);
  };
  const removeService = (id: number) => setServices(prev => prev.filter(s => s.id !== id));
  const updateService = (id: number, field: "name" | "sla", val: string) =>
    setServices(prev => prev.map(s => s.id === id ? { ...s, [field]: val } : s));

  const copyTable = () => {
    const lines = ["Period\tAllowed Downtime"];
    rows.forEach(r => lines.push(`${r.label}\t${fmtMinutes(r.downtime)}`));
    navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const tierColor = (pct: number) => {
    if (pct >= 99.999) return "text-primary";
    if (pct >= 99.99)  return "text-cyan-400";
    if (pct >= 99.9)   return "text-green-400";
    if (pct >= 99)     return "text-yellow-400";
    return "text-red-400";
  };

  return (
    <>
      <SiteMeta
        title="SLA & Uptime Calculator — Downtime Budget by Tier | Kojie.works"
        description="Convert any SLA percentage to downtime in minutes, hours, and days per day/week/month/year. Multi-service SLA compounding and error budget. Part of the commercially licensed calculator bundle."
        canonical="/sla-uptime"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-10">
        {/* Header */}
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 uppercase tracking-widest mb-3">
            <Shield className="w-4 h-4" /> Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground mb-3">
            SLA &amp; Uptime Calculator
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Convert any uptime SLA percentage into concrete downtime budgets — per day, week, month, quarter, and year.
            Chain multiple service SLAs to find your composite availability. Part of the commercially licensed calculator bundle.
          </p>
        </div>

        {/* Single SLA calculator */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-5">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Single Service SLA</h2>

          {/* Preset chips */}
          <div className="flex flex-wrap gap-2">
            {NINES.map(n => (
              <button
                key={n.pct}
                onClick={() => setSla(String(n.pct))}
                className={`px-3 py-1 rounded-full text-xs font-mono border transition-all ${
                  parseFloat(sla) === n.pct
                    ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300"
                    : "bg-card border-border text-muted-foreground hover:border-cyan-500/40 hover:text-foreground"
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-background border border-border rounded-lg px-4 py-2.5 w-48">
              <input
                type="number"
                min={0}
                max={100}
                step={0.001}
                value={sla}
                onChange={e => setSla(e.target.value)}
                className="bg-transparent text-lg font-mono font-bold text-foreground w-full outline-none"
              />
              <span className="text-muted-foreground font-mono">%</span>
            </div>
            <span className={`text-2xl font-display font-bold ${tierColor(pct)}`}>{pct}% uptime</span>
          </div>

          {/* Downtime table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left pb-2">Period</th>
                  <th className="text-right pb-2">Allowed Downtime</th>
                  <th className="text-right pb-2">In Minutes</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.label} className="border-b border-border/40 hover:bg-muted/20">
                    <td className="py-2.5 font-medium text-foreground">{r.label}</td>
                    <td className="py-2.5 text-right font-mono font-bold text-cyan-400">{fmtMinutes(r.downtime)}</td>
                    <td className="py-2.5 text-right text-muted-foreground font-mono">{r.downtime.toFixed(2)} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            onClick={copyTable}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
            {copied ? "Copied!" : "Copy table"}
          </button>
        </div>

        {/* Multi-service compounding */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">
              Multi-Service SLA Compounding
            </h2>
            <button
              onClick={addService}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-mono hover:bg-cyan-500/20 transition-all"
            >
              <Plus className="w-3 h-3" /> Add Service
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Composite uptime = product of all individual SLAs. Two 99.9% services together are only 99.8% available.
          </p>

          <div className="space-y-2">
            {services.map(s => (
              <div key={s.id} className="flex items-center gap-3">
                <input
                  value={s.name}
                  onChange={e => updateService(s.id, "name", e.target.value)}
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground outline-none focus:border-cyan-500/50"
                  placeholder="Service name"
                />
                <div className="flex items-center gap-1.5 bg-background border border-border rounded-lg px-3 py-2 w-32">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.001}
                    value={s.sla}
                    onChange={e => updateService(s.id, "sla", e.target.value)}
                    className="bg-transparent font-mono text-sm text-foreground w-full outline-none"
                  />
                  <span className="text-muted-foreground text-xs">%</span>
                </div>
                <button
                  onClick={() => removeService(s.id)}
                  className="p-2 text-muted-foreground hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Composite result */}
          <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 p-4">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-mono text-cyan-400 uppercase tracking-wider">Composite SLA</span>
            </div>
            <div className={`text-3xl font-display font-bold mb-3 ${tierColor(compounded)}`}>
              {compounded.toFixed(4)}%
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground border-b border-border/40">
                    <th className="text-left pb-1.5">Period</th>
                    <th className="text-right pb-1.5">Composite Downtime</th>
                  </tr>
                </thead>
                <tbody>
                  {compoundedRows.map(r => (
                    <tr key={r.label} className="border-b border-border/20">
                      <td className="py-1.5 text-foreground">{r.label}</td>
                      <td className="py-1.5 text-right font-mono text-cyan-400">{fmtMinutes(r.downtime)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Reference table */}
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider mb-4">
            SLA Tier Reference
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left pb-2">Tier</th>
                  <th className="text-right pb-2">Uptime %</th>
                  <th className="text-right pb-2">Down/Month</th>
                  <th className="text-right pb-2">Down/Year</th>
                </tr>
              </thead>
              <tbody>
                {NINES.map(n => {
                  const d = n.pct / 100;
                  const monthly = 43800 * (1 - d);
                  const yearly = 525600 * (1 - d);
                  return (
                    <tr key={n.pct} className="border-b border-border/40 hover:bg-muted/20">
                      <td className="py-2 font-medium text-foreground">{n.label}</td>
                      <td className={`py-2 text-right font-mono font-bold ${tierColor(n.pct)}`}>{n.pct}%</td>
                      <td className="py-2 text-right text-muted-foreground font-mono">{fmtMinutes(monthly)}</td>
                      <td className="py-2 text-right text-muted-foreground font-mono">{fmtMinutes(yearly)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* AEO FAQ */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">FAQ — Frequently Asked</h2>
          {[
            { q: "What does 99.9% uptime mean in minutes per month?", a: "99.9% SLA allows 43.8 minutes of downtime per month (43,800 min × 0.001). This is the \"three nines\" tier common in cloud SLAs." },
            { q: "What is five nines uptime?", a: "Five nines (99.999%) allows only 5.26 minutes of downtime per year — about 0.44 minutes per month. It requires active-active redundancy and automated failover." },
            { q: "How do you calculate composite SLA for multiple services?", a: "Multiply each individual availability fraction together. Two 99.9% services = 0.999 × 0.999 = 99.8% composite. Three services = 99.7%. Each dependency erodes the total." },
            { q: "What is an error budget?", a: "An error budget is the maximum downtime allowed by your SLA. SRE teams treat it as a budget to spend on deployments and experiments — when the budget is exhausted, deployments freeze until the next period." },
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
