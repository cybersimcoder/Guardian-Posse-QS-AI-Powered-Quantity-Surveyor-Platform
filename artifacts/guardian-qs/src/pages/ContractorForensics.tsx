import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload, FileText, X, AlertTriangle, AlertCircle,
  CheckCircle2, Info, DollarSign, Search, Loader2,
  ChevronDown, ChevronUp, TriangleAlert, MessageSquare,
  Send, Bot, User, Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

interface ParsedTable {
  filename: string;
  headers: string[];
  rows: string[][];
}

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
      } else if (ch === "," && !inQuote) {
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

// ── Document Q&A chat panel ───────────────────────────────────────────────────

const SUGGESTED_QUESTIONS = [
  "Which vendor has the most suspicious charges?",
  "Show me all duplicate line items with amounts",
  "What's the total amount at risk?",
  "Which rows are missing documentation?",
  "Are there any charges just below approval thresholds?",
  "Summarize the reconciliation gaps",
];

function ForensicsQA({
  tables,
  result,
}: {
  tables: ParsedTable[];
  result: ForensicsResult;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = { role: "user", content: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${getApiBase()}/api/contractor-forensics/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({
          tables,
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

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask(input);
    }
  }

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/3 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-primary/15 bg-primary/5">
        <div className="w-7 h-7 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center">
          <MessageSquare className="w-3.5 h-3.5 text-primary" />
        </div>
        <div>
          <div className="text-sm font-semibold">Ask About This Document</div>
          <div className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">
            Forensic Q&A · Full data + findings in context
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary/50" />
          <span className="text-[10px] font-mono text-primary/60">AI-powered</span>
        </div>
      </div>

      {/* Suggested questions — only when no messages yet */}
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
              {SUGGESTED_QUESTIONS.map((q) => (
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

      {/* Message history */}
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

              <div
                className={cn(
                  "max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap",
                  msg.role === "user"
                    ? "bg-primary/15 border border-primary/25 text-foreground/90 rounded-tr-sm"
                    : "bg-card border border-border/60 text-foreground/85 rounded-tl-sm"
                )}
              >
                {msg.content}
              </div>

              {msg.role === "user" && (
                <div className="w-7 h-7 rounded-full bg-muted/60 border border-border/50 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
              )}
            </motion.div>
          ))}

          {/* Loading bubble */}
          {loading && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex gap-3 justify-start"
            >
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

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mx-4 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/8 text-red-300 text-xs"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input bar */}
      <div className="px-4 pb-4 pt-2 border-t border-primary/10">
        <div className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about the data… (Enter to send, Shift+Enter for new line)"
            rows={1}
            disabled={loading}
            className="flex-1 resize-none bg-background border border-border/60 rounded-lg px-3 py-2.5 text-sm
              focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-50 leading-relaxed
              placeholder:text-muted-foreground/40 max-h-32 overflow-y-auto"
            style={{ minHeight: "42px" }}
            onInput={(e) => {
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
            {loading
              ? <Loader2 className="w-4 h-4 text-primary animate-spin" />
              : <Send className="w-4 h-4 text-primary" />
            }
          </button>
        </div>
        {messages.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {SUGGESTED_QUESTIONS.slice(0, 3).map((q) => (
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

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ContractorForensics() {
  const [tables, setTables] = useState<ParsedTable[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ForensicsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    if (!file.name.match(/\.(csv|txt|tsv)$/i)) {
      setError(`"${file.name}" is not a supported format. Please upload a CSV or TSV file. For Excel files, use File → Save As → CSV in your spreadsheet app.`);
      return;
    }
    const text = await file.text();
    const { headers, rows } = parseCSV(text);
    if (headers.length === 0) {
      setError(`"${file.name}" appears to be empty.`);
      return;
    }
    setTables(prev => {
      const existing = prev.findIndex(t => t.filename === file.name);
      const next = [...prev];
      const entry: ParsedTable = { filename: file.name, headers, rows };
      if (existing >= 0) next[existing] = entry;
      else next.push(entry);
      return next;
    });
    setError(null);
    setResult(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    Array.from(e.dataTransfer.files).forEach(processFile);
  }, [processFile]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    Array.from(e.target.files).forEach(processFile);
    e.target.value = "";
  }, [processFile]);

  const removeTable = (filename: string) => {
    setTables(prev => prev.filter(t => t.filename !== filename));
    setResult(null);
  };

  const runAnalysis = async () => {
    if (tables.length === 0) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`${getApiBase()}/api/contractor-forensics`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({ tables }),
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

  const totalRows = tables.reduce((s, t) => s + t.rows.length, 0);
  const critical = result?.findings.filter(f => f.severity === "critical").length ?? 0;
  const high = result?.findings.filter(f => f.severity === "high").length ?? 0;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/8 text-primary text-[10px] font-mono uppercase tracking-widest">
            <DollarSign className="w-3 h-3" />
            Financial Forensics
          </div>
        </div>
        <h1 className="text-3xl font-display font-bold text-foreground mb-2">
          Contractor Spend Forensics
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Upload contractor invoices, payment logs, purchase orders, or billing reconciliation
          sheets as CSV files. The AI will surface duplicate charges, missing amounts,
          billing irregularities, and where money likely disappeared.
        </p>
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
          accept=".csv,.txt,.tsv"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
        <Upload className="w-10 h-10 text-primary/50 mx-auto mb-3" />
        <p className="text-sm font-medium text-foreground/80 mb-1">
          Drop spreadsheet files here or click to browse
        </p>
        <p className="text-xs text-muted-foreground/60">
          Accepts CSV, TSV, TXT · Excel users: File → Save As → CSV
        </p>
        <p className="text-[10px] font-mono text-muted-foreground/40 mt-1 uppercase tracking-widest">
          Multiple files supported · Max 5,000 rows combined
        </p>
      </div>

      {/* Uploaded files */}
      <AnimatePresence>
        {tables.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[10px] font-mono uppercase tracking-widest text-teal-400/80">
                Loaded files — {tables.length} file{tables.length !== 1 ? "s" : ""} · {totalRows.toLocaleString()} rows
              </h2>
            </div>
            <div className="space-y-2">
              {tables.map(t => (
                <div
                  key={t.filename}
                  className="flex items-center gap-3 px-4 py-3 rounded-lg border border-border/50 bg-card/50"
                >
                  <FileText className="w-4 h-4 text-teal-400/70 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{t.filename}</p>
                    <p className="text-[11px] font-mono text-muted-foreground/60">
                      {t.headers.length} columns · {t.rows.length.toLocaleString()} rows
                    </p>
                    <p className="text-[10px] text-muted-foreground/40 mt-0.5 truncate">
                      Columns: {t.headers.slice(0, 6).join(", ")}{t.headers.length > 6 ? ` +${t.headers.length - 6} more` : ""}
                    </p>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); removeTable(t.filename); }}
                    className="p-1.5 rounded-md text-muted-foreground/50 hover:text-foreground hover:bg-muted/40 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Analyse button */}
            <button
              onClick={runAnalysis}
              disabled={loading}
              className={cn(
                "w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg font-semibold text-sm transition-all",
                loading
                  ? "bg-primary/20 border border-primary/20 text-primary/50 cursor-wait"
                  : "bg-primary/15 border border-primary/30 text-primary hover:bg-primary/25 hover:border-primary/50"
              )}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analysing…
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  Run Forensic Analysis
                </>
              )}
            </button>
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

            {/* ── Q&A panel ───────────────────────────────────────────── */}
            <ForensicsQA tables={tables} result={result} />

            {/* Disclaimer */}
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
