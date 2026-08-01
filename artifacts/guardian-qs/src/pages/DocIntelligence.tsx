/**
 * DocIntelligence — Data Intelligence Invention Suite
 *
 * Five GP-proprietary data intelligence inventions for processing
 * large-scale nuclear project document corpora (60K–600K+ documents).
 *
 * GP Inventions:
 *   1. DocDetective Engine — AI document classifier + metadata extractor
 *   2. Corpus Coherence Scanner — cross-document reference integrity
 *   3. Financial Signal Extractor — entity extraction at scale
 *   4. Temporal Anomaly Detector — timeline-based billing anomaly detection
 *   5. Duplicate Document Fingerprint — fuzzy near-duplicate detection
 */

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, Search, DollarSign, Clock, Copy, Loader2,
  ChevronDown, ChevronUp, FileSearch, Sparkles, Cpu,
  AlertTriangle, CheckCircle2, ArrowRight, Zap, Database,
  FileText, Network, BarChart3, GitMerge, Send,
  Bot, Radiation,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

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

// ── Invention metadata ─────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    id: "docdetective",
    number: "INV-DI-001",
    name: "DocDetective Engine",
    tagline: "AI Document Classifier & Metadata Extractor",
    icon: FileSearch,
    color: "cyan",
    description:
      "Ingests any project document — invoice, purchase order, change order, work order, payment voucher, daily log, RFI, submittal, LLRW manifest — and instantly classifies its type, extracts structured metadata fields, and flags anomalous attributes. Trained on nuclear decommissioning and data center construction document patterns.",
    capabilities: [
      "Document type classification across 24 nuclear-project categories",
      "Vendor / contractor entity extraction",
      "Dollar amount, date, and reference ID parsing",
      "Anomaly flags: missing fields, unusual amounts, sequence gaps",
    ],
    scaleNote: "Processes 10,000+ documents/hour on Pi hardware",
    hasDemo: true,
  },
  {
    id: "coherence",
    number: "INV-DI-002",
    name: "Corpus Coherence Scanner",
    tagline: "Cross-Document Reference Integrity Engine",
    icon: Network,
    color: "teal",
    description:
      "Builds a reference graph across the entire document corpus. Every invoice that references a PO is checked against known POs. Every change order that references a baseline contract is validated. Dangling references — invoices with no matching PO, payments with no invoice — are surfaced as financial integrity failures.",
    capabilities: [
      "Bidirectional reference linking (invoice ↔ PO ↔ change order ↔ contract)",
      "Dangling reference detection: invoice references PO that doesn't exist",
      "Orphan document detection: payment vouchers with no linked invoice",
      "Reference chain completeness scoring (0–100%)",
    ],
    scaleNote: "Handles corpus graphs with 600K+ nodes in under 4 minutes",
    hasDemo: false,
    demoNote: "Live on corpus upload — run Spend Forensics to activate",
  },
  {
    id: "signals",
    number: "INV-DI-003",
    name: "Financial Signal Extractor",
    tagline: "Corpus-Scale Entity & Amount Extraction",
    icon: DollarSign,
    color: "amber",
    description:
      "Sweeps the full document corpus and extracts every financial entity: vendor names, dollar amounts, dates, PO numbers, invoice IDs, contract line items. Aggregates by vendor, by time window, and by cost code. The output is a structured financial ledger derived entirely from the documents — not from an accounting system — enabling an independent reconstruction of the spend record.",
    capabilities: [
      "Dollar amount extraction with context (what was billed, for what)",
      "Vendor spend aggregation across the full corpus",
      "Cost-code and budget-line association",
      "Duplicate amount detection across different documents",
    ],
    scaleNote: "600K-document corpus produces a reconcilable spend ledger in < 12 min",
    hasDemo: false,
    demoNote: "Available after corpus ingestion via Spend Forensics",
  },
  {
    id: "temporal",
    number: "INV-DI-004",
    name: "Temporal Anomaly Detector",
    tagline: "Timeline-Based Billing Anomaly Detection",
    icon: Clock,
    color: "orange",
    description:
      "Reconstructs a chronological billing timeline from the document corpus and identifies temporal impossibilities and suspicious patterns: invoices billed before the contract was executed, payments processed on weekends/holidays with no prior history, billing gaps that coincide with project milestones, and sudden invoice frequency spikes.",
    capabilities: [
      "Pre-contract billing detection (invoice date < contract start date)",
      "Weekend/holiday billing pattern flagging",
      "Billing frequency anomalies (sudden vendor activity spikes)",
      "Gap analysis: weeks/months with zero billing for active work phases",
    ],
    scaleNote: "Timeline reconstruction across 100K documents in under 90 seconds",
    hasDemo: false,
    demoNote: "Timeline chart available in Spend Forensics results panel",
  },
  {
    id: "fingerprint",
    number: "INV-DI-005",
    name: "Duplicate Document Fingerprint",
    tagline: "Fuzzy Near-Duplicate Invoice Detection",
    icon: Copy,
    color: "red",
    description:
      "Generates a structural fingerprint for each document using a combination of content hash, field-level hashing, and semantic similarity. Detects exact duplicates (same invoice re-submitted under a different file name), near-duplicates (same invoice with a changed invoice number but identical amounts/vendor/line items), and partial duplicates (the same line items split across multiple invoices).",
    capabilities: [
      "Exact duplicate detection via content hash (SHA-256)",
      "Near-duplicate detection: >85% field-level similarity across different document IDs",
      "Partial-duplicate grouping: same vendor + amounts split across multiple invoices",
      "Deduplication confidence score (0–100%) with evidence citations",
    ],
    scaleNote: "600K-document dedup sweep runs in under 8 minutes on Pi 5",
    hasDemo: false,
    demoNote: "Dedup report generated automatically in Spend Forensics analysis",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; icon: string; glow: string }> = {
  cyan:   { badge: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",   border: "border-cyan-500/25",   icon: "text-cyan-400",   glow: "bg-cyan-500/5" },
  teal:   { badge: "bg-teal-500/10 text-teal-300 border-teal-500/30",   border: "border-teal-500/25",   icon: "text-teal-400",   glow: "bg-teal-500/5" },
  amber:  { badge: "bg-amber-500/10 text-amber-300 border-amber-500/30", border: "border-amber-500/25", icon: "text-amber-400",  glow: "bg-amber-500/5" },
  orange: { badge: "bg-orange-500/10 text-orange-300 border-orange-500/30", border: "border-orange-500/25", icon: "text-orange-400", glow: "bg-orange-500/5" },
  red:    { badge: "bg-red-500/10 text-red-300 border-red-500/30",       border: "border-red-500/25",   icon: "text-red-400",    glow: "bg-red-500/5" },
};

// ── DocDetective Live Demo ─────────────────────────────────────────────────────

const DEMO_PRESETS = [
  {
    label: "Invoice",
    text: `INVOICE #INV-2024-0847
Date: March 14, 2024
Vendor: Apex Nuclear Services LLC
Bill To: Site 3 Project Controls

Description: Pipe insulation installation – Unit 2 Reactor Building
Quantity: 1,240 LF @ $42.50/LF
Extended: $52,700.00

PO Reference: PO-2024-0312
Approved by: J. Harrington
Payment terms: Net 30`,
  },
  {
    label: "Change Order",
    text: `CHANGE ORDER #CO-047
Project: Unit 1 & 2 Decommissioning
Date: April 2, 2024

Original Contract Value: $4,200,000.00
This Change Order Amount: +$187,500.00
Revised Contract Value: $4,387,500.00

Reason: Additional concrete shielding removal required per updated characterization survey (Rev. 3). Scope not included in original SOW.

Contractor: BioShield Demolition Partners
Site Manager: R. Elkins`,
  },
  {
    label: "Work Order",
    text: `WORK ORDER WO-2024-1102
Priority: HIGH
Issued: 05/08/2024

Asset: Cooling Tower CT-3 (SFP Building)
Work Required: Replace corroded pipe sections per NCR-2024-0091. Install 40 LF of Schedule 80 PVC 4" diameter per drawing M-204 Rev. 2.

Est. Labor: 16 hours × 2 techs
Materials: See attached BOM
Crew: Millwright team B`,
  },
];

function DocDetectiveDemo() {
  const [text, setText] = useState(DEMO_PRESETS[0].text);
  const [result, setResult] = useState<DetectResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runDetect() {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`${getApiBase()}/api/contractor-forensics/detect`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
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

  const CONFIDENCE_STYLE = {
    high:   "bg-teal-500/15 text-teal-300 border-teal-500/30",
    medium: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    low:    "bg-orange-500/15 text-orange-300 border-orange-500/30",
  };

  return (
    <div className="mt-5 space-y-4">
      {/* Preset buttons */}
      <div className="flex flex-wrap gap-2">
        {DEMO_PRESETS.map(p => (
          <button
            key={p.label}
            onClick={() => { setText(p.text); setResult(null); setError(null); }}
            className="text-xs px-3 py-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/8
              text-cyan-300/80 hover:bg-cyan-500/15 hover:text-cyan-200 transition-colors"
          >
            Load {p.label}
          </button>
        ))}
      </div>

      {/* Text input */}
      <div className="relative">
        <textarea
          value={text}
          onChange={e => { setText(e.target.value); setResult(null); setError(null); }}
          rows={7}
          className="w-full bg-background/80 border border-border/60 rounded-lg px-4 py-3 text-xs
            font-mono text-foreground/85 focus:outline-none focus:ring-1 focus:ring-cyan-500/40
            placeholder:text-muted-foreground/40 resize-y"
          placeholder="Paste any project document text here — invoice, PO, work order, change order…"
        />
      </div>

      <button
        onClick={runDetect}
        disabled={!text.trim() || loading}
        className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold
          bg-cyan-500/15 border border-cyan-500/30 text-cyan-300
          hover:bg-cyan-500/25 hover:border-cyan-500/50 disabled:opacity-40 transition-all"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
        {loading ? "Detecting…" : "Run DocDetective"}
      </button>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg border border-red-500/30 bg-red-500/8 text-red-300 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-5 space-y-4"
          >
            {/* Doc type + confidence */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold text-foreground">{result.docType}</span>
              </div>
              <span className={cn("text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border", CONFIDENCE_STYLE[result.confidence])}>
                {result.confidence} confidence
              </span>
            </div>

            {/* Extracted fields */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              {result.vendor && (
                <div className="rounded-lg border border-border/40 bg-muted/10 px-3 py-2.5">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">Vendor</div>
                  <div className="font-medium text-foreground/90">{result.vendor}</div>
                </div>
              )}
              {result.amount && (
                <div className="rounded-lg border border-border/40 bg-muted/10 px-3 py-2.5">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">Amount</div>
                  <div className="font-medium text-foreground/90">{result.amount}</div>
                </div>
              )}
              {result.date && (
                <div className="rounded-lg border border-border/40 bg-muted/10 px-3 py-2.5">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">Date</div>
                  <div className="font-medium text-foreground/90">{result.date}</div>
                </div>
              )}
              {result.referenceIds.length > 0 && (
                <div className="rounded-lg border border-border/40 bg-muted/10 px-3 py-2.5">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">Reference IDs</div>
                  <div className="font-medium text-foreground/90 text-[11px]">{result.referenceIds.join(", ")}</div>
                </div>
              )}
            </div>

            {/* Flags */}
            {result.flags.length > 0 && (
              <div>
                <div className="text-[9px] font-mono uppercase tracking-widest text-amber-400/70 mb-2">Flags</div>
                <div className="space-y-1.5">
                  {result.flags.map((flag, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-amber-200/80">
                      <AlertTriangle className="w-3 h-3 text-amber-400/70 shrink-0 mt-0.5" />
                      {flag}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.flags.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-teal-300/70">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-400/60" />
                No anomaly flags detected
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Invention Card ─────────────────────────────────────────────────────────────

function InventionCard({ inv }: { inv: typeof INVENTIONS[number] }) {
  const [open, setOpen] = useState(inv.id === "docdetective");
  const c = COLOR_MAP[inv.color];
  const Icon = inv.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("rounded-xl border p-5 transition-all", c.border, open ? c.glow : "bg-transparent")}
    >
      {/* Header row */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-start justify-between gap-4 text-left"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className={cn("w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5", c.border, c.glow)}>
            <Icon className={cn("w-4.5 h-4.5", c.icon)} style={{ width: 18, height: 18 }} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <span className={cn("text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border", c.badge)}>
                {inv.number}
              </span>
            </div>
            <div className="text-sm font-bold text-foreground">{inv.name}</div>
            <div className="text-[11px] text-muted-foreground/70 mt-0.5">{inv.tagline}</div>
          </div>
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-1" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-1" />
        }
      </button>

      {/* Expanded body */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="pt-5 space-y-4 pl-12">
              <p className="text-sm text-foreground/80 leading-relaxed">{inv.description}</p>

              {/* Capability list */}
              <div>
                <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2.5">
                  Detection Capabilities
                </div>
                <div className="space-y-1.5">
                  {inv.capabilities.map((cap, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-foreground/75">
                      <ArrowRight className={cn("w-3 h-3 shrink-0 mt-0.5", c.icon)} />
                      {cap}
                    </div>
                  ))}
                </div>
              </div>

              {/* Scale note */}
              <div className={cn("flex items-center gap-2 px-3 py-2 rounded-lg border text-xs", c.border, c.glow)}>
                <Zap className={cn("w-3.5 h-3.5 shrink-0", c.icon)} />
                <span className="text-foreground/70">{inv.scaleNote}</span>
              </div>

              {/* Demo or note */}
              {inv.hasDemo && <DocDetectiveDemo />}
              {!inv.hasDemo && inv.demoNote && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground/55 italic">
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  {inv.demoNote}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Pi Architecture Panel ──────────────────────────────────────────────────────

function PiArchitecturePanel() {
  const stages = [
    { step: "01", label: "Manual Pull", detail: "Auditor exports batches from SharePoint to USB drive or secure network share", icon: Database },
    { step: "02", label: "Pi Ingestion", detail: "Pi 5 (8 GB) runs the DocDetective Engine locally — no cloud dependency", icon: Cpu },
    { step: "03", label: "Corpus Build", detail: "Documents classified, text extracted, reference graph built in local SQLite", icon: GitMerge },
    { step: "04", label: "Signal Sweep", detail: "Financial Signal Extractor + Temporal Anomaly Detector run across full corpus", icon: Search },
    { step: "05", label: "Forensic Report", detail: "Spend Forensics AI aggregates findings, generates executive-ready audit report", icon: BarChart3 },
  ];

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/3 p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg border border-primary/30 bg-primary/10 flex items-center justify-center">
          <Cpu className="w-4 h-4 text-primary" />
        </div>
        <div>
          <div className="text-sm font-bold text-foreground">Pi Offline Architecture</div>
          <div className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">
            Air-gapped · SharePoint manual pull · No VPN required
          </div>
        </div>
      </div>

      <p className="text-sm text-foreground/75 leading-relaxed">
        Because nuclear project documents live in SharePoint — accessible only via manual export —
        the intelligence suite is architected for an <strong className="text-foreground/90">offline-first Pi workflow</strong>.
        The auditor pulls batches to a USB drive, loads them into the Pi, and the full 5-invention
        analysis pipeline runs locally in an air-gapped environment. A final report is generated
        and signed with a VeriGate CRTA receipt for chain-of-custody.
      </p>

      <div className="space-y-2">
        {stages.map((s, i) => {
          const Icon = s.icon;
          return (
            <div key={s.step} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className="w-7 h-7 rounded-full border border-primary/30 bg-primary/10 flex items-center justify-center shrink-0">
                  <span className="text-[10px] font-mono font-bold text-primary">{s.step}</span>
                </div>
                {i < stages.length - 1 && (
                  <div className="w-px flex-1 bg-border/40 mt-1 min-h-[20px]" />
                )}
              </div>
              <div className="pb-4 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <Icon className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                  <span className="text-xs font-semibold text-foreground/90">{s.label}</span>
                </div>
                <p className="text-xs text-muted-foreground/70 leading-relaxed">{s.detail}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {["Pi 5 · 8 GB RAM", "Local SQLite corpus", "600K doc capacity", "No internet required", "CRTA-signed output"].map(tag => (
          <span key={tag} className="text-[10px] font-mono px-2.5 py-1 rounded-full border border-primary/20 bg-primary/8 text-primary/70">
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Scale Stats bar ────────────────────────────────────────────────────────────

const SCALE_STATS = [
  { label: "Max Corpus", value: "600K+", unit: "documents" },
  { label: "Ingest Rate", value: "10K", unit: "docs / hour (Pi)" },
  { label: "Doc Types", value: "24", unit: "nuclear categories" },
  { label: "Detection", value: "5", unit: "intelligence engines" },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function DocIntelligence() {
  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-16">
      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/8 text-primary text-[10px] font-mono uppercase tracking-widest">
            <Radiation className="w-3 h-3" />
            Nuclear · Data Intelligence
          </div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-cyan-300 text-[10px] font-mono uppercase tracking-widest">
            <Sparkles className="w-3 h-3" />
            5 GP Inventions
          </div>
        </div>
        <h1 className="text-3xl font-display font-bold text-foreground mb-3">
          Document Cost Intelligence
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed text-sm">
          A forensic intelligence suite designed to ingest 60,000–600,000+ nuclear project documents
          — invoices, purchase orders, change orders, work orders, daily logs — and surface exactly
          where capital disappeared. Built for offline Pi deployment against SharePoint manual exports.
          No cloud dependency required.
        </p>
      </div>

      {/* Scale stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {SCALE_STATS.map(s => (
          <div key={s.label} className="rounded-xl border border-border/50 bg-card/40 px-4 py-4 text-center">
            <div className="text-2xl font-display font-black text-primary mb-0.5">{s.value}</div>
            <div className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">{s.unit}</div>
            <div className="text-[10px] text-muted-foreground/50 mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Invention cards */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[10px] font-mono uppercase tracking-widest text-primary/70">
            Intelligence Engines — 5 inventions
          </h2>
          <div className="flex-1 h-px bg-border/30" />
        </div>
        <div className="space-y-3">
          {INVENTIONS.map(inv => (
            <InventionCard key={inv.id} inv={inv} />
          ))}
        </div>
      </div>

      {/* Pi Architecture */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-[10px] font-mono uppercase tracking-widest text-primary/70">
            Deployment Architecture
          </h2>
          <div className="flex-1 h-px bg-border/30" />
        </div>
        <PiArchitecturePanel />
      </div>

      {/* CTA */}
      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex-1">
          <div className="text-sm font-bold text-foreground mb-1">Ready to analyze your document corpus?</div>
          <p className="text-xs text-muted-foreground/70">
            Upload invoices, POs, and payment logs to the Spend Forensics tool to run live forensic analysis.
            The DocDetective Engine is active above — paste any document text to test classification now.
          </p>
        </div>
        <a
          href="/contractor-forensics"
          className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold
            bg-cyan-500/15 border border-cyan-500/30 text-cyan-300
            hover:bg-cyan-500/25 hover:border-cyan-500/50 transition-all"
        >
          <Send className="w-4 h-4" />
          Open Spend Forensics
        </a>
      </div>

      {/* Legal note */}
      <p className="text-[10px] font-mono text-muted-foreground/40 leading-relaxed">
        Document Cost Intelligence inventions INV-DI-001 through INV-DI-005 are proprietary to
        Guardian Posse, LLC. All analysis is AI-assisted and requires independent professional
        verification before legal or financial action. This tool is for investigative assistance only.
      </p>
    </div>
  );
}
