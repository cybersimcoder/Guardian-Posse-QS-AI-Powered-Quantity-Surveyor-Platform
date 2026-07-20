import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  Search, Zap, AlertTriangle, CheckCircle2, MessageSquare,
  ExternalLink, Loader2, ChevronDown, ChevronUp, Bot, Server, Cloud,
  HelpCircle, Target, Shield,
} from "lucide-react";
import { spiderclawSearch, spiderclawAnalyze, type SpiderclawContact, type SpiderclawAnalysis } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────
interface AnalysisResult {
  analysis: SpiderclawAnalysis;
  provider: string;
  model: string;
  profile: { fullName: string; title?: string; companyName?: string };
}

// ── Fit badge ─────────────────────────────────────────────────────────────
function FitBadge({ label, score }: { label: string; score: number }) {
  const color =
    score >= 75 ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" :
    score >= 50 ? "text-amber-400  border-amber-500/40  bg-amber-500/10"  :
    score >= 30 ? "text-orange-400 border-orange-500/40 bg-orange-500/10" :
                  "text-red-400    border-red-500/40    bg-red-500/10";
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${color}`}>
      {label} · {score}
    </span>
  );
}

// ── Provider badge ─────────────────────────────────────────────────────────
function ProviderBadge({ provider, model }: { provider: string; model: string }) {
  const isLocal = provider === "local";
  return (
    <span
      title={`Inference ran on: ${provider} / ${model}`}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-wider
        ${isLocal
          ? "border-teal-500/40 bg-teal-500/10 text-teal-400"
          : "border-sky-500/40 bg-sky-500/10 text-sky-400"}`}
    >
      {isLocal ? <Server className="w-3 h-3" /> : <Cloud className="w-3 h-3" />}
      {isLocal ? "local" : provider}
    </span>
  );
}

// ── Score ring ─────────────────────────────────────────────────────────────
function ScoreRing({ score }: { score: number }) {
  const r = 36;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 75 ? "#34d399" : score >= 50 ? "#fbbf24" : score >= 30 ? "#fb923c" : "#f87171";
  return (
    <svg viewBox="0 0 88 88" className="w-24 h-24 -rotate-90">
      <circle cx="44" cy="44" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-border" />
      <circle
        cx="44" cy="44" r={r} fill="none"
        stroke={color} strokeWidth="8"
        strokeDasharray={`${fill} ${circ}`}
        strokeLinecap="round"
        className="transition-all duration-700"
      />
      <text
        x="44" y="44" textAnchor="middle" dominantBaseline="middle"
        className="rotate-90 origin-center text-foreground"
        style={{ fontSize: 20, fontWeight: 700, fill: color, transform: "rotate(90deg)", transformOrigin: "44px 44px" }}
      >
        {score}
      </text>
    </svg>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function SpiderClaw() {
  const [query, setQuery]           = useState("");
  const [suggestions, setSuggestions] = useState<SpiderclawContact[]>([]);
  const [searching, setSearching]   = useState(false);
  const [selected, setSelected]     = useState<SpiderclawContact | null>(null);

  // free-form mode
  const [freeMode, setFreeMode]     = useState(false);
  const [freeName, setFreeName]     = useState("");
  const [freeTitle, setFreeTitle]   = useState("");
  const [freeCompany, setFreeCompany] = useState("");
  const [freeLinkedin, setFreeLinkedin] = useState("");

  const [context, setContext]       = useState("");
  const [running, setRunning]       = useState(false);
  const [result, setResult]         = useState<AnalysisResult | null>(null);
  const [error, setError]           = useState<string | null>(null);
  const [showQuestions, setShowQuestions] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleQueryChange(v: string) {
    setQuery(v);
    setSelected(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!v.trim()) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await spiderclawSearch(v);
        setSuggestions(data.contacts);
      } catch { setSuggestions([]); }
      setSearching(false);
    }, 300);
  }

  function pickContact(c: SpiderclawContact) {
    setSelected(c);
    setQuery(c.fullName);
    setSuggestions([]);
  }

  async function runAnalysis() {
    setError(null);
    setResult(null);
    setRunning(true);
    setShowQuestions(false);
    try {
      let res: AnalysisResult;
      if (freeMode) {
        if (!freeName.trim()) { setError("Enter at least a name."); setRunning(false); return; }
        res = await spiderclawAnalyze({
          profile: {
            fullName:    freeName.trim(),
            title:       freeTitle.trim()   || undefined,
            companyName: freeCompany.trim() || undefined,
            linkedinUrl: freeLinkedin.trim()|| undefined,
          },
          context: context.trim() || undefined,
        });
      } else {
        if (!selected) { setError("Select a candidate from search or switch to free-form mode."); setRunning(false); return; }
        res = await spiderclawAnalyze({ contactId: selected.id, context: context.trim() || undefined });
      }
      setResult(res);
    } catch (e: any) {
      setError(e.message ?? "Analysis failed.");
    }
    setRunning(false);
  }

  const a = result?.analysis;

  return (
    <AppLayout>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-teal-400" />
          </div>
          <h1 className="text-3xl font-display font-bold">SpiderClaw™</h1>
          <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-teal-500/30 text-teal-400 bg-teal-500/10">
            Agentic AI
          </span>
        </div>
        <p className="text-muted-foreground mt-1">
          Local-first candidate intelligence. Runs on your VPS or Ollama instance — cloud fallback only when needed.
        </p>
      </div>

      <div className="grid md:grid-cols-5 gap-6">
        {/* ── Input panel ── */}
        <div className="md:col-span-2 space-y-4">
          <div className="glass-panel rounded-xl border border-border p-5 space-y-4">
            {/* Mode toggle */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setFreeMode(false); setResult(null); setError(null); }}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${!freeMode ? "bg-primary/20 text-primary border border-primary/30" : "text-muted-foreground hover:bg-muted"}`}
              >
                Search Contacts
              </button>
              <button
                onClick={() => { setFreeMode(true); setResult(null); setError(null); setSuggestions([]); }}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${freeMode ? "bg-primary/20 text-primary border border-primary/30" : "text-muted-foreground hover:bg-muted"}`}
              >
                Free-Form
              </button>
            </div>

            {!freeMode ? (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder="Name, title, or company…"
                  className="w-full bg-background border border-border rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
                />
                {searching && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin" />
                )}
                <AnimatePresence>
                  {suggestions.length > 0 && (
                    <motion.ul
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="absolute z-20 mt-1 w-full bg-card border border-border rounded-lg shadow-lg overflow-hidden"
                    >
                      {suggestions.map((c) => (
                        <li key={c.id}>
                          <button
                            onClick={() => pickContact(c)}
                            className="w-full text-left px-3 py-2.5 hover:bg-muted transition-colors"
                          >
                            <div className="text-sm font-medium">{c.fullName}</div>
                            <div className="text-xs text-muted-foreground truncate">
                              {[c.title, c.companyName].filter(Boolean).join(" · ")}
                            </div>
                          </button>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
                {selected && (
                  <div className="mt-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/10 border border-primary/20 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-medium truncate">{selected.fullName}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {[
                  { label: "Full Name *", value: freeName, set: setFreeName, placeholder: "Jane Smith" },
                  { label: "Title",       value: freeTitle, set: setFreeTitle, placeholder: "Senior Reactor Engineer" },
                  { label: "Company",     value: freeCompany, set: setFreeCompany, placeholder: "NuScale Power" },
                  { label: "LinkedIn URL",value: freeLinkedin, set: setFreeLinkedin, placeholder: "linkedin.com/in/…" },
                ].map(({ label, value, set, placeholder }) => (
                  <div key={label}>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">{label}</label>
                    <input
                      value={value}
                      onChange={(e) => set(e.target.value)}
                      placeholder={placeholder}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Context */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
                Role / Context <span className="normal-case font-sans">(optional)</span>
              </label>
              <textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="e.g. Senior Reactor Analyst, 10+ yrs NRC experience required, remote friendly…"
                rows={3}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
            </div>

            <button
              onClick={runAnalysis}
              disabled={running}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              {running
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing…</>
                : <><Zap className="w-4 h-4" /> Run SpiderClaw Analysis</>}
            </button>

            {error && (
              <p className="text-xs text-destructive flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {error}
              </p>
            )}

            {/* Infrastructure note */}
            <div className="pt-1 border-t border-border">
              <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
                <Server className="w-3 h-3 inline mr-1 -mt-0.5" />
                Runs local via <code className="font-mono">AI_LOCAL_BASE_URL</code> (Ollama / LM Studio).
                Set <code className="font-mono">AI_PROVIDER_DEFAULT=local</code> in your <code className="font-mono">.env</code> to force on-prem. Cloud fallback activates only when local is unreachable.
              </p>
            </div>
          </div>
        </div>

        {/* ── Result panel ── */}
        <div className="md:col-span-3">
          <AnimatePresence mode="wait">
            {!result && !running && (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="glass-panel rounded-xl border border-border p-8 flex flex-col items-center justify-center text-center gap-3 min-h-[320px]"
              >
                <div className="w-12 h-12 rounded-full bg-teal-500/10 border border-teal-500/20 flex items-center justify-center">
                  <Bot className="w-6 h-6 text-teal-400/60" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Search for a candidate or enter a profile to run a SpiderClaw analysis.
                </p>
              </motion.div>
            )}

            {running && (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="glass-panel rounded-xl border border-border p-8 flex flex-col items-center justify-center gap-4 min-h-[320px]"
              >
                <div className="relative">
                  <div className="w-16 h-16 rounded-full border-2 border-teal-500/20 flex items-center justify-center">
                    <Bot className="w-7 h-7 text-teal-400" />
                  </div>
                  <Loader2 className="absolute inset-0 w-16 h-16 text-teal-500/60 animate-spin" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium">SpiderClaw is analyzing…</p>
                  <p className="text-xs text-muted-foreground mt-1">Running local inference, may take 10–30 s</p>
                </div>
              </motion.div>
            )}

            {result && a && (
              <motion.div
                key="result"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                {/* Header card */}
                <div className="glass-panel rounded-xl border border-border p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <ScoreRing score={a.fit_score} />
                      <div>
                        <div className="font-semibold text-lg">{result.profile.fullName}</div>
                        <div className="text-sm text-muted-foreground">
                          {[result.profile.title, result.profile.companyName].filter(Boolean).join(" · ")}
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                          <FitBadge label={a.fit_label} score={a.fit_score} />
                          <ProviderBadge provider={result.provider} model={result.model} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Summary */}
                <div className="glass-panel rounded-xl border border-border p-5">
                  <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5" /> Executive Brief
                  </h3>
                  <p className="text-sm leading-relaxed">{a.summary}</p>
                </div>

                {/* Web signals + outreach */}
                <div className="grid grid-cols-2 gap-4">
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

                {/* Risk flags */}
                {a.risk_flags.length > 0 && (
                  <div className="glass-panel rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <h3 className="text-[10px] font-mono uppercase tracking-widest text-amber-400 mb-2 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" /> Risk Flags
                    </h3>
                    <ul className="space-y-1">
                      {a.risk_flags.map((f, i) => (
                        <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Interview questions */}
                <div className="glass-panel rounded-xl border border-border p-4">
                  <button
                    onClick={() => setShowQuestions((s) => !s)}
                    className="w-full flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-muted-foreground"
                  >
                    <span className="flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Discovery Questions
                    </span>
                    {showQuestions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  <AnimatePresence>
                    {showQuestions && (
                      <motion.ol
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-3 space-y-2 overflow-hidden"
                      >
                        {a.interview_questions.map((q, i) => (
                          <li key={i} className="text-xs text-muted-foreground flex items-start gap-2">
                            <span className="font-mono text-primary shrink-0">{i + 1}.</span>
                            {q}
                          </li>
                        ))}
                      </motion.ol>
                    )}
                  </AnimatePresence>
                </div>

                {/* Confidence + LinkedIn link */}
                <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                  <span className="flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Confidence: <span className="capitalize ml-0.5">{a.confidence}</span>
                  </span>
                  {(freeMode ? freeLinkedin : selected?.linkedinUrl) && (
                    <a
                      href={freeMode ? freeLinkedin : selected!.linkedinUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 hover:text-primary transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> View LinkedIn
                    </a>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </AppLayout>
  );
}
