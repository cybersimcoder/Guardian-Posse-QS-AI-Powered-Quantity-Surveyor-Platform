import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  Search, Zap, AlertTriangle, Bot, Server, Cloud,
  Target, Shield, MessageSquare, ChevronDown, ChevronUp,
  Loader2, ExternalLink, HelpCircle, X, Cpu, Wifi,
  Key, Anchor, ShieldCheck, Activity, FileText,
  BarChart3, Lock, Layers, ArrowRight, Workflow,
  Package, GitBranch, Eye, Radio,
} from "lucide-react";
import { spiderclawSearch, spiderclawAnalyze, type SpiderclawContact, type SpiderclawAnalysis } from "@/lib/api";

// ── Score ring ────────────────────────────────────────────────────────────────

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

// ── Stat chip ─────────────────────────────────────────────────────────────────

function Stat({ value, label, accent = "teal" }: { value: string; label: string; accent?: string }) {
  const colors: Record<string, string> = {
    teal:    "text-teal-300 border-teal-500/20 bg-teal-500/5",
    sky:     "text-sky-300 border-sky-500/20 bg-sky-500/5",
    violet:  "text-violet-300 border-violet-500/20 bg-violet-500/5",
    emerald: "text-emerald-300 border-emerald-500/20 bg-emerald-500/5",
    amber:   "text-amber-300 border-amber-500/20 bg-amber-500/5",
    primary: "text-primary border-primary/20 bg-primary/5",
  };
  return (
    <div className={`rounded-xl border p-4 text-center ${colors[accent]}`}>
      <div className="text-2xl font-display font-black mb-0.5">{value}</div>
      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{label}</div>
    </div>
  );
}

// ── Quick-launch card ─────────────────────────────────────────────────────────

function LaunchCard({
  href, title, description, icon: Icon, accent,
}: {
  href: string; title: string; description: string; icon: React.ElementType; accent: string;
}) {
  const borders: Record<string, string> = {
    teal:   "border-teal-500/25 hover:border-teal-400/50 bg-teal-500/5",
    sky:    "border-sky-500/25 hover:border-sky-400/50 bg-sky-500/5",
    violet: "border-violet-500/25 hover:border-violet-400/50 bg-violet-500/5",
    emerald:"border-emerald-500/25 hover:border-emerald-400/50 bg-emerald-500/5",
  };
  const icons: Record<string, string> = {
    teal:   "bg-teal-500/15 text-teal-400",
    sky:    "bg-sky-500/15 text-sky-400",
    violet: "bg-violet-500/15 text-violet-400",
    emerald:"bg-emerald-500/15 text-emerald-400",
  };
  return (
    <Link href={href}>
      <motion.div
        whileHover={{ y: -2 }}
        className={`glass-panel rounded-xl border p-4 cursor-pointer transition-all duration-200 ${borders[accent]}`}
      >
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${icons[accent]}`}>
            <Icon className="w-4.5 h-4.5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{title}</span>
              <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
          </div>
        </div>
      </motion.div>
    </Link>
  );
}

// ── Capability item ───────────────────────────────────────────────────────────

function CapItem({ icon: Icon, label, detail }: { icon: React.ElementType; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-2.5 py-2">
      <div className="w-6 h-6 rounded-md bg-muted/60 flex items-center justify-center shrink-0 mt-0.5">
        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
      </div>
      <div>
        <div className="text-xs font-semibold">{label}</div>
        <div className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">{detail}</div>
      </div>
    </div>
  );
}

// ── Boot phase strip ──────────────────────────────────────────────────────────

function BootPhase({ n, code, label, desc, color }: {
  n: number; code: string; label: string; desc: string; color: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 border ${color}`}>
        {n}
      </div>
      <div className="flex-1 min-w-0 pb-3 border-b border-border last:border-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">{label}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border text-muted-foreground">{code}</span>
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

// ── Analyze tool (existing functionality, refactored) ─────────────────────────

function AnalyzeTool() {
  const [query, setQuery]           = useState("");
  const [suggestions, setSuggestions] = useState<SpiderclawContact[]>([]);
  const [searching, setSearching]   = useState(false);
  const [picked, setPicked]         = useState<SpiderclawContact | null>(null);
  const [context, setContext]       = useState("");
  const [running, setRunning]       = useState(false);
  const [result, setResult]         = useState<{
    analysis: SpiderclawAnalysis; provider: string; model: string;
    profile: { fullName: string; title?: string; companyName?: string };
  } | null>(null);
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

  function pick(c: SpiderclawContact) { setPicked(c); setQuery(c.fullName); setSuggestions([]); }
  function clear() { setQuery(""); setPicked(null); setSuggestions([]); setResult(null); setError(null); }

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
    <div className="space-y-3">
      {/* Input strip */}
      <div className="glass-panel rounded-xl border border-border p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && canRun && analyze()}
            placeholder="Candidate name, title, or company…"
            className="w-full bg-background border border-border rounded-lg pl-9 pr-8 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
          {(searching || query) && (
            <button onClick={clear} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
            </button>
          )}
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
                  <button onClick={() => setSuggestions([])}
                    className="w-full text-left px-3 py-2 text-xs text-muted-foreground hover:bg-muted transition-colors">
                    Analyze "{query}" as new profile →
                  </button>
                </li>
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <div className="flex gap-2">
          <input
            value={context}
            onChange={(e) => setContext(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && canRun && analyze()}
            placeholder="Role context (optional) — e.g. Senior Reactor Analyst, remote, 10+ yr NRC…"
            className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
          <button
            onClick={analyze} disabled={!canRun}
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

      {/* Results */}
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
        {!running && result && a && (
          <motion.div key="result" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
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
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SpiderClaw() {
  const [capTab, setCapTab] = useState<"deploy" | "automate" | "govern">("deploy");

  const CAPS = {
    deploy: {
      label: "Local AI Deployment",
      color: "teal",
      tagline: "Plug in. Boot up. Go dark.",
      description:
        "SpiderClaw runs on a Raspberry Pi 5 — a $120 device that fits in a jacket pocket. " +
        "On first power, it executes a four-phase boot sequence autonomously, provisions its own " +
        "signing keys, and starts running an 8B-parameter language model entirely offline. " +
        "No cloud. No API keys. No ongoing cost.",
      items: [
        { icon: Cpu,      label: "Offline Inference (8B params)",       detail: "Llama 3.2 8B via Ollama — full inference on the Pi CPU/NPU. No internet required after provisioning. Performance: 4–12 tok/s depending on model size and prompt length." },
        { icon: Package,  label: "Raspberry Pi 5 Edge Deployment",      detail: "$120 total BOM (Pi 5 + case + SD card). Runs 5–8W continuously. Fits in a server room, a field truck, or a desk drawer. Deployable anywhere with 5V USB-C power." },
        { icon: Layers,   label: "Autonomous 4-Phase Boot Sequence",    detail: "SCSL (site lace) → SCGN (key genesis) → SCAW (anchor web) → SCWV (web verify). Each phase produces a sealed CRTA receipt before the next begins. Zero human intervention required after plug-in." },
        { icon: Radio,    label: "Field Status Telemetry",              detail: "Unauthenticated GET /api/spiderclaw/field/status reports boot phase, model health (Ollama ping + latency), key state, hardware profile, and AI provider mode. Polled by the deployment dashboard every 5 s." },
        { icon: GitBranch,label: "SD Card Deployment Kit",              detail: "Flash Pi OS, run prep-sdcard.sh, deliver to customer. A systemd oneshot service handles the rest on first boot — Node.js, Ollama, model pull, key provisioning, and service start." },
      ],
    },
    automate: {
      label: "Business Process Automation",
      color: "violet",
      tagline: "Every task. Every format. No cloud.",
      description:
        "SpiderClaw executes business process tasks through its local LLM — spreadsheets, " +
        "data pipelines, email routing, document summarization, reporting, and candidate intelligence. " +
        "All computation stays on-device. Every action is logged to the HMAC audit chain.",
      items: [
        { icon: Workflow,     label: "Agentic Workflow Execution",        detail: "POST /api/spiderclaw/workflow/run dispatches any task description to the local model. The agent reasons, executes, and returns structured output. 90-second timeout. Fully offline." },
        { icon: FileText,     label: "Spreadsheet & Data Pipelines",      detail: "Ingest CSV/JSON, transform, summarize, or classify data. Output structured results, flag anomalies, generate reports — all via natural language task descriptions sent to the on-device model." },
        { icon: Bot,          label: "Candidate & Contact Intelligence",   detail: "SpiderClaw Analyze (below) assesses candidates against role requirements. Produces fit score (0–100), outreach angle, web signals, risk flags, and discovery questions in a single local inference pass." },
        { icon: BarChart3,    label: "Cybersecurity Posture Reporting",   detail: "Generates CMMC L2 / NIST CSF / SOC II posture reports from live node state — no LLM required. Push to gpcybersecurity.com relay or export for otcomply.com document intake." },
        { icon: Activity,     label: "RTOS SDK Validation",               detail: "Validates software against known-good RTOS SDK signatures. Reports portability tier: licensed → scaffolded → not-started. Useful for OT/ICS deployment readiness checks." },
      ],
    },
    govern: {
      label: "Cybersecurity & AI Governance",
      color: "sky",
      tagline: "Controls built in. Not bolted on.",
      description:
        "CMMC L2 (110 practices across 6 families), SOC II Trust Service Criteria, and NIST CSF 2.0 " +
        "are implemented at the architecture level through the four-receipt chain. " +
        "There is no compliance checklist to fill in — the chain produces the evidence.",
      items: [
        { icon: ShieldCheck, label: "CMMC L2 — 110 Practices (6 Families)",  detail: "AC, AU, CM, IA, SC, SI — each family scored from live node state (key state, lace file, anchor file, egress guard, AI provider). Practice-by-practice evidence text available via the Posture Report page." },
        { icon: Lock,        label: "ECDSA P-256 Key Provisioning (SCGN-CR)", detail: "Generates a P-256 keypair on first boot via Node.js WebCrypto. Private key at /etc/spiderclaw/keys/ (chmod 600, root-only). Public key fingerprint sealed into the genesis bundle. Customer-held — Guardian Posse never has access." },
        { icon: Wifi,        label: "Site Lace & Topology Anchoring (SCSL-CR)", detail: "Discovers hardware profile, network interfaces, and OT endpoints. Commits a SHA-256 topology hash to the SCSL receipt. Any unregistered asset is structurally blocked from receiving a governance anchor." },
        { icon: Anchor,      label: "Anchor Web (SCAW-CR)",                    detail: "Binds the lace topology hash + ECDSA key fingerprint + genesis timestamp into a single HMAC-SHA256 anchor. Any change to the network, key, or genesis invalidates the anchor — tamper is detectable at next verify." },
        { icon: Eye,         label: "Continuous Integrity Verify (SCWV-CR)",   detail: "GET /api/spiderclaw/verify re-derives all five checks: lace record, anchor record, key fingerprint match, topology hash match, genesis continuity. Returns a structured pass/fail receipt with per-check detail." },
        { icon: Key,         label: "HMAC-SHA256 Audit Chain",                 detail: "Every governance event is appended to a keyed HMAC chain. Single-writer, gap-detectable. Chain head is exportable for offline audit. No network required to verify the record." },
        { icon: Shield,      label: "Egress Guard (Fail-Closed Enclave)",      detail: "ENCLAVE_OFFLINE=1 blocks all outbound traffic except allowlisted relay hosts. Fail-closed — any config error blocks outbound rather than allowing it. Maps to SC.1.175 and SI.3.218." },
        { icon: Server,      label: "VPS³ Architecture (V3 Integration)",       detail: "SpiderClaw is the VPS-IN (intake) node. Posture bundles flow to gpcybersecurity.com (VPS-CO compliance portal) and document intake flows to otcomply.com (VPS-PT pass-through)." },
      ],
    },
  } as const;

  const tab = CAPS[capTab];
  const accentBorder: Record<string, string> = {
    teal: "border-teal-500/30 text-teal-300",
    violet: "border-violet-500/30 text-violet-300",
    sky: "border-sky-500/30 text-sky-300",
  };
  const tabActive: Record<string, string> = {
    teal: "border-teal-400/50 bg-teal-500/10 text-teal-300",
    violet: "border-violet-400/50 bg-violet-500/10 text-violet-300",
    sky: "border-sky-400/50 bg-sky-500/10 text-sky-300",
  };

  return (
    <AppLayout>

      {/* ── Hero header ───────────────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
            <Bot className="w-6 h-6 text-teal-400" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-3xl font-display font-black">SpiderClaw™</h1>
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-teal-500/30 text-teal-400 bg-teal-500/10">
                Agentic AI
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-border text-muted-foreground">
                FAM-SW GP-#560–#563
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
              Guardian Posse's field-deployable agentic AI — a fully self-contained intelligence on a Raspberry Pi 5.
              Plug it in and it wakes up: discovers the environment, provisions its own signing keys, pulls an offline model,
              and starts automating business processes inside a CMMC-aligned, SOC II–ready security boundary.
            </p>
          </div>
        </div>
      </div>

      {/* ── Stats strip ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-5">
        <Stat value="$120"  label="Hardware cost"      accent="teal" />
        <Stat value="$0/mo" label="Inference cost"     accent="emerald" />
        <Stat value="4-phase" label="Boot sequence"   accent="sky" />
        <Stat value="8B"    label="Param offline model" accent="violet" />
        <Stat value="110"   label="CMMC L2 practices"  accent="primary" />
        <Stat value="5-8W"  label="Power draw"         accent="amber" />
      </div>

      {/* ── Quick launch ──────────────────────────────────────────────────── */}
      <div className="mb-5">
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Quick Launch</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <LaunchCard
            href="/app/spiderclaw-deploy"
            title="Pi Deployment"
            description="Live boot phases, hardware telemetry, and model status"
            icon={Server}
            accent="teal"
          />
          <LaunchCard
            href="/app/spiderclaw-posture"
            title="Posture Report"
            description="CMMC L2 · NIST CSF · SOC II live assessment with relay push"
            icon={Shield}
            accent="sky"
          />
          <LaunchCard
            href="/app/spiderclaw-ops"
            title="Ops Center"
            description="Site Lace · Anchor Web · Verify · Agentic workflow runner"
            icon={Zap}
            accent="violet"
          />
          <LaunchCard
            href="/app/spiderclaw"
            title="SC Analyze"
            description="Candidate intelligence — fit score, signals, outreach angle"
            icon={Bot}
            accent="emerald"
          />
        </div>
      </div>

      {/* ── 4-phase boot sequence ─────────────────────────────────────────── */}
      <div className="glass-panel rounded-xl border border-border p-5 mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="w-4 h-4 text-teal-400" />
          <span className="text-sm font-semibold">Autonomous Boot Sequence</span>
          <span className="text-[10px] font-mono text-muted-foreground ml-auto">First-boot · zero human intervention after plug-in</span>
        </div>
        <div className="grid sm:grid-cols-2 gap-x-8">
          <BootPhase n={1} code="SCSL-CR" label="Site Lace"
            desc="Discovers hardware profile and network topology. Commits a SHA-256 topology hash — no asset outside the lace record can receive a governance anchor."
            color="border-teal-500/40 bg-teal-500/10 text-teal-300" />
          <BootPhase n={2} code="SCGN-CR" label="Key Genesis"
            desc="Generates ECDSA P-256 keypair via Node.js WebCrypto. Private key stored at /etc/spiderclaw/keys/ (chmod 600). Public key fingerprint sealed into a genesis bundle."
            color="border-emerald-500/40 bg-emerald-500/10 text-emerald-300" />
          <BootPhase n={3} code="SCAW-CR" label="Anchor Web"
            desc="Binds lace topology hash + key fingerprint + genesis timestamp into a single HMAC-SHA256 anchor. Any tamper to the node state invalidates the anchor detectably."
            color="border-sky-500/40 bg-sky-500/10 text-sky-300" />
          <BootPhase n={4} code="SCWV-CR" label="Web Verify"
            desc="Re-derives and compares all five integrity checks: lace record, anchor record, key fingerprint, topology hash, genesis continuity. SpiderClaw is now online and ready."
            color="border-violet-500/40 bg-violet-500/10 text-violet-300" />
        </div>
      </div>

      {/* ── Capability domains ────────────────────────────────────────────── */}
      <div className="mb-5">
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Capability Domains</div>

        {/* Tab row */}
        <div className="flex gap-2 mb-4">
          {(["deploy", "automate", "govern"] as const).map((t) => {
            const map = { deploy: CAPS.deploy, automate: CAPS.automate, govern: CAPS.govern };
            const c = map[t].color as keyof typeof tabActive;
            const active = capTab === t;
            return (
              <button
                key={t}
                onClick={() => setCapTab(t)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                  active ? tabActive[c] : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {map[t].label}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={capTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="glass-panel rounded-xl border border-border p-5"
          >
            {/* Domain header */}
            <div className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-xs font-mono mb-3 ${accentBorder[tab.color]}`}>
              <span>{tab.tagline}</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-2xl">{tab.description}</p>

            {/* Capability items */}
            <div className={`divide-y divide-border ${
              tab.items.length > 4 ? "grid sm:grid-cols-2 gap-x-8 divide-y-0" : ""
            }`}>
              {tab.items.map((item) => (
                <CapItem key={item.label} icon={item.icon} label={item.label} detail={item.detail} />
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ── IP / Patent strip ─────────────────────────────────────────────── */}
      <div className="glass-panel rounded-xl border border-border p-4 mb-6">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-primary" />
          </div>
          <div className="flex-1">
            <div className="text-xs font-semibold mb-1">Intellectual Property — FAM-SW · Guardian Posse, LLC</div>
            <div className="flex flex-wrap gap-2">
              {[
                { gp: "GP-#560", pcm: "PCM-CCCCXLVII", code: "SCSL-CR", label: "Site Lace" },
                { gp: "GP-#561", pcm: "PCM-CCCCXLVIII", code: "SCAW-CR", label: "Anchor Web" },
                { gp: "GP-#562", pcm: "PCM-CCCCXLIX",  code: "SCWV-CR", label: "Web Verify" },
                { gp: "GP-#563", pcm: "PCM-CCCCL",     code: "SCGN-CR", label: "Genesis Node" },
              ].map((p) => (
                <div key={p.gp} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-background text-[11px]">
                  <span className="font-mono text-primary">{p.gp}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-mono text-muted-foreground">{p.pcm}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-mono text-xs border border-border px-1 py-0.5 rounded">{p.code}</span>
                  <span className="text-muted-foreground">{p.label}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground/70 mt-2">
              Filed 2026-07-07 · Stage: submitted · Customer-held key custody — keys are provisioned on-device and never transmitted to Guardian Posse infrastructure.
            </p>
          </div>
        </div>
      </div>

      {/* ── SpiderClaw Analyze tool ───────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <div className="w-5 h-5 rounded-md bg-teal-500/15 border border-teal-500/30 flex items-center justify-center">
            <Bot className="w-3 h-3 text-teal-400" />
          </div>
          <span className="text-sm font-semibold">SpiderClaw Analyze</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-teal-500/30 text-teal-400 bg-teal-500/10">
            candidate intelligence
          </span>
        </div>
        <AnalyzeTool />
      </div>

    </AppLayout>
  );
}
