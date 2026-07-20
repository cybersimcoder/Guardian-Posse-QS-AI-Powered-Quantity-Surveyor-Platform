import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  Search, Zap, AlertTriangle, Bot, Server, Cloud,
  Target, Shield, MessageSquare, ChevronDown, ChevronUp,
  Loader2, ExternalLink, HelpCircle, X,
} from "lucide-react";
import { spiderclawSearch, spiderclawAnalyze, type SpiderclawContact, type SpiderclawAnalysis } from "@/lib/api";

interface AnalysisResult {
  analysis: SpiderclawAnalysis;
  provider: string;
  model: string;
  profile: { fullName: string; title?: string; companyName?: string };
}

function ScoreRing({ score }: { score: number }) {
  const r = 32, circ = 2 * Math.PI * r;
  const color = score >= 75 ? "#34d399" : score >= 50 ? "#fbbf24" : score >= 30 ? "#fb923c" : "#f87171";
  return (
    <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90 shrink-0">
      <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-border" />
      <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="8"
        strokeDasharray={`${(score / 100) * circ} ${circ}`} strokeLinecap="round" className="transition-all duration-700" />
      <text x="40" y="40" textAnchor="middle" dominantBaseline="middle"
        style={{ fontSize: 18, fontWeight: 700, fill: color, transform: "rotate(90deg)", transformOrigin: "40px 40px" }}>
        {score}
      </text>
    </svg>
  );
}

function FitBadge({ label, score }: { label: string; score: number }) {
  const c = score >= 75 ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
          : score >= 50 ? "text-amber-400 border-amber-500/30 bg-amber-500/10"
          : score >= 30 ? "text-orange-400 border-orange-500/30 bg-orange-500/10"
          :               "text-red-400 border-red-500/30 bg-red-500/10";
  return <span className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${c}`}>{label}</span>;
}

function ProviderBadge({ provider }: { provider: string }) {
  const local = provider === "local";
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono
      ${local ? "border-teal-500/30 bg-teal-500/10 text-teal-400" : "border-sky-500/30 bg-sky-500/10 text-sky-400"}`}>
      {local ? <Server className="w-3 h-3" /> : <Cloud className="w-3 h-3" />}
      {local ? "local" : provider}
    </span>
  );
}

export default function SpiderClaw() {
  const [query, setQuery]           = useState("");
  const [suggestions, setSuggestions] = useState<SpiderclawContact[]>([]);
  const [searching, setSearching]   = useState(false);
  const [picked, setPicked]         = useState<SpiderclawContact | null>(null);
  const [context, setContext]       = useState("");
  const [running, setRunning]       = useState(false);
  const [result, setResult]         = useState<AnalysisResult | null>(null);
  const [error, setError]           = useState<string | null>(null);
  const [showQs, setShowQs]         = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onQueryChange(v: string) {
    setQuery(v);
    if (picked) setPicked(null);
    if (debounce.current) clearTimeout(debounce.current);
    if (!v.trim()) { setSuggestions([]); return; }
    debounce.current = setTimeout(async () => {
      setSearching(true);
      try { setSuggestions((await spiderclawSearch(v)).contacts); }
      catch { setSuggestions([]); }
      setSearching(false);
    }, 280);
  }

  function pick(c: SpiderclawContact) {
    setPicked(c);
    setQuery(c.fullName);
    setSuggestions([]);
  }

  function clear() {
    setQuery(""); setPicked(null); setSuggestions([]);
    setResult(null); setError(null);
  }

  async function analyze() {
    const name = query.trim();
    if (!name) { setError("Enter a name to analyze."); return; }
    setError(null); setResult(null); setRunning(true); setShowQs(false);
    try {
      const opts = picked
        ? { contactId: picked.id, context: context.trim() || undefined }
        : { profile: { fullName: name }, context: context.trim() || undefined };
      setResult(await spiderclawAnalyze(opts));
    } catch (e: any) { setError(e.message ?? "Analysis failed."); }
    setRunning(false);
  }

  const a = result?.analysis;
  const canRun = query.trim().length > 1 && !running;

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
          <Bot className="w-4 h-4 text-teal-400" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-display font-bold">SpiderClaw™</h1>
            <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-teal-500/30 text-teal-400 bg-teal-500/10">Agentic AI</span>
          </div>
          <p className="text-sm text-muted-foreground">Type a candidate name — SpiderClaw handles the rest.</p>
        </div>
      </div>

      {/* ── Input strip ─────────────────────────────────────────────────── */}
      <div className="glass-panel rounded-xl border border-border p-4 mb-4 space-y-3">
        {/* Name search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && canRun && analyze()}
            placeholder="Candidate name, title, or company…"
            className="w-full bg-background border border-border rounded-lg pl-9 pr-8 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
            autoFocus
          />
          {(searching || query) && (
            <button onClick={clear} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
            </button>
          )}

          {/* Dropdown */}
          <AnimatePresence>
            {suggestions.length > 0 && (
              <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                className="absolute z-20 mt-1 w-full bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                {suggestions.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => pick(c)} className="w-full text-left px-3 py-2.5 hover:bg-muted transition-colors">
                      <div className="text-sm font-medium">{c.fullName}</div>
                      <div className="text-xs text-muted-foreground">{[c.title, c.companyName].filter(Boolean).join(" · ")}</div>
                    </button>
                  </li>
                ))}
                <li className="border-t border-border">
                  <button onClick={() => { setSuggestions([]); }}
                    className="w-full text-left px-3 py-2 text-xs text-muted-foreground hover:bg-muted transition-colors">
                    Analyze "{query}" as new profile →
                  </button>
                </li>
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        {/* Context + button row */}
        <div className="flex gap-2">
          <input
            value={context}
            onChange={(e) => setContext(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && canRun && analyze()}
            placeholder="Role context (optional) — e.g. Senior Reactor Analyst, remote, 10+ yr NRC…"
            className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
          <button
            onClick={analyze}
            disabled={!canRun}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium
              hover:bg-primary/90 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            {running ? "Analyzing…" : "Analyze"}
          </button>
        </div>

        {picked && (
          <p className="text-xs text-teal-400 flex items-center gap-1.5 -mt-1">
            <Bot className="w-3.5 h-3.5" />
            Using DB record — {[picked.title, picked.companyName, picked.location].filter(Boolean).join(" · ")}
          </p>
        )}
        {error && (
          <p className="text-xs text-destructive flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> {error}
          </p>
        )}
      </div>

      {/* ── Loading state ────────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {running && (
          <motion.div key="load" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="glass-panel rounded-xl border border-border p-10 flex flex-col items-center gap-4">
            <div className="relative">
              <div className="w-14 h-14 rounded-full border-2 border-teal-500/20 flex items-center justify-center">
                <Bot className="w-6 h-6 text-teal-400" />
              </div>
              <Loader2 className="absolute inset-0 w-14 h-14 text-teal-500/50 animate-spin" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium">Analyzing {query}…</p>
              <p className="text-xs text-muted-foreground mt-1">Running local inference — usually 10–30 s</p>
            </div>
          </motion.div>
        )}

        {/* ── Result ──────────────────────────────────────────────────────── */}
        {!running && result && a && (
          <motion.div key="result" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">

            {/* Score + headline */}
            <div className="glass-panel rounded-xl border border-border p-5 flex items-center gap-5">
              <ScoreRing score={a.fit_score} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-semibold text-lg">{result.profile.fullName}</span>
                  <FitBadge label={a.fit_label} score={a.fit_score} />
                  <ProviderBadge provider={result.provider} />
                </div>
                {(result.profile.title || result.profile.companyName) && (
                  <p className="text-sm text-muted-foreground mb-2">
                    {[result.profile.title, result.profile.companyName].filter(Boolean).join(" · ")}
                  </p>
                )}
                <p className="text-sm leading-relaxed">{a.summary}</p>
              </div>
            </div>

            {/* Web signals + outreach side by side */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="glass-panel rounded-xl border border-border p-4">
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" /> Web Signals
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{a.web_signals}</p>
              </div>
              <div className="glass-panel rounded-xl border border-border p-4">
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" /> Outreach Angle
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{a.outreach_angle}</p>
              </div>
            </div>

            {/* Risk flags — only if present */}
            {a.risk_flags.length > 0 && (
              <div className="glass-panel rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                <h3 className="text-[10px] font-mono uppercase tracking-widest text-amber-400 mb-2 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" /> Risk Flags
                </h3>
                <ul className="space-y-1.5">
                  {a.risk_flags.map((f, i) => (
                    <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" /> {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Discovery questions — collapsed by default */}
            <div className="glass-panel rounded-xl border border-border p-4">
              <button onClick={() => setShowQs(s => !s)}
                className="w-full flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                <span className="flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Discovery Questions</span>
                {showQs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <AnimatePresence>
                {showQs && (
                  <motion.ol initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }} className="mt-3 space-y-2 overflow-hidden">
                    {a.interview_questions.map((q, i) => (
                      <li key={i} className="text-xs text-muted-foreground flex items-start gap-2">
                        <span className="font-mono text-primary shrink-0">{i + 1}.</span> {q}
                      </li>
                    ))}
                  </motion.ol>
                )}
              </AnimatePresence>
            </div>

            {/* Footer row */}
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span className="flex items-center gap-1"><HelpCircle className="w-3.5 h-3.5" /> Confidence: <span className="capitalize ml-0.5">{a.confidence}</span></span>
              {picked?.linkedinUrl && (
                <a href={picked.linkedinUrl} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1 hover:text-primary transition-colors">
                  <ExternalLink className="w-3.5 h-3.5" /> LinkedIn
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppLayout>
  );
}
