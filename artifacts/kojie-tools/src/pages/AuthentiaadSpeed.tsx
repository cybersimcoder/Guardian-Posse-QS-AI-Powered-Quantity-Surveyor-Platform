import { useState, useEffect, useCallback, useRef } from "react";
import {
  Zap, ShieldCheck, Cpu, Clock, BarChart2, CheckCircle2, AlertTriangle,
  Loader2, RefreshCw, Trash2, ChevronDown, ChevronUp, FileText, Bot,
  Users, Lock, Radio, GitBranch, Search, BookOpen, Gauge, FlaskConical,
  TriangleAlert, Link2, BookMarked, Layers, Wifi, WifiOff, Globe,
} from "lucide-react";

const BASE     = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace(/\/kojie-tools\/?$/, "/api-server");

// ─── Shared helpers ────────────────────────────────────────────────────────────

function speedColor(ms: number) {
  if (ms < 100)  return "text-emerald-400";
  if (ms < 1000) return "text-amber-400";
  return "text-rose-400";
}

function verdictColor(v: string) {
  if (v === "ai")    return "text-rose-400 bg-rose-950/60 border-rose-700";
  if (v === "human") return "text-emerald-400 bg-emerald-950/60 border-emerald-700";
  return "text-amber-400 bg-amber-950/60 border-amber-700";
}

function pct(n: number) { return `${Math.round(n)}%`; }

function Spinner() { return <Loader2 className="w-4 h-4 animate-spin" />; }

function ReceiptCard({ title, color, receipt }: { title: string; color: string; receipt: Record<string, unknown> }) {
  const [open, setOpen] = useState(false);
  const type = String(receipt.type ?? "RECEIPT");
  return (
    <div className="border border-slate-700 rounded-lg overflow-hidden">
      <button className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-800/60 hover:bg-slate-700/50 transition-colors text-left" onClick={() => setOpen(o => !o)}>
        <div className="flex items-center gap-2">
          <span className={`font-mono text-xs px-2 py-0.5 rounded border ${color}`}>{type}</span>
          <span className="text-slate-400 text-xs">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
      </button>
      {open && <pre className="px-4 py-3 bg-slate-950/60 text-xs text-slate-300 font-mono whitespace-pre-wrap break-all max-h-48 overflow-auto">{JSON.stringify(receipt, null, 2)}</pre>}
    </div>
  );
}

function StatCard({ label, value, sub, icon: Icon, color }: { label: string; value: string; sub?: string; icon: React.ElementType; color: string }) {
  return (
    <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2"><Icon className={`w-4 h-4 ${color}`} /><span className="text-slate-400 text-xs">{label}</span></div>
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      {sub && <div className="text-slate-500 text-xs mt-0.5">{sub}</div>}
    </div>
  );
}

function Err({ msg }: { msg: string }) {
  return <div className="flex items-center gap-2 text-rose-400 text-sm bg-rose-950/40 border border-rose-800 rounded-lg px-4 py-3"><AlertTriangle className="w-4 h-4 shrink-0" />{msg}</div>;
}

// ─── Tab definitions ──────────────────────────────────────────────────────────

const TABS = [
  { id: "speed",       label: "Speed + Evaluate",    icon: Zap },
  { id: "authentia",   label: "Authentia C2",        icon: Radio },
  { id: "revisions",  label: "Revision Chain",      icon: GitBranch },
  { id: "paraphrase", label: "Paraphrase Loop",     icon: Search },
  { id: "collusion",  label: "Collusion Detection", icon: Users },
  { id: "readiness",  label: "Model Readiness",     icon: ShieldCheck },
  { id: "prompts",    label: "Prompt Binding",      icon: BookMarked },
  { id: "sections",   label: "Section Mesh",        icon: Layers },
  { id: "calibration",label: "Calibration",         icon: Gauge },
] as const;
type TabId = typeof TABS[number]["id"];

// ─────────────────────────────────────────────────────────────────────────────
// Tab 1: Speed + Evaluate
// ─────────────────────────────────────────────────────────────────────────────

// Seal badge for Built / Measured / Proposed
function Seal({ kind }: { kind: "built" | "measured" | "proposed" | "synthetic" }) {
  const cfg = {
    built:    { label: "BUILT",    cls: "text-emerald-400 bg-emerald-950/60 border-emerald-700" },
    measured: { label: "MEASURED", cls: "text-amber-400 bg-amber-950/60 border-amber-700" },
    proposed: { label: "PROPOSED", cls: "text-sky-400 bg-sky-950/60 border-sky-700" },
    synthetic:{ label: "SYNTHETIC",cls: "text-violet-400 bg-violet-950/60 border-violet-700" },
  }[kind];
  return <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${cfg.cls}`}>{cfg.label}</span>;
}

function ArchDiagram() {
  const stages = [
    {
      icon: Users, color: "blue", seal: null,
      title: "Student / Instructor",
      sub: "Uploads document to authentiaad.com — no document leaves the node",
      tag: null, ms: null,
    },
    null,
    {
      icon: ShieldCheck, color: "emerald", seal: "built" as const,
      title: "§1 — SpiderClaw Fingerprint Gate",
      sub: "SHA-256 fingerprint → ZeroClaw cache check. Cache hit = instant return, 0 ms AI cost.",
      tag: "ZCR-SR", ms: "≤ 5 ms",
    },
    null,
    {
      icon: Cpu, color: "amber", seal: "built" as const,
      title: "§2a-i — Nucleus Pre-Encode",
      sub: "8-feature deterministic vector: transition density · para variance · hedging · sentence uniformity · first-person ratio · concreteness · vocab diversity · avg sentence length. Pure arithmetic — no I/O.",
      tag: "NCLX-CR", ms: "< 5 ms",
    },
    null,
    {
      icon: BarChart2, color: "amber", seal: "built" as const,
      title: "§2a-ii — Discourse Topology Gate",
      sub: "Paragraph-structure AI signature: topic-sentence-first ratio, mechanical intro/body/conclusion arc, conclusion formula detection, vague attribution rate. GP-#1378.",
      tag: "DTOP-CR", ms: "< 5 ms",
    },
    null,
    {
      icon: Layers, color: "amber", seal: "built" as const,
      title: "§2a-iii — Semantic Skeleton Classifier",
      sub: "Classifies every sentence as claim/evidence/reasoning. Measures alternation regularity and balance score. Paraphrase-proof — argument skeleton survives surface rewriting. GP-#1379.",
      tag: "SSKL-CR", ms: "< 5 ms",
    },
    null,
    {
      icon: BookOpen, color: "amber", seal: "built" as const,
      title: "§2a-iv — Citation Authenticity Gate",
      sub: "Phantom-statistic detector: numbers without citations, vague attributions ('studies show'), no-specificity phrases ('many researchers'). AI hallucination signatures that survive paraphrasing. GP-#1380.",
      tag: "CIAG-CR", ms: "< 5 ms",
    },
    null,
    {
      icon: FlaskConical, color: "amber", seal: "built" as const,
      title: "§2a-v — Grand Composite Score",
      sub: "30% Nucleus + 25% DTOP + 25% SSKL + 20% CIAG. Engine-agreement bonus: +20 pts confidence when all 4 engines agree direction. Replaces single-engine Nucleus as the PCM^RTOS routing signal. GP-#1381.",
      tag: "GSCR-CR", ms: "< 1 ms",
    },
    null,
    {
      icon: Globe, color: "teal", seal: "built" as const,
      title: "§2b — ESL Qualifier Gate",
      sub: "4 ESL pattern libraries: article calques (\u2018make a research\u2019) \u00b7 preposition errors (\u2018depend from\u2019) \u00b7 learned register (\u2018nowadays\u2019, \u2018from my personal point of view\u2019) \u00b7 textbook transitions (\u2018to begin with\u2026 all in all\u2019). ESL markers absent in AI text. Detected \u2192 score adjusted up to \u221240 pts. Prevents false-positive AI flags on non-native writers.",
      tag: "ESLQ-CR", ms: "< 5 ms",
    },
    null,
    {
      icon: Radio, color: "orange", seal: "built" as const,
      title: "§2c — PCM^RTOS Dispatch Gate",
      sub: "Reads ESL-adjusted Nucleus confidence. BYPASS (≥70%) → no LLM. FAST_PATH (35–69%) → 150-token compact prompt (ESL-aware when markers found). FULL_PATH (<35%) → full document. Eliminates LLM calls on clear-signal documents entirely.",
      tag: "PCMRTOS-CR", ms: "< 1 ms",
    },
    null,
    {
      icon: Radio, color: "violet", seal: "built" as const,
      title: "§2d — AIGoverner^RTOS TSOV",
      sub: "Task-scheduling receipt · priority 8 · prevents queue starvation under concurrent load.",
      tag: "TSOV-CR", ms: "≤ 2 ms",
    },
    null,
    {
      icon: Cpu, color: "cyan", seal: "built" as const,
      title: "§3 — SpiderClaw Local AI  (conditional)",
      sub: "Ollama on-node — no cloud round-trip. Only reached on FAST_PATH or FULL_PATH. FAST_PATH sends compact Nucleus summary or ESL-aware prompt — token count ~150 vs ~6 000.",
      tag: "SCWV-EVAL", ms: "0 ms–3 s",
    },
    null,
    {
      icon: Lock, color: "slate", seal: "built" as const,
      title: "FERPA Boundary Proof",
      sub: "FBP-CR proves no student data left the node. evalPerimeter=local, noEgress=true, HMAC-bound.",
      tag: "FBP-CR", ms: null,
    },
  ];

  const colorMap: Record<string, string> = {
    blue:   "bg-blue-950/60 border-blue-700",
    emerald:"bg-emerald-950/60 border-emerald-700",
    amber:  "bg-amber-950/60 border-amber-700",
    orange: "bg-orange-950/60 border-orange-700",
    violet: "bg-violet-950/60 border-violet-700",
    cyan:   "bg-cyan-950/60 border-cyan-700",
    teal:   "bg-teal-950/60 border-teal-700",
    slate:  "bg-slate-800 border-slate-600",
  };
  const iconColor: Record<string, string> = {
    blue: "text-blue-400", emerald: "text-emerald-400", amber: "text-amber-400",
    orange: "text-orange-400", violet: "text-violet-400", cyan: "text-cyan-400",
    teal: "text-teal-400", slate: "text-slate-400",
  };
  const tagColor: Record<string, string> = {
    blue:   "text-blue-400 bg-blue-950/60 border-blue-800",
    emerald:"text-emerald-400 bg-emerald-950/60 border-emerald-800",
    amber:  "text-amber-400 bg-amber-950/60 border-amber-800",
    orange: "text-orange-400 bg-orange-950/60 border-orange-800",
    violet: "text-violet-400 bg-violet-950/60 border-violet-800",
    cyan:   "text-cyan-400 bg-cyan-950/60 border-cyan-800",
    teal:   "text-teal-400 bg-teal-950/60 border-teal-800",
    slate:  "text-slate-400 bg-slate-900 border-slate-700",
  };

  return (
    <div className="border border-slate-700 rounded-2xl overflow-hidden">
      {/* Formal spec masthead */}
      <div className="border-b border-slate-700 bg-slate-900/80 px-5 pt-5 pb-4">
        <div className="text-slate-500 text-[10px] font-mono mb-1 tracking-widest uppercase">
          Guardian Posse, LLC · Verified AI Systems · Document No. GP-ATHR-001-R3
        </div>
        <div className="font-serif text-slate-100 text-base font-semibold leading-tight">
          AuthentiAAD + Nucleus PCM^RTOS Speed Architecture
        </div>
        <div className="text-slate-400 text-xs mt-0.5">Technical Specification — Disclosure of Capability</div>
        <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-500 font-mono">
          <span>Issued: 2026-07-28</span>
          <span>Revision: 3</span>
          <span>Status: <span className="text-amber-400">Prototype · may require revision as operational data arrives</span></span>
        </div>
        {/* Proof strip */}
        <div className="flex flex-wrap gap-2 mt-3">
          {[
            "Deterministic bypass — no model on the hot path",
            "HMAC-bound receipts at every stage",
            "FERPA: no student data leaves the node",
          ].map(s => (
            <span key={s} className="text-[11px] text-slate-400 bg-slate-800/60 border border-slate-700 px-2 py-0.5 rounded-full">{s}</span>
          ))}
        </div>
      </div>

      {/* Pipeline */}
      <div className="bg-slate-950/40 px-5 py-4 space-y-0">
        {stages.map((item, i) => {
          if (!item) return <div key={i} className="ml-5 w-px h-3 bg-slate-700/60" />;
          const Icon = item.icon;
          return (
            <div key={i} className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${colorMap[item.color]}`}>
                <Icon className={`w-4 h-4 ${iconColor[item.color]}`} />
              </div>
              <div className="pt-1 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-sm font-semibold ${iconColor[item.color]}`}>{item.title}</span>
                  {item.seal && <Seal kind={item.seal} />}
                  {item.tag && <span className={`font-mono text-xs px-1.5 py-0.5 rounded border ${tagColor[item.color]}`}>{item.tag}</span>}
                  {item.ms  && <span className={`font-mono text-xs ${iconColor[item.color]} opacity-60`}>{item.ms}</span>}
                </div>
                <div className="text-slate-500 text-xs mt-0.5 leading-relaxed">{item.sub}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Attestation */}
      <div className="border-t border-slate-800 bg-slate-900/60 px-5 py-3 text-[10px] text-slate-600 font-mono">
        This document describes current built capability. Speed figures are measured on this host against synthetic documents. Empirical/fielded performance is not guaranteed and may or may not require revision as operational data arrives. — Guardian Posse, LLC · GP-ATHR-001-R3 · 2026
      </div>
    </div>
  );
}

function TabSpeed() {
  const [stats, setStats]       = useState<any>(null);
  const [docText, setDocText]   = useState("");
  const [doParaphrase, setDoParaphrase] = useState(false);
  const [running, setRunning]   = useState(false);
  const [result, setResult]     = useState<any>(null);
  const [error, setError]       = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const loadStats = useCallback(async () => {
    try { const r = await fetch(`${API_BASE}/api/authentiaad/stats`); if (r.ok) setStats(await r.json()); } catch { /**/ }
  }, []);
  useEffect(() => { loadStats(); }, [loadStats]);

  async function runEval() {
    if (docText.trim().length < 20) { setError("Paste at least 20 characters."); return; }
    setError(null); setResult(null); setRunning(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/evaluate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: docText, type: "student", submitterId: "kojie-tools-ui", paraphrase: doParaphrase }),
      });
      const d = await r.json();
      setResult(d);
      if (d.ok) loadStats();
      else setError(d.error ?? "Evaluation failed");
    } catch (e) { setError(e instanceof Error ? e.message : "Network error"); }
    setRunning(false);
  }

  async function clearCache() {
    setClearing(true);
    try { const r = await fetch(`${API_BASE}/api/authentiaad/cache`, { method: "DELETE" }); if (r.ok) { loadStats(); setResult(null); } } catch { /**/ }
    setClearing(false);
  }

  return (
    <div className="space-y-6">
      <ArchDiagram />

      {/* Stats */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-slate-200 font-semibold text-sm">Speed Metrics</h2>
          <button onClick={loadStats} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 text-xs hover:text-slate-200 transition-colors"><RefreshCw className="w-3 h-3" />Refresh</button>
        </div>
        {stats ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Evaluations"  value={String(stats.totalEvaluations)} sub="total" icon={BarChart2} color="text-slate-300" />
            <StatCard label="Cache Hit Rate" value={stats.cacheHitRate} sub={`${stats.cacheHits} instant`} icon={Zap} color="text-amber-400" />
            <StatCard label="Avg Time"     value={stats.avgProcessingMs ? `${stats.avgProcessingMs}ms` : "—"} sub="end-to-end" icon={Clock} color="text-cyan-400" />
            <StatCard label="Fastest"      value={stats.fastestMs != null ? `${stats.fastestMs}ms` : "—"} sub="best" icon={Zap} color="text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-800/30 border border-slate-700 rounded-xl p-4 text-center text-slate-500 text-xs">No evaluations yet — run one below</div>
        )}
      </div>

      {/* Evaluate */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h2 className="text-slate-200 font-semibold text-sm">Live Evaluation Test</h2>
        <textarea value={docText} onChange={e => setDocText(e.target.value)} rows={6}
          className="w-full bg-slate-950/80 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600 resize-none"
          placeholder="Paste student / instructor document text here…" />
        <label className="flex items-center gap-2 text-slate-400 text-xs cursor-pointer select-none">
          <input type="checkbox" checked={doParaphrase} onChange={e => setDoParaphrase(e.target.checked)} className="accent-violet-500" />
          Force paraphrase-loop detection (Gap 2) — slower but deeper structural analysis
        </label>
        {error && <Err msg={error} />}
        <div className="flex gap-3 flex-wrap">
          <button onClick={runEval} disabled={running || docText.trim().length < 20}
            className="flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
            {running ? <Spinner /> : <Zap className="w-4 h-4" />}
            {running ? "Running pipeline…" : "Run Accelerated Evaluation"}
          </button>
          {stats?.cache?.entries > 0 && (
            <button onClick={clearCache} disabled={clearing} className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-50 text-slate-300 text-sm rounded-xl transition-colors">
              {clearing ? <Spinner /> : <Trash2 className="w-4 h-4" />} Clear Cache
            </button>
          )}
        </div>
      </div>

      {/* Result */}
      {result?.ok && (
        <div className="space-y-4">
          <div className={`border rounded-2xl p-5 ${result.verdict === "ai" ? "bg-rose-950/20 border-rose-800/60" : result.verdict === "human" ? "bg-emerald-950/20 border-emerald-800/60" : "bg-amber-950/20 border-amber-800/60"}`}>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  {result.cacheHit
                    ? <span className="font-mono text-xs text-amber-300 bg-amber-950/60 border border-amber-700 px-2 py-0.5 rounded">⚡ CACHE HIT</span>
                    : <span className="font-mono text-xs text-cyan-300 bg-cyan-950/60 border border-cyan-700 px-2 py-0.5 rounded">FRESH EVAL</span>}
                  <span className={`font-mono text-xs px-2 py-0.5 rounded border ${verdictColor(result.verdict)}`}>{result.verdict?.toUpperCase()}</span>
                </div>
                <div className="text-slate-200 text-sm">{result.summary}</div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-4xl font-bold ${result.aiScore > 70 ? "text-rose-400" : result.aiScore > 40 ? "text-amber-400" : "text-emerald-400"}`}>{result.aiScore}%</div>
                <div className="text-slate-500 text-xs">AI probability</div>
                <div className="text-slate-500 text-xs">{result.confidence}% confidence</div>
              </div>
            </div>
            {result.indicators?.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-700/50">
                <div className="text-slate-400 text-xs mb-1.5 font-semibold">AI indicators:</div>
                <ul className="space-y-1">{result.indicators.map((ind: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-400"><Bot className="w-3 h-3 shrink-0 mt-0.5 text-rose-400" />{ind}</li>
                ))}</ul>
              </div>
            )}
          </div>

          {/* Paraphrase-loop result (Gap 2) */}
          {result.paraphrase && (
            <div className={`border rounded-xl p-4 ${result.paraphrase.detected ? "bg-orange-950/20 border-orange-800/60" : "bg-slate-900/60 border-slate-700"}`}>
              <div className="flex items-center gap-2 mb-2">
                <Search className={`w-4 h-4 ${result.paraphrase.detected ? "text-orange-400" : "text-slate-400"}`} />
                <span className={`text-sm font-semibold ${result.paraphrase.detected ? "text-orange-300" : "text-slate-300"}`}>
                  Gap 2 — Paraphrase-Loop Detection: {result.paraphrase.detected ? "⚠ DETECTED" : "Clear"}
                </span>
                <span className="font-mono text-xs text-slate-500">PLD-CR</span>
              </div>
              <div className="text-slate-400 text-xs mb-2">{result.paraphrase.summary}</div>
              <div className="flex items-center gap-4 text-xs flex-wrap">
                <span className="text-slate-500">Structural AI score: <span className={`font-semibold ${result.paraphrase.structuralAiScore > 65 ? "text-orange-400" : "text-emerald-400"}`}>{result.paraphrase.structuralAiScore}%</span></span>
                <span className="text-slate-500">Skeleton hash: <span className="font-mono text-slate-400">{result.paraphrase.skeletonHash?.slice(0, 16)}…</span></span>
              </div>
              {result.paraphrase.indicators?.length > 0 && (
                <ul className="mt-2 space-y-0.5">{result.paraphrase.indicators.map((ind: string, i: number) => (
                  <li key={i} className="text-xs text-orange-300/80 flex items-start gap-1"><TriangleAlert className="w-3 h-3 shrink-0 mt-0.5" />{ind}</li>
                ))}</ul>
              )}
            </div>
          )}

          {/* Grand Composite Score panel */}
          {result.grandScore != null && (
            <div className="border rounded-xl p-4 bg-amber-950/10 border-amber-700/40">
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <FlaskConical className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-semibold text-amber-300">§2a-v — Grand Composite Score</span>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded border text-amber-400 bg-amber-950/60 border-amber-800">GSCR-CR</span>
                {result.engineAgreement && (
                  <span className="text-amber-400 text-xs font-semibold">All 4 engines agree — +20 confidence bonus</span>
                )}
              </div>
              <div className="flex flex-wrap gap-4 text-xs mb-3">
                <span className="text-slate-400">Grand Score: <span className={`font-bold text-base ${result.grandScore > 70 ? "text-rose-400" : result.grandScore > 40 ? "text-amber-400" : "text-emerald-400"}`}>{result.grandScore}%</span></span>
                <span className="text-slate-400">Confidence: <span className="font-semibold text-amber-300">{result.grandConfidence}%</span></span>
              </div>
              {result.engineScores && (
                <div className="grid grid-cols-4 gap-2">
                  {(["nucleus", "dtop", "sskl", "ciag"] as const).map(eng => {
                    const score = result.engineScores[eng] as number;
                    return (
                      <div key={eng} className="bg-slate-800/50 rounded-lg px-3 py-2 text-center">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wide mb-0.5 font-mono">{eng}</div>
                        <div className={`font-mono font-bold text-sm ${score > 70 ? "text-rose-400" : score > 40 ? "text-amber-400" : "text-emerald-400"}`}>{score}%</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ESL Qualifier panel */}
          {result.eslScore != null && (
            <div className={`border rounded-xl p-4 ${result.eslDetected ? "bg-teal-950/20 border-teal-700/60" : "bg-slate-900/40 border-slate-700"}`}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <Globe className={`w-4 h-4 ${result.eslDetected ? "text-teal-400" : "text-slate-500"}`} />
                <span className={`text-sm font-semibold ${result.eslDetected ? "text-teal-300" : "text-slate-400"}`}>
                  §2b ESL Qualifier Gate
                </span>
                <span className={`font-mono text-xs px-1.5 py-0.5 rounded border ${result.eslDetected ? "text-teal-400 bg-teal-950/60 border-teal-800" : "text-slate-500 bg-slate-900 border-slate-700"}`}>
                  ESLQ-CR
                </span>
                {result.eslDetected
                  ? <span className="text-teal-400 text-xs font-semibold">⚑ ESL MARKERS DETECTED — score adjusted</span>
                  : <span className="text-slate-500 text-xs">No ESL markers — Nucleus score unchanged</span>
                }
              </div>

              <div className="flex flex-wrap gap-4 text-xs mb-2">
                <span className="text-slate-400">ESL score: <span className={`font-semibold ${result.eslScore >= 35 ? "text-teal-400" : "text-slate-300"}`}>{result.eslScore}%</span></span>
                {result.eslDetected && <>
                  <span className="text-slate-400">Nucleus raw: <span className="font-semibold text-slate-300">{result.nucleusAiScore}%</span></span>
                  <span className="text-slate-400">ESL adjustment: <span className="font-semibold text-teal-400">−{result.eslAdjustment} pts</span></span>
                  <span className="text-slate-400">Adjusted score: <span className="font-semibold text-teal-300">{result.adjustedNucleusScore}%</span></span>
                </>}
              </div>

              {result.eslDetected && result.eslMarkers?.length > 0 && (
                <div className="mt-2 pt-2 border-t border-teal-900/40">
                  <div className="text-teal-500 text-[11px] mb-1 font-semibold uppercase tracking-wide">ESL markers found:</div>
                  <div className="flex flex-wrap gap-2">
                    {result.eslMarkers.map((m: string, i: number) => (
                      <span key={i} className="font-mono text-xs text-teal-300 bg-teal-950/50 border border-teal-900 px-2 py-0.5 rounded">{m}</span>
                    ))}
                  </div>
                </div>
              )}

              {result.eslDetected && (
                <div className="mt-2 text-teal-600 text-xs italic">
                  ESL patterns are absent in AI-generated text (which uses perfect idiomatic grammar). Their presence reduces the AI probability score before routing — preventing false-positive flags on second-language writers.
                </div>
              )}
            </div>
          )}

          {/* PCM^RTOS route badge */}
          {result.rtosRoute && (
            <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-xs font-mono
              ${result.rtosRoute === "BYPASS"    ? "bg-emerald-950/30 border-emerald-700 text-emerald-300" :
                result.rtosRoute === "FAST_PATH" ? "bg-amber-950/30 border-amber-700 text-amber-300" :
                                                   "bg-slate-900/60 border-slate-700 text-slate-300"}`}>
              <Cpu className="w-4 h-4 shrink-0" />
              <span>PCM^RTOS route: <strong>{result.rtosRoute}</strong></span>
              <span className="text-slate-500 font-normal">
                {result.rtosRoute === "BYPASS"    && `— ESL-adjusted score ${result.adjustedNucleusScore ?? result.nucleusAiScore}%, LLM skipped`}
                {result.rtosRoute === "FAST_PATH" && `— ${result.eslDetected ? "ESL-aware" : "compact Nucleus"} 150-token prompt sent to LLM`}
                {result.rtosRoute === "FULL_PATH" && `— ambiguous signal, full document sent to LLM`}
              </span>
            </div>
          )}

          {/* Speed breakdown */}
          <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
            <h3 className="text-slate-300 text-sm font-semibold mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              Speed Breakdown
              <span className={`font-mono text-lg font-bold ml-2 ${speedColor(result.processingMs)}`}>{result.processingMs}ms total</span>
            </h3>
            <div className="space-y-3">
              {[
                { label: "§1 — SpiderClaw Fingerprint Gate",  ms: result.speedBreakdown?.stage1_zeroclaw_ms ?? 0,   color: "bg-emerald-500" },
                { label: "§2a-i  Nucleus Pre-Encode",         ms: result.speedBreakdown?.stage2a_nucleus_ms ?? 0,   color: "bg-amber-400" },
                { label: "§2a-ii  DTOP Discourse Topology",   ms: result.speedBreakdown?.stage2a_dtop_ms ?? 0,      color: "bg-amber-500" },
                { label: "§2a-iii SSKL Semantic Skeleton",    ms: result.speedBreakdown?.stage2a_sskl_ms ?? 0,      color: "bg-amber-600" },
                { label: "§2a-iv  CIAG Citation Authenticity",ms: result.speedBreakdown?.stage2a_ciag_ms ?? 0,      color: "bg-yellow-600" },
                { label: "§2b — ESL Qualifier Gate",          ms: result.speedBreakdown?.stage2b_esl_ms ?? 0,       color: "bg-teal-500" },
                { label: "§2c — PCM^RTOS Dispatch",          ms: result.speedBreakdown?.stage2c_pcmrtos_ms ?? 0,   color: "bg-orange-500" },
                { label: "§2d — AIGoverner^RTOS TSOV",       ms: result.speedBreakdown?.stage2d_tsov_ms ?? result.speedBreakdown?.stage2_tsov_ms ?? 0, color: "bg-violet-500" },
                { label: "§3 — SpiderClaw Local AI",         ms: result.speedBreakdown?.stage3_spiderclaw_ms ?? 0,  color: "bg-cyan-500" },
                ...(result.speedBreakdown?.paraphrase_check_ms ? [{ label: "Gap 2 — Paraphrase Structural Check", ms: result.speedBreakdown.paraphrase_check_ms, color: "bg-rose-500" }] : []),
              ].map(({ label, ms, color }) => (
                <div key={label}>
                  <div className="flex justify-between mb-1"><span className="text-slate-400 text-xs">{label}</span><span className={`font-mono text-xs font-semibold ${speedColor(ms)}`}>{ms}ms</span></div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden"><div className={`h-full ${color} rounded-full`} style={{ width: `${Math.min(100, Math.round((ms / Math.max(result.processingMs, 1)) * 100))}%` }} /></div>
                </div>
              ))}
            </div>
          </div>

          {/* Receipts */}
          <div className="space-y-2">
            {result.receipts?.zeroclaw        && <ReceiptCard title="§1     SpiderClaw fingerprint (ZCR-SR)"          color="text-emerald-400 bg-emerald-950/60 border-emerald-800" receipt={result.receipts.zeroclaw} />}
            {result.receipts?.nucleus         && <ReceiptCard title="§2a-i  Nucleus Pre-Encode (NCLX-CR)"           color="text-amber-400 bg-amber-950/60 border-amber-800"       receipt={result.receipts.nucleus} />}
            {result.receipts?.dtop            && <ReceiptCard title="§2a-ii  DTOP Discourse Topology (DTOP-CR)"      color="text-amber-400 bg-amber-950/60 border-amber-800"       receipt={result.receipts.dtop} />}
            {result.receipts?.sskl            && <ReceiptCard title="§2a-iii SSKL Semantic Skeleton (SSKL-CR)"       color="text-amber-400 bg-amber-950/60 border-amber-800"       receipt={result.receipts.sskl} />}
            {result.receipts?.ciag            && <ReceiptCard title="§2a-iv  CIAG Citation Authenticity (CIAG-CR)"   color="text-amber-400 bg-amber-950/60 border-amber-800"       receipt={result.receipts.ciag} />}
            {result.receipts?.grand           && <ReceiptCard title="§2a-v   GSCR Grand Composite Score (GSCR-CR)"   color="text-amber-300 bg-amber-900/40 border-amber-700"       receipt={result.receipts.grand} />}
            {result.receipts?.esl             && <ReceiptCard title="§2b     ESL Qualifier Gate (ESLQ-CR)"           color="text-teal-400 bg-teal-950/60 border-teal-800"          receipt={result.receipts.esl} />}
            {result.receipts?.pcmrtos         && <ReceiptCard title="§2c PCM^RTOS Dispatch (PCMRTOS-CR)"        color="text-orange-400 bg-orange-950/60 border-orange-800"    receipt={result.receipts.pcmrtos} />}
            {result.receipts?.aigoverner_rtos && <ReceiptCard title="§2d AIGoverner^RTOS TSOV (TSOV-CR)"        color="text-violet-400 bg-violet-950/60 border-violet-800"    receipt={result.receipts.aigoverner_rtos} />}
            {result.receipts?.spiderclaw      && <ReceiptCard title="§3  SpiderClaw inference (SCWV-EVAL)"      color="text-cyan-400 bg-cyan-950/60 border-cyan-800"          receipt={result.receipts.spiderclaw} />}
            {result.receipts?.ferpa           && <ReceiptCard title="    FERPA boundary proof (FBP-CR)"         color="text-blue-400 bg-blue-950/60 border-blue-800"          receipt={result.receipts.ferpa} />}
            {result.paraphrase?.receipt       && <ReceiptCard title="    Paraphrase-loop (PLD-CR)"              color="text-rose-400 bg-rose-950/60 border-rose-800"          receipt={result.paraphrase.receipt} />}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 2: Revision Chain (Gap 1)
// ─────────────────────────────────────────────────────────────────────────────

function TabRevisions() {
  const [submitterId, setSubmitterId] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [aiScore, setAiScore]         = useState(50);
  const [verdict, setVerdict]         = useState("mixed");
  const [chain, setChain]             = useState<any>(null);
  const [linkResult, setLinkResult]   = useState<any>(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState<string | null>(null);

  async function linkRevision() {
    if (!submitterId || !fingerprint) { setError("submitterId and fingerprint required"); return; }
    setError(null); setLinkResult(null); setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/revisions/link`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submitterId, fingerprint, aiScore, verdict }),
      });
      const d = await r.json();
      setLinkResult(d);
      if (d.ok) loadChain(submitterId);
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    setLoading(false);
  }

  async function loadChain(sid: string) {
    if (!sid) return;
    try { const r = await fetch(`${API_BASE}/api/authentiaad/revisions/${encodeURIComponent(sid)}`); if (r.ok) setChain(await r.json()); } catch { /**/ }
  }

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/40 border border-emerald-900/40 rounded-2xl p-5 space-y-1">
        <div className="flex items-center gap-2 mb-1"><GitBranch className="w-4 h-4 text-emerald-400" /><span className="text-emerald-300 text-sm font-semibold">Gap 1 — Revision Chain Receipt (RCR-CR)</span></div>
        <p className="text-slate-400 text-xs">Links submission versions for a submitter. A sudden AI-score drop between linked versions (v1=92%, v2=18%) is itself the evidence of paraphrase gaming, even when v2 passes detection alone.</p>
      </div>

      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Link a Submission Version</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-400 text-xs block mb-1">Submitter ID</label>
            <input value={submitterId} onChange={e => setSubmitterId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-emerald-600" placeholder="student-abc123" />
          </div>
          <div>
            <label className="text-slate-400 text-xs block mb-1">Document Fingerprint (SHA-256)</label>
            <input value={fingerprint} onChange={e => setFingerprint(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 font-mono focus:outline-none focus:border-emerald-600" placeholder="sha256 from evaluate response" />
          </div>
          <div>
            <label className="text-slate-400 text-xs block mb-1">AI Score (0–100)</label>
            <input type="number" min={0} max={100} value={aiScore} onChange={e => setAiScore(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-emerald-600" />
          </div>
          <div>
            <label className="text-slate-400 text-xs block mb-1">Verdict</label>
            <select value={verdict} onChange={e => setVerdict(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-emerald-600">
              <option value="ai">ai</option><option value="human">human</option><option value="mixed">mixed</option>
            </select>
          </div>
        </div>
        {error && <Err msg={error} />}
        <button onClick={linkRevision} disabled={loading} className="flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
          {loading ? <Spinner /> : <Link2 className="w-4 h-4" />} Link Revision
        </button>
      </div>

      {linkResult?.ok && (
        <div className={`border rounded-xl p-4 ${linkResult.gamingFlag ? "bg-rose-950/20 border-rose-800" : "bg-emerald-950/20 border-emerald-700/50"}`}>
          <div className="flex items-center gap-2 mb-1">
            {linkResult.gamingFlag
              ? <><TriangleAlert className="w-4 h-4 text-rose-400" /><span className="text-rose-300 text-sm font-semibold">⚠ Gaming Flag Raised — Version {linkResult.seqNum}</span></>
              : <><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span className="text-emerald-300 text-sm font-semibold">Linked — Version {linkResult.seqNum}</span></>}
          </div>
          {linkResult.gamingFlag && <p className="text-rose-300/80 text-xs">{linkResult.gamingFlagReason}</p>}
          <div className="text-slate-500 text-xs mt-1">Score delta: {linkResult.scoreDelta != null ? `${linkResult.scoreDelta > 0 ? "+" : ""}${linkResult.scoreDelta} pts` : "first submission"} · RCR ID: {linkResult.rcrId}</div>
        </div>
      )}

      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-3">
        <h3 className="text-slate-300 text-sm font-semibold">View Revision Chain</h3>
        <div className="flex gap-3">
          <input value={submitterId} onChange={e => setSubmitterId(e.target.value)} className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-slate-500" placeholder="Submitter ID" />
          <button onClick={() => loadChain(submitterId)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm rounded-lg transition-colors">Load Chain</button>
        </div>
        {chain?.revisions?.length > 0 && (
          <div className="space-y-2 mt-2">
            {chain.gamingFlagCount > 0 && (
              <div className="bg-rose-950/30 border border-rose-800 rounded-lg px-4 py-2 text-rose-300 text-xs flex items-center gap-2">
                <TriangleAlert className="w-3 h-3" /> {chain.gamingFlagCount} gaming flag(s) on versions: {chain.gamingFlagSeqNums.join(", ")}
              </div>
            )}
            {chain.revisions.map((r: any) => (
              <div key={r.seqNum} className={`flex items-center gap-4 px-4 py-3 rounded-lg text-xs border ${r.gamingFlag ? "bg-rose-950/20 border-rose-800/50" : "bg-slate-800/40 border-slate-700"}`}>
                <span className="text-slate-400 font-mono w-6">v{r.seqNum}</span>
                <span className={`font-mono font-semibold ${r.aiScore > 70 ? "text-rose-400" : r.aiScore > 40 ? "text-amber-400" : "text-emerald-400"}`}>{r.aiScore}%</span>
                <span className={`px-1.5 py-0.5 rounded border text-xs ${verdictColor(r.verdict)}`}>{r.verdict}</span>
                {r.scoreDelta != null && <span className={`${r.scoreDelta < -30 ? "text-rose-400" : "text-slate-500"}`}>{r.scoreDelta > 0 ? "+" : ""}{r.scoreDelta}pts</span>}
                {r.gamingFlag && <span className="text-rose-400 font-semibold">⚠ GAMING FLAG</span>}
                <span className="text-slate-600 ml-auto">{new Date(r.ts).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
        {chain?.revisions?.length === 0 && <div className="text-slate-500 text-xs text-center py-3">No revisions found for this submitter</div>}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 3: Paraphrase Loop (Gap 2 — shown here as standalone test)
// ─────────────────────────────────────────────────────────────────────────────

function TabParaphrase() {
  return (
    <div className="space-y-4">
      <div className="bg-slate-900/40 border border-orange-900/40 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-2"><Search className="w-4 h-4 text-orange-400" /><span className="text-orange-300 text-sm font-semibold">Gap 2 — Paraphrase-Loop Detection (PLD-CR)</span></div>
        <p className="text-slate-400 text-xs mb-3">The "Quillbot exploit": AI generates an essay → student runs it through a paraphrasing tool → surface text changes → detector misses it. PLD extracts the <em>argument skeleton</em> separately from surface vocabulary, hashing structural patterns that survive paraphrasing.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { label: "AI skeleton indicator", val: "All paragraphs nearly equal length (low variance)" },
            { label: "AI skeleton indicator", val: "Transition every paragraph: Furthermore / Moreover / Additionally" },
            { label: "AI skeleton indicator", val: "Claim → evidence → restate → transition → next topic (mechanical)" },
            { label: "Human skeleton indicator", val: "Irregular paragraph lengths, tangents, rhetorical asides" },
          ].map((item, i) => (
            <div key={i} className={`rounded-lg px-3 py-2 border ${i < 3 ? "bg-rose-950/20 border-rose-800/50 text-rose-300" : "bg-emerald-950/20 border-emerald-800/50 text-emerald-300"}`}>
              <div className="text-slate-500 text-xs mb-0.5">{item.label}</div>
              {item.val}
            </div>
          ))}
        </div>
      </div>
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
        <p className="text-slate-400 text-sm">To run a paraphrase-loop check, go to the <strong className="text-slate-200">Speed + Evaluate</strong> tab and enable the <em>"Force paraphrase-loop detection"</em> checkbox before running your evaluation. The PLD-CR receipt will appear in the results alongside the standard receipts.</p>
        <p className="text-slate-500 text-xs mt-2">PLD runs automatically on any evaluation where the surface AI score is below 60% with confidence below 70% — these are the documents most likely to have been paraphrased after AI generation.</p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 4: Collusion Detection (FAM-ADVD GP-#1382 CDCG-CR)
// ─────────────────────────────────────────────────────────────────────────────

function TabCollusion() {
  const [raw, setRaw]         = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult]   = useState<any>(null);
  const [error, setError]     = useState<string | null>(null);

  async function run() {
    setError(null);
    setResult(null);

    // Parse lines: "id: text" or JSON array
    const lines = raw.split("\n").map(l => l.trim()).filter(Boolean);
    let submissions: { id: string; text: string }[] = [];

    if (raw.trim().startsWith("[")) {
      try { submissions = JSON.parse(raw.trim()); }
      catch { setError("Invalid JSON — expected [{\"id\":\"s1\",\"text\":\"...\"}]"); return; }
    } else {
      submissions = lines.map((l, i) => {
        const colon = l.indexOf(":");
        if (colon > 0) return { id: l.slice(0, colon).trim(), text: l.slice(colon + 1).trim() };
        return { id: `sub-${i + 1}`, text: l };
      });
    }

    if (submissions.length < 2) { setError("Need at least 2 submissions to compare."); return; }
    if (submissions.length > 150) { setError("Maximum 150 submissions per batch."); return; }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/authentiaad/collusion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissions }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? "Unknown error");
      setResult(data);
    } catch (e: any) {
      setError(e.message ?? "Request failed");
    } finally {
      setLoading(false);
    }
  }

  const signalColor = (s: "high" | "medium" | "low") =>
    s === "high"   ? "text-rose-400 border-rose-700 bg-rose-950/20" :
    s === "medium" ? "text-amber-400 border-amber-700 bg-amber-950/20" :
                     "text-slate-400 border-slate-700 bg-slate-800/40";

  return (
    <div className="space-y-5">
      <div className="bg-slate-900/40 border border-rose-900/40 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-2">
          <Users className="w-4 h-4 text-rose-400" />
          <span className="text-rose-300 text-sm font-semibold">Collusion Detection Clustering Gate</span>
          <span className="font-mono text-xs px-1.5 py-0.5 rounded border text-rose-400 bg-rose-950/60 border-rose-800">CDCG-CR</span>
          <span className="font-mono text-xs text-slate-500 ml-auto">GP-#1382</span>
        </div>
        <p className="text-slate-400 text-xs mb-4">
          Detect co-authored or AI-batch-generated submissions. Each text is projected onto an 8-dimensional skeleton vector
          (SSKL claim/evidence/reasoning/alternation + DTOP topic-first/transition-arc/conclusion/vague-attribution).
          Greedy Euclidean clustering at distance threshold 0.30 groups submissions whose AI-writing signatures are
          statistically indistinguishable — a signal of shared generation origin.
        </p>

        <label className="block text-xs text-slate-500 mb-1">
          One submission per line — <code className="text-slate-400">id: text</code> — or paste a JSON array of <code className="text-slate-400">{`{id, text}`}</code> objects.
        </label>
        <textarea
          className="w-full h-40 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-xs text-slate-200 font-mono resize-y focus:outline-none focus:border-rose-600 placeholder-slate-600"
          placeholder={"student-1: In today's rapidly changing world, artificial intelligence has become...\nstudent-2: In the modern era, artificial intelligence plays an important role..."}
          value={raw}
          onChange={e => setRaw(e.target.value)}
        />
        <button
          onClick={run}
          disabled={loading || raw.trim().length < 10}
          className="mt-3 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-rose-700 hover:bg-rose-600 disabled:opacity-40 text-white"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
          {loading ? "Analysing…" : "Run Collusion Check"}
        </button>
        {error && <p className="mt-2 text-rose-400 text-xs">{error}</p>}
      </div>

      {result && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Submissions", val: result.submissionCount },
              { label: "Vectorised", val: result.vectorCount },
              { label: "Clusters Found", val: result.clusterCount },
            ].map(c => (
              <div key={c.label} className="bg-slate-800/60 rounded-xl p-4 text-center border border-slate-700">
                <div className="text-2xl font-bold text-slate-100">{c.val}</div>
                <div className="text-xs text-slate-500 mt-0.5">{c.label}</div>
              </div>
            ))}
          </div>

          {result.clusters.length === 0 ? (
            <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-5 text-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
              <p className="text-emerald-300 text-sm font-semibold">No collusion clusters detected</p>
              <p className="text-slate-500 text-xs mt-1">All submissions differ by more than the 0.30 Euclidean distance threshold on the 8D skeleton vector.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Collusion Clusters</p>
              {result.clusters.map((cluster: any, i: number) => (
                <div key={i} className={`border rounded-xl p-4 ${signalColor(cluster.signal)}`}>
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <AlertTriangle className="w-4 h-4" />
                    <span className="font-semibold text-sm capitalize">{cluster.signal} signal</span>
                    <span className="text-xs opacity-60 ml-auto">avg dist {cluster.avgDist} / threshold 0.30</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cluster.ids.map((id: string) => (
                      <span key={id} className="font-mono text-xs px-2 py-0.5 rounded bg-black/30 border border-current/30">{id}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CDCG-CR receipt */}
          {result.receipt && (
            <ReceiptCard
              title="CDCG-CR — Collusion Detection Clustering Gate (GP-#1382)"
              color="text-rose-400 bg-rose-950/60 border-rose-800"
              receipt={result.receipt}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 5: Prompt Binding (Gap 3)
// ─────────────────────────────────────────────────────────────────────────────

function TabPrompts() {
  const [promptText, setPromptText]     = useState("");
  const [instructorId, setInstructorId] = useState("");
  const [sealResult, setSealResult]     = useState<any>(null);
  const [sealLoading, setSealLoading]   = useState(false);

  const [evalPromptId, setEvalPromptId] = useState("");
  const [evalDoc, setEvalDoc]           = useState("");
  const [evalResult, setEvalResult]     = useState<any>(null);
  const [evalLoading, setEvalLoading]   = useState(false);
  const [error, setError]               = useState<string | null>(null);

  async function sealPrompt() {
    if (promptText.trim().length < 10) { setError("Prompt must be at least 10 characters"); return; }
    setError(null); setSealResult(null); setSealLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/prompts/seal`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptText, instructorId: instructorId || undefined }),
      });
      setSealResult(await r.json());
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    setSealLoading(false);
  }

  async function evalWithPrompt() {
    if (!evalPromptId || evalDoc.trim().length < 20) { setError("Prompt ID and document required"); return; }
    setError(null); setEvalResult(null); setEvalLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/prompts/${encodeURIComponent(evalPromptId)}/evaluate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: evalDoc }),
      });
      setEvalResult(await r.json());
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    setEvalLoading(false);
  }

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/40 border border-violet-900/40 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-2"><BookMarked className="w-4 h-4 text-violet-400" /><span className="text-violet-300 text-sm font-semibold">Gap 3 — Assignment-Prompt Binding Receipt (APB-CR)</span></div>
        <p className="text-slate-400 text-xs">Catches recycled essays that pass AI detection and plagiarism checks — because they're original human writing, just from a different assignment. SpiderClaw seals the instructor's prompt. SpiderClaw scores whether the submission actually answers it.</p>
      </div>

      {/* Seal prompt */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Step 1 — Instructor Seals the Assignment Prompt</h3>
        <div>
          <label className="text-slate-400 text-xs block mb-1">Assignment Prompt Text</label>
          <textarea value={promptText} onChange={e => setPromptText(e.target.value)} rows={4}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-violet-600 resize-none"
            placeholder="e.g. Write a 500-word essay arguing for or against social media regulation. Include at least two counterarguments and address them directly." />
        </div>
        <div>
          <label className="text-slate-400 text-xs block mb-1">Instructor ID (optional)</label>
          <input value={instructorId} onChange={e => setInstructorId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-600" placeholder="instructor-jones" />
        </div>
        {error && <Err msg={error} />}
        <button onClick={sealPrompt} disabled={sealLoading} className="flex items-center gap-2 px-5 py-2.5 bg-violet-700 hover:bg-violet-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
          {sealLoading ? <Spinner /> : <Lock className="w-4 h-4" />} Seal Prompt
        </button>
        {sealResult?.ok && (
          <div className="bg-violet-950/20 border border-violet-700/50 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2"><CheckCircle2 className="w-4 h-4 text-violet-400" /><span className="text-violet-300 text-sm font-semibold">Prompt Sealed</span></div>
            <div className="text-xs text-slate-400 space-y-1">
              <div>Prompt ID: <span className="font-mono text-violet-300">{sealResult.promptId}</span></div>
              <div>Fingerprint: <span className="font-mono text-slate-300">{sealResult.fingerprint?.slice(0, 32)}…</span></div>
            </div>
            <button className="mt-2 text-xs text-violet-400 hover:underline" onClick={() => setEvalPromptId(sealResult.promptId)}>→ Use this Prompt ID in Step 2</button>
          </div>
        )}
      </div>

      {/* Evaluate against sealed prompt */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Step 2 — Score Submission Against Sealed Prompt</h3>
        <div>
          <label className="text-slate-400 text-xs block mb-1">Prompt ID</label>
          <input value={evalPromptId} onChange={e => setEvalPromptId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 font-mono focus:outline-none focus:border-violet-600" placeholder="pmt-xxxxxxxx" />
        </div>
        <div>
          <label className="text-slate-400 text-xs block mb-1">Student Submission</label>
          <textarea value={evalDoc} onChange={e => setEvalDoc(e.target.value)} rows={5}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-violet-600 resize-none"
            placeholder="Paste student submission here…" />
        </div>
        {error && <Err msg={error} />}
        <button onClick={evalWithPrompt} disabled={evalLoading} className="flex items-center gap-2 px-5 py-2.5 bg-violet-700 hover:bg-violet-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
          {evalLoading ? <Spinner /> : <BookOpen className="w-4 h-4" />} Score Relevance
        </button>

        {evalResult?.ok && (
          <div className={`border rounded-xl p-4 ${evalResult.recycledEssayFlag ? "bg-rose-950/20 border-rose-800" : "bg-emerald-950/20 border-emerald-700/50"}`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {evalResult.recycledEssayFlag
                    ? <><TriangleAlert className="w-4 h-4 text-rose-400" /><span className="text-rose-300 text-sm font-semibold">⚠ Recycled Essay Flag</span></>
                    : <><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span className="text-emerald-300 text-sm font-semibold">Submission is Responsive</span></>}
                </div>
                {evalResult.recycledEssayReason && <p className="text-rose-300/80 text-xs">{evalResult.recycledEssayReason}</p>}
                <div className="text-slate-400 text-xs mt-1">{evalResult.summary}</div>
                {evalResult.missingElements?.length > 0 && (
                  <ul className="mt-2 space-y-0.5">{evalResult.missingElements.map((m: string, i: number) => (
                    <li key={i} className="text-xs text-amber-300/80 flex gap-1"><span>·</span>{m}</li>
                  ))}</ul>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className={`text-3xl font-bold ${evalResult.relevanceScore < 35 ? "text-rose-400" : evalResult.relevanceScore < 65 ? "text-amber-400" : "text-emerald-400"}`}>{evalResult.relevanceScore}%</div>
                <div className="text-slate-500 text-xs">relevance</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 5: Section Mesh (Gap 5)
// ─────────────────────────────────────────────────────────────────────────────

function TabSections() {
  const [sectionId, setSectionId]   = useState("");
  const [sectionName, setSectionName] = useState("");
  const [section, setSection]       = useState<any>(null);
  const [enrollResult, setEnrollResult] = useState<any>(null);

  const [regDoc, setRegDoc]         = useState("");
  const [regFp, setRegFp]           = useState("");
  const [regAiScore, setRegAiScore] = useState(50);
  const [regResult, setRegResult]   = useState<any>(null);

  const [simFp, setSimFp]           = useState("");
  const [simResult, setSimResult]   = useState<any>(null);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);

  async function enroll() {
    if (!sectionId) { setError("sectionId required"); return; }
    setError(null); setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/sections/enroll`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectionId, sectionName: sectionName || sectionId }),
      });
      const d = await r.json(); setEnrollResult(d);
      if (d.ok) loadSection(sectionId);
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    setLoading(false);
  }

  async function loadSection(sid: string) {
    if (!sid) return;
    try { const r = await fetch(`${API_BASE}/api/authentiaad/sections/${encodeURIComponent(sid)}`); if (r.ok) setSection(await r.json()); } catch { /**/ }
  }

  async function register() {
    if (!sectionId) { setError("Enroll a section first"); return; }
    setError(null); setLoading(true);
    try {
      const body: any = { aiScore: regAiScore };
      if (regDoc.trim()) body.document = regDoc.trim();
      else if (regFp.trim()) body.fingerprint = regFp.trim();
      else { setError("Provide document text or fingerprint"); setLoading(false); return; }
      const r = await fetch(`${API_BASE}/api/authentiaad/sections/${encodeURIComponent(sectionId)}/register`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const d = await r.json(); setRegResult(d);
      if (d.ok) loadSection(sectionId);
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    setLoading(false);
  }

  async function checkSimilarity() {
    if (!sectionId || !simFp) { setError("Section ID and fingerprint required"); return; }
    setError(null); setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/sections/${encodeURIComponent(sectionId)}/similarity/${encodeURIComponent(simFp)}`);
      setSimResult(await r.json());
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    setLoading(false);
  }

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/40 border border-cyan-900/40 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-2"><Layers className="w-4 h-4 text-cyan-400" /><span className="text-cyan-300 text-sm font-semibold">Gap 5 — Course-Section Similarity Mesh (CSM-CR)</span></div>
        <p className="text-slate-400 text-xs">Public-corpus plagiarism misses in-class collusion — two students submitting similar original work that neither copied from the internet. This indexes every submission in a section and checks new ones against the whole class via keyword similarity (Jaccard coefficient).</p>
      </div>

      {/* Enroll section */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Enroll a Course Section</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="text-slate-400 text-xs block mb-1">Section ID</label><input value={sectionId} onChange={e => setSectionId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600" placeholder="ENG-101-A-fall2026" /></div>
          <div><label className="text-slate-400 text-xs block mb-1">Section Name (optional)</label><input value={sectionName} onChange={e => setSectionName(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600" placeholder="English 101 Section A" /></div>
        </div>
        {error && <Err msg={error} />}
        <div className="flex gap-3">
          <button onClick={enroll} disabled={loading} className="flex items-center gap-2 px-5 py-2.5 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">{loading ? <Spinner /> : <Layers className="w-4 h-4" />} Enroll Section</button>
          <button onClick={() => loadSection(sectionId)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm rounded-lg transition-colors">Load Section</button>
        </div>
        {section?.ok && (
          <div className="bg-cyan-950/20 border border-cyan-800/50 rounded-xl p-4 text-xs">
            <div className="text-cyan-300 font-semibold mb-1">{section.name}</div>
            <div className="text-slate-400">{section.submissionCount} submissions indexed</div>
            {section.submissions?.length > 0 && (
              <div className="mt-2 space-y-1 max-h-32 overflow-auto">
                {section.submissions.map((s: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 text-slate-500">
                    <span className="font-mono">{s.fingerprint?.slice(0, 16)}…</span>
                    <span className={`${s.aiScore > 70 ? "text-rose-400" : s.aiScore > 40 ? "text-amber-400" : "text-emerald-400"}`}>{s.aiScore}%</span>
                    <span>{new Date(s.ts).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Register submission */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Register Submission into Section</h3>
        <div>
          <label className="text-slate-400 text-xs block mb-1">Document text (to index keywords)</label>
          <textarea value={regDoc} onChange={e => setRegDoc(e.target.value)} rows={4} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600 resize-none" placeholder="Paste document text OR enter fingerprint below" />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="text-slate-400 text-xs block mb-1">Fingerprint (if text omitted)</label><input value={regFp} onChange={e => setRegFp(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:outline-none focus:border-cyan-600" placeholder="sha256 from evaluate" /></div>
          <div><label className="text-slate-400 text-xs block mb-1">AI Score</label><input type="number" min={0} max={100} value={regAiScore} onChange={e => setRegAiScore(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600" /></div>
        </div>
        <button onClick={register} disabled={loading} className="flex items-center gap-2 px-5 py-2.5 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">{loading ? <Spinner /> : <FileText className="w-4 h-4" />} Register Submission</button>
        {regResult && <div className={`text-xs px-4 py-2 rounded-lg border ${regResult.registered ? "bg-emerald-950/20 border-emerald-800 text-emerald-300" : "bg-slate-800 border-slate-700 text-slate-400"}`}>{regResult.registered ? `Registered — ${regResult.keywordsIndexed} keywords indexed (${regResult.submissionCount} total in section)` : `Not registered: ${regResult.reason}`}</div>}
      </div>

      {/* Similarity check */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Check Similarity Against Section</h3>
        <div><label className="text-slate-400 text-xs block mb-1">Fingerprint to check</label><input value={simFp} onChange={e => setSimFp(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:outline-none focus:border-cyan-600" placeholder="sha256 fingerprint (must be registered)" /></div>
        <button onClick={checkSimilarity} disabled={loading} className="flex items-center gap-2 px-5 py-2.5 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">{loading ? <Spinner /> : <Search className="w-4 h-4" />} Check Similarity</button>
        {simResult?.ok && (
          <div className={`border rounded-xl p-4 ${simResult.collusionFlag ? "bg-rose-950/20 border-rose-800" : "bg-emerald-950/20 border-emerald-700/50"}`}>
            <div className="flex items-center gap-2 mb-1">
              {simResult.collusionFlag ? <><TriangleAlert className="w-4 h-4 text-rose-400" /><span className="text-rose-300 text-sm font-semibold">⚠ Collusion Flag — {simResult.highestSimilarity}% similarity</span></> : <><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span className="text-emerald-300 text-sm font-semibold">Passed — max similarity {simResult.highestSimilarity}%</span></>}
            </div>
            {simResult.collusionReason && <p className="text-rose-300/80 text-xs mb-2">{simResult.collusionReason}</p>}
            {simResult.topMatches?.length > 0 && (
              <div className="space-y-1 mt-2">
                {simResult.topMatches.map((m: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 text-xs text-slate-400">
                    <span className="font-mono">{m.fingerprint?.slice(0, 16)}…</span>
                    <span className={`font-semibold ${m.similarity >= 60 ? "text-rose-400" : m.similarity >= 40 ? "text-amber-400" : "text-slate-400"}`}>{m.similarity}% similar</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 6: Model Readiness (FAM-ADR GP-#1388–#1397)
// ─────────────────────────────────────────────────────────────────────────────

function ReadinessMeter({ label, value, target = 90 }: { label: string; value: number; target?: number }) {
  const pct   = Math.min(100, Math.max(0, value));
  const meets = pct >= target;
  const color = pct >= target ? "bg-emerald-500" : pct >= target - 10 ? "bg-amber-500" : "bg-rose-500";
  const text  = pct >= target ? "text-emerald-400" : pct >= target - 10 ? "text-amber-400" : "text-rose-400";
  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className="text-xs text-slate-400 font-mono">{label}</span>
        <span className={`text-xs font-bold ${text}`}>{pct.toFixed(1)}% {meets ? "✓" : "✗"}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function EngineCard({ cal, target = 90 }: { cal: any; target?: number }) {
  const curF1  = parseFloat((cal.current.f1 * 100).toFixed(1));
  const optF1  = parseFloat((cal.optimal.f1 * 100).toFixed(1));
  const curAcc = parseFloat((cal.current.accuracy * 100).toFixed(1));
  const optAcc = parseFloat((cal.optimal.accuracy * 100).toFixed(1));
  return (
    <div className={`border rounded-xl p-4 ${cal.meetsTarget ? "border-emerald-800/50 bg-emerald-950/10" : "border-amber-800/50 bg-amber-950/10"}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="font-mono text-sm font-bold text-slate-200 uppercase">{cal.name}</span>
        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${cal.meetsTarget ? "bg-emerald-900/60 text-emerald-300" : "bg-amber-900/60 text-amber-300"}`}>
          {cal.meetsTarget ? "READY" : `−${cal.gapToTarget.toFixed(1)}pp`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        <div className="bg-slate-800/60 rounded-lg p-2">
          <div className="text-slate-500 mb-0.5">Current (t=50)</div>
          <div className="font-bold text-slate-300">F1 {curF1}%</div>
          <div className="text-slate-500">Acc {curAcc}%</div>
        </div>
        <div className="bg-slate-800/60 rounded-lg p-2">
          <div className="text-slate-500 mb-0.5">Optimal (t={cal.optimal.threshold})</div>
          <div className={`font-bold ${cal.meetsTarget ? "text-emerald-400" : "text-amber-400"}`}>F1 {optF1}%</div>
          <div className="text-slate-500">Acc {optAcc}%</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 text-[10px] text-center">
        {[["TP", cal.optimal.tp], ["FP", cal.optimal.fp], ["TN", cal.optimal.tn], ["FN", cal.optimal.fn],
          ["Prec", (cal.optimal.precision*100).toFixed(0)+"%"], ["Rec", (cal.optimal.recall*100).toFixed(0)+"%"]].map(([k, v]) => (
          <div key={String(k)} className="bg-slate-900/60 rounded px-1 py-1">
            <div className="text-slate-600">{k}</div>
            <div className="text-slate-300 font-mono font-semibold">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabReadiness() {
  const [loading, setLoading] = useState(false);
  const [report, setReport]   = useState<any>(null);
  const [error, setError]     = useState<string | null>(null);

  async function runCheck() {
    setError(null);
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/readiness`);
      const d = await r.json();
      if (!d.ok) throw new Error(d.error ?? "Readiness check failed");
      setReport(d);
    } catch (e: any) {
      setError(e.message ?? "Request failed");
    } finally {
      setLoading(false);
    }
  }

  const TARGET = 90;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-slate-900/40 border border-violet-900/40 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-2 flex-wrap">
          <ShieldCheck className="w-5 h-5 text-violet-400" />
          <span className="text-violet-300 text-sm font-semibold">FAM-ADR — Authentia Detection Readiness</span>
          <span className="font-mono text-xs px-1.5 py-0.5 rounded border text-violet-400 bg-violet-950/60 border-violet-800">RDNS-CR</span>
          <span className="font-mono text-xs text-slate-500 ml-auto">GP-#1388–#1397</span>
        </div>
        <p className="text-slate-400 text-xs mb-4">
          Runs the full calibration suite against the 80-sample labeled corpus (40 AI · 40 human).
          Finds the Youden-optimal decision threshold for each engine, optimizes GSCR ensemble weights,
          computes per-engine F1/precision/recall, and emits an overall readiness score.
          A score ≥90 marks the system production-ready and caches the adaptive thresholds into live evaluation.
        </p>
        <div className="flex flex-wrap gap-3 items-center">
          <button
            onClick={runCheck}
            disabled={loading}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-violet-700 hover:bg-violet-600 disabled:opacity-40 text-white"
          >
            {loading
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Running calibration…</>
              : <><ShieldCheck className="w-4 h-4" /> Run Readiness Check</>}
          </button>
          {report && (
            <span className="text-xs text-slate-500">
              Corpus: {report.corpusSize} samples · {report.processingMs}ms · {report.receipt?.ts?.slice(0,19).replace("T"," ")} UTC
            </span>
          )}
        </div>
        {error && <p className="mt-2 text-rose-400 text-xs">{error}</p>}
      </div>

      {report && (
        <>
          {/* Overall readiness score */}
          <div className={`border rounded-2xl p-6 text-center ${report.readyForProduction ? "border-emerald-700/60 bg-emerald-950/20" : "border-amber-700/60 bg-amber-950/20"}`}>
            <div className={`text-6xl font-black mb-1 ${report.readyForProduction ? "text-emerald-400" : "text-amber-400"}`}>{report.readinessScore}</div>
            <div className="text-slate-400 text-sm mb-3">Readiness Score / 100 (target: {TARGET})</div>
            <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-bold text-sm ${report.readyForProduction ? "bg-emerald-900/60 text-emerald-300" : "bg-amber-900/60 text-amber-300"}`}>
              {report.readyForProduction
                ? <><CheckCircle2 className="w-4 h-4" /> PRODUCTION READY — adaptive thresholds wired into live eval</>
                : <><AlertTriangle className="w-4 h-4" /> NOT YET READY — {report.topWeakness}</>}
            </div>
          </div>

          {/* Per-engine cards */}
          <div>
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide mb-3">Per-Engine Calibration (CALI-CR · THRX-CR)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {["nucleus","dtop","sskl","ciag","grand"].map(eng => (
                <EngineCard key={eng} cal={report.engines[eng]} target={TARGET} />
              ))}
            </div>
          </div>

          {/* Ensemble weights */}
          <div className="border border-slate-700 rounded-xl p-4 bg-slate-900/40">
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide mb-3">ENSB-CR — Ensemble Weight Optimizer</p>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500 mb-2">Current weights (30/25/25/20)</div>
                {["Nucleus","DTOP","SSKL","CIAG"].map((e, i) => (
                  <div key={e} className="flex justify-between mb-1">
                    <span className="text-slate-400 font-mono">{e}</span>
                    <span className="text-slate-300 font-bold">{report.ensemble.currentWeights[i]}%</span>
                  </div>
                ))}
                <div className="text-slate-600 mt-1">F1: {report.ensemble.currentF1}%</div>
              </div>
              <div>
                <div className="text-emerald-500 mb-2">Optimized weights (+{report.ensemble.improvement > 0 ? report.ensemble.improvement : 0}pp F1)</div>
                {["Nucleus","DTOP","SSKL","CIAG"].map((e, i) => {
                  const changed = report.ensemble.optimizedWeights[i] !== report.ensemble.currentWeights[i];
                  return (
                    <div key={e} className="flex justify-between mb-1">
                      <span className="text-slate-400 font-mono">{e}</span>
                      <span className={`font-bold ${changed ? "text-amber-400" : "text-slate-300"}`}>{report.ensemble.optimizedWeights[i]}%</span>
                    </div>
                  );
                })}
                <div className="text-emerald-400 mt-1 font-bold">F1: {report.ensemble.optimizedF1}%</div>
              </div>
            </div>
          </div>

          {/* Adaptive thresholds */}
          <div className="border border-slate-700 rounded-xl p-4 bg-slate-900/40">
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide mb-3">ADPT-CR — Adaptive Thresholds (live eval)</p>
            <div className="grid grid-cols-5 gap-2">
              {Object.entries(report.adaptiveThresholds as Record<string,number>).map(([eng, thr]) => (
                <div key={eng} className="bg-slate-800/60 rounded-lg p-3 text-center">
                  <div className="text-slate-500 text-[10px] uppercase font-mono mb-1">{eng}</div>
                  <div className={`font-mono font-bold text-lg ${thr !== 50 ? "text-violet-400" : "text-slate-400"}`}>{thr}</div>
                  {thr !== 50 && <div className="text-[9px] text-violet-500">calibrated</div>}
                </div>
              ))}
            </div>
          </div>

          {/* Benchmark comparison */}
          <div className="border border-slate-700 rounded-xl p-4 bg-slate-900/40">
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide mb-3">BNCM-CR — Benchmark Comparison vs Naive Baseline</p>
            <div className="grid grid-cols-2 gap-4 text-xs">
              {[
                { label: "Naive baseline (transition-word count)", m: report.benchmark.baseline },
                { label: "GP Grand Engine (GSCR @ optimal threshold)", m: report.benchmark.grandOptimal },
              ].map(({ label, m }) => (
                <div key={label} className="bg-slate-800/50 rounded-lg p-3">
                  <div className="text-slate-500 text-[10px] mb-2">{label}</div>
                  {[["F1",`${(m.f1*100).toFixed(1)}%`],["Acc",`${(m.accuracy*100).toFixed(1)}%`],
                    ["Prec",`${(m.precision*100).toFixed(1)}%`],["Rec",`${(m.recall*100).toFixed(1)}%`]].map(([k,v]) => (
                    <div key={String(k)} className="flex justify-between mb-0.5">
                      <span className="text-slate-500">{k}</span><span className="text-slate-300 font-semibold">{v}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-3 text-center text-xs">
              <span className="text-emerald-400 font-semibold">GP engines outperform naive baseline by +{report.benchmark.improvementF1}pp F1 · +{report.benchmark.improvementAccuracy}pp accuracy</span>
            </div>
          </div>

          {/* F1 summary meters */}
          <div className="border border-slate-700 rounded-xl p-4 bg-slate-900/40 space-y-2">
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide mb-3">PREC-CR — Precision · Recall Audit</p>
            <ReadinessMeter label="Grand engine precision @ optimal threshold" value={report.precisionAudit.grandPrecisionAtOptimal} target={80} />
            <ReadinessMeter label="Grand engine recall @ optimal threshold"    value={report.precisionAudit.grandRecallAtOptimal}    target={80} />
            <ReadinessMeter label="Grand engine F1 @ optimal threshold"        value={report.engines.grand.optimal.f1 * 100}         target={TARGET} />
            {(report.precisionAudit.precisionBelowFloor || report.precisionAudit.recallBelowFloor) && (
              <div className="flex items-center gap-2 text-rose-400 text-xs mt-2 bg-rose-950/20 border border-rose-800/40 rounded-lg px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Precision or recall below 80% floor — production use blocked by PREC-CR gate until resolved.
              </div>
            )}
          </div>

          {/* Confidence bands sample table */}
          <div className="border border-slate-700 rounded-xl p-4 bg-slate-900/40">
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wide mb-3">CNFD-CR — Confidence Bands (first 20 samples)</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-700">
                    <th className="text-left pb-2 font-mono">ID</th>
                    <th className="text-right pb-2">Score</th>
                    <th className="text-center pb-2">Label</th>
                    <th className="text-center pb-2">Pred</th>
                    <th className="text-center pb-2">Band</th>
                    <th className="text-center pb-2">✓/✗</th>
                  </tr>
                </thead>
                <tbody>
                  {(report.bands as any[]).slice(0, 20).map((b: any) => (
                    <tr key={b.sampleId} className="border-b border-slate-800/50">
                      <td className="py-1 font-mono text-slate-400">{b.sampleId}</td>
                      <td className="py-1 text-right font-mono">{b.score}</td>
                      <td className="py-1 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${b.label === "ai" ? "bg-rose-900/60 text-rose-300" : "bg-emerald-900/60 text-emerald-300"}`}>{b.label}</span>
                      </td>
                      <td className="py-1 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${b.prediction === "ai" ? "bg-rose-900/40 text-rose-400" : "bg-emerald-900/40 text-emerald-400"}`}>{b.prediction}</span>
                      </td>
                      <td className="py-1 text-center">
                        <span className={`text-[10px] font-mono ${b.band === "high" ? "text-emerald-400" : b.band === "medium" ? "text-amber-400" : "text-slate-500"}`}>{b.band}</span>
                      </td>
                      <td className="py-1 text-center text-base">{b.correct ? "✓" : <span className="text-rose-400">✗</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* RDNS-CR receipt */}
          {report.receipt && (
            <ReceiptCard
              title="RDNS-CR — Readiness Score Gate (FAM-ADR GP-#1392)"
              color="text-violet-400 bg-violet-950/60 border-violet-800"
              receipt={report.receipt}
            />
          )}
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 7: Calibration (Gap 6)
// ─────────────────────────────────────────────────────────────────────────────

function TabCalibration() {
  const [latest, setLatest]       = useState<any>(null);
  const [history, setHistory]     = useState<any[]>([]);
  const [calResult, setCalResult] = useState<any>(null);
  const [running, setRunning]     = useState(false);
  const [error, setError]         = useState<string | null>(null);

  const loadLatest = useCallback(async () => {
    try { const r = await fetch(`${API_BASE}/api/authentiaad/calibration/latest`); if (r.ok) setLatest(await r.json()); } catch { /**/ }
  }, []);

  const loadHistory = useCallback(async () => {
    try { const r = await fetch(`${API_BASE}/api/authentiaad/calibration/history`); if (r.ok) setHistory((await r.json()).history ?? []); } catch { /**/ }
  }, []);

  useEffect(() => { loadLatest(); loadHistory(); }, [loadLatest, loadHistory]);

  async function runCalibration() {
    setError(null); setCalResult(null); setRunning(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/calibrate`, { method: "POST" });
      const d = await r.json();
      setCalResult(d);
      if (d.ok) { loadLatest(); loadHistory(); }
      else setError(d.error ?? "Calibration failed");
    } catch (e) { setError(e instanceof Error ? e.message : "Network error"); }
    setRunning(false);
  }

  const statusColor = (acc: number) => acc >= 85 ? "text-emerald-400" : acc >= 65 ? "text-amber-400" : "text-rose-400";
  const statusBorder = (acc: number) => acc >= 85 ? "border-emerald-800/50 bg-emerald-950/20" : acc >= 65 ? "border-amber-800/50 bg-amber-950/20" : "border-rose-800/50 bg-rose-950/20";

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/40 border border-amber-900/40 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-2"><Gauge className="w-4 h-4 text-amber-400" /><span className="text-amber-300 text-sm font-semibold">Gap 6 — Detector Calibration Chain (DCC-CR)</span></div>
        <p className="text-slate-400 text-xs">AI detection models degrade silently as generative models evolve. Runs the detector against 8 reference samples (4 known-AI, 4 known-human) and issues a DCC-CR receipt with accuracy at that moment. Every evaluation receipt references the calibration timestamp.</p>
      </div>

      {/* Latest calibration status */}
      {latest?.calibrated ? (
        <div className={`border rounded-2xl p-5 ${statusBorder(latest.accuracy)}`}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Gauge className={`w-4 h-4 ${statusColor(latest.accuracy)}`} />
                <span className={`text-sm font-semibold ${statusColor(latest.accuracy)}`}>Calibration: {latest.calibrationStatus?.toUpperCase()}</span>
                <span className="font-mono text-xs text-slate-500">DCC-CR</span>
              </div>
              <div className="text-slate-400 text-xs">Run {latest.daysSinceLast} days ago · {latest.correct}/{latest.corpusSize} samples correct</div>
              <div className="text-slate-500 text-xs mt-0.5">ID: <span className="font-mono">{latest.calibrationId}</span></div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-4xl font-bold ${statusColor(latest.accuracy)}`}>{latest.accuracy}%</div>
              <div className="text-slate-500 text-xs">accuracy</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-800/30 border border-slate-700 rounded-xl p-5 text-center text-slate-500 text-sm">No calibration runs yet</div>
      )}

      {/* Run calibration */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h3 className="text-slate-300 text-sm font-semibold">Run Calibration</h3>
        <p className="text-slate-500 text-xs">Evaluates 8 reference samples (4 known-AI + 4 known-human) against the SpiderClaw local model. Takes 30s–3min depending on model speed. Results are stored in the calibration chain.</p>
        {error && <Err msg={error} />}
        <button onClick={runCalibration} disabled={running} className="flex items-center gap-2 px-5 py-2.5 bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
          {running ? <><Spinner /><span>Running calibration — this may take a minute…</span></> : <><FlaskConical className="w-4 h-4" />Run Calibration Now</>}
        </button>

        {calResult?.ok && (
          <div className="space-y-4 mt-2">
            <div className={`border rounded-xl p-4 ${statusBorder(calResult.accuracy)}`}>
              <div className="flex items-start justify-between gap-4 mb-3">
                <div>
                  <div className={`text-sm font-semibold ${statusColor(calResult.accuracy)} mb-1`}>Calibration Complete</div>
                  <div className="text-slate-400 text-xs">{calResult.interpretation}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-3xl font-bold ${statusColor(calResult.accuracy)}`}>{calResult.accuracy}%</div>
                  <div className="text-slate-500 text-xs">{calResult.correct}/{calResult.corpusSize} correct</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-rose-950/30 border border-rose-900/50 rounded-lg p-3">
                  <div className="text-rose-300 font-semibold mb-1">Known-AI samples: {calResult.aiAccuracy}%</div>
                  {calResult.aiSampleResults?.map((s: any) => (
                    <div key={s.id} className={`flex items-center gap-2 ${s.correct ? "text-emerald-400" : "text-rose-400"}`}>
                      {s.correct ? "✓" : "✗"} <span className="text-slate-400">{s.label.slice(4)}</span> → {s.predictedVerdict} ({s.aiScore}%)
                    </div>
                  ))}
                </div>
                <div className="bg-emerald-950/30 border border-emerald-900/50 rounded-lg p-3">
                  <div className="text-emerald-300 font-semibold mb-1">Known-Human samples: {calResult.humanAccuracy}%</div>
                  {calResult.humanSampleResults?.map((s: any) => (
                    <div key={s.id} className={`flex items-center gap-2 ${s.correct ? "text-emerald-400" : "text-rose-400"}`}>
                      {s.correct ? "✓" : "✗"} <span className="text-slate-400">{s.label.slice(7)}</span> → {s.predictedVerdict} ({s.aiScore}%)
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <ReceiptCard title="DCC-CR calibration receipt" color="text-amber-400 bg-amber-950/60 border-amber-800" receipt={calResult.dccReceipt} />
          </div>
        )}
      </div>

      {/* History */}
      {history.length > 0 && (
        <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
          <h3 className="text-slate-300 text-sm font-semibold mb-3">Calibration History</h3>
          <div className="space-y-2">
            {history.map((h: any) => (
              <div key={h.calibrationId} className="flex items-center gap-4 px-4 py-2.5 bg-slate-800/40 border border-slate-700 rounded-lg text-xs">
                <span className={`font-bold w-12 ${statusColor(h.accuracy)}`}>{h.accuracy}%</span>
                <span className="text-slate-400">{h.correct}/{h.corpusSize} correct</span>
                <span className="text-slate-600 font-mono">{h.calibrationId}</span>
                <span className="text-slate-600 ml-auto">{new Date(h.ts).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab 2: Authentia C2 Bridge (FAM-ATHR)
// ─────────────────────────────────────────────────────────────────────────────

type C2Status = { ok: boolean; connected: boolean; keyStatus: string; keyPrefix?: string; baseUrl?: string; probeMs?: number; httpStatus?: number; error?: string };
type C2Result = {
  ok: boolean; mode: "live" | "fallback"; athrId: string; verdict: string; score: number;
  confidence: number; signals: unknown[]; latencyMs: number; receipts: Record<string, unknown>;
  apiStatus?: string; fallbackData?: Record<string, unknown>; raw?: Record<string, unknown>;
};
type HistoryItem = { id?: string; verdict?: string; score?: number; submittedAt?: string; [k: string]: unknown };

function ConnectionBadge({ status }: { status: C2Status | null }) {
  if (!status) return null;
  if (status.connected) return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-950/60 border border-emerald-700 rounded-lg text-emerald-400 text-xs">
      <Wifi className="w-3.5 h-3.5" /><span className="font-semibold">Live</span>
      <span className="text-emerald-600">·</span>
      <span className="text-emerald-600">{status.keyPrefix}</span>
      {status.probeMs != null && <span className="text-emerald-700 ml-1">{status.probeMs}ms</span>}
    </div>
  );
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-950/60 border border-amber-700 rounded-lg text-amber-400 text-xs">
      <WifiOff className="w-3.5 h-3.5" />
      <span className="font-semibold">{status.keyStatus === "missing" ? "Key not set" : status.keyStatus === "invalid_or_wrong_endpoint" ? "401 — key or URL mismatch" : "Unreachable"}</span>
      <span className="text-amber-600">· fallback active</span>
    </div>
  );
}

function TabAuthentiaC2() {
  const [status, setStatus]   = useState<C2Status | null>(null);
  const [probing, setProbing] = useState(false);
  const [text, setText]       = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult]   = useState<C2Result | null>(null);
  const [error, setError]     = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [histLoading, setHistLoading] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  const probe = useCallback(async () => {
    setProbing(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentia/status`);
      if (r.ok) setStatus(await r.json());
    } catch { /**/ }
    setProbing(false);
  }, []);

  const loadHistory = useCallback(async () => {
    setHistLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentia/history?limit=10`);
      if (r.ok) {
        const d = await r.json();
        if (d.ok && Array.isArray(d.history)) setHistory(d.history);
      }
    } catch { /**/ }
    setHistLoading(false);
  }, []);

  useEffect(() => { probe(); }, [probe]);

  async function runAnalyze() {
    if (text.trim().length < 20) { setError("Paste at least 20 characters."); return; }
    setError(null); setResult(null); setRunning(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentia/analyze`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, submitterId: "kojie-tools-ui" }),
      });
      const d = await r.json();
      if (d.ok || d.verdict) { setResult(d); loadHistory(); }
      else setError(d.error ?? "Analysis failed");
    } catch (e) { setError(e instanceof Error ? e.message : "Network error"); }
    setRunning(false);
  }

  const modeLabel = result?.mode === "live" ? "🟢 Live Authentia" : "🟡 Local Fallback";
  const modeColor = result?.mode === "live" ? "text-emerald-400 bg-emerald-950/60 border-emerald-700" : "text-amber-400 bg-amber-950/60 border-amber-700";

  return (
    <div className="space-y-6">
      {/* Arch overview */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h3 className="text-slate-200 font-semibold text-sm flex items-center gap-2">
              <Radio className="w-4 h-4 text-cyan-400" />Authentia C2 Bridge
              <span className="font-mono text-xs text-cyan-400 bg-cyan-950/60 border border-cyan-800 px-1.5 py-0.5 rounded">FAM-ATHR</span>
            </h3>
            <p className="text-slate-500 text-xs mt-0.5">Live detection via Authentia AI-writing API · GP receipt chain ATHR/ATHP/ATHI/ATHV-CR</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <ConnectionBadge status={status} />
            <button onClick={probe} disabled={probing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 text-xs hover:text-slate-200 transition-colors disabled:opacity-50">
              {probing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}Probe
            </button>
          </div>
        </div>

        {/* Architecture flow */}
        <div className="space-y-0">
          {[
            { icon: Globe,      color: "blue",    title: "Authentia AI-Writing Detection",    sub: `${status?.baseUrl ?? "authentiaad.com"} · X-API-Key auth · /api/analyze`, tag: "LIVE" },
            null,
            { icon: ShieldCheck,color: "emerald", title: "ATHR-CR — Authentia Receipt",       sub: "verdict + score + text-hash · HMAC-sealed", tag: "ATHR-CR" },
            null,
            { icon: Lock,       color: "violet",  title: "ATHI-CR — Integrity Chain",         sub: "SHA-256(text):SHA-256(response):chainHash", tag: "ATHI-CR" },
            null,
            { icon: Bot,        color: "cyan",    title: "ATHV-CR — Verdict Normalisation",   sub: "raw → GP standard ai/human/uncertain · confidence", tag: "ATHV-CR" },
            null,
            { icon: Radio,      color: "amber",   title: "ATHO-CR — Offline Fallback",        sub: "SpiderClaw local inference when API unavailable", tag: "ATHO-CR" },
          ].map((item, i) => {
            if (!item) return <div key={i} className="ml-5 w-px h-4 bg-slate-700" />;
            const bg: Record<string, string>  = { blue: "bg-blue-950/60 border-blue-700", emerald: "bg-emerald-950/60 border-emerald-700", violet: "bg-violet-950/60 border-violet-700", cyan: "bg-cyan-950/60 border-cyan-700", amber: "bg-amber-950/60 border-amber-700" };
            const ic: Record<string, string>  = { blue: "text-blue-400", emerald: "text-emerald-400", violet: "text-violet-400", cyan: "text-cyan-400", amber: "text-amber-400" };
            const tag: Record<string, string> = { blue: "text-blue-400 bg-blue-950/60 border-blue-800", emerald: "text-emerald-400 bg-emerald-950/60 border-emerald-800", violet: "text-violet-400 bg-violet-950/60 border-violet-800", cyan: "text-cyan-400 bg-cyan-950/60 border-cyan-800", amber: "text-amber-400 bg-amber-950/60 border-amber-800" };
            const Icon = item.icon;
            return (
              <div key={i} className="flex items-start gap-3">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${bg[item.color]}`}><Icon className={`w-4 h-4 ${ic[item.color]}`} /></div>
                <div className="pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm font-semibold ${ic[item.color]}`}>{item.title}</span>
                    <span className={`font-mono text-xs px-1.5 py-0.5 rounded border ${tag[item.color]}`}>{item.tag}</span>
                  </div>
                  <div className="text-slate-500 text-xs mt-0.5">{item.sub}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Config inspector (collapsible) */}
        {status && (
          <div className="mt-4 pt-4 border-t border-slate-700/50">
            <button onClick={() => setShowConfig(o => !o)} className="flex items-center gap-1.5 text-slate-500 text-xs hover:text-slate-300 transition-colors">
              {showConfig ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}Connection details
            </button>
            {showConfig && (
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  { label: "Base URL",    value: status.baseUrl ?? "—" },
                  { label: "Key prefix",  value: status.keyPrefix ?? "—" },
                  { label: "HTTP status", value: status.httpStatus != null ? String(status.httpStatus) : "—" },
                  { label: "Key status",  value: status.keyStatus },
                  { label: "Probe ms",    value: status.probeMs != null ? `${status.probeMs}ms` : "—" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-slate-800/40 rounded-lg px-3 py-2">
                    <div className="text-slate-500">{label}</div>
                    <div className="text-slate-300 font-mono truncate">{value}</div>
                  </div>
                ))}
              </div>
            )}
            {status.keyStatus === "invalid_or_wrong_endpoint" && (
              <div className="mt-3 bg-amber-950/30 border border-amber-800/60 rounded-xl p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-amber-300 text-xs space-y-1">
                    <div className="font-semibold">API returned 401 — possible causes:</div>
                    <ul className="text-amber-400/80 space-y-0.5 ml-1">
                      <li>• The key was issued against a different base URL</li>
                      <li>• Set <code className="bg-amber-950 px-1 rounded">AUTHENTIA_BASE_URL</code> to the URL where your key was registered</li>
                      <li>• Confirm the key is active in your Authentia dashboard</li>
                    </ul>
                    <div className="text-amber-500/70 pt-1">Until resolved, all submissions automatically use the local SpiderClaw fallback.</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Analyze panel */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
        <h2 className="text-slate-200 font-semibold text-sm flex items-center gap-2">
          <Zap className="w-4 h-4 text-cyan-400" />Live Analysis
          {result && <span className={`font-mono text-xs px-2 py-0.5 rounded border ${modeColor}`}>{modeLabel}</span>}
        </h2>
        <textarea value={text} onChange={e => setText(e.target.value)} rows={6}
          className="w-full bg-slate-950/80 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600 resize-none"
          placeholder="Paste document text here — will be sent to Authentia API for AI-writing detection…" />
        {error && <Err msg={error} />}
        <button onClick={runAnalyze} disabled={running || text.trim().length < 20}
          className="flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
          {running ? "Analyzing…" : "Analyze via Authentia C2"}
        </button>
      </div>

      {/* Result */}
      {result && result.verdict && (
        <div className="space-y-4">
          <div className={`border rounded-2xl p-5 ${result.verdict === "ai" ? "bg-rose-950/20 border-rose-800/60" : result.verdict === "human" ? "bg-emerald-950/20 border-emerald-800/60" : "bg-amber-950/20 border-amber-800/60"}`}>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className={`font-mono text-xs px-2 py-0.5 rounded border ${modeColor}`}>{modeLabel}</span>
                  <span className={`font-mono text-xs px-2 py-0.5 rounded border ${verdictColor(result.verdict)}`}>{result.verdict.toUpperCase()}</span>
                  <span className="font-mono text-xs text-slate-500">{result.athrId}</span>
                </div>
                {result.mode === "fallback" && result.apiStatus && (
                  <div className="text-amber-400/70 text-xs mb-2">API status: {result.apiStatus}</div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className={`text-4xl font-bold ${result.score > 70 ? "text-rose-400" : result.score > 40 ? "text-amber-400" : "text-emerald-400"}`}>{result.score}%</div>
                <div className="text-slate-500 text-xs">AI probability</div>
                <div className="text-slate-500 text-xs">{result.confidence}% confidence</div>
                <div className={`font-mono text-xs mt-1 ${speedColor(result.latencyMs)}`}>{result.latencyMs}ms</div>
              </div>
            </div>
            {result.signals && result.signals.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-700/50">
                <div className="text-slate-400 text-xs mb-1.5 font-semibold">Evidence signals ({result.signals.length}):</div>
                <div className="space-y-1">
                  {(result.signals as string[]).slice(0, 5).map((s: string, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-400">
                      <Bot className="w-3 h-3 shrink-0 mt-0.5 text-cyan-400" />{typeof s === "string" ? s : JSON.stringify(s)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Receipt chain */}
          <div className="space-y-2">
            {!!result.receipts?.athr && <ReceiptCard title="Authentia Receipt" color="text-cyan-400 bg-cyan-950/60 border-cyan-800" receipt={result.receipts.athr as Record<string, unknown>} />}
            {!!result.receipts?.athp && <ReceiptCard title="Provenance"        color="text-blue-400 bg-blue-950/60 border-blue-800" receipt={result.receipts.athp as Record<string, unknown>} />}
            {!!result.receipts?.athi && <ReceiptCard title="Integrity Chain"   color="text-violet-400 bg-violet-950/60 border-violet-800" receipt={result.receipts.athi as Record<string, unknown>} />}
            {!!result.receipts?.athv && <ReceiptCard title="Verdict Norm."     color="text-emerald-400 bg-emerald-950/60 border-emerald-800" receipt={result.receipts.athv as Record<string, unknown>} />}
            {!!result.receipts?.athl && <ReceiptCard title="Latency Chain"     color="text-amber-400 bg-amber-950/60 border-amber-800" receipt={result.receipts.athl as Record<string, unknown>} />}
            {!!result.receipts?.atho && <ReceiptCard title="Offline Fallback"  color="text-orange-400 bg-orange-950/60 border-orange-800" receipt={result.receipts.atho as Record<string, unknown>} />}
          </div>
        </div>
      )}

      {/* History */}
      <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-slate-200 font-semibold text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-400" />Submission History
          </h2>
          <button onClick={loadHistory} disabled={histLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 text-xs hover:text-slate-200 transition-colors disabled:opacity-50">
            {histLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}Load
          </button>
        </div>
        {history.length === 0 ? (
          <div className="text-slate-500 text-xs text-center py-4">
            {status?.connected ? "No history yet — run an analysis above" : "History available when Authentia API is connected"}
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((item, i) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-slate-800 last:border-0">
                <div className="flex items-center gap-2">
                  <span className={`font-mono text-xs px-1.5 py-0.5 rounded border ${verdictColor(item.verdict ?? "uncertain")}`}>{String(item.verdict ?? "?").toUpperCase()}</span>
                  <span className="text-slate-500 text-xs font-mono">{item.id ? String(item.id).slice(0, 16) : `item-${i}`}</span>
                </div>
                <div className="flex items-center gap-3">
                  {item.score != null && <span className="text-slate-400 text-xs">{Math.round(Number(item.score) * (Number(item.score) <= 1 ? 100 : 1))}%</span>}
                  {item.submittedAt && <span className="text-slate-600 text-xs">{new Date(String(item.submittedAt)).toLocaleDateString()}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Root Page
// ─────────────────────────────────────────────────────────────────────────────

export default function AuthentiaadSpeed() {
  const [tab, setTab] = useState<TabId>("speed");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24">
      {/* Header */}
      <div className="border-b border-slate-800 bg-gradient-to-r from-cyan-950/40 via-slate-900 to-violet-950/30">
        <div className="max-w-5xl mx-auto px-6 py-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-700 flex items-center justify-center"><Zap className="w-5 h-5 text-cyan-400" /></div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xl font-bold">AuthentiAAD Speed Accelerator</span>
                <span className="font-mono text-xs text-cyan-400 bg-cyan-950/60 border border-cyan-800 px-2 py-0.5 rounded">VPS³</span>
                <span className="font-mono text-xs text-amber-400 bg-amber-950/60 border border-amber-800 px-2 py-0.5 rounded">Nucleus PCM^RTOS</span>
              </div>
              <div className="text-slate-400 text-xs">5-stage pipeline · Nucleus Pre-Encode · PCM^RTOS Dispatch · SpiderClaw · AIGoverner^RTOS · FERPA proof</div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 bg-slate-900/60 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6">
          <div className="flex overflow-x-auto">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${tab === id ? "border-cyan-500 text-cyan-300" : "border-transparent text-slate-400 hover:text-slate-200"}`}>
                <Icon className="w-3.5 h-3.5" />{label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 py-8">
        {tab === "speed"       && <TabSpeed />}
        {tab === "authentia"   && <TabAuthentiaC2 />}
        {tab === "revisions"   && <TabRevisions />}
        {tab === "paraphrase"  && <TabParaphrase />}
        {tab === "collusion"   && <TabCollusion />}
        {tab === "readiness"   && <TabReadiness />}
        {tab === "prompts"     && <TabPrompts />}
        {tab === "sections"    && <TabSections />}
        {tab === "calibration" && <TabCalibration />}
      </div>
    </div>
  );
}
