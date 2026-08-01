/**
 * Contractor Spend Forensics — Document Cost Intelligence
 *
 * Accepts CSV, TSV, TXT, PDF, and DOCX uploads.
 * Sends non-CSV files to /api/contractor-forensics/ingest for server-side
 * text extraction, then runs AI forensic analysis across the full corpus.
 *
 * Designed for 60,000–600,000+ document corpora via Pi offline deployment.
 */

import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload, FileText, X, AlertTriangle, AlertCircle,
  CheckCircle2, Info, DollarSign, Search, Loader2,
  ChevronDown, ChevronUp, TriangleAlert, MessageSquare,
  Send, Bot, User, Sparkles, Cpu, Download, Database,
  BarChart3, FileSearch, Brain,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ParsedTable {
  filename: string;
  headers: string[];
  rows: string[][];
}

interface CorpusDoc {
  filename: string;
  text: string;
  docType: string;
  charCount: number;
  wordCount: number;
  excerpt: string;
  financialSignals: string[];
}

type CorpusEntry = { kind: "table"; table: ParsedTable } | { kind: "doc"; doc: CorpusDoc };

interface Finding {
  severity: "critical" | "high" | "medium" | "low";
  category: string;
  title: string;
  detail: string;
  amount: string | null;
  recommendation: string;
}

interface ForensicsResult {
  summary: string;
  totalDiscrepancy: string;
  findings: Finding[];
  dataQualityNotes: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// ── CSV parser ─────────────────────────────────────────────────────────────────

function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== "");
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseRow = (line: string): string[] => {
    const result: string[] = [];
    let inQuote = false;
    let current = "";
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') { current += '"'; i++; }
        else { inQuote = !inQuote; }
      } else if ((ch === "," || ch === "\t") && !inQuote) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseRow(lines[0]);
  const rows = lines.slice(1).map(parseRow);
  return { headers, rows };
}

// ── Severity display config ────────────────────────────────────────────────────

const SEVERITY_CONFIG: Record<
  Finding["severity"],
  { label: string; icon: React.ReactNode; bg: string; border: string; text: string; badge: string }
> = {
  critical: {
    label: "Critical",
    icon: <AlertCircle className="w-4 h-4" />,
    bg: "bg-red-500/8",
    border: "border-red-500/30",
    text: "text-red-300",
    badge: "bg-red-500/15 text-red-300 border-red-500/30",
  },
  high: {
    label: "High",
    icon: <TriangleAlert className="w-4 h-4" />,
    bg: "bg-orange-500/8",
    border: "border-orange-500/30",
    text: "text-orange-300",
    badge: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  },
  medium: {
    label: "Medium",
    icon: <AlertTriangle className="w-4 h-4" />,
    bg: "bg-amber-500/8",
    border: "border-amber-500/30",
    text: "text-amber-300",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  low: {
    label: "Low",
    icon: <Info className="w-4 h-4" />,
    bg: "bg-primary/5",
    border: "border-primary/20",
    text: "text-teal-300",
    badge: "bg-primary/10 text-teal-300 border-primary/20",
  },
};

// ── Finding card ───────────────────────────────────────────────────────────────

function FindingCard({ finding }: { finding: Finding }) {
  const [open, setOpen] = useState(false);
  const cfg = SEVERITY_CONFIG[finding.severity];

  return (
    <div className={cn("rounded-lg border p-4 transition-colors", cfg.bg, cfg.border)}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-start justify-between gap-3 text-left"
      >
        <div className="flex items-start gap-3 min-w-0">
          <span className={cn("mt-0.5 shrink-0", cfg.text)}>{cfg.icon}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={cn("text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border", cfg.badge)}>
                {cfg.label}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 px-2 py-0.5 rounded border border-border/50 bg-muted/20">
                {finding.category}
              </span>
              {finding.amount && (
                <span className="text-[10px] font-mono text-red-300/80 px-2 py-0.5 rounded border border-red-500/20 bg-red-500/8">
                  {finding.amount}
                </span>
              )}
            </div>
            <p className={cn("text-sm font-semibold", cfg.text)}>{finding.title}</p>
          </div>
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 text-muted-foreground/60 shrink-0 mt-0.5" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground/60 shrink-0 mt-0.5" />
        }
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-3 pl-7 space-y-3">
              <p className="text-sm text-foreground/80 leading-relaxed">{finding.detail}</p>
              <div className="flex items-start gap-2 rounded-md bg-primary/5 border border-primary/15 px-3 py-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-400/70 shrink-0 mt-0.5" />
                <p className="text-xs text-foreground/70 leading-relaxed">
                  <span className="font-semibold text-teal-400/90">Action: </span>
                  {finding.recommendation}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Forensics Q&A ─────────────────────────────────────────────────────────────

const SUGGESTED_QUESTIONS = [
  "Which vendor has the most suspicious charges?",
  "Show me all duplicate line items with amounts",
  "What's the total amount at risk?",
  "Which documents are missing critical fields?",
  "Are there any charges just below approval thresholds?",
  "Summarize the reconciliation gaps",
];

function ForensicsQA({
  entries,
  result,
}: {
  entries: CorpusEntry[];
  result: ForensicsResult;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = { role: "user", content: q };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setError(null);
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });

    // Build tables/corpus for the request
    const tables = entries
      .filter((e): e is { kind: "table"; table: ParsedTable } => e.kind === "table")
      .map(e => e.table);
    const corpus = entries
      .filter((e): e is { kind: "doc"; doc: CorpusDoc } => e.kind === "doc")
      .map(e => ({ filename: e.doc.filename, text: e.doc.text.slice(0, 4000), docType: e.doc.docType }));

    try {
      const res = await fetch(`${getApiBase()}/api/contractor-forensics/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({
          tables,
          corpus,
          result,
          question: q,
          history: messages.slice(-8),
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
        throw new Error(body.error ?? `Server error ${res.status}`);
      }

      const data = await res.json() as { answer: string };
      setMessages(prev => [...prev, { role: "assistant", content: data.answer }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/3 overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-primary/15 bg-primary/5">
        <div className="w-7 h-7 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center">
          <MessageSquare className="w-3.5 h-3.5 text-primary" />
        </div>
        <div>
          <div className="text-sm font-semibold">Ask About This Corpus</div>
          <div className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">
            Forensic Q&A · All documents + findings in context
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary/50" />
          <span className="text-[10px] font-mono text-primary/60">AI-powered</span>
        </div>
      </div>

      <AnimatePresence>
        {messages.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4 pt-4 pb-3"
          >
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-2.5">
              Suggested questions
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map(q => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  disabled={loading}
                  className="text-xs px-3 py-1.5 rounded-full border border-primary/20 bg-primary/8 text-primary/80
                    hover:bg-primary/15 hover:border-primary/35 transition-colors disabled:opacity-40"
                >
                  {q}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {messages.length > 0 && (
        <div className="px-4 py-4 space-y-4 max-h-[520px] overflow-y-auto">
          {messages.map((msg, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn("flex gap-3", msg.role === "user" ? "justify-end" : "justify-start")}
            >
              {msg.role === "assistant" && (
                <div className="w-7 h-7 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5 text-primary" />
                </div>
              )}
              <div className={cn(
                "max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap",
                msg.role === "user"
                  ? "bg-primary/15 border border-primary/25 text-foreground/90 rounded-tr-sm"
                  : "bg-card border border-border/60 text-foreground/85 rounded-tl-sm"
              )}>
                {msg.content}
              </div>
              {msg.role === "user" && (
                <div className="w-7 h-7 rounded-full bg-muted/60 border border-border/50 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
              )}
            </motion.div>
          ))}
          {loading && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 justify-start">
              <div className="w-7 h-7 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="bg-card border border-border/60 rounded-xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary/50 animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-primary/50 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-primary/50 animate-bounce [animation-delay:300ms]" />
              </div>
            </motion.div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="mx-4 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/8 text-red-300 text-xs"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="px-4 pb-4 pt-2 border-t border-primary/10">
        <div className="flex gap-2 items-end">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input); } }}
            placeholder="Ask anything about the documents… (Enter to send)"
            rows={1}
            disabled={loading}
            className="flex-1 resize-none bg-background border border-border/60 rounded-lg px-3 py-2.5 text-sm
              focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-50 leading-relaxed
              placeholder:text-muted-foreground/40 max-h-32 overflow-y-auto"
            style={{ minHeight: "42px" }}
            onInput={e => {
              const el = e.currentTarget;
              el.style.height = "auto";
              el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
            }}
          />
          <button
            onClick={() => ask(input)}
            disabled={!input.trim() || loading}
            className="w-10 h-10 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0
              hover:bg-primary/25 hover:border-primary/40 disabled:opacity-40 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 text-primary animate-spin" /> : <Send className="w-4 h-4 text-primary" />}
          </button>
        </div>
        {messages.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {SUGGESTED_QUESTIONS.slice(0, 3).map(q => (
              <button
                key={q}
                onClick={() => ask(q)}
                disabled={loading}
                className="text-[10px] px-2 py-1 rounded border border-border/40 text-muted-foreground/50
                  hover:text-muted-foreground/80 hover:border-border/60 transition-colors disabled:opacity-40"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Corpus stats bar ───────────────────────────────────────────────────────────

function CorpusStats({ entries }: { entries: CorpusEntry[] }) {
  const tables = entries.filter(e => e.kind === "table");
  const docs = entries.filter(e => e.kind === "doc");
  const totalRows = tables.reduce((s, e) => s + (e.kind === "table" ? e.table.rows.length : 0), 0);
  const totalChars = docs.reduce((s, e) => s + (e.kind === "doc" ? e.doc.charCount : 0), 0);
  const signals = docs.flatMap(e => e.kind === "doc" ? e.doc.financialSignals : []);

  const docTypeMap: Record<string, number> = {};
  docs.forEach(e => {
    if (e.kind === "doc") {
      docTypeMap[e.doc.docType] = (docTypeMap[e.doc.docType] ?? 0) + 1;
    }
  });

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/4 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Database className="w-4 h-4 text-primary/70" />
        <span className="text-[10px] font-mono uppercase tracking-widest text-primary/70">Corpus loaded</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="text-center">
          <div className="text-xl font-display font-black text-primary">{entries.length}</div>
          <div className="text-[10px] font-mono text-muted-foreground/60">files</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-display font-black text-primary">{totalRows.toLocaleString()}</div>
          <div className="text-[10px] font-mono text-muted-foreground/60">table rows</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-display font-black text-primary">
            {totalChars > 0 ? `${Math.round(totalChars / 1000)}K` : "—"}
          </div>
          <div className="text-[10px] font-mono text-muted-foreground/60">chars extracted</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-display font-black text-primary">{signals.length}</div>
          <div className="text-[10px] font-mono text-muted-foreground/60">$ signals</div>
        </div>
      </div>

      {Object.keys(docTypeMap).length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {Object.entries(docTypeMap).map(([type, count]) => (
            <span key={type} className="text-[10px] font-mono px-2 py-0.5 rounded border border-primary/20 bg-primary/8 text-primary/70">
              {type} × {count}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Pi Export panel ────────────────────────────────────────────────────────────

function PiExportPanel({ entries }: { entries: CorpusEntry[] }) {
  const [open, setOpen] = useState(false);
  const docCount = entries.length;

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-4">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <Cpu className="w-4 h-4 text-cyan-400" />
          <div>
            <div className="text-sm font-semibold text-foreground">Pi Offline Export</div>
            <div className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">
              Package corpus for air-gapped Pi analysis
            </div>
          </div>
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 text-muted-foreground/50 shrink-0" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground/50 shrink-0" />
        }
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-4 space-y-4">
              <p className="text-xs text-foreground/75 leading-relaxed">
                The full Document Cost Intelligence pipeline — DocDetective Engine, Corpus Coherence
                Scanner, Financial Signal Extractor, Temporal Anomaly Detector, and Duplicate
                Document Fingerprint — is bundled in the Guardian QS Pi package. Load your corpus
                onto a Raspberry Pi 5 (8 GB) and run the same forensic analysis completely offline,
                ideal for air-gapped SharePoint exports.
              </p>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {[
                  ["Corpus size", `${docCount} document${docCount !== 1 ? "s" : ""} loaded`],
                  ["Target hardware", "Raspberry Pi 5 · 8 GB RAM"],
                  ["Capacity", "Up to 600K documents"],
                  ["Internet required", "No — fully offline"],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-3 py-2.5">
                    <div className="text-[9px] font-mono uppercase tracking-widest text-cyan-400/60 mb-0.5">{label}</div>
                    <div className="text-foreground/80 font-medium">{val}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href="/spiderclaw-pi-deploy"
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold
                    bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  Pi Deploy Center
                </a>
                <a
                  href="/doc-intelligence"
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold
                    border border-border/50 text-muted-foreground/80 hover:text-foreground hover:border-border/80 transition-all"
                >
                  <Brain className="w-3.5 h-3.5" />
                  View Inventions
                </a>
              </div>

              <p className="text-[10px] font-mono text-muted-foreground/40">
                Pi bundle version is included in the main Guardian QS distribution.
                See Pi Deploy Center for installation instructions and system requirements.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

const ACCEPTED_TYPES = ".csv,.tsv,.txt,.pdf,.docx";

export default function ContractorForensics() {
  const [entries, setEntries] = useState<CorpusEntry[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ingestingFile, setIngestingFile] = useState<string | null>(null);
  const [result, setResult] = useState<ForensicsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── File ingest ──────────────────────────────────────────────────────────────

  const ingestFile = useCallback(async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

    // CSV / TSV / TXT — parse client-side
    if (["csv", "tsv", "txt"].includes(ext)) {
      const text = await file.text();
      const { headers, rows } = parseCSV(text);
      if (headers.length === 0) {
        setError(`"${file.name}" appears to be empty.`);
        return;
      }
      setEntries(prev => {
        const next = prev.filter(e => {
          if (e.kind === "table") return e.table.filename !== file.name;
          return e.doc.filename !== file.name;
        });
        return [...next, { kind: "table" as const, table: { filename: file.name, headers, rows } }];
      });
      return;
    }

    // PDF / DOCX — send to server for text extraction
    if (["pdf", "docx"].includes(ext)) {
      setIngestingFile(file.name);
      try {
        const arrayBuffer = await file.arrayBuffer();
        const contentBase64 = btoa(
          new Uint8Array(arrayBuffer).reduce((acc, byte) => acc + String.fromCharCode(byte), "")
        );

        const res = await fetch(`${getApiBase()}/api/contractor-forensics/ingest`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...apiHeaders() },
          body: JSON.stringify({ filename: file.name, contentBase64 }),
        });

        if (!res.ok) {
          const b = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
          throw new Error(b.error ?? `Ingest error ${res.status}`);
        }

        const doc = await res.json() as CorpusDoc;
        setEntries(prev => {
          const next = prev.filter(e => {
            if (e.kind === "table") return e.table.filename !== file.name;
            return e.doc.filename !== file.name;
          });
          return [...next, { kind: "doc" as const, doc }];
        });
        setError(null);
      } catch (err: unknown) {
        setError(`"${file.name}": ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setIngestingFile(null);
      }
      return;
    }

    setError(`"${file.name}" is not a supported format. Supported: CSV, TSV, TXT, PDF, DOCX`);
  }, []);

  const processFiles = useCallback((files: FileList | File[]) => {
    setResult(null);
    Array.from(files).forEach(f => ingestFile(f));
  }, [ingestFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    processFiles(e.target.files);
    e.target.value = "";
  }, [processFiles]);

  const removeEntry = (filename: string) => {
    setEntries(prev => prev.filter(e =>
      e.kind === "table" ? e.table.filename !== filename : e.doc.filename !== filename
    ));
    setResult(null);
  };

  // ── Analysis ─────────────────────────────────────────────────────────────────

  const runAnalysis = async () => {
    if (entries.length === 0) return;
    setLoading(true);
    setError(null);
    setResult(null);

    const tables = entries
      .filter((e): e is { kind: "table"; table: ParsedTable } => e.kind === "table")
      .map(e => e.table);
    const corpus = entries
      .filter((e): e is { kind: "doc"; doc: CorpusDoc } => e.kind === "doc")
      .map(e => ({ filename: e.doc.filename, text: e.doc.text.slice(0, 6000), docType: e.doc.docType }));

    try {
      const res = await fetch(`${getApiBase()}/api/contractor-forensics`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({ tables, corpus }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
        throw new Error(body.error ?? `Server error ${res.status}`);
      }

      const data = await res.json() as ForensicsResult;
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const critical = result?.findings.filter(f => f.severity === "critical").length ?? 0;
  const high = result?.findings.filter(f => f.severity === "high").length ?? 0;

  const getEntryFilename = (e: CorpusEntry) => e.kind === "table" ? e.table.filename : e.doc.filename;
  const getEntryMeta = (e: CorpusEntry) => {
    if (e.kind === "table") {
      return `${e.table.headers.length} columns · ${e.table.rows.length.toLocaleString()} rows · CSV`;
    }
    return `${e.doc.docType} · ${Math.round(e.doc.charCount / 1000)}K chars · ${e.doc.wordCount.toLocaleString()} words`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/8 text-primary text-[10px] font-mono uppercase tracking-widest">
            <DollarSign className="w-3 h-3" />
            Financial Forensics
          </div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-cyan-300 text-[10px] font-mono uppercase tracking-widest">
            <FileSearch className="w-3 h-3" />
            DocDetective Engine
          </div>
        </div>
        <h1 className="text-3xl font-display font-bold text-foreground mb-2">
          Contractor Spend Forensics
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Upload contractor invoices, purchase orders, change orders, work orders, or billing
          reconciliation files. Supports CSV, TSV, PDF, and DOCX. The AI surfaces duplicate charges,
          billing irregularities, missing documentation, and where money likely disappeared.
          Built to scale from a handful of files to 600,000+ document corpora via Pi offline deployment.
        </p>
      </div>

      {/* Capability strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { icon: FileSearch, label: "Doc Classification", note: "PDF · DOCX · CSV" },
          { icon: BarChart3, label: "Amount Extraction", note: "All dollar signals" },
          { icon: AlertTriangle, label: "Anomaly Detection", note: "Dupes · gaps · fraud" },
          { icon: Cpu, label: "Pi Ready", note: "600K+ offline" },
        ].map(({ icon: Icon, label, note }) => (
          <div key={label} className="rounded-lg border border-border/40 bg-card/30 px-3 py-3 text-center">
            <Icon className="w-4 h-4 text-primary/70 mx-auto mb-1" />
            <div className="text-xs font-semibold text-foreground/80">{label}</div>
            <div className="text-[10px] font-mono text-muted-foreground/50 mt-0.5">{note}</div>
          </div>
        ))}
      </div>

      {/* Upload Zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "relative border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all",
          dragOver
            ? "border-primary/60 bg-primary/8 scale-[1.01]"
            : "border-border/60 hover:border-primary/40 hover:bg-primary/5 bg-muted/10"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
        <Upload className="w-10 h-10 text-primary/50 mx-auto mb-3" />
        <p className="text-sm font-medium text-foreground/80 mb-1">
          Drop document files here or click to browse
        </p>
        <p className="text-xs text-muted-foreground/60">
          CSV · TSV · TXT · PDF · DOCX · Multiple files supported
        </p>
        <p className="text-[10px] font-mono text-muted-foreground/40 mt-1 uppercase tracking-widest">
          SharePoint export → USB → drop here · Designed for large corpora
        </p>
        {ingestingFile && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70 rounded-xl">
            <div className="flex items-center gap-2.5 text-sm text-primary/80">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              Extracting text from {ingestingFile}…
            </div>
          </div>
        )}
      </div>

      {/* Loaded files */}
      <AnimatePresence>
        {entries.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="space-y-3"
          >
            <CorpusStats entries={entries} />

            <div className="space-y-2">
              {entries.map(e => {
                const filename = getEntryFilename(e);
                const meta = getEntryMeta(e);
                const isDoc = e.kind === "doc";
                return (
                  <div
                    key={filename}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg border border-border/50 bg-card/50"
                  >
                    {isDoc
                      ? <FileSearch className="w-4 h-4 text-cyan-400/70 shrink-0" />
                      : <FileText className="w-4 h-4 text-teal-400/70 shrink-0" />
                    }
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{filename}</p>
                      <p className="text-[11px] font-mono text-muted-foreground/60">{meta}</p>
                      {isDoc && e.doc.financialSignals.length > 0 && (
                        <p className="text-[10px] text-amber-300/60 mt-0.5 truncate">
                          Signals: {e.doc.financialSignals.slice(0, 4).join(" · ")}
                          {e.doc.financialSignals.length > 4 ? ` +${e.doc.financialSignals.length - 4} more` : ""}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={ev => { ev.stopPropagation(); removeEntry(filename); }}
                      className="p-1.5 rounded-md text-muted-foreground/50 hover:text-foreground hover:bg-muted/40 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              onClick={runAnalysis}
              disabled={loading || ingestingFile !== null}
              className={cn(
                "w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg font-semibold text-sm transition-all",
                loading
                  ? "bg-primary/20 border border-primary/20 text-primary/50 cursor-wait"
                  : "bg-primary/15 border border-primary/30 text-primary hover:bg-primary/25 hover:border-primary/50"
              )}
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" />Analysing corpus…</>
              ) : (
                <><Search className="w-4 h-4" />Run Forensic Analysis</>
              )}
            </button>

            {/* Pi export */}
            <PiExportPanel entries={entries} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-3 px-4 py-3.5 rounded-lg border border-red-500/30 bg-red-500/8 text-red-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="text-sm">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Summary bar */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-6 py-5 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-[10px] font-mono uppercase tracking-widest text-primary/70">
                  Analysis complete
                </div>
                <div className="flex gap-2 flex-wrap">
                  {critical > 0 && (
                    <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border bg-red-500/15 text-red-300 border-red-500/30">
                      {critical} Critical
                    </span>
                  )}
                  {high > 0 && (
                    <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border bg-orange-500/15 text-orange-300 border-orange-500/30">
                      {high} High
                    </span>
                  )}
                  <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border bg-muted/20 text-muted-foreground/80 border-border/50">
                    {result.findings.length} total findings
                  </span>
                </div>
              </div>
              <p className="text-sm text-foreground/85 leading-relaxed">{result.summary}</p>
              {result.totalDiscrepancy && result.totalDiscrepancy !== "Unable to quantify" && (
                <div className="flex items-center gap-2 pt-1">
                  <DollarSign className="w-4 h-4 text-red-400/70" />
                  <span className="text-sm font-semibold text-red-300">
                    Estimated unaccounted total: {result.totalDiscrepancy}
                  </span>
                </div>
              )}
            </div>

            {/* Findings */}
            {result.findings.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-[10px] font-mono uppercase tracking-widest text-teal-400/80">
                  Findings — {result.findings.length} item{result.findings.length !== 1 ? "s" : ""}
                </h2>
                {result.findings.map((f, i) => (
                  <FindingCard key={i} finding={f} />
                ))}
              </div>
            )}

            {/* Data quality notes */}
            {result.dataQualityNotes && (
              <div className="flex items-start gap-3 px-4 py-3.5 rounded-lg border border-border/50 bg-muted/10">
                <Info className="w-4 h-4 text-muted-foreground/60 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1">
                    Data quality notes
                  </p>
                  <p className="text-xs text-muted-foreground/70 leading-relaxed">
                    {result.dataQualityNotes}
                  </p>
                </div>
              </div>
            )}

            <ForensicsQA entries={entries} result={result} />

            <p className="text-[10px] font-mono text-muted-foreground/40 leading-relaxed">
              This analysis is AI-generated and is not a substitute for a professional forensic audit.
              All findings should be independently verified before any legal or financial action is taken.
              Guardian Posse, LLC provides this tool for investigative assistance only.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
