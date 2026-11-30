import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Activity, TrendingUp, TrendingDown, AlertTriangle,
  CheckCircle, Clock, Tag, ChevronRight, BarChart2,
  Plus, Trash2, X, Download,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}loop-performance-log`;
const LS_KEY = "kojie_loop_performance";

interface LoopCheck {
  id: string;
  tag: string;
  date: string;
  mode: "Auto" | "Manual" | "Cascade";
  sp: string;
  pv: string;
  op: string;
  technician: string;
  workOrder: string;
  tuningChanged: boolean;
  kp: string;
  ki: string;
  kd: string;
  oscillating: boolean;
  notes: string;
  createdAt: string;
}

const EMPTY: Omit<LoopCheck, "id" | "createdAt"> = {
  tag: "", date: new Date().toISOString().split("T")[0],
  mode: "Auto", sp: "", pv: "", op: "",
  technician: "", workOrder: "",
  tuningChanged: false, kp: "", ki: "", kd: "",
  oscillating: false, notes: "",
};

function load(): LoopCheck[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); } catch { return []; }
}
function save(d: LoopCheck[]) { localStorage.setItem(LS_KEY, JSON.stringify(d)); }

function errPct(sp: string, pv: string): number | null {
  const s = parseFloat(sp), p = parseFloat(pv);
  if (isNaN(s) || isNaN(p) || s === 0) return null;
  return parseFloat(((p - s) / s * 100).toFixed(2));
}

function exportCSV(rows: LoopCheck[]) {
  const headers = ["Tag","Date","Mode","SP","PV","Output%","Error%","Tuning Changed","Kp","Ki","Kd","Oscillating","Technician","Work Order","Notes"];
  const data = rows.map(r => {
    const ep = errPct(r.sp, r.pv);
    return [r.tag, r.date, r.mode, r.sp, r.pv, r.op, ep !== null ? ep : "",
      r.tuningChanged ? "Yes" : "No", r.kp, r.ki, r.kd,
      r.oscillating ? "Yes" : "No", r.technician, r.workOrder, r.notes
    ].map(v => `"${v}"`).join(",");
  });
  const blob = new Blob([[headers.join(","), ...data].join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "loop-performance-log.csv" });
  a.click();
}

export default function LoopPerformanceLog() {
  const [logs, setLogs] = useState<LoopCheck[]>(load);
  const [tab, setTab] = useState<"log" | "entry">("log");
  const [form, setForm] = useState({ ...EMPTY });
  const [deleting, setDeleting] = useState<string | null>(null);

  const f = <K extends keyof typeof EMPTY>(k: K, v: typeof EMPTY[K]) => setForm(p => ({ ...p, [k]: v }));

  const addLog = () => {
    if (!form.tag.trim()) return;
    const next: LoopCheck = { ...form, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    const updated = [next, ...logs];
    save(updated);
    setLogs(updated);
    setForm({ ...EMPTY });
    setTab("log");
  };

  const deleteLog = (id: string) => {
    const updated = logs.filter(l => l.id !== id);
    save(updated);
    setLogs(updated);
    setDeleting(null);
  };

  const needsTuning  = logs.filter(l => l.oscillating || l.tuningChanged);
  const autoCount    = logs.filter(l => l.mode === "Auto").length;
  const manualCount  = logs.filter(l => l.mode === "Manual").length;

  return (
    <>
      <SiteMeta
        title="Loop Performance Log — PID Loop Monitoring | Kojie Tools"
        description="Track PID loop performance for industrial process control. Log setpoint, PV, output, and error metrics. Spot oscillation, flag poorly performing loops, and audit tuning changes."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Loop Performance Log", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Activity className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Loop Performance Log</h1>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                INDUSTRIAL MAINTENANCE
              </span>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                LIVE
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              PID loop performance tracking for process maintenance teams. Record loop checks, flag oscillating or poorly-tuned loops, and build an audit trail of tuning changes.
            </p>
          </div>
        </div>

        {/* Summary KPIs */}
        {logs.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Total Checks",    value: logs.length,          color: "" },
              { label: "Auto Mode",       value: autoCount,            color: "text-emerald-400" },
              { label: "Manual Mode",     value: manualCount,          color: "text-yellow-400" },
              { label: "Needs Attention", value: needsTuning.length,   color: needsTuning.length > 0 ? "text-red-400" : "text-emerald-400" },
            ].map(k => (
              <div key={k.label} className="bg-card border border-border rounded-xl p-4 text-center">
                <p className={`text-2xl font-mono font-bold ${k.color || "text-foreground"}`}>{k.value}</p>
                <p className="text-xs text-muted-foreground mt-1">{k.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-1 bg-muted/30 rounded-xl p-1 w-fit">
            {[{ k: "log", label: "Performance Log" }, { k: "entry", label: "New Loop Check" }].map(t => (
              <button key={t.k} onClick={() => setTab(t.k as any)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${tab === t.k ? "bg-card border border-border text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>
          {logs.length > 0 && tab === "log" && (
            <button onClick={() => exportCSV(logs)}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-card border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          )}
        </div>

        {/* Log tab */}
        {tab === "log" && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-primary" />
                <h2 className="font-bold text-sm">Loop Checks</h2>
                <span className="text-[13px] font-mono text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded">{logs.length} records</span>
              </div>
            </div>

            {logs.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <BarChart2 className="w-10 h-10 mx-auto mb-3 opacity-25" />
                <p className="font-mono text-sm mb-1">No loop checks logged yet</p>
                <button onClick={() => setTab("entry")} className="text-xs text-primary hover:underline">Add your first loop check →</button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border bg-muted/20">
                      {["Tag", "Date", "Mode", "SP", "PV", "Out%", "Err%", "Oscillating", "Tuned?", "Technician", ""].map(h => (
                        <th key={h} className="text-left px-3 py-3 text-muted-foreground font-bold uppercase tracking-wider text-[13px] whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map(row => {
                      const ep = errPct(row.sp, row.pv);
                      return (
                        <tr key={row.id} className="border-b border-border/50 hover:bg-muted/10 transition-colors">
                          <td className="px-3 py-3 font-bold text-primary">{row.tag}</td>
                          <td className="px-3 py-3 text-foreground/70">{row.date}</td>
                          <td className="px-3 py-3">
                            <span className={`px-1.5 py-0.5 rounded text-[13px] font-bold ${row.mode === "Auto" ? "bg-emerald-500/10 text-emerald-400" : row.mode === "Cascade" ? "bg-blue-500/10 text-blue-400" : "bg-yellow-500/10 text-yellow-400"}`}>{row.mode}</span>
                          </td>
                          <td className="px-3 py-3 text-foreground/80">{row.sp || "—"}</td>
                          <td className="px-3 py-3 text-foreground/80">{row.pv || "—"}</td>
                          <td className="px-3 py-3 text-foreground/70">{row.op ? `${row.op}%` : "—"}</td>
                          <td className={`px-3 py-3 font-bold ${ep === null ? "text-muted-foreground" : Math.abs(ep) > 5 ? "text-red-400" : Math.abs(ep) > 2 ? "text-yellow-400" : "text-emerald-400"}`}>
                            {ep !== null ? `${ep > 0 ? "+" : ""}${ep}%` : "—"}
                          </td>
                          <td className="px-3 py-3">
                            {row.oscillating
                              ? <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                              : <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                          </td>
                          <td className="px-3 py-3">
                            {row.tuningChanged
                              ? <TrendingUp className="w-3.5 h-3.5 text-primary" />
                              : <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                          </td>
                          <td className="px-3 py-3 text-foreground/60">{row.technician || "—"}</td>
                          <td className="px-3 py-3">
                            {deleting === row.id ? (
                              <div className="flex items-center gap-1">
                                <button onClick={() => deleteLog(row.id)} className="text-[13px] text-red-400 hover:text-red-300 font-bold">DEL</button>
                                <button onClick={() => setDeleting(null)} className="text-[13px] text-muted-foreground">✕</button>
                              </div>
                            ) : (
                              <button onClick={() => setDeleting(row.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Entry tab */}
        {tab === "entry" && (
          <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
            <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider flex items-center gap-2">
              <Plus className="w-4 h-4" /> New Loop Check
            </h2>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { k: "tag"        as const, label: "Loop Tag *",      placeholder: "FIC-1201" },
                { k: "date"       as const, label: "Date",            placeholder: "2026-04-11", type: "date" },
                { k: "sp"         as const, label: "Setpoint (SP)",   placeholder: "280" },
                { k: "pv"         as const, label: "Process Value",   placeholder: "282" },
                { k: "op"         as const, label: "Output (%)",      placeholder: "58" },
                { k: "technician" as const, label: "Technician",      placeholder: "Name" },
                { k: "workOrder"  as const, label: "Work Order",      placeholder: "WO-12345" },
              ].map(({ k, label, placeholder, type }) => (
                <div key={k} className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                  <input type={type ?? "text"} value={form[k] as string} onChange={e => f(k, e.target.value)} placeholder={placeholder}
                    className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors" />
                </div>
              ))}
              <div className="space-y-1">
                <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Mode</label>
                <select value={form.mode} onChange={e => f("mode", e.target.value as any)}
                  className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                  {["Auto", "Manual", "Cascade"].map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.oscillating} onChange={e => f("oscillating", e.target.checked)}
                  className="w-4 h-4 accent-primary rounded" />
                <span className="text-sm text-foreground">Oscillating loop</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.tuningChanged} onChange={e => f("tuningChanged", e.target.checked)}
                  className="w-4 h-4 accent-primary rounded" />
                <span className="text-sm text-foreground">Tuning changed</span>
              </label>
            </div>

            {form.tuningChanged && (
              <div className="grid grid-cols-3 gap-4 bg-muted/20 rounded-xl p-4 border border-border">
                <p className="col-span-3 text-[13px] font-mono text-muted-foreground uppercase tracking-wider">New PID Parameters</p>
                {[
                  { k: "kp" as const, label: "Kp (Proportional)", placeholder: "1.5" },
                  { k: "ki" as const, label: "Ki (Integral)",      placeholder: "0.8" },
                  { k: "kd" as const, label: "Kd (Derivative)",    placeholder: "0.05" },
                ].map(({ k, label, placeholder }) => (
                  <div key={k} className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground">{label}</label>
                    <input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={placeholder}
                      className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors" />
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Notes / Observations</label>
              <textarea value={form.notes} onChange={e => f("notes", e.target.value)} rows={2}
                placeholder="Loop behaviour, alarm conditions, corrective actions taken…"
                className="w-full rounded-lg border border-border bg-background text-sm px-3 py-2 resize-none focus:outline-none focus:border-primary/60 transition-colors" />
            </div>

            <div className="flex gap-3">
              <button onClick={addLog} disabled={!form.tag.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-black text-sm font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <Plus className="w-4 h-4" /> Save Loop Check
              </button>
              <button onClick={() => { setTab("log"); setForm({ ...EMPTY }); }}
                className="px-4 py-2 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Related */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Control Loop Step Response → PID tuning from ζ and ωn", href: `${BASE}control-loop-response` },
              { label: "Loop Scaling → 4-20mA ↔ engineering units",             href: `${BASE}loop-scaling-calculator` },
              { label: "Loop Power Budget → compliance voltage + cable length",  href: `${BASE}loop-power-budget` },
            ].map(l => (
              <a key={l.label} href={l.href}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/8 border border-primary/15 text-primary text-xs font-medium hover:bg-primary/15 transition-colors">
                {l.label} <ChevronRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
