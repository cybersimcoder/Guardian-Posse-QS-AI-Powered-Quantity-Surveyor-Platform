import { useState } from "react";
import { Plus, Trash2, Printer, Shield, AlertTriangle, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}bow-tie-analyzer`;

type Severity = "Critical" | "High" | "Medium" | "Low";
const SEV_COLORS: Record<Severity, string> = {
  Critical: "border-red-500/60 bg-red-500/10 text-red-400",
  High:     "border-orange-500/60 bg-orange-500/10 text-orange-400",
  Medium:   "border-amber-500/60 bg-amber-500/10 text-amber-400",
  Low:      "border-green-500/60 bg-green-500/10 text-green-400",
};
const SEV_DOT: Record<Severity, string> = {
  Critical: "bg-red-400",
  High:     "bg-orange-400",
  Medium:   "bg-amber-400",
  Low:      "bg-green-400",
};

interface Barrier { id: string; label: string; type: "prevention" | "mitigation"; degraded?: boolean; pfd?: number; }

const PFD_OPTIONS: Array<{ label: string; value: number }> = [
  { label: "SIL 3 — 1×10⁻³", value: 0.001 },
  { label: "SIL 2 — 1×10⁻²", value: 0.01 },
  { label: "SIL 1 — 0.1",    value: 0.1   },
  { label: "BPCS — 0.5",     value: 0.5   },
  { label: "Procedure — 0.9", value: 0.9  },
];
function effectivePfd(barriers: Barrier[]): number | null {
  const active = barriers.filter(b => !b.degraded && b.pfd !== undefined);
  if (active.length === 0) return null;
  return active.reduce((p, b) => p * b.pfd!, 1);
}
function fmtPfd(v: number) { return v < 0.001 ? "≤1E-3" : v <= 0.01 ? "1E-2" : v.toFixed(1); }
interface Threat { id: string; label: string; barriers: Barrier[]; }
interface Consequence { id: string; label: string; severity: Severity; barriers: Barrier[]; }

let uid = 1;
function nid() { return String(uid++); }

const defaultState = () => ({
  topEvent: "Loss of Containment — Gas Release",
  threats: [
    { id: nid(), label: "Control valve CV-100 fails open", barriers: [
      { id: nid(), label: "BPCS high-pressure alarm PAH-100", type: "prevention" as const },
      { id: nid(), label: "HIPPS — SIL 2 trip on PAH-100A", type: "prevention" as const },
    ]},
    { id: nid(), label: "Pipe corrosion below minimum wall thickness", barriers: [
      { id: nid(), label: "Corrosion inhibitor injection CI-01", type: "prevention" as const },
      { id: nid(), label: "Annual UT wall-thickness inspection", type: "prevention" as const, degraded: true },
    ]},
  ] as Threat[],
  consequences: [
    { id: nid(), label: "Flash fire / explosion", severity: "Critical" as Severity, barriers: [
      { id: nid(), label: "Gas detectors & ESD trip", type: "mitigation" as const },
      { id: nid(), label: "Deluge system (manual backup)", type: "mitigation" as const },
    ]},
    { id: nid(), label: "Toxic H₂S exposure to personnel", severity: "High" as Severity, barriers: [
      { id: nid(), label: "H₂S monitors + SCBA evacuation plan", type: "mitigation" as const },
      { id: nid(), label: "Mustering & headcount procedure", type: "mitigation" as const },
    ]},
    { id: nid(), label: "Environmental spill", severity: "Medium" as Severity, barriers: [
      { id: nid(), label: "Bunded secondary containment", type: "mitigation" as const },
    ]},
  ] as Consequence[],
});

export default function BowTieAnalyzer() {
  const [state, setState] = useState(defaultState);
  const [showInfo, setShowInfo] = useState(false);
  const [addingThreat, setAddingThreat] = useState(false);
  const [addingConseq, setAddingConseq] = useState(false);
  const [newThreat, setNewThreat] = useState("");
  const [newConseq, setNewConseq] = useState({ label: "", severity: "High" as Severity });

  // Threat actions
  function addThreat() {
    if (!newThreat.trim()) return;
    setState(s => ({ ...s, threats: [...s.threats, { id: nid(), label: newThreat.trim(), barriers: [] }] }));
    setNewThreat(""); setAddingThreat(false);
  }
  function removeThreat(id: string) {
    setState(s => ({ ...s, threats: s.threats.filter(t => t.id !== id) }));
  }
  function addThreatBarrier(threatId: string, label: string) {
    if (!label.trim()) return;
    setState(s => ({ ...s, threats: s.threats.map(t => t.id === threatId
      ? { ...t, barriers: [...t.barriers, { id: nid(), label: label.trim(), type: "prevention" }] }
      : t) }));
  }
  function removeThreatBarrier(threatId: string, barrierId: string) {
    setState(s => ({ ...s, threats: s.threats.map(t => t.id === threatId
      ? { ...t, barriers: t.barriers.filter(b => b.id !== barrierId) }
      : t) }));
  }
  function toggleThreatBarrierDegraded(threatId: string, barrierId: string) {
    setState(s => ({ ...s, threats: s.threats.map(t => t.id === threatId
      ? { ...t, barriers: t.barriers.map(b => b.id === barrierId ? { ...b, degraded: !b.degraded } : b) }
      : t) }));
  }

  // Consequence actions
  function addConseq() {
    if (!newConseq.label.trim()) return;
    setState(s => ({ ...s, consequences: [...s.consequences, { id: nid(), label: newConseq.label.trim(), severity: newConseq.severity, barriers: [] }] }));
    setNewConseq({ label: "", severity: "High" }); setAddingConseq(false);
  }
  function removeConseq(id: string) {
    setState(s => ({ ...s, consequences: s.consequences.filter(c => c.id !== id) }));
  }
  function addConseqBarrier(conseqId: string, label: string) {
    if (!label.trim()) return;
    setState(s => ({ ...s, consequences: s.consequences.map(c => c.id === conseqId
      ? { ...c, barriers: [...c.barriers, { id: nid(), label: label.trim(), type: "mitigation" }] }
      : c) }));
  }
  function removeConseqBarrier(conseqId: string, barrierId: string) {
    setState(s => ({ ...s, consequences: s.consequences.map(c => c.id === conseqId
      ? { ...c, barriers: c.barriers.filter(b => b.id !== barrierId) }
      : c) }));
  }
  function toggleConseqBarrierDegraded(conseqId: string, barrierId: string) {
    setState(s => ({ ...s, consequences: s.consequences.map(c => c.id === conseqId
      ? { ...c, barriers: c.barriers.map(b => b.id === barrierId ? { ...b, degraded: !b.degraded } : b) }
      : c) }));
  }
  function setThreatBarrierPfd(threatId: string, barrierId: string, pfd: number | undefined) {
    setState(s => ({ ...s, threats: s.threats.map(t => t.id === threatId
      ? { ...t, barriers: t.barriers.map(b => b.id === barrierId ? { ...b, pfd } : b) }
      : t) }));
  }
  function setConseqBarrierPfd(conseqId: string, barrierId: string, pfd: number | undefined) {
    setState(s => ({ ...s, consequences: s.consequences.map(c => c.id === conseqId
      ? { ...c, barriers: c.barriers.map(b => b.id === barrierId ? { ...b, pfd } : b) }
      : c) }));
  }

  const ThreatBarrierInput = ({ threatId }: { threatId: string }) => {
    const [val, setVal] = useState("");
    return (
      <div className="flex gap-1.5 mt-1 print:hidden">
        <input value={val} onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { addThreatBarrier(threatId, val); setVal(""); }}}
          placeholder="Add prevention barrier…"
          className="flex-1 px-2 py-1 text-xs rounded border border-border bg-background text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-ring" />
        <button onClick={() => { addThreatBarrier(threatId, val); setVal(""); }}
          className="px-2 py-1 rounded bg-blue-500/20 border border-blue-500/30 text-blue-400 text-xs hover:bg-blue-500/30 transition-colors">
          <Plus className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const ConseqBarrierInput = ({ conseqId }: { conseqId: string }) => {
    const [val, setVal] = useState("");
    return (
      <div className="flex gap-1.5 mt-1 print:hidden">
        <input value={val} onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { addConseqBarrier(conseqId, val); setVal(""); }}}
          placeholder="Add mitigation barrier…"
          className="flex-1 px-2 py-1 text-xs rounded border border-border bg-background text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-ring" />
        <button onClick={() => { addConseqBarrier(conseqId, val); setVal(""); }}
          className="px-2 py-1 rounded bg-orange-500/20 border border-orange-500/30 text-orange-400 text-xs hover:bg-orange-500/30 transition-colors">
          <Plus className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const degradedCount = [
    ...state.threats.flatMap(t => t.barriers),
    ...state.consequences.flatMap(c => c.barriers),
  ].filter(b => b.degraded).length;

  return (
    <>
      <SiteMeta
        title="Bow-Tie Risk Analyzer — O&G Process Safety | Kojie.works"
        description="Build professional bow-tie risk diagrams for oil and gas process safety. Map threats, prevention barriers, top events, consequences, and mitigation barriers. Identify degraded defences."
        canonical={canonical}
      />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 print:p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
              <Shield className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Bow-Tie Risk Analyzer</h1>
              <p className="text-xs text-muted-foreground">Threats → Prevention Barriers → Top Event → Mitigation Barriers → Consequences</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowInfo(i => !i)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors">
              <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "About Bow-Tie"}
            </button>
            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors">
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        </div>

        {showInfo && (
          <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-muted-foreground leading-relaxed print:hidden">
            <strong className="text-blue-400">Bow-Tie Analysis</strong> is a risk visualisation method widely used in oil &amp; gas, offshore, and chemical industries. It places the <em>top event</em> (the hazardous event — e.g. loss of containment) at the centre. On the <strong className="text-foreground">left</strong> are <em>threats</em> (causes that could lead to the top event), each with <em>prevention barriers</em> that block escalation. On the <strong className="text-foreground">right</strong> are <em>consequences</em> (outcomes after the top event), each with <em>mitigation barriers</em> that limit severity. Degraded barriers (shown in amber) are known to be weakened or unreliable and require priority remediation. Bow-tie findings often originate from HAZOP worksheets and feed into LOPA studies for quantitative verification.
          </div>
        )}

        {degradedCount > 0 && (
          <div className="flex items-center gap-2.5 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <p className="text-xs text-amber-300">
              <strong>{degradedCount} degraded barrier{degradedCount > 1 ? "s" : ""}</strong> identified — these represent known weaknesses in your defences. Priority remediation required before these scenarios are considered adequately controlled.
            </p>
          </div>
        )}

        {/* Top event editor */}
        <div className="flex items-center gap-3">
          <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider whitespace-nowrap">Top Event</label>
          <input value={state.topEvent} onChange={e => setState(s => ({ ...s, topEvent: e.target.value }))}
            className="flex-1 px-4 py-2 rounded-xl border-2 border-orange-500/40 bg-orange-500/5 text-sm font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-orange-500/50 text-center" />
        </div>

        {/* Main bow-tie layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-4 items-start">

          {/* LEFT — Threats */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-mono text-blue-400 uppercase tracking-wider">Threats (Causes)</p>
              <button onClick={() => setAddingThreat(a => !a)} className="flex items-center gap-1 text-[13px] text-blue-400 hover:text-blue-300 transition-colors print:hidden">
                <Plus className="w-3 h-3" /> Add threat
              </button>
            </div>

            {addingThreat && (
              <div className="flex gap-2 print:hidden">
                <input value={newThreat} onChange={e => setNewThreat(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && addThreat()}
                  placeholder="e.g. Pump seal failure…"
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-blue-500/30 bg-background text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-blue-500/50" />
                <button onClick={addThreat} className="px-3 py-1.5 rounded-lg bg-blue-500/20 border border-blue-500/30 text-blue-400 text-xs hover:bg-blue-500/30 transition-colors">Add</button>
                <button onClick={() => setAddingThreat(false)} className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground transition-colors">×</button>
              </div>
            )}

            {state.threats.map(threat => (
              <div key={threat.id} className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground leading-snug">{threat.label}</p>
                  <button onClick={() => removeThreat(threat.id)} className="text-muted-foreground/40 hover:text-red-400 transition-colors print:hidden flex-shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Prevention barriers */}
                <div className="space-y-1 pl-1 border-l-2 border-blue-500/30">
                  {threat.barriers.length === 0 && (
                    <p className="text-[13px] text-muted-foreground/50 italic">No prevention barriers — high risk of escalation</p>
                  )}
                  {threat.barriers.map(b => (
                    <div key={b.id} className={`flex items-center gap-2 rounded px-2 py-1 border ${b.degraded ? "border-amber-500/40 bg-amber-500/10" : "border-blue-500/20 bg-blue-500/5"}`}>
                      <Shield className={`w-3 h-3 flex-shrink-0 ${b.degraded ? "text-amber-400" : "text-blue-400"}`} />
                      <span className={`text-[13px] flex-1 ${b.degraded ? "text-amber-300" : "text-foreground/80"}`}>{b.label}</span>
                      {b.pfd !== undefined && !b.degraded && <span className="text-[13px] font-mono text-blue-300/70 border border-blue-500/20 rounded px-1">PFD {fmtPfd(b.pfd)}</span>}
                      {b.degraded && <span className="text-[13px] font-mono uppercase tracking-wider text-amber-400 border border-amber-500/40 rounded px-1">degraded</span>}
                      <select value={b.pfd !== undefined ? b.pfd : ""} title="Assign ISA-84 PFD credit"
                        onChange={e => setThreatBarrierPfd(threat.id, b.id, e.target.value === "" ? undefined : Number(e.target.value))}
                        className="text-[13px] font-mono bg-background border border-border rounded px-1 py-0.5 text-muted-foreground focus:outline-none print:hidden max-w-[8rem]">
                        <option value="">PFD…</option>
                        {PFD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <button onClick={() => toggleThreatBarrierDegraded(threat.id, b.id)} title="Toggle degraded" className="text-[13px] text-muted-foreground/40 hover:text-amber-400 transition-colors print:hidden">⚠</button>
                      <button onClick={() => removeThreatBarrier(threat.id, b.id)} className="text-muted-foreground/30 hover:text-red-400 transition-colors print:hidden"><Trash2 className="w-2.5 h-2.5" /></button>
                    </div>
                  ))}
                  <ThreatBarrierInput threatId={threat.id} />
                </div>
              </div>
            ))}
          </div>

          {/* CENTER — Top Event */}
          <div className="flex items-center justify-center py-4 lg:py-0">
            <div className="w-36 h-36 lg:w-44 lg:h-44 rounded-full border-4 border-orange-500/60 bg-orange-500/10 flex flex-col items-center justify-center text-center p-3 shadow-lg shadow-orange-500/10">
              <AlertTriangle className="w-6 h-6 text-orange-400 mb-1" />
              <p className="text-[13px] font-mono text-orange-400/70 uppercase tracking-wider">Top Event</p>
              <p className="text-xs font-bold text-foreground leading-tight mt-0.5">{state.topEvent}</p>
            </div>
          </div>

          {/* RIGHT — Consequences */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-mono text-orange-400 uppercase tracking-wider">Consequences</p>
              <button onClick={() => setAddingConseq(a => !a)} className="flex items-center gap-1 text-[13px] text-orange-400 hover:text-orange-300 transition-colors print:hidden">
                <Plus className="w-3 h-3" /> Add consequence
              </button>
            </div>

            {addingConseq && (
              <div className="space-y-2 print:hidden">
                <div className="flex gap-2">
                  <input value={newConseq.label} onChange={e => setNewConseq(c => ({ ...c, label: e.target.value }))}
                    onKeyDown={e => e.key === "Enter" && addConseq()}
                    placeholder="e.g. Environmental spill…"
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-orange-500/30 bg-background text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-orange-500/50" />
                  <select value={newConseq.severity} onChange={e => setNewConseq(c => ({ ...c, severity: e.target.value as Severity }))}
                    className="px-2 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                    {(["Critical","High","Medium","Low"] as Severity[]).map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button onClick={addConseq} className="px-3 py-1.5 rounded-lg bg-orange-500/20 border border-orange-500/30 text-orange-400 text-xs hover:bg-orange-500/30 transition-colors">Add</button>
                  <button onClick={() => setAddingConseq(false)} className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground transition-colors">×</button>
                </div>
              </div>
            )}

            {state.consequences.map(conseq => (
              <div key={conseq.id} className={`rounded-xl border p-4 space-y-2 ${SEV_COLORS[conseq.severity]}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SEV_DOT[conseq.severity]}`} />
                    <div>
                      <p className="text-xs font-semibold text-foreground leading-snug">{conseq.label}</p>
                      <p className={`text-[13px] font-mono uppercase tracking-wider ${SEV_COLORS[conseq.severity].split(" ")[2]}`}>{conseq.severity}</p>
                    </div>
                  </div>
                  <button onClick={() => removeConseq(conseq.id)} className="text-muted-foreground/40 hover:text-red-400 transition-colors print:hidden flex-shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Mitigation barriers */}
                <div className="space-y-1 pl-1 border-l-2 border-current/20">
                  {conseq.barriers.length === 0 && (
                    <p className="text-[13px] text-muted-foreground/50 italic">No mitigation barriers — uncontrolled consequence</p>
                  )}
                  {conseq.barriers.map(b => (
                    <div key={b.id} className={`flex items-center gap-2 rounded px-2 py-1 border ${b.degraded ? "border-amber-500/40 bg-amber-500/10" : "border-current/10 bg-current/5"}`}>
                      <Shield className={`w-3 h-3 flex-shrink-0 ${b.degraded ? "text-amber-400" : "text-orange-400"}`} />
                      <span className={`text-[13px] flex-1 ${b.degraded ? "text-amber-300" : "text-foreground/80"}`}>{b.label}</span>
                      {b.pfd !== undefined && !b.degraded && <span className="text-[13px] font-mono text-orange-300/70 border border-orange-500/20 rounded px-1">PFD {fmtPfd(b.pfd)}</span>}
                      {b.degraded && <span className="text-[13px] font-mono uppercase tracking-wider text-amber-400 border border-amber-500/40 rounded px-1">degraded</span>}
                      <select value={b.pfd !== undefined ? b.pfd : ""} title="Assign ISA-84 PFD credit"
                        onChange={e => setConseqBarrierPfd(conseq.id, b.id, e.target.value === "" ? undefined : Number(e.target.value))}
                        className="text-[13px] font-mono bg-background border border-border rounded px-1 py-0.5 text-muted-foreground focus:outline-none print:hidden max-w-[8rem]">
                        <option value="">PFD…</option>
                        {PFD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <button onClick={() => toggleConseqBarrierDegraded(conseq.id, b.id)} title="Toggle degraded" className="text-[13px] text-muted-foreground/40 hover:text-amber-400 transition-colors print:hidden">⚠</button>
                      <button onClick={() => removeConseqBarrier(conseq.id, b.id)} className="text-muted-foreground/30 hover:text-red-400 transition-colors print:hidden"><Trash2 className="w-2.5 h-2.5" /></button>
                    </div>
                  ))}
                  <ConseqBarrierInput conseqId={conseq.id} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary table */}
        {(state.threats.length > 0 || state.consequences.length > 0) && (
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Defence-in-Depth Summary</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Threats", value: state.threats.length, sub: "identified causal pathways", color: "text-blue-400" },
                { label: "Prevention Barriers", value: state.threats.flatMap(t => t.barriers).length, sub: `${state.threats.flatMap(t => t.barriers).filter(b => b.degraded).length} degraded`, color: "text-blue-400" },
                { label: "Consequences", value: state.consequences.length, sub: state.consequences.filter(c => c.severity === "Critical").length + " Critical", color: "text-orange-400" },
                { label: "Mitigation Barriers", value: state.consequences.flatMap(c => c.barriers).length, sub: `${state.consequences.flatMap(c => c.barriers).filter(b => b.degraded).length} degraded`, color: "text-orange-400" },
              ].map(s => (
                <div key={s.label} className="p-3 rounded-lg border border-border bg-background/40 text-center">
                  <p className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</p>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mt-0.5">{s.label}</p>
                  <p className="text-[13px] text-muted-foreground/60">{s.sub}</p>
                </div>
              ))}
            </div>
            {/* Quantified Risk Reduction — ISA-84 / IEC 61511 */}
            {(state.threats.some(t => t.barriers.some(b => b.pfd !== undefined)) ||
              state.consequences.some(c => c.barriers.some(b => b.pfd !== undefined))) && (
              <div className="space-y-2">
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Quantified Risk Reduction — ISA-84 / IEC 61511</p>
                {state.threats.map(threat => {
                  const pfd = effectivePfd(threat.barriers);
                  if (pfd === null) return null;
                  const rrf = 1 / pfd;
                  const strength = pfd < 0.01 ? { label: "Strong (SIL 2+)", cls: "text-green-400" } : pfd < 0.1 ? { label: "Adequate (SIL 1)", cls: "text-amber-400" } : { label: "Weak — enhance barriers", cls: "text-red-400" };
                  return (
                    <div key={threat.id} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-blue-500/20 bg-blue-500/5">
                      <Shield className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                      <span className="text-[13px] flex-1 text-foreground/80 truncate">{threat.label}</span>
                      <span className="text-[13px] font-mono text-muted-foreground whitespace-nowrap">Combined PFD: {fmtPfd(pfd)}</span>
                      <span className="text-[13px] font-mono text-muted-foreground whitespace-nowrap">RRF: {rrf >= 1000 ? "≥1000" : rrf.toFixed(0)}×</span>
                      <span className={`text-[13px] font-mono font-bold whitespace-nowrap ${strength.cls}`}>{strength.label}</span>
                    </div>
                  );
                })}
                {state.consequences.map(conseq => {
                  const pfd = effectivePfd(conseq.barriers);
                  if (pfd === null) return null;
                  const rrf = 1 / pfd;
                  const strength = pfd < 0.01 ? { label: "Strong (SIL 2+)", cls: "text-green-400" } : pfd < 0.1 ? { label: "Adequate (SIL 1)", cls: "text-amber-400" } : { label: "Weak — enhance barriers", cls: "text-red-400" };
                  return (
                    <div key={conseq.id} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-orange-500/20 bg-orange-500/5">
                      <AlertTriangle className="w-3.5 h-3.5 text-orange-400 flex-shrink-0" />
                      <span className="text-[13px] flex-1 text-foreground/80 truncate">{conseq.label}</span>
                      <span className="text-[13px] font-mono text-muted-foreground whitespace-nowrap">Combined PFD: {fmtPfd(pfd)}</span>
                      <span className="text-[13px] font-mono text-muted-foreground whitespace-nowrap">RRF: {rrf >= 1000 ? "≥1000" : rrf.toFixed(0)}×</span>
                      <span className={`text-[13px] font-mono font-bold whitespace-nowrap ${strength.cls}`}>{strength.label}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-start gap-2 p-3 rounded-lg border border-orange-500/20 bg-orange-500/5">
              <Info className="w-3.5 h-3.5 text-orange-400 mt-0.5 flex-shrink-0" />
              <div className="text-[13px] text-muted-foreground leading-relaxed">
                <p>Bow-tie barriers must be independent and effective. Mark barriers as <strong className="text-amber-400">degraded</strong> when weakened. Assign ISA-84 PFD credits via the dropdown on each barrier to see quantified risk reduction. Run a LOPA study to verify the remaining barriers achieve the required SIL.</p>
                <div className="flex items-center gap-2 mt-2">
                  <a href="/autospec/lopa"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-xs font-semibold text-orange-400 hover:bg-orange-500/20 transition-colors">
                    Run LOPA Calculator →
                  </a>
                  <a href="/hazop-worksheet"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                    HAZOP Worksheet →
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
