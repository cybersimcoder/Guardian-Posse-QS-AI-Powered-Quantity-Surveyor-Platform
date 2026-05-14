import { useState, useMemo } from "react";
import { Plus, Trash2, Printer, ClipboardList, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}hazop-worksheet`;

// IEC 61882 guidewords
const GUIDEWORDS = [
  "No / Not", "Less", "More", "Reverse", "As Well As", "Part Of", "Other Than",
  "Early", "Late", "Before", "After",
];

// Standard process parameters
const PARAMETERS = [
  "Flow", "Pressure", "Temperature", "Level", "Composition",
  "Phase", "Viscosity", "Reaction", "Instrumentation", "Utilities",
  "Sequence / Timing", "Drainage / Venting", "Maintenance", "Start-up", "Shutdown",
];

// Auto-deviation label from guideword + parameter
function makeDeviation(gw: string, param: string): string {
  const g = gw.split(" ")[0];
  if (g === "No" || g === "Not") return `No ${param}`;
  if (g === "Less") return `Low ${param}`;
  if (g === "More") return `High ${param}`;
  if (g === "Reverse") return `Reverse ${param}`;
  if (g === "As") return `${param} + Contaminant`;
  if (g === "Part") return `Partial ${param}`;
  if (g === "Other") return `Wrong ${param}`;
  if (g === "Early") return `Early ${param}`;
  if (g === "Late") return `Late ${param}`;
  return `${gw} ${param}`;
}

interface Deviation {
  id: string;
  parameter: string;
  guideword: string;
  deviation: string;
  cause: string;
  consequence: string;
  safeguards: string;
  severity: number;
  likelihood: number;
  action: string;
  actionParty: string;
  targetDate: string;
}

const RISK_SCORE = (s: number, l: number) => s * l;

function riskLevel(score: number): { label: string; bg: string; text: string; border: string } {
  if (score >= 15) return { label: "CRITICAL", bg: "bg-red-500/15",    text: "text-red-400",    border: "border-red-500/40" };
  if (score >= 9)  return { label: "HIGH",     bg: "bg-orange-500/15", text: "text-orange-400", border: "border-orange-500/40" };
  if (score >= 4)  return { label: "MEDIUM",   bg: "bg-amber-500/15",  text: "text-amber-400",  border: "border-amber-500/40" };
  return             { label: "LOW",      bg: "bg-green-500/10",  text: "text-green-400",  border: "border-green-500/30" };
}

const emptyForm = (): Omit<Deviation, "id"> => ({
  parameter: "Flow", guideword: "No / Not", deviation: "No Flow",
  cause: "", consequence: "", safeguards: "",
  severity: 3, likelihood: 3,
  action: "", actionParty: "", targetDate: "",
});

let uid = 1;

export default function HazopWorksheet() {
  const [nodeName,     setNodeName]     = useState("");
  const [pidRef,       setPidRef]       = useState("");
  const [designIntent, setDesignIntent] = useState("");
  const [studyLeader,  setStudyLeader]  = useState("");
  const [studyDate,    setStudyDate]    = useState(() => new Date().toISOString().slice(0, 10));

  const [deviations, setDeviations] = useState<Deviation[]>([]);
  const [form,       setForm]       = useState(emptyForm());
  const [showForm,   setShowForm]   = useState(false);
  const [editId,     setEditId]     = useState<string | null>(null);
  const [showInfo,   setShowInfo]   = useState(false);

  function updateFormField<K extends keyof typeof form>(key: K, val: (typeof form)[K]) {
    setForm(f => {
      const next = { ...f, [key]: val };
      if (key === "guideword" || key === "parameter") {
        next.deviation = makeDeviation(
          key === "guideword" ? (val as string) : f.guideword,
          key === "parameter" ? (val as string) : f.parameter,
        );
      }
      return next;
    });
  }

  function save() {
    if (!form.cause.trim() || !form.consequence.trim()) return;
    if (editId) {
      setDeviations(d => d.map(x => x.id === editId ? { ...form, id: editId } : x));
      setEditId(null);
    } else {
      setDeviations(d => [...d, { ...form, id: String(uid++) }]);
    }
    setForm(emptyForm());
    setShowForm(false);
  }

  function startEdit(d: Deviation) {
    const { id, ...rest } = d;
    setForm(rest);
    setEditId(id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function remove(id: string) {
    setDeviations(d => d.filter(x => x.id !== id));
  }

  const stats = useMemo(() => {
    const byLevel = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    deviations.forEach(d => { byLevel[riskLevel(RISK_SCORE(d.severity, d.likelihood)).label as keyof typeof byLevel]++; });
    return byLevel;
  }, [deviations]);

  const ScoreCell = ({ s, l }: { s: number; l: number }) => {
    const score = RISK_SCORE(s, l);
    const rl = riskLevel(score);
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-bold border ${rl.bg} ${rl.text} ${rl.border}`}>
        {score} · {rl.label}
      </span>
    );
  };

  return (
    <>
      <SiteMeta
        title="HAZOP Deviation Worksheet — IEC 61882 | Kojie.works"
        description="Build structured HAZOP worksheets for oil and gas / process industry risk identification. Guideword × parameter deviation matrix, severity × likelihood scoring, action tracking."
        canonical={canonical}
      />

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 print:p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
              <ClipboardList className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">HAZOP Deviation Worksheet</h1>
              <p className="text-xs text-muted-foreground">IEC 61882 · Guideword × Parameter matrix · Severity × Likelihood risk ranking</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowInfo(i => !i)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors">
              <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "What is HAZOP?"}
            </button>
            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors">
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        </div>

        {/* Info callout */}
        {showInfo && (
          <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-muted-foreground leading-relaxed print:hidden">
            <strong className="text-blue-400">HAZOP (Hazard and Operability Study)</strong> is the industry-standard structured brainstorming technique for identifying process hazards in oil &amp; gas, petrochemical, and process facilities. Per <strong className="text-foreground">IEC 61882</strong>, a multidisciplinary team systematically applies guidewords (No, More, Less, Reverse…) to process parameters (Flow, Pressure, Temperature…) to generate plausible deviations from design intent. Each deviation is evaluated for its causes, consequences, and existing safeguards. Risk is scored Severity × Likelihood (5×5 matrix). Actions are assigned to close gaps. HAZOP findings feed directly into LOPA (quantitative risk reduction verification) and bow-tie analysis.
          </div>
        )}

        {/* Study Node Info */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Study Node Information</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: "Node / Equipment Name", value: nodeName, set: setNodeName, ph: "e.g. Crude Oil Charge Pump P-101" },
              { label: "P&ID Reference", value: pidRef, set: setPidRef, ph: "e.g. P-101-ME-001 Rev B" },
              { label: "Design Intent", value: designIntent, set: setDesignIntent, ph: "e.g. Transfer crude from T-01 to distillation feed at 50 m³/hr" },
              { label: "Study Leader", value: studyLeader, set: setStudyLeader, ph: "e.g. J. Collins" },
              { label: "Study Date", value: studyDate, set: setStudyDate, type: "date" },
            ].map(f => (
              <div key={f.label} className={f.label === "Design Intent" ? "sm:col-span-2 lg:col-span-1" : ""}>
                <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{f.label}</label>
                <input
                  type={(f as any).type ?? "text"}
                  value={f.value}
                  onChange={e => f.set(e.target.value)}
                  placeholder={(f as any).ph ?? ""}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Risk summary strip */}
        {deviations.length > 0 && (
          <div className="grid grid-cols-4 gap-3">
            {(["CRITICAL","HIGH","MEDIUM","LOW"] as const).map(lvl => {
              const rl = riskLevel(lvl === "CRITICAL" ? 25 : lvl === "HIGH" ? 12 : lvl === "MEDIUM" ? 6 : 1);
              return (
                <div key={lvl} className={`p-3 rounded-lg border ${rl.bg} ${rl.border} text-center`}>
                  <p className={`text-lg font-bold font-mono ${rl.text}`}>{stats[lvl]}</p>
                  <p className={`text-[13px] font-mono uppercase tracking-wider ${rl.text}/70`}>{lvl}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Deviation Form */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            onClick={() => { setShowForm(s => !s); setEditId(null); setForm(emptyForm()); }}
            className="w-full flex items-center justify-between p-4 hover:bg-muted/10 transition-colors print:hidden"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Plus className="w-4 h-4 text-orange-400" />
              {editId ? "Edit Deviation" : "Add Deviation"}
            </span>
            {showForm ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {showForm && (
            <div className="border-t border-border p-5 space-y-4">
              {/* Guideword + Parameter row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Guideword</label>
                  <select value={form.guideword} onChange={e => updateFormField("guideword", e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                    {GUIDEWORDS.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Parameter</label>
                  <select value={form.parameter} onChange={e => updateFormField("parameter", e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                    {PARAMETERS.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Deviation (auto)</label>
                  <input value={form.deviation} onChange={e => setForm(f => ({ ...f, deviation: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
                </div>
              </div>

              {/* Cause / Consequence / Safeguards */}
              {(["cause","consequence","safeguards"] as const).map(field => (
                <div key={field}>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{field}</label>
                  <textarea
                    value={form[field]}
                    onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))}
                    rows={2}
                    placeholder={
                      field === "cause" ? "e.g. Control valve CV-101 fails closed, pump cavitation" :
                      field === "consequence" ? "e.g. Downstream vessel runs dry, overheat, fire hazard" :
                      "e.g. Low-flow alarm FAL-101, BPCS, ESD valve XV-101"
                    }
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-ring resize-none"
                  />
                </div>
              ))}

              {/* Severity × Likelihood */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Severity (1–5)</label>
                  <select value={form.severity} onChange={e => setForm(f => ({ ...f, severity: +e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                    {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} — {["Negligible","Minor","Moderate","Major","Catastrophic"][n-1]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Likelihood (1–5)</label>
                  <select value={form.likelihood} onChange={e => setForm(f => ({ ...f, likelihood: +e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                    {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} — {["Rare","Unlikely","Possible","Likely","Almost Certain"][n-1]}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Risk Score</p>
                  <ScoreCell s={form.severity} l={form.likelihood} />
                </div>
              </div>

              {/* Action */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Recommended Action</label>
                  <textarea value={form.action} onChange={e => setForm(f => ({ ...f, action: e.target.value }))}
                    rows={2} placeholder="e.g. Install low-flow trip on FIC-101 with SIL 1 rating"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
                </div>
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Action Party</label>
                  <input value={form.actionParty} onChange={e => setForm(f => ({ ...f, actionParty: e.target.value }))}
                    placeholder="e.g. Process Safety Eng."
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-ring" />
                </div>
                <div>
                  <label className="block text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Target Date</label>
                  <input type="date" value={form.targetDate} onChange={e => setForm(f => ({ ...f, targetDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button onClick={save}
                  className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors">
                  {editId ? "Update Deviation" : "Add to Worksheet"}
                </button>
                <button onClick={() => { setShowForm(false); setEditId(null); setForm(emptyForm()); }}
                  className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Deviation Table */}
        {deviations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center">
            <ClipboardList className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No deviations recorded yet.</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Fill in the node information above, then click "Add Deviation" to begin.</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden">
            {/* Print header */}
            <div className="hidden print:block p-4 border-b border-border">
              <h2 className="text-base font-bold">HAZOP Worksheet — {nodeName || "Unnamed Node"}</h2>
              <div className="flex gap-6 text-xs text-muted-foreground mt-1">
                {pidRef && <span>P&ID: {pidRef}</span>}
                {studyLeader && <span>Leader: {studyLeader}</span>}
                <span>Date: {studyDate}</span>
              </div>
              {designIntent && <p className="text-xs text-muted-foreground mt-1">Intent: {designIntent}</p>}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/10">
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium w-6">#</th>
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium">Deviation</th>
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium">Cause</th>
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium">Consequence</th>
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium">Safeguards</th>
                    <th className="text-center px-3 py-2.5 text-muted-foreground font-medium w-28">Risk</th>
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium">Action</th>
                    <th className="text-left px-3 py-2.5 text-muted-foreground font-medium w-24">Party / Date</th>
                    <th className="px-3 py-2.5 print:hidden w-8" />
                  </tr>
                </thead>
                <tbody>
                  {deviations.map((d, i) => {
                    const score = RISK_SCORE(d.severity, d.likelihood);
                    const rl = riskLevel(score);
                    return (
                      <tr key={d.id} className={`border-b border-border/30 hover:bg-muted/5 ${rl.bg}/30`}>
                        <td className="px-3 py-2 text-muted-foreground font-mono">{i + 1}</td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-foreground">{d.deviation}</p>
                          <p className="text-muted-foreground/60">{d.guideword} · {d.parameter}</p>
                        </td>
                        <td className="px-3 py-2 text-foreground/80 max-w-[160px]">{d.cause || "—"}</td>
                        <td className="px-3 py-2 text-foreground/80 max-w-[160px]">{d.consequence || "—"}</td>
                        <td className="px-3 py-2 text-foreground/80 max-w-[160px]">{d.safeguards || "—"}</td>
                        <td className="px-3 py-2 text-center">
                          <div className={`inline-flex flex-col items-center gap-0.5 px-2 py-1 rounded border ${rl.bg} ${rl.border}`}>
                            <span className={`text-base font-bold font-mono leading-none ${rl.text}`}>{score}</span>
                            <span className={`text-[13px] font-mono uppercase tracking-wider ${rl.text}/70`}>{rl.label}</span>
                          </div>
                          <p className="text-muted-foreground/50 mt-0.5">S{d.severity}×L{d.likelihood}</p>
                        </td>
                        <td className="px-3 py-2 text-foreground/80 max-w-[180px]">{d.action || "—"}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {d.actionParty && <p>{d.actionParty}</p>}
                          {d.targetDate && <p className="font-mono">{d.targetDate}</p>}
                        </td>
                        <td className="px-3 py-2 print:hidden">
                          <div className="flex flex-col gap-1">
                            <button onClick={() => startEdit(d)} className="text-[13px] text-blue-400 hover:text-blue-300">edit</button>
                            <button onClick={() => remove(d.id)} className="text-[13px] text-red-400 hover:text-red-300"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Risk Matrix legend */}
        <div className="rounded-xl border border-border bg-card p-5 print:hidden">
          <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-3">5×5 Risk Matrix — Severity × Likelihood</p>
          <div className="grid grid-cols-5 gap-1 max-w-xs">
            {[5,4,3,2,1].map(s =>
              [1,2,3,4,5].map(l => {
                const score = s * l;
                const rl = riskLevel(score);
                return (
                  <div key={`${s}${l}`} className={`aspect-square rounded flex items-center justify-center text-[13px] font-mono font-bold border ${rl.bg} ${rl.text} ${rl.border}`}>
                    {score}
                  </div>
                );
              })
            )}
          </div>
          <div className="flex gap-3 mt-3 flex-wrap">
            {[{ s: 25, l: "Critical ≥15" }, { s: 12, l: "High 9–14" }, { s: 6, l: "Medium 4–8" }, { s: 1, l: "Low 1–3" }].map(x => {
              const rl = riskLevel(x.s);
              return (
                <span key={x.l} className={`flex items-center gap-1.5 text-[13px] font-mono ${rl.text}`}>
                  <span className={`w-2.5 h-2.5 rounded-sm border ${rl.bg} ${rl.border}`} />
                  {x.l}
                </span>
              );
            })}
          </div>
          <div className="mt-3 flex items-start gap-2 p-3 rounded-lg border border-orange-500/20 bg-orange-500/5">
            <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 flex-shrink-0" />
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              HAZOP findings with HIGH or CRITICAL risk scores require a LOPA study to verify that the remaining independent protection layers provide adequate risk reduction to meet your tolerable risk frequency.
              </p>
              <div className="flex items-center gap-2 mt-2">
                <a href="/autospec/lopa"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-xs font-semibold text-orange-400 hover:bg-orange-500/20 transition-colors">
                  Run LOPA Calculator →
                </a>
                <a href="/bow-tie-analyzer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                  Build Bow-Tie →
                </a>
              </div>
              <p className="text-[13px] text-muted-foreground/60 mt-1 hidden">placeholder
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
