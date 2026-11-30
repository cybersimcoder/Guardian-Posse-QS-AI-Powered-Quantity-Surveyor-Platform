/**
 * ISA-106 Procedural Automation Assessment
 *
 * ISA-106 (Procedural Automation for Continuous Process Operations) provides a
 * framework for classifying plant procedures and selecting the appropriate
 * automation mode. This tool operationalizes the ISA-106.00.01-2013 standard.
 *
 * Tab A — Procedure Classification & Automation Mode Recommendation
 *   Collects procedure attributes → weighted scoring → Manual / Supervised /
 *   Semi-Automatic / Automatic recommendation per ISA-106 §5.4 criteria.
 *
 * Tab B — Process State Transition Model
 *   User defines process states and allowed transitions; tool validates
 *   completeness and highlights orphan / dead-end / conflicting states.
 *
 * Tab C — Exception Handling Matrix
 *   Structured exception log per ISA-106 §6.4: detect → diagnose → respond,
 *   with ISA-18.2 priority mapping and suppression guidance.
 *
 * Regulatory basis:
 *   • ISA-106.00.01-2013 — Procedural Automation for Continuous Process Operations
 *   • ISA-106.00.02 (Part 2) — Building Procedural Automation Applications
 *   • ISA-18.2 — Alarm Management
 *   • IEC 61511-1 — SIS lifecycle (exception handling reference)
 *   • OSHA 29 CFR 1910.119 — PSM written operating procedures
 *   • NRC NUREG-0700 — Human-system interface design (operator procedure guidance)
 */

import { useState, useMemo } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, GitBranch, Layers, AlertCircle, Plus, Trash2 } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ─── Types ────────────────────────────────────────────────────────────────────

type AutoMode = "manual" | "supervised" | "semi-auto" | "automatic";

interface ProcessState {
  id: string;
  name: string;
  description: string;
}

interface Transition {
  id: string;
  from: string;
  to: string;
  guard: string;
}

interface Exception {
  id: string;
  tag: string;
  description: string;
  severity: string;
  detection: string;
  diagnosis: string;
  response: string;
  priority: string;
}

// ─── ISA-106 Scoring Criteria ─────────────────────────────────────────────────

// Each criterion has a value and a weight. Higher score → more automation.
// Score < 30: Manual  30–54: Supervised  55–74: Semi-Auto  ≥ 75: Automatic
// (0–100 scale)

const FREQUENCY_OPTS = [
  { label: "Rarely — < 1× / year",    score: 10 },
  { label: "Occasionally — 1-12× / year", score: 30 },
  { label: "Monthly — 1× / month",    score: 55 },
  { label: "Weekly — 1× / week",      score: 75 },
  { label: "Daily or more frequent",  score: 95 },
];
const TIME_CRIT_OPTS = [
  { label: "Non-critical — > 60 min",          score: 10 },
  { label: "Moderate — 15–60 min",             score: 35 },
  { label: "Time-sensitive — 5–15 min",        score: 65 },
  { label: "Very time-critical — 1–5 min",     score: 85 },
  { label: "Immediate / < 1 min (emergency)",  score: 100 },
];
const COMPLEXITY_OPTS = [
  { label: "Simple — < 10 steps, no branches",          score: 20 },
  { label: "Moderate — 10–25 steps, 1–2 branches",      score: 50 },
  { label: "Complex — 26–50 steps, multiple branches",  score: 75 },
  { label: "Very complex — > 50 steps or parallel paths", score: 90 },
];
const RISK_OPTS = [
  { label: "Low — cosmetic/minor quality impact",        score: 80 },
  { label: "Medium — production loss, minor injury",     score: 55 },
  { label: "High — major injury, equipment damage",      score: 25 },
  { label: "Critical — fatality, major release, EPQ",   score: 0  },
];
const VARIABILITY_OPTS = [
  { label: "Low — process highly predictable",           score: 85 },
  { label: "Moderate — some batch-to-batch variation",   score: 55 },
  { label: "High — significant variability, judgment needed", score: 25 },
];
const REGULATORY_OPTS = [
  { label: "No regulatory constraint on automation",     score: 80 },
  { label: "Operator review required between phases",    score: 45 },
  { label: "Regulatory / license requires manual action (NRC, FDA, etc.)", score: 5 },
];
const PROC_TYPE_OPTS = [
  "Start-up (cold start)",
  "Start-up (warm restart)",
  "Normal shutdown (planned)",
  "Emergency shutdown (ESD / SIS-initiated)",
  "Normal operation (transition between modes)",
  "Abnormal recovery (alarm-driven recovery)",
  "Maintenance bypass / defeat",
  "Batch phase transition",
  "Utility change-over",
  "Other",
];
const PRIORITY_OPTS = [
  { label: "Priority 1 — Emergency (life safety)",        color: "text-red-400"    },
  { label: "Priority 2 — Critical (major loss imminent)", color: "text-orange-400" },
  { label: "Priority 3 — High (equipment / quality)",     color: "text-yellow-400" },
  { label: "Priority 4 — Medium",                         color: "text-blue-400"   },
  { label: "Priority 5 — Low / informational",            color: "text-muted-foreground" },
];

// Weighted average of 6 criteria scores → 0-100 composite
// Weights reflect ISA-106 §5.4 prioritization guidance:
//   Risk (30%) > Regulatory (20%) > Time criticality (20%) > Frequency (10%) > Complexity (10%) > Variability (10%)
const WEIGHTS = { risk: 0.30, regulatory: 0.20, timeCrit: 0.20, frequency: 0.10, complexity: 0.10, variability: 0.10 };

function compositeScore(
  freq: number, timeCrit: number, complexity: number,
  risk: number, variability: number, regulatory: number,
): number {
  return (
    freq       * WEIGHTS.frequency   +
    timeCrit   * WEIGHTS.timeCrit    +
    complexity * WEIGHTS.complexity  +
    risk       * WEIGHTS.risk        +
    variability* WEIGHTS.variability +
    regulatory * WEIGHTS.regulatory
  );
}

function autoMode(score: number): AutoMode {
  if (score < 30)  return "manual";
  if (score < 55)  return "supervised";
  if (score < 75)  return "semi-auto";
  return "automatic";
}

const MODE_META: Record<AutoMode, {
  label: string; color: string; bgColor: string; icon: string; desc: string;
}> = {
  manual: {
    label: "Manual",
    color: "text-red-400", bgColor: "bg-red-500/10 border-red-500/20",
    icon: "✋",
    desc: "All procedure steps performed directly by the operator with no system execution assistance. System may provide guidance display only. Suitable for complex, infrequent, or highly regulated activities.",
  },
  supervised: {
    label: "Supervised",
    color: "text-yellow-400", bgColor: "bg-yellow-500/10 border-yellow-500/20",
    icon: "👁",
    desc: "System displays current step and monitors interlocks. Operator confirms each step completion before system advances. System may execute simple valve commands on confirmation. Operator retains full decision authority.",
  },
  "semi-auto": {
    label: "Semi-Automatic",
    color: "text-blue-400", bgColor: "bg-blue-500/10 border-blue-500/20",
    icon: "⚙️",
    desc: "System executes sequences within a phase autonomously. Operator approves phase-to-phase transitions. Exception branches may require operator intervention. Requires ISA-106 Part 2 compliant phase logic.",
  },
  automatic: {
    label: "Automatic",
    color: "text-green-400", bgColor: "bg-green-500/10 border-green-500/20",
    icon: "🤖",
    desc: "System executes the full procedure from initiation through completion with minimal operator intervention. Requires comprehensive exception handling, pre-validated state model, and regulatory acceptance of full automation.",
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const uid = () => Math.random().toString(36).slice(2, 8);

const ResultRow = ({ label, value, unit, warn, ok }: {
  label: string; value: string; unit?: string; warn?: boolean; ok?: boolean;
}) => (
  <div className={`flex justify-between items-center py-1.5 border-b border-border last:border-0 ${warn ? "text-yellow-400" : ok ? "text-green-400" : ""}`}>
    <span className="text-sm text-muted-foreground">{label}</span>
    <span className="text-sm font-mono font-bold text-foreground">{value}{unit ? <span className="text-muted-foreground font-normal ml-1 text-xs">{unit}</span> : null}</span>
  </div>
);

type Tab = "classify" | "states" | "exceptions";

// ─── Component ────────────────────────────────────────────────────────────────

export default function Isa106ProcAuto() {
  const [tab, setTab] = useState<Tab>("classify");

  // ── Tab A: Classification ──────────────────────────────────────────────────
  const [procName, setProcName]       = useState("");
  const [procType, setProcType]       = useState(PROC_TYPE_OPTS[0]);
  const [unit_, setUnit_]             = useState("");
  const [freqIdx, setFreqIdx]         = useState("1");
  const [timeCritIdx, setTimeCritIdx] = useState("1");
  const [complexIdx, setComplexIdx]   = useState("0");
  const [riskIdx, setRiskIdx]         = useState("1");
  const [varIdx, setVarIdx]           = useState("0");
  const [regIdx, setRegIdx]           = useState("0");
  const [notes, setNotes]             = useState("");

  const classify = useMemo(() => {
    const freq     = FREQUENCY_OPTS  [parseInt(freqIdx)].score;
    const timeCrit = TIME_CRIT_OPTS  [parseInt(timeCritIdx)].score;
    const complex_ = COMPLEXITY_OPTS [parseInt(complexIdx)].score;
    const risk     = RISK_OPTS       [parseInt(riskIdx)].score;
    const varia    = VARIABILITY_OPTS[parseInt(varIdx)].score;
    const regul    = REGULATORY_OPTS [parseInt(regIdx)].score;
    const score    = compositeScore(freq, timeCrit, complex_, risk, varia, regul);
    return { freq, timeCrit, complex: complex_, risk, varia, regul, score, mode: autoMode(score) };
  }, [freqIdx, timeCritIdx, complexIdx, riskIdx, varIdx, regIdx]);

  // ── Tab B: State Model ─────────────────────────────────────────────────────
  const [states, setStates] = useState<ProcessState[]>([
    { id: uid(), name: "Shutdown",        description: "All process off, ESD cleared" },
    { id: uid(), name: "Pre-Commission",  description: "Utilities ready, loop checks complete" },
    { id: uid(), name: "Cold Standby",    description: "Feed isolated, heating at min" },
    { id: uid(), name: "Running",         description: "Normal production mode" },
  ]);
  const [transitions, setTransitions] = useState<Transition[]>([]);

  const addState = () => setStates(s => [...s, { id: uid(), name: "", description: "" }]);
  const delState = (id: string) => {
    setStates(s => s.filter(st => st.id !== id));
    setTransitions(t => t.filter(tr => tr.from !== id && tr.to !== id));
  };
  const updateState = (id: string, field: keyof ProcessState, value: string) =>
    setStates(s => s.map(st => st.id === id ? { ...st, [field]: value } : st));

  const addTransition = () =>
    setTransitions(t => [...t, { id: uid(), from: states[0]?.id ?? "", to: states[1]?.id ?? "", guard: "" }]);
  const delTransition = (id: string) => setTransitions(t => t.filter(tr => tr.id !== id));
  const updateTransition = (id: string, field: keyof Transition, value: string) =>
    setTransitions(t => t.map(tr => tr.id === id ? { ...tr, [field]: value } : tr));

  const stateValidation = useMemo(() => {
    const reachable = new Set<string>();
    const canExit   = new Set<string>();
    const canEnter  = new Set<string>();
    for (const tr of transitions) {
      if (tr.from && tr.to && tr.from !== tr.to) {
        reachable.add(tr.to);
        canExit.add(tr.from);
        canEnter.add(tr.to);
      }
    }
    const orphans  = states.filter(s => !canExit.has(s.id) && !canEnter.has(s.id) && states.length > 1);
    const deadEnds = states.filter(s => !canExit.has(s.id) && canEnter.has(s.id));
    const selfLoops = transitions.filter(tr => tr.from === tr.to);
    return { orphans, deadEnds, selfLoops };
  }, [states, transitions]);

  // ── Tab C: Exception Handling ──────────────────────────────────────────────
  const [exceptions, setExceptions] = useState<Exception[]>([
    {
      id: uid(), tag: "FIC-101.HH", description: "Feed flow high-high — runaway risk",
      severity: "critical", detection: "FT-101 HART alarm + BPCS HH limit",
      diagnosis: "Compare FIC-101 PV vs FT-102 upstream meter",
      response: "ESD-01 logic closes XV-101 feed valve + page operator on DCS",
      priority: "Priority 1 — Emergency (life safety)",
    },
  ]);

  const addException = () => setExceptions(e => [...e, {
    id: uid(), tag: "", description: "", severity: "medium",
    detection: "", diagnosis: "", response: "", priority: "Priority 3 — High (equipment / quality)",
  }]);
  const delException = (id: string) => setExceptions(e => e.filter(ex => ex.id !== id));
  const updateException = (id: string, field: keyof Exception, value: string) =>
    setExceptions(e => e.map(ex => ex.id === id ? { ...ex, [field]: value } : ex));

  const modeMeta = MODE_META[classify.mode];

  const citationData = {
    toolName: "ISA-106 Procedural Automation Assessment",
    inputs: {
      procedureName: procName, procedureType: procType, unit: unit_,
      automationScore: classify.score.toFixed(1),
    },
    outputs: {
      recommendedMode: modeMeta.label,
      stateCount: states.length,
      transitionCount: transitions.length,
      exceptionCount: exceptions.length,
    },
    standards: [
      "ISA-106.00.01-2013", "ISA-106.00.02", "ISA-18.2", "IEC 61511-1",
      "OSHA 29 CFR 1910.119", "NRC NUREG-0700",
    ],
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="font-mono flex items-center gap-2 text-foreground">
            <GitBranch className="w-5 h-5 text-blue-400" />
            ISA-106 Procedural Automation Assessment
          </CardTitle>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            ISA-106.00.01-2013 · ISA-106 Part 2 · ISA-18.2 | OSHA 29 CFR 1910.119 | NRC NUREG-0700
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">
            Classify plant procedures, select automation mode per ISA-106 §5.4 weighted criteria,
            validate process state transition models, and build exception handling matrices for continuous and batch operations.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Tab bar */}
          <div className="flex gap-1 bg-muted rounded-xl p-1">
            {([
              { id: "classify",   icon: <Layers className="w-3.5 h-3.5" />,    label: "A · Classification" },
              { id: "states",     icon: <GitBranch className="w-3.5 h-3.5" />, label: "B · State Model" },
              { id: "exceptions", icon: <AlertCircle className="w-3.5 h-3.5" />, label: "C · Exceptions" },
            ] as const).map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-lg transition-colors ${tab === t.id ? "bg-card text-foreground border border-border shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          {/* ── TAB A: Classification ──────────────────────────────────── */}
          {tab === "classify" && (
            <div className="space-y-5">
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <p className="text-blue-300 leading-relaxed">
                  <strong>ISA-106 §5.4</strong> — Automation mode is determined by weighting six criteria: frequency of use,
                  time criticality, procedural complexity, consequence of error, process variability, and regulatory constraints.
                  Scores map to Manual / Supervised / Semi-Automatic / Automatic per the ISA-106.00.01-2013 framework.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Procedure Name / Number</Label>
                  <Input className="font-mono" placeholder="e.g. SOP-FCC-001 Cold Start" value={procName} onChange={e => setProcName(e.target.value)} />
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Operating Unit / Area</Label>
                  <Input className="font-mono" placeholder="e.g. FCC Unit / Reactor Section" value={unit_} onChange={e => setUnit_(e.target.value)} />
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label>Procedure Type</Label>
                  <Select value={procType} onValueChange={setProcType}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{PROC_TYPE_OPTS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              <div className="border border-border rounded-lg divide-y divide-border">
                {[
                  { label: "Frequency of Use (30%)",     opts: FREQUENCY_OPTS,   idx: freqIdx,     set: setFreqIdx,     w: "WEIGHTS.frequency" },
                  { label: "Time Criticality (20%)",      opts: TIME_CRIT_OPTS,   idx: timeCritIdx, set: setTimeCritIdx, w: "" },
                  { label: "Procedural Complexity (10%)", opts: COMPLEXITY_OPTS,  idx: complexIdx,  set: setComplexIdx,  w: "" },
                  { label: "Consequence of Error (30%)",  opts: RISK_OPTS,        idx: riskIdx,     set: setRiskIdx,     w: "" },
                  { label: "Process Variability (10%)",   opts: VARIABILITY_OPTS, idx: varIdx,      set: setVarIdx,      w: "" },
                  { label: "Regulatory Constraints (20%)",opts: REGULATORY_OPTS,  idx: regIdx,      set: setRegIdx,      w: "" },
                ].map(({ label, opts, idx, set }) => (
                  <div key={label} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3">
                    <span className="text-xs font-semibold text-muted-foreground w-60 shrink-0">{label}</span>
                    <Select value={idx} onValueChange={set}>
                      <SelectTrigger className="font-mono text-xs flex-1"><SelectValue /></SelectTrigger>
                      <SelectContent>{opts.map((o, i) => <SelectItem key={i} value={String(i)}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label>Assessment Notes</Label>
                <Input className="font-mono" placeholder="Additional context, deferrals, or justification..." value={notes} onChange={e => setNotes(e.target.value)} />
              </div>

              {/* Result */}
              <div className={`rounded-xl p-4 border space-y-3 ${modeMeta.bgColor}`}>
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{modeMeta.icon}</span>
                  <div>
                    <p className={`text-xl font-mono font-bold ${modeMeta.color}`}>
                      ISA-106 Automation Mode: {modeMeta.label}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">Composite Score: {classify.score.toFixed(1)} / 100</p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-foreground">{modeMeta.desc}</p>
              </div>

              <Card className="bg-muted border-border">
                <CardContent className="pt-4 space-y-0">
                  <ResultRow label="Frequency"         value={FREQUENCY_OPTS  [parseInt(freqIdx)].label.split(" — ")[0]}   unit={`score ${classify.freq}`} />
                  <ResultRow label="Time Criticality"  value={TIME_CRIT_OPTS  [parseInt(timeCritIdx)].label.split(" — ")[0]} unit={`score ${classify.timeCrit}`} />
                  <ResultRow label="Complexity"        value={COMPLEXITY_OPTS [parseInt(complexIdx)].label.split(" — ")[0]} unit={`score ${classify.complex}`} />
                  <ResultRow label="Risk/Consequence"  value={RISK_OPTS       [parseInt(riskIdx)].label.split(" — ")[0]}    unit={`score ${classify.risk}`} />
                  <ResultRow label="Variability"       value={VARIABILITY_OPTS[parseInt(varIdx)].label.split(" — ")[0]}    unit={`score ${classify.varia}`} />
                  <ResultRow label="Regulatory"        value={REGULATORY_OPTS [parseInt(regIdx)].label.split(" — ")[0]}    unit={`score ${classify.regul}`} />
                </CardContent>
              </Card>

              {/* Thresholds guide */}
              <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                {[
                  { m: "Manual",       r: "< 30",    c: "bg-red-500/10 border-red-500/20 text-red-300" },
                  { m: "Supervised",   r: "30–54",   c: "bg-yellow-500/10 border-yellow-500/20 text-yellow-300" },
                  { m: "Semi-Auto",    r: "55–74",   c: "bg-blue-500/10 border-blue-500/20 text-blue-300" },
                  { m: "Automatic",   r: "75–100",   c: "bg-green-500/10 border-green-500/20 text-green-300" },
                ].map(({ m, r, c }) => (
                  <div key={m} className={`rounded-lg p-2 border text-center ${c}`}>
                    <p className="font-bold">{m}</p>
                    <p className="opacity-70">Score {r}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── TAB B: State Model ─────────────────────────────────────── */}
          {tab === "states" && (
            <div className="space-y-5">
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <p className="text-blue-300 leading-relaxed">
                  <strong>ISA-106.00.02 §4.3</strong> — A process state model defines discrete, non-overlapping states the unit can occupy
                  and the guarded transitions between them. Each state must be reachable from at least one other state, and each state
                  (except an intentional terminal state) must have at least one outgoing transition.
                </p>
              </div>

              {/* States */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm font-bold">Process States ({states.length})</Label>
                  <button onClick={addState} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-semibold">
                    <Plus className="w-3.5 h-3.5" /> Add State
                  </button>
                </div>
                <div className="space-y-2">
                  {states.map((s, i) => (
                    <div key={s.id} className="bg-muted rounded-lg p-3 flex gap-2 items-start">
                      <span className="text-xs font-mono font-bold text-muted-foreground w-6 shrink-0 mt-2">S{i + 1}</span>
                      <div className="flex-1 grid grid-cols-2 gap-2">
                        <Input className="font-mono text-xs" placeholder="State name" value={s.name} onChange={e => updateState(s.id, "name", e.target.value)} />
                        <Input className="font-mono text-xs" placeholder="Key conditions (P, T, valve status…)" value={s.description} onChange={e => updateState(s.id, "description", e.target.value)} />
                      </div>
                      <button onClick={() => delState(s.id)} className="text-muted-foreground hover:text-red-400 mt-1.5">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Transitions */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm font-bold">Allowed Transitions ({transitions.length})</Label>
                  <button onClick={addTransition} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-semibold" disabled={states.length < 2}>
                    <Plus className="w-3.5 h-3.5" /> Add Transition
                  </button>
                </div>
                {transitions.length === 0 && (
                  <p className="text-xs text-muted-foreground">No transitions defined. Add transitions to define valid state changes.</p>
                )}
                <div className="space-y-2">
                  {transitions.map((tr, i) => (
                    <div key={tr.id} className="bg-muted rounded-lg p-3 flex gap-2 items-center">
                      <span className="text-xs font-mono font-bold text-muted-foreground w-5 shrink-0">T{i + 1}</span>
                      <Select value={tr.from} onValueChange={v => updateTransition(tr.id, "from", v)}>
                        <SelectTrigger className="font-mono text-xs flex-1"><SelectValue placeholder="From state" /></SelectTrigger>
                        <SelectContent>{states.map(s => <SelectItem key={s.id} value={s.id}>{s.name || `State ${states.indexOf(s) + 1}`}</SelectItem>)}</SelectContent>
                      </Select>
                      <span className="text-muted-foreground text-xs">→</span>
                      <Select value={tr.to} onValueChange={v => updateTransition(tr.id, "to", v)}>
                        <SelectTrigger className="font-mono text-xs flex-1"><SelectValue placeholder="To state" /></SelectTrigger>
                        <SelectContent>{states.map(s => <SelectItem key={s.id} value={s.id}>{s.name || `State ${states.indexOf(s) + 1}`}</SelectItem>)}</SelectContent>
                      </Select>
                      <Input className="font-mono text-xs flex-1" placeholder="Guard / trigger condition" value={tr.guard} onChange={e => updateTransition(tr.id, "guard", e.target.value)} />
                      <button onClick={() => delTransition(tr.id)} className="text-muted-foreground hover:text-red-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Validation */}
              {transitions.length > 0 && (
                <div className="space-y-2">
                  {stateValidation.orphans.length > 0 && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex gap-2 text-xs">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <p className="text-red-300">
                        <strong>Orphan states</strong> (no transitions in or out): {stateValidation.orphans.map(s => s.name || "unnamed").join(", ")}.
                        Connect these states or remove them.
                      </p>
                    </div>
                  )}
                  {stateValidation.deadEnds.length > 0 && (
                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex gap-2 text-xs">
                      <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                      <p className="text-yellow-300">
                        <strong>Dead-end states</strong> (no exit transition): {stateValidation.deadEnds.map(s => s.name || "unnamed").join(", ")}.
                        If intentional terminal states, add a note; otherwise add return transitions.
                      </p>
                    </div>
                  )}
                  {stateValidation.selfLoops.length > 0 && (
                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex gap-2 text-xs">
                      <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                      <p className="text-yellow-300">
                        <strong>Self-loop transitions</strong> detected (same From and To state). These are rarely valid in ISA-106 state models.
                      </p>
                    </div>
                  )}
                  {stateValidation.orphans.length === 0 && stateValidation.deadEnds.length === 0 && stateValidation.selfLoops.length === 0 && (
                    <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex gap-2 text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                      <p className="text-green-300">State model passes ISA-106 completeness checks: no orphan, dead-end, or self-loop transitions detected.</p>
                    </div>
                  )}
                </div>
              )}

              {/* Transition matrix */}
              {states.length > 1 && transitions.length > 0 && (
                <div className="overflow-x-auto">
                  <p className="text-xs font-bold text-muted-foreground mb-2">Transition Matrix (rows = FROM, columns = TO)</p>
                  <table className="text-[10px] font-mono border-collapse">
                    <thead>
                      <tr>
                        <th className="p-1 text-muted-foreground border border-border">FROM ↓ / TO →</th>
                        {states.map(s => <th key={s.id} className="p-1 text-muted-foreground border border-border max-w-[80px] truncate">{s.name || "?"}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {states.map(from => (
                        <tr key={from.id}>
                          <td className="p-1 font-bold text-muted-foreground border border-border max-w-[80px] truncate">{from.name || "?"}</td>
                          {states.map(to => {
                            const tr = transitions.find(t => t.from === from.id && t.to === to.id);
                            return (
                              <td key={to.id} className={`p-1 text-center border border-border ${from.id === to.id ? "bg-muted" : tr ? "bg-green-500/15 text-green-400" : ""}`}>
                                {from.id === to.id ? "—" : tr ? "✓" : ""}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ── TAB C: Exception Handling ───────────────────────────────── */}
          {tab === "exceptions" && (
            <div className="space-y-5">
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <p className="text-blue-300 leading-relaxed">
                  <strong>ISA-106 §6.4</strong> — Every automated procedure must document exception handling: how each deviation is
                  detected, diagnosed, and resolved. Priority follows ISA-18.2 (P1 emergency through P5 informational).
                  Each exception record becomes a row in the procedure's design basis document.
                </p>
              </div>

              <div className="flex justify-end">
                <button onClick={addException} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-semibold">
                  <Plus className="w-3.5 h-3.5" /> Add Exception
                </button>
              </div>

              <div className="space-y-3">
                {exceptions.map((ex, i) => (
                  <div key={ex.id} className="border border-border rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-primary">Exception #{i + 1}</span>
                      <button onClick={() => delException(ex.id)} className="text-muted-foreground hover:text-red-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Tag / Alarm ID</Label>
                        <Input className="font-mono text-xs" placeholder="e.g. FIC-101.HH" value={ex.tag} onChange={e => updateException(ex.id, "tag", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">ISA-18.2 Priority</Label>
                        <Select value={ex.priority} onValueChange={v => updateException(ex.id, "priority", v)}>
                          <SelectTrigger className="font-mono text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>{PRIORITY_OPTS.map(p => <SelectItem key={p.label} value={p.label}>{p.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1 col-span-2">
                        <Label className="text-xs">Exception Description</Label>
                        <Input className="font-mono text-xs" placeholder="What abnormal condition occurs?" value={ex.description} onChange={e => updateException(ex.id, "description", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Detection Method</Label>
                        <Input className="font-mono text-xs" placeholder="How is it detected?" value={ex.detection} onChange={e => updateException(ex.id, "detection", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Diagnosis</Label>
                        <Input className="font-mono text-xs" placeholder="How is cause determined?" value={ex.diagnosis} onChange={e => updateException(ex.id, "diagnosis", e.target.value)} />
                      </div>
                      <div className="space-y-1 col-span-2">
                        <Label className="text-xs">Response Action</Label>
                        <Input className="font-mono text-xs" placeholder="Automated action + operator notification" value={ex.response} onChange={e => updateException(ex.id, "response", e.target.value)} />
                      </div>
                    </div>
                    {ex.priority.startsWith("Priority 1") && (
                      <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-2 flex gap-2 text-[10px] text-red-300">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                        P1 exception — verify this exception path is independently tested per ISA-106.00.02 §7.3 and IEC 61511-1 proof-test requirements.
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Summary */}
              {exceptions.length > 0 && (
                <Card className="bg-muted border-border">
                  <CardContent className="pt-4 space-y-0">
                    <ResultRow label="Total Exceptions Defined" value={String(exceptions.length)} />
                    {PRIORITY_OPTS.map(p => {
                      const count = exceptions.filter(e => e.priority === p.label).length;
                      return count > 0 ? <ResultRow key={p.label} label={p.label} value={String(count)} warn={p.label.startsWith("Priority 1")} ok={p.label.startsWith("Priority 5")} /> : null;
                    })}
                    <ResultRow label="Exceptions Without Tag"        value={String(exceptions.filter(e => !e.tag).length)} warn={exceptions.some(e => !e.tag)} />
                    <ResultRow label="Exceptions Without Response"   value={String(exceptions.filter(e => !e.response).length)} warn={exceptions.some(e => !e.response)} />
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Regulatory Reference */}
          <Collapsible>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors w-full mt-2">
              <ChevronDown className="w-3 h-3" /> Regulatory Reference
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { r: "ISA-106.00.01-2013 §5.4", d: "Procedure classification matrix — frequency, risk, complexity, regulatory criteria for automation mode selection" },
                  { r: "ISA-106.00.02 §4.3",      d: "Process state model — state completeness, transition guards, phase/step hierarchy" },
                  { r: "ISA-106.00.02 §7.3",      d: "Testing requirements for automated procedures — exception path testing, simulation-based verification" },
                  { r: "ISA-106 §6.4",             d: "Exception handling documentation — detect / diagnose / respond chain, suppression and inhibit rules" },
                  { r: "ISA-18.2",                 d: "Alarm management — P1–P5 priority, rationalization, suppression, deadband, and HMI display" },
                  { r: "IEC 61511-1 §11",          d: "SIS lifecycle — exception paths that involve SIL-rated functions require IEC 61511 PSSR and proof tests" },
                  { r: "OSHA 29 CFR 1910.119(f)",  d: "PSM written operating procedures — must cover start-up, shutdown, emergency operations, and deviations" },
                  { r: "NRC NUREG-0700 §6.3",      d: "Nuclear HSI design — procedure automation must not remove required operator verification steps per NPP license basis" },
                ].map(({ r, d }) => (
                  <div key={r} className="bg-muted rounded-lg p-2.5">
                    <p className="font-mono font-bold text-primary mb-0.5">{r}</p>
                    <p className="text-muted-foreground">{d}</p>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>

          <CitationExport data={citationData} />
        </CardContent>
      </Card>

      <AutoSpecAIPanel context="ISA-106 procedural automation, process state model, exception handling, automation mode classification" />
    </div>
  );
}
