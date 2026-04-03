import { useState, useRef, useEffect } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  BookOpen,
  SendHorizonal,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Wrench,
  ChevronRight,
  RotateCcw,
  Sparkles,
  FileText,
  Zap,
  Clock,
} from "lucide-react";

const API_BASE = getApiBase();

interface Citation {
  citation: string;
  title: string;
  keyRequirement: string;
  platformCoverage: "covered" | "partial" | "gap";
  coverageNote: string;
}

interface RelatedTool {
  name: string;
  path: string;
  product: "kojie-tools" | "guardian-qs" | "autospec";
  relevance: string;
}

interface RegAnswer {
  summary: string;
  citations: Citation[];
  relatedTools: RelatedTool[];
  guidance: string;
  gaps: string[];
  _question?: string;
}

interface HistoryEntry {
  question: string;
  answer: RegAnswer;
  ts: number;
}

const QUICK_CHIPS: { label: string; q: string; category: string }[] = [
  { label: "10 CFR 20.1402", q: "What does 10 CFR 20.1402 require for unrestricted release, and how does the platform support compliance?", category: "NRC" },
  { label: "10 CFR 20.1201 Dose Limits", q: "What are the occupational dose limits under 10 CFR 20.1201 and how does ALARA apply?", category: "NRC" },
  { label: "NRC RG 1.86", q: "What are the NRC Regulatory Guide 1.86 residual radioactivity limits and how do they relate to MARSSIM FSS criteria?", category: "NRC" },
  { label: "NRC RG 8.8 ALARA", q: "What does NRC Regulatory Guide 8.8 require for ALARA implementation and how does the platform support it?", category: "NRC" },
  { label: "MARSSIM WRS Test", q: "When is the Wilcoxon Rank Sum test required under MARSSIM and what are the statistical criteria?", category: "MARSSIM" },
  { label: "MARSSIM Sign Test", q: "When is the Sign Test used instead of the WRS test under MARSSIM, and what does the platform provide?", category: "MARSSIM" },
  { label: "EMC — Hotspot Rule", q: "What is the Elevated Measurement Comparison rule in MARSSIM and when does it trigger a non-conformance?", category: "MARSSIM" },
  { label: "MARSSIM Class 1 Scan", q: "What are the 100% scan coverage requirements for Class 1 areas under MARSSIM?", category: "MARSSIM" },
  { label: "NUREG-1757 H-3 LSC", q: "What does NUREG-1757 require for tritium (H-3) measurement methods during decommissioning?", category: "NUREG" },
  { label: "NUREG-1757 Instrument Cal", q: "What are the calibration record requirements for survey instruments under NUREG-1757?", category: "NUREG" },
  { label: "NUREG/CR-5512 DCF Tables", q: "When should NUREG/CR-5512 be used instead of NUREG-1757 for dose conversion factor selection?", category: "NUREG" },
  { label: "10 CFR 61.55 LLW Class", q: "How does 10 CFR 61.55 classify low-level radioactive waste and what does the platform's LLW calculator provide?", category: "LLW" },
  { label: "DOT 49 CFR 172 — RAM Labels", q: "What does 49 CFR 172 require for radioactive material shipping labels (White-I, Yellow-II, Yellow-III) and Transport Index?", category: "Transport" },
  { label: "DOT 49 CFR 173 — A1/A2 Limits", q: "What are the DOT A1 and A2 activity limits for radioactive material packages and how are they used for Type A vs Type B packages?", category: "Transport" },
  { label: "Kansas KDHE K.A.R. 28-35", q: "How does Kansas Agreement State K.A.R. 28-35 differ from NRC requirements for decommissioning?", category: "Kansas" },
  { label: "DOE-STD-1098 Air Sampling", q: "What does DOE-STD-1098-2008 require for air sample field count reports and DAC-hour tracking?", category: "DOE" },
  { label: "ANSI N13.1 Air Sampling", q: "What does ANSI N13.1-2011 require for airborne radioactivity sampling at nuclear facilities?", category: "DOE" },
  { label: "40 CFR 61 Subpart H NESHAP", q: "What does 40 CFR Part 61 Subpart H require for airborne radionuclide emissions from NRC-licensed facilities?", category: "EPA" },
  { label: "OSHA HAZWOPER 1910.120", q: "What does OSHA 29 CFR 1910.120 HAZWOPER require for workers at nuclear D&D sites and what are the training requirements?", category: "OSHA" },
  { label: "OSHA Respiratory 1910.134", q: "When is respiratory protection required under OSHA 1910.134 and how does air concentration data trigger it?", category: "OSHA" },
  { label: "NFPA 70E Arc Flash", q: "What does NFPA 70E require for arc flash hazard analysis and PPE selection before working on energized electrical equipment?", category: "Electrical" },
  { label: "NEC 430 Motor Circuits", q: "What does NEC 430 require for motor branch circuit conductor sizing and overcurrent protection?", category: "Electrical" },
  { label: "IEEE 519 Harmonics", q: "What are the IEEE 519 harmonic distortion limits at the point of common coupling?", category: "Electrical" },
  { label: "API 520 Relief Valve Sizing", q: "How does API 520 Part I specify relief valve orifice sizing and what correction factors apply for back-pressure service?", category: "Process" },
  { label: "ASCE 7-22 Seismic", q: "How does ASCE 7-22 define seismic design categories and what are the key parameters needed?", category: "Structural" },
  { label: "IEC 62443 ICS Cybersecurity", q: "What does IEC 62443 require for cybersecurity of industrial control systems at nuclear facilities and what does Guardian QS provide?", category: "Cyber" },
  { label: "NCRP 147 Shielding", q: "How does NCRP Report 147 define primary and secondary barrier thickness calculations for medical X-ray facilities?", category: "Shielding" },
  { label: "NCRP 160 Background Dose", q: "What does NCRP Report 160 say about average US background dose and how does the platform use this data?", category: "Shielding" },
  { label: "10 CFR 35.75 Patient Release", q: "What are the patient release criteria under 10 CFR 35.75 and what does the platform provide?", category: "Medical" },
];

const CATEGORY_COLORS: Record<string, string> = {
  NRC:        "bg-teal-900/40 text-teal-300 border-teal-700/40 hover:bg-teal-800/50",
  MARSSIM:    "bg-blue-900/40 text-blue-300 border-blue-700/40 hover:bg-blue-800/50",
  NUREG:      "bg-purple-900/40 text-purple-300 border-purple-700/40 hover:bg-purple-800/50",
  Kansas:     "bg-amber-900/40 text-amber-300 border-amber-700/40 hover:bg-amber-800/50",
  DOE:        "bg-orange-900/40 text-orange-300 border-orange-700/40 hover:bg-orange-800/50",
  EPA:        "bg-green-900/40 text-green-300 border-green-700/40 hover:bg-green-800/50",
  OSHA:       "bg-red-900/40 text-red-300 border-red-700/40 hover:bg-red-800/50",
  LLW:        "bg-cyan-900/40 text-cyan-300 border-cyan-700/40 hover:bg-cyan-800/50",
  Transport:  "bg-indigo-900/40 text-indigo-300 border-indigo-700/40 hover:bg-indigo-800/50",
  Electrical: "bg-yellow-900/40 text-yellow-300 border-yellow-700/40 hover:bg-yellow-800/50",
  Process:    "bg-lime-900/40 text-lime-300 border-lime-700/40 hover:bg-lime-800/50",
  Structural: "bg-stone-700/40 text-stone-300 border-stone-600/40 hover:bg-stone-700/50",
  Cyber:      "bg-violet-900/40 text-violet-300 border-violet-700/40 hover:bg-violet-800/50",
  Shielding:  "bg-fuchsia-900/40 text-fuchsia-300 border-fuchsia-700/40 hover:bg-fuchsia-800/50",
  Medical:    "bg-rose-900/40 text-rose-300 border-rose-700/40 hover:bg-rose-800/50",
};

const PRODUCT_LABELS: Record<string, { label: string; color: string }> = {
  "kojie-tools": { label: "Kojie Tools", color: "text-teal-400" },
  "guardian-qs":  { label: "Guardian QS", color: "text-blue-400" },
  "autospec":     { label: "AutoSpec",    color: "text-amber-400" },
};

const COVERAGE_CONFIG = {
  covered: { icon: <CheckCircle2 className="w-3.5 h-3.5" />, label: "Covered",  color: "text-teal-400 border-teal-400/30 bg-teal-400/10" },
  partial:  { icon: <AlertTriangle className="w-3.5 h-3.5" />, label: "Partial", color: "text-orange-400 border-orange-400/30 bg-orange-400/10" },
  gap:      { icon: <XCircle className="w-3.5 h-3.5" />,       label: "Gap",    color: "text-red-400 border-red-400/30 bg-red-400/10" },
};

const CATEGORY_FILTER = ["All", "NRC", "MARSSIM", "NUREG", "LLW", "Transport", "DOE", "EPA", "OSHA", "Electrical", "Process", "Structural", "Cyber", "Shielding", "Medical", "Kansas"];

export default function RegAssist() {
  const [question, setQuestion]   = useState("");
  const [loading, setLoading]     = useState(false);
  const [answer, setAnswer]       = useState<RegAnswer | null>(null);
  const [error, setError]         = useState<string | null>(null);
  const [history, setHistory]     = useState<HistoryEntry[]>([]);
  const [catFilter, setCatFilter] = useState("All");
  const textareaRef               = useRef<HTMLTextAreaElement>(null);
  const answerRef                 = useRef<HTMLDivElement>(null);

  const filteredChips = catFilter === "All"
    ? QUICK_CHIPS
    : QUICK_CHIPS.filter(c => c.category === catFilter);

  async function ask(q: string) {
    if (!q.trim() || loading) return;
    setLoading(true);
    setError(null);
    setAnswer(null);

    try {
      const res = await fetch(`${API_BASE}/api/reg-assist`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ question: q.trim() }),
      });

      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || `HTTP ${res.status}`);
      }

      const data: RegAnswer = await res.json();
      setAnswer(data);
      setHistory(prev => [{ question: q.trim(), answer: data, ts: Date.now() }, ...prev].slice(0, 10));

      setTimeout(() => answerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    } catch (err: any) {
      setError(err.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  function handleChip(q: string) {
    setQuestion(q);
    ask(q);
  }

  function handleSubmit() {
    ask(question);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  }, [question]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

        {/* ── Header ─────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-foreground tracking-wide">
                Regulatory Intelligence
              </h1>
              <p className="text-xs text-muted-foreground">
                Powered by Guardian Posse · cpwe.biz, LLC
              </p>
            </div>
            <div className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/10">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span className="text-xs text-primary font-medium">AI Assisted</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Ask any compliance question — in plain English or by citation. Maps every regulation to the specific Kojie.works tool that handles it: MARSSIM, 10&nbsp;CFR&nbsp;20, NUREG-1757, NEC, ASCE, DOE-STD, and more.
          </p>
        </div>

        {/* ── Quick Chips ─────────────────────────────────────────────── */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            {CATEGORY_FILTER.map(cat => (
              <button
                key={cat}
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                  catFilter === cat
                    ? "bg-primary/20 text-primary border-primary/40"
                    : "bg-card text-muted-foreground border-border/40 hover:border-primary/30 hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {filteredChips.map(chip => (
              <button
                key={chip.label}
                onClick={() => handleChip(chip.q)}
                disabled={loading}
                className={`px-3 py-1.5 text-xs rounded-lg border transition-colors font-mono font-medium disabled:opacity-50 ${CATEGORY_COLORS[chip.category]}`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Input ───────────────────────────────────────────────────── */}
        <div className="relative rounded-xl border border-border/60 bg-card overflow-hidden focus-within:border-primary/50 transition-colors">
          <textarea
            ref={textareaRef}
            value={question}
            onChange={e => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={'Ask a regulation question\u2026 e.g. \u201CWhat scan speed is required for Class 1 areas under MARSSIM?\u201D or \u201CHow does NEC 430.52 size motor OCPD?\u201D'}
            rows={2}
            className="w-full bg-transparent px-4 pt-4 pb-12 text-sm text-foreground placeholder:text-muted-foreground/60 resize-none focus:outline-none"
          />
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            {question.trim() && (
              <button
                onClick={() => setQuestion("")}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={handleSubmit}
              disabled={!question.trim() || loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-background text-xs font-semibold disabled:opacity-50 hover:bg-primary/90 transition-colors"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <SendHorizonal className="w-3.5 h-3.5" />}
              {loading ? "Checking…" : "Ask"}
            </button>
          </div>
          <p className="absolute bottom-3 left-4 text-[10px] text-muted-foreground/50">
            Enter to submit · Shift+Enter for new line
          </p>
        </div>

        {/* ── Error ───────────────────────────────────────────────────── */}
        {error && (
          <div className="flex items-start gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10">
            <XCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-red-400">Could not fetch regulatory answer</p>
              <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* ── Answer Card ─────────────────────────────────────────────── */}
        {answer && (
          <div ref={answerRef} className="space-y-5 animate-in fade-in duration-300">

            {/* Question replay */}
            {answer._question && (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <ChevronRight className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span className="italic">{answer._question}</span>
              </div>
            )}

            {/* Summary */}
            <div className="p-5 rounded-xl border border-primary/20 bg-primary/5">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <span className="text-xs font-semibold text-primary uppercase tracking-widest">Regulatory Summary</span>
              </div>
              <p className="text-sm text-foreground leading-relaxed">{answer.summary}</p>
            </div>

            {/* Citations */}
            {answer.citations?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5" /> Citations
                </p>
                <div className="space-y-3">
                  {answer.citations.map((c, i) => {
                    const cov = COVERAGE_CONFIG[c.platformCoverage] ?? COVERAGE_CONFIG.gap;
                    return (
                      <div key={i} className="p-4 rounded-xl border border-border/50 bg-card space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold font-mono text-foreground">{c.citation}</p>
                            <p className="text-xs text-muted-foreground">{c.title}</p>
                          </div>
                          <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border flex-shrink-0 ${cov.color}`}>
                            {cov.icon} {cov.label}
                          </span>
                        </div>
                        <div className="rounded-lg bg-background/60 border border-border/30 px-3 py-2 space-y-1">
                          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Requirement</p>
                          <p className="text-xs text-foreground">{c.keyRequirement}</p>
                        </div>
                        {c.coverageNote && (
                          <div className="rounded-lg bg-primary/5 border border-primary/15 px-3 py-2 space-y-1">
                            <p className="text-[11px] font-semibold text-primary uppercase tracking-wide">Platform Coverage</p>
                            <p className="text-xs text-muted-foreground">{c.coverageNote}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Related Tools */}
            {answer.relatedTools?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <Wrench className="w-3.5 h-3.5" /> Platform Tools
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {answer.relatedTools.map((t, i) => {
                    const prod = PRODUCT_LABELS[t.product] ?? { label: t.product, color: "text-foreground" };
                    const href = t.product === "kojie-tools"
                      ? `${import.meta.env.BASE_URL?.replace(/\/guardian-qs\/?$/, "") ?? ""}${t.path}`
                      : t.path;
                    return (
                      <a
                        key={i}
                        href={href}
                        target={t.product === "kojie-tools" ? "_blank" : undefined}
                        rel="noopener noreferrer"
                        className="flex items-start gap-3 p-3 rounded-xl border border-border/50 bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/20 transition-colors">
                          <Zap className="w-4 h-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{t.name}</p>
                          <p className={`text-[10px] font-medium ${prod.color}`}>{prod.label}</p>
                          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{t.relevance}</p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Guidance */}
            {answer.guidance && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Compliance Guidance
                </p>
                <div className="p-4 rounded-xl border border-border/50 bg-card">
                  <p className="text-sm text-foreground leading-relaxed">{answer.guidance}</p>
                </div>
              </div>
            )}

            {/* Gaps */}
            {answer.gaps?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
                  <span className="text-orange-400">Platform Gaps</span>
                </p>
                <div className="p-4 rounded-xl border border-orange-500/20 bg-orange-500/5 space-y-2">
                  {answer.gaps.map((g, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <XCircle className="w-3.5 h-3.5 text-orange-400 mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-muted-foreground">{g}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[10px] text-muted-foreground/50 text-right">
              Kojie.works Regulatory Intelligence · AI-generated · Not legal advice · Always verify against current official publications
            </p>
          </div>
        )}

        {/* ── History ─────────────────────────────────────────────────── */}
        {history.length > 1 && (
          <div className="space-y-2 pt-4 border-t border-border/30">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" /> Recent Questions
            </p>
            <div className="space-y-1">
              {history.slice(1, 6).map((h, i) => (
                <button
                  key={i}
                  onClick={() => { setQuestion(h.question); ask(h.question); }}
                  className="w-full text-left px-3 py-2 rounded-lg border border-border/30 bg-card hover:border-primary/30 hover:bg-primary/5 transition-colors group"
                >
                  <p className="text-xs text-muted-foreground group-hover:text-foreground transition-colors line-clamp-1">
                    {h.question}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
