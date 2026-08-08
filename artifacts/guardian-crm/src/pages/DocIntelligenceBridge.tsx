// DocIntelligenceBridge.tsx — GP Doc Intelligence · CRM Records Bridge
// GP-#1746 DICB-CR · Five DocDetective engines surfaced inside the CRM
// Live document analysis for CM records: classify, extract, flag, route

import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, FileSearch, Network, DollarSign, Clock, Copy,
  Loader2, ChevronRight, ChevronDown, ChevronUp, AlertTriangle,
  CheckCircle2, Shield, ExternalLink, FileText, ArrowRight,
  Hash, Zap, Database, BarChart3, RefreshCw,
} from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface DetectResult {
  docType: string;
  confidence: "high" | "medium" | "low";
  vendor?: string;
  amount?: string;
  date?: string;
  referenceIds: string[];
  flags: string[];
  excerpt: string;
}

// ── Engine registry ────────────────────────────────────────────────────────────

const ENGINES = [
  {
    id: "docdetective",
    number: "INV-DI-001",
    name: "DocDetective Engine",
    tagline: "AI Document Classifier & Metadata Extractor",
    icon: FileSearch,
    color: "text-cyan-400",
    border: "border-cyan-500/25",
    bg: "bg-cyan-500/5",
    badge: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
    live: true,
    cmApplicability: "Classifies CM records — Work Orders, Change Orders, SOPs, invoices, RFIs — and extracts structured metadata for the CM registry. First gate in records triage.",
    capabilities: [
      "24-category document type classification",
      "Vendor / contractor entity extraction",
      "Dollar amount, date, and reference ID parsing",
      "Anomaly flags: missing fields, unusual amounts, sequence gaps",
    ],
  },
  {
    id: "coherence",
    number: "INV-DI-002",
    name: "Corpus Coherence Scanner",
    tagline: "Cross-Document Reference Integrity Engine",
    icon: Network,
    color: "text-teal-400",
    border: "border-teal-500/25",
    bg: "bg-teal-500/5",
    badge: "bg-teal-500/10 text-teal-300 border-teal-500/30",
    live: false,
    cmApplicability: "Validates the reference chain across the full CM record set — every Change Order traces to a Work Order, every invoice traces to a PO. Exposes dangling references and orphan records that indicate baseline integrity failures.",
    capabilities: [
      "Bidirectional reference linking (invoice ↔ PO ↔ CO ↔ WO)",
      "Dangling reference detection",
      "Orphan document detection",
      "Reference chain completeness scoring (0–100%)",
    ],
  },
  {
    id: "signals",
    number: "INV-DI-003",
    name: "Financial Signal Extractor",
    tagline: "Corpus-Scale Entity & Amount Extraction",
    icon: DollarSign,
    color: "text-amber-400",
    border: "border-amber-500/25",
    bg: "bg-amber-500/5",
    badge: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    live: false,
    cmApplicability: "Sweeps all financial CM records and produces an independent spend ledger — vendor aggregation, cost-code association, and duplicate amount detection across Work Orders and Change Orders.",
    capabilities: [
      "Dollar amount extraction with context",
      "Vendor spend aggregation across corpus",
      "Cost-code and budget-line association",
      "Duplicate amount detection across different documents",
    ],
  },
  {
    id: "temporal",
    number: "INV-DI-004",
    name: "Temporal Anomaly Detector",
    tagline: "Timeline-Based Billing Anomaly Detection",
    icon: Clock,
    color: "text-orange-400",
    border: "border-orange-500/25",
    bg: "bg-orange-500/5",
    badge: "bg-orange-500/10 text-orange-300 border-orange-500/30",
    live: false,
    cmApplicability: "Reconstructs the change timeline from CM records and flags chronological impossibilities: Change Orders dated before their parent Work Order, implementation records predating approval gates, or billing gaps that coincide with project milestones.",
    capabilities: [
      "Pre-baseline billing detection",
      "Weekend/holiday anomaly flagging",
      "Billing frequency spike detection",
      "Gap analysis across active work phases",
    ],
  },
  {
    id: "fingerprint",
    number: "INV-DI-005",
    name: "Duplicate Document Fingerprint",
    tagline: "Fuzzy Near-Duplicate Record Detection",
    icon: Copy,
    color: "text-red-400",
    border: "border-red-500/25",
    bg: "bg-red-500/5",
    badge: "bg-red-500/10 text-red-300 border-red-500/30",
    live: false,
    cmApplicability: "Detects duplicate or near-duplicate CM records before they are filed — the same Change Order re-submitted under a different number, or the same invoice with altered line items. Prevents baseline corruption from duplicate records.",
    capabilities: [
      "Exact duplicate detection via SHA-256 content hash",
      "Near-duplicate detection (>85% field-level similarity)",
      "Partial-duplicate grouping (same amounts, different IDs)",
      "Deduplication confidence score with evidence citations",
    ],
  },
];

// ── CM Action routing ──────────────────────────────────────────────────────────

const CM_ROUTES: Record<string, { action: string; href: string; color: string }> = {
  "Work Order":        { action: "Route to Work Orders register",  href: "/work-orders",    color: "text-primary"   },
  "Change Order":      { action: "Route to Change Orders register", href: "/work-orders",   color: "text-violet-400"},
  "Invoice":           { action: "Log in Communications Register",  href: "/communications", color: "text-amber-400" },
  "Contract":          { action: "File under CM Process Guide",     href: "/cm-process",    color: "text-cyan-400"  },
  "SOP":               { action: "File under CM Standards",         href: "/cm-standards",  color: "text-emerald-400"},
  "Meeting Minutes":   { action: "Log to Meeting Records",          href: "/meetings",       color: "text-blue-400"  },
};

function cmAction(docType: string) {
  for (const [key, val] of Object.entries(CM_ROUTES)) {
    if (docType.toLowerCase().includes(key.toLowerCase())) return val;
  }
  return { action: "File in Communications Register", href: "/communications", color: "text-muted-foreground" };
}

// ── DocDetective live demo ─────────────────────────────────────────────────────

const PRESETS = [
  {
    label: "Work Order",
    text: `WORK ORDER WO-2026-0047
Priority: HIGH — CMMC L2 Assessment
Client: Apex Defense Systems LLC
Contact: procurement@apexdefense.com
Issued: 2026-08-01

Scope: Conduct full CMMC Level 2 gap assessment across 14 practices.
Estimated Hours: 80h
Assigned: GP Compliance Team
Due: 2026-09-15

Deliverables:
1. Gap analysis report with practice-level findings
2. POAM with remediation timeline
3. CMMC evidence package (5 domains)

Reference: GP-CM-SOP-001 Rev 1.0`,
  },
  {
    label: "Change Order",
    text: `CHANGE ORDER CO-2026-0012
Parent WO: WO-2026-0047
Date: 2026-08-10

Type: Scope Expansion
Change: Add DOD CMMC L2 Policy Review to deliverables.
Scope items added: Policy gap analysis (AC, IA, CM domains).

Justification: Client discovered 3 additional policies require review per updated CMMC v2.0 assessment guide (Rev. 3 released 2026-08-05).

Cost Impact: +$4,800 (16 hours × $300/hr)
Schedule Impact: +5 business days
Compliance Impact: Expands coverage — no degradation

Proposed by: G. Collins
Approver: CM Office
Effective Date: 2026-08-12`,
  },
  {
    label: "SOP Document",
    text: `STANDARD OPERATING PROCEDURE
Document ID: GP-CM-SOP-003
Title: Software Baseline Release Gate
Version: 1.0
Effective: 2026-08-01
Owner: Engineering / CM Office
Classification: Internal

1. PURPOSE
This SOP defines the release gate criteria for all Guardian Posse software product baselines. No build artifact may be promoted to a Product Baseline (PBL) without satisfying all criteria in § 3.

2. SCOPE
Applies to all GP software artifacts: api-server, guardian-crm, guardian-qs, verified-legal-ai, guardianposse-grid, kojie-tools.

3. GATE CRITERIA
3.1 All CI tests pass (pnpm run test:ci)
3.2 TypeScript zero-error build
3.3 Enclave egress guard verified
3.4 CRTA receipt chain intact
3.5 Verifier hash signed and published`,
  },
];

const CONFIDENCE_STYLE: Record<string, string> = {
  high:   "bg-teal-500/15 text-teal-300 border-teal-500/30",
  medium: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  low:    "bg-orange-500/15 text-orange-300 border-orange-500/30",
};

function DocDetectivePanel() {
  const [text, setText] = useState(PRESETS[0].text);
  const [result, setResult] = useState<DetectResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  async function run() {
    if (!text.trim() || loading) return;
    setLoading(true); setError(null); setResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/contractor-forensics/detect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim() }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
        throw new Error(b.error ?? `Server error ${res.status}`);
      }
      const data = await res.json() as DetectResult;
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const route = result ? cmAction(result.docType) : null;

  return (
    <div className="border border-cyan-500/25 bg-cyan-500/5 p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-2">
        <FileSearch className="w-4 h-4 text-cyan-400" />
        <span className="text-sm font-bold">DocDetective Engine — Live Analysis</span>
        <span className="ml-auto text-[9px] font-mono uppercase border border-cyan-500/30 text-cyan-300 bg-cyan-500/10 px-1.5 py-0.5">INV-DI-001 · LIVE</span>
      </div>

      {/* Presets */}
      <div className="flex gap-2 flex-wrap">
        {PRESETS.map(p => (
          <button key={p.label} onClick={() => { setText(p.text); setResult(null); setError(null); }}
            className="text-[10px] font-mono border border-border/40 px-2.5 py-1 hover:border-cyan-400/40 hover:text-cyan-300 transition-colors">
            {p.label}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="space-y-1">
        <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">CM Document Text</label>
        <textarea value={text} onChange={e => setText(e.target.value)} rows={8}
          className="w-full bg-background border border-border text-xs px-3 py-2 font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-cyan-400/60 resize-none" />
      </div>

      <button onClick={run} disabled={!text.trim() || loading}
        className="flex items-center gap-2 px-4 py-2 bg-cyan-500 text-background text-xs font-bold font-mono uppercase tracking-widest hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed">
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Brain className="w-3.5 h-3.5" />}
        {loading ? "Analyzing…" : "Run DocDetective"}
      </button>

      {error && (
        <div className="border border-red-500/30 bg-red-500/5 p-3 flex items-center gap-2 text-xs text-red-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {error}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="space-y-4 border-t border-border/30 pt-4">

            {/* Classification */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-border/40 bg-background/30 p-3 space-y-1">
                <div className="text-[9px] font-mono uppercase text-muted-foreground/60">Document Type</div>
                <div className="text-sm font-bold">{result.docType}</div>
              </div>
              <div className="border border-border/40 bg-background/30 p-3 space-y-1">
                <div className="text-[9px] font-mono uppercase text-muted-foreground/60">Confidence</div>
                <div className={`text-xs font-mono font-bold inline-block px-2 py-0.5 border rounded-sm ${CONFIDENCE_STYLE[result.confidence]}`}>
                  {result.confidence.toUpperCase()}
                </div>
              </div>
              {result.vendor && (
                <div className="border border-border/40 bg-background/30 p-3 space-y-1">
                  <div className="text-[9px] font-mono uppercase text-muted-foreground/60">Vendor / Entity</div>
                  <div className="text-xs">{result.vendor}</div>
                </div>
              )}
              {result.amount && (
                <div className="border border-border/40 bg-background/30 p-3 space-y-1">
                  <div className="text-[9px] font-mono uppercase text-muted-foreground/60">Amount</div>
                  <div className="text-xs font-mono text-amber-300">{result.amount}</div>
                </div>
              )}
            </div>

            {/* Reference IDs */}
            {result.referenceIds.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase text-muted-foreground/60">Reference IDs</div>
                <div className="flex flex-wrap gap-1.5">
                  {result.referenceIds.map((id, i) => (
                    <span key={i} className="text-[10px] font-mono border border-primary/30 bg-primary/5 text-primary px-2 py-0.5">{id}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Flags */}
            {result.flags.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase text-muted-foreground/60 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 text-amber-400" /> Flags
                </div>
                <div className="space-y-1">
                  {result.flags.map((f, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-amber-300 border border-amber-400/20 bg-amber-400/5 px-3 py-1.5">
                      <span className="shrink-0">⚠</span> {f}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CM Action */}
            {route && (
              <div className="border border-emerald-400/30 bg-emerald-400/5 p-4 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase text-emerald-400/70">CM Action</div>
                  <div className={`text-sm font-medium ${route.color}`}>{route.action}</div>
                </div>
                <Link href={route.href}
                  className="flex items-center gap-1.5 text-xs font-mono border border-emerald-400/40 px-3 py-2 text-emerald-300 hover:bg-emerald-400/10 transition-colors shrink-0">
                  Go <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            )}

            {/* Excerpt toggle */}
            <button onClick={() => setExpanded(o => !o)}
              className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/60 hover:text-muted-foreground transition-colors">
              {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              {expanded ? "Hide" : "Show"} AI excerpt
            </button>
            {expanded && (
              <div className="border border-border/30 bg-background/30 p-3 text-xs text-muted-foreground font-mono leading-relaxed">
                {result.excerpt}
              </div>
            )}

            <div className="text-[9px] font-mono text-muted-foreground/30 pt-1 border-t border-border/20">
              DICB-CR GP-#1746 · DocDetective INV-DI-001 · {new Date().toISOString().slice(0, 19)}Z
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Corpus Engine Panel (INV-DI-002–005) ──────────────────────────────────────
// AbortController is tied to component unmount; a 30 s timeout surfaces an
// inline error with a RETRY button so no request can silently hang or drop.

const CORPUS_TIMEOUT_MS = 30_000;

function CorpusEnginePanel({ engine }: { engine: typeof ENGINES[0] }) {
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState<string | null>(null);
  const [done, setDone]     = useState(false);
  const abortRef            = useRef<AbortController | null>(null);

  // Cancel any in-flight request when the panel unmounts.
  useEffect(() => () => { abortRef.current?.abort(); }, []);

  async function run() {
    if (loading) return;
    // Cancel any previous in-flight request before starting a new one.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Use a local flag so timeout detection is always deterministic,
    // regardless of how the runtime surfaces the abort reason on DOMException.
    let didTimeout = false;
    const timeoutId = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, CORPUS_TIMEOUT_MS);

    setLoading(true);
    setError(null);
    setDone(false);

    try {
      const res = await fetch(
        `${getApiBase()}/api/doc-intelligence/${engine.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
          signal: controller.signal,
        },
      );
      clearTimeout(timeoutId);
      if (!res.ok) {
        const b = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
        throw new Error(b.error ?? `Server error ${res.status}`);
      }
      setDone(true);
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof DOMException && err.name === "AbortError") {
        if (didTimeout) {
          // Timeout path — always surfaces a visible error + RETRY button.
          setError("Request timed out after 30 s — the corpus engine did not respond.");
        }
        // Non-timeout abort (e.g. unmount): surface nothing.
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <button
        onClick={run}
        disabled={loading}
        className={`flex items-center gap-2 px-4 py-2 text-xs font-bold font-mono uppercase tracking-widest transition-opacity disabled:opacity-40 disabled:cursor-not-allowed ${engine.color.replace("text-", "bg-").replace("400", "500")} text-background hover:opacity-90`}
      >
        {loading
          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
          : <Zap className="w-3.5 h-3.5" />}
        {loading ? "Running…" : "Run Corpus Analysis"}
      </button>

      {error && (
        <div className="border border-red-500/30 bg-red-500/5 p-3 flex items-start gap-2 text-xs text-red-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button
            onClick={run}
            className="flex items-center gap-1 ml-2 border border-red-400/40 px-2 py-1 text-[10px] font-mono hover:bg-red-400/10 transition-colors shrink-0"
          >
            <RefreshCw className="w-3 h-3" /> RETRY
          </button>
        </div>
      )}

      {done && (
        <div className="border border-emerald-400/30 bg-emerald-400/5 p-3 flex items-center gap-2 text-xs text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Corpus analysis complete.
        </div>
      )}
    </div>
  );
}

// ── Engine Card ────────────────────────────────────────────────────────────────

function EngineCard({ engine, open, onToggle }: {
  engine: typeof ENGINES[0];
  open: boolean;
  onToggle: () => void;
}) {
  const { icon: Icon } = engine;
  return (
    <div className={`border ${engine.border} ${engine.bg}`}>
      <button onClick={onToggle} className="w-full flex items-start gap-3 p-4 text-left">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${engine.color}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold">{engine.name}</span>
            <span className={`text-[9px] font-mono border px-1.5 py-0.5 ${engine.badge}`}>{engine.number}</span>
            {engine.live && (
              <span className="text-[9px] font-mono border border-emerald-400/30 text-emerald-300 bg-emerald-400/5 px-1.5 py-0.5">LIVE</span>
            )}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">{engine.tagline}</div>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-3 border-t border-border/20 pt-3">
              <div className="text-xs text-muted-foreground leading-relaxed">{engine.cmApplicability}</div>
              <div className="space-y-1">
                <div className="text-[9px] font-mono uppercase text-muted-foreground/50">Capabilities</div>
                {engine.capabilities.map((c, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground/70">
                    <ChevronRight className={`w-3 h-3 shrink-0 mt-0.5 ${engine.color}`} /> {c}
                  </div>
                ))}
              </div>
              {!engine.live && (
                <>
                  <div className="text-[10px] font-mono text-muted-foreground/40 border border-border/20 px-3 py-1.5">
                    ↗ Full corpus mode available in{" "}
                    <a href="/guardian-qs/" className="text-primary hover:underline" target="_blank" rel="noreferrer">
                      Guardian QS Doc Intelligence
                    </a>
                  </div>
                  <CorpusEnginePanel engine={engine} />
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────

export default function DocIntelligenceBridge() {
  const [openEngine, setOpenEngine] = useState<string | null>("docdetective");

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 border border-cyan-400/30 bg-cyan-400/5 px-2.5 py-1">
            DICB-CR · GP-#1746
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground border border-border/40 px-2.5 py-1">
            5 Engines · INV-DI-001–005
          </div>
          <a href="/guardian-qs/" target="_blank" rel="noreferrer"
            className="ml-auto flex items-center gap-1 text-[10px] font-mono text-primary border border-primary/30 px-2.5 py-1 hover:bg-primary/5 transition-colors">
            Full Corpus Mode <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">
          <Brain className="w-6 h-6 text-cyan-400" />
          Doc Intelligence Bridge
        </h1>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Five GP-proprietary document intelligence engines surfaced inside the CRM for CM records triage.
          Paste any CM document — Work Order, Change Order, SOP, invoice, contract — and DocDetective
          classifies it, extracts structured metadata, flags anomalies, and routes it to the correct
          CRM register. Full corpus analysis (60K–600K+ documents) runs in Guardian QS.
        </p>
      </div>

      {/* Live analysis — full width */}
      <DocDetectivePanel />

      {/* Engine registry */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Database className="w-3.5 h-3.5" /> Engine Registry · Five GP Inventions
        </div>
        <div className="space-y-2">
          {ENGINES.map(engine => (
            <EngineCard key={engine.id} engine={engine}
              open={openEngine === engine.id}
              onToggle={() => setOpenEngine(o => o === engine.id ? null : engine.id)} />
          ))}
        </div>
      </div>

      {/* CM Records routing guide */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Hash className="w-3.5 h-3.5" /> CM Records Routing Guide
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Object.entries(CM_ROUTES).map(([docType, route]) => (
            <div key={docType} className="border border-border/40 bg-card/20 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-bold text-muted-foreground uppercase">{docType}</div>
                <div className={`text-xs ${route.color} mt-0.5`}>{route.action}</div>
              </div>
              <Link href={route.href}
                className="text-[10px] font-mono border border-border/40 px-2.5 py-1 hover:border-primary/30 hover:text-primary transition-colors shrink-0">
                → Go
              </Link>
            </div>
          ))}
        </div>
      </div>

      {/* DICB-CR receipt */}
      <div className="border border-cyan-400/30 bg-cyan-400/5 p-5 space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 flex items-center gap-2">
          <Shield className="w-3 h-3" /> GP Invention Receipt · DICB-CR
        </div>
        <div className="text-sm font-semibold">Doc Intelligence CRM Bridge</div>
        <div className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
          Protocol that exposes the five GP DocDetective engines (INV-DI-001–005) as a unified CM records
          triage layer inside the CRM, mapping AI document analysis output to specific CRM registers and
          generating a CRTA-anchored routing receipt for each classified document.
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-[10px] font-mono">
          <div><span className="text-muted-foreground/60">GP#: </span><span>GP-#1746</span></div>
          <div><span className="text-muted-foreground/60">Stage: </span><span className="text-emerald-400">submitted</span></div>
          <div><span className="text-muted-foreground/60">Filed: </span><span>2026-08-01</span></div>
          <div><span className="text-muted-foreground/60">Next free: </span><span>GP-#1747</span></div>
        </div>
      </div>

      {/* Cross-links */}
      <div className="flex flex-wrap gap-3 border-t border-border/30 pt-6">
        <Link href="/cm-standards" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <FileText className="w-3.5 h-3.5" /> CM Standards & CMII
        </Link>
        <Link href="/cm-process" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Zap className="w-3.5 h-3.5" /> CM Process Guide
        </Link>
        <Link href="/work-orders" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <BarChart3 className="w-3.5 h-3.5" /> Work Orders
        </Link>
        <Link href="/communications" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Database className="w-3.5 h-3.5" /> Communications Register
        </Link>
      </div>
    </div>
  );
}
