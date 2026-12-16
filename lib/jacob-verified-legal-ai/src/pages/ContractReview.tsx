/**
 * ContractReview.tsx — AI-powered contract intelligence brief (FAM-CIB GP-#1993–1997)
 *
 * GP-#1993: CIB-CR  — Core receipt (this component + API endpoint)
 * GP-#1994: CIB-RI  — Risk Index weighted clause-severity computation
 * GP-#1995: CIB-MP  — Missing Provision Detection
 * GP-#1996: CIB-OE  — Obligation Extraction with party + deadline attribution
 * GP-#1997: CIB-HR  — History Receipt chain (per-user tamper-evident audit log)
 * Patent:   GP-NP-109 (provisional — preparing)
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { Link } from "wouter";
import {
  Upload, FileText, AlertTriangle, CheckCircle, XCircle,
  ChevronDown, ChevronUp, Loader2, ShieldCheck, Shield,
  ClipboardList, Scale, ArrowLeft, History, Download,
  RefreshCw, Clock, BookOpen, TrendingUp, Library,
  MessageCircle, Send, ChevronRight,
} from "lucide-react";
import ImageForensicsPanel from "../components/ImageForensicsPanel";
import Header from "@/components/Header";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface GoodClause    { title: string; excerpt: string; reason: string }
interface RiskClause    { title: string; excerpt: string; concern: string; severity: "LOW" | "MEDIUM" | "HIGH" }
interface MissingProv   { title: string; description: string; importance: "RECOMMENDED" | "IMPORTANT" | "CRITICAL" }
interface Obligation    { party: string; obligation: string; deadline: string | null }
interface Recommendation{ action: string; priority: "LOW" | "MEDIUM" | "HIGH" }

interface Reference {
  clause: string;
  sourceLocation: string;
  rationale: string;
}
interface FuturePrediction {
  scenario: string;
  probability: "LOW" | "MEDIUM" | "HIGH";
  implication: string;
}
interface PastIntelligence {
  contractTypeContext: string;
  typicalMarket: string;
  keyPrecedents: string[];
}
interface QaItem {
  question: string;
  answer: string;
  reasoning: string;
  supportingText: string[];
  confidence: "HIGH" | "MODERATE" | "LOW";
}

interface Brief {
  summary: string;
  contractType: string;
  overallRisk: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  riskScore: number;
  goodClauses: GoodClause[];
  riskClauses: RiskClause[];
  missingProvisions: MissingProv[];
  keyObligations: Obligation[];
  recommendations: Recommendation[];
  references?: Reference[];
  futurePredictions?: FuturePrediction[];
  pastIntelligence?: PastIntelligence;
}

interface ReviewRecord {
  id: number;
  filename: string | null;
  contract_type: string | null;
  overall_risk: string | null;
  risk_score: number | null;
  good_count: number;
  risk_count: number;
  missing_count: number;
  created_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const RISK_META: Record<string, { label: string; bg: string; text: string; bar: string }> = {
  LOW:      { label: "LOW RISK",      bg: "bg-emerald-500/12 border-emerald-500/30", text: "text-emerald-400", bar: "bg-emerald-500" },
  MEDIUM:   { label: "MEDIUM RISK",   bg: "bg-amber-500/12 border-amber-500/30",     text: "text-amber-400",   bar: "bg-amber-500" },
  HIGH:     { label: "HIGH RISK",     bg: "bg-orange-500/12 border-orange-500/30",   text: "text-orange-400",  bar: "bg-orange-500" },
  CRITICAL: { label: "CRITICAL RISK", bg: "bg-red-500/12 border-red-500/30",         text: "text-red-400",     bar: "bg-red-500" },
};

const SEV_COLOR: Record<string, string> = {
  LOW:    "border-amber-500/30 bg-amber-500/08 text-amber-300",
  MEDIUM: "border-orange-500/30 bg-orange-500/08 text-orange-300",
  HIGH:   "border-red-500/30 bg-red-500/10 text-red-300",
};

const IMP_COLOR: Record<string, string> = {
  RECOMMENDED: "text-sky-400",
  IMPORTANT:   "text-amber-400",
  CRITICAL:    "text-red-400",
};

const PRI_COLOR: Record<string, string> = {
  LOW:    "border-slate-500/30 text-slate-400",
  MEDIUM: "border-amber-500/30 text-amber-400",
  HIGH:   "border-red-500/30 text-red-400",
};

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Open a print window with the intelligence brief formatted for PDF export. */
function downloadBrief(brief: Brief, filename: string | null, timestamp: string) {
  const riskColor = { LOW: "#0a7a3d", MEDIUM: "#b45309", HIGH: "#c2410c", CRITICAL: "#b91c1c" };
  const color = riskColor[brief.overallRisk] ?? "#666";

  const clauseRows = (clauses: GoodClause[] | RiskClause[]) =>
    (clauses as any[]).map((c) => `
      <tr>
        <td><strong>${c.title}</strong><br/><em>${c.excerpt ?? ""}</em></td>
        <td>${(c as RiskClause).concern ?? (c as GoodClause).reason ?? ""}</td>
        ${(c as RiskClause).severity ? `<td>${(c as RiskClause).severity}</td>` : ""}
      </tr>`).join("");

  const html = `
    <html><head><title>Contract Intelligence Brief</title>
    <style>
      body{font-family:Arial,sans-serif;margin:24px;font-size:11px;color:#1a1a1a}
      h1{font-size:18px;margin:0 0 2px}h2{font-size:12px;margin:16px 0 6px;padding-bottom:3px;border-bottom:1px solid #ccc}
      .badge{display:inline-block;padding:2px 8px;border-radius:4px;font-weight:bold;font-size:10px;color:#fff;background:${color}}
      .score{font-size:28px;font-weight:bold;color:${color}}
      .meta{font-size:9px;color:#888;margin-bottom:12px}
      table{width:100%;border-collapse:collapse;margin-bottom:10px}
      th,td{border:1px solid #ddd;padding:4px 6px;text-align:left;font-size:10px;vertical-align:top}
      th{background:#f5f5f5;font-weight:bold}
      .footer{margin-top:20px;font-size:9px;color:#aaa;border-top:1px solid #ddd;padding-top:6px}
      @media print{body{margin:12mm}}
    </style></head><body>
    <h1>Contract Intelligence Brief · CIB-CR</h1>
    <div class="meta">
      ${filename ? `File: ${filename} · ` : ""}
      ${brief.contractType ? `Type: ${brief.contractType} · ` : ""}
      Generated: ${new Date(timestamp).toLocaleString()}
    </div>
    <p><span class="badge">${brief.overallRisk} RISK</span>
    &nbsp;&nbsp;<span class="score">${brief.riskScore}/100</span></p>
    <p>${brief.summary}</p>

    ${brief.goodClauses.length ? `
    <h2>✓ Protective Clauses (${brief.goodClauses.length})</h2>
    <table><tr><th>Clause</th><th>Why it protects you</th></tr>${clauseRows(brief.goodClauses)}</table>` : ""}

    ${brief.riskClauses.length ? `
    <h2>⚠ Risk Clauses (${brief.riskClauses.length})</h2>
    <table><tr><th>Clause</th><th>Concern</th><th>Severity</th></tr>${clauseRows(brief.riskClauses)}</table>` : ""}

    ${brief.missingProvisions.length ? `
    <h2>○ Missing Provisions (${brief.missingProvisions.length})</h2>
    <table><tr><th>Provision</th><th>Why it matters</th><th>Importance</th></tr>
    ${brief.missingProvisions.map((p) => `<tr><td><strong>${p.title}</strong></td><td>${p.description}</td><td>${p.importance}</td></tr>`).join("")}
    </table>` : ""}

    ${brief.keyObligations.length ? `
    <h2>Key Obligations</h2>
    <table><tr><th>Party</th><th>Obligation</th><th>Deadline</th></tr>
    ${brief.keyObligations.map((o) => `<tr><td>${o.party}</td><td>${o.obligation}</td><td>${o.deadline ?? "—"}</td></tr>`).join("")}
    </table>` : ""}

    ${brief.recommendations.length ? `
    <h2>Recommendations</h2>
    <table><tr><th>Priority</th><th>Action</th></tr>
    ${brief.recommendations.map((r) => `<tr><td>${r.priority}</td><td>${r.action}</td></tr>`).join("")}
    </table>` : ""}

    <div class="footer">Guardian Posse™ Verified Legal AI · Contract Intelligence Brief (CIB-CR GP-#1993) ·
    This is a legal research aid only — not legal advice. Review with qualified counsel before acting.</div>
    </body></html>`;

  const w = window.open("", "_blank", "width=900,height=800");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}

// ── Collapsible section ───────────────────────────────────────────────────────

function Section({ title, icon, count, accent, children }: {
  title: string; icon: React.ReactNode; count?: number;
  accent: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className={`border rounded-xl overflow-hidden ${accent}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-white/04 transition-colors"
      >
        <div className="flex items-center gap-2.5 font-semibold text-sm">
          {icon}
          {title}
          {count !== undefined && <span className="text-xs font-mono opacity-60 ml-1">({count})</span>}
        </div>
        {open ? <ChevronUp className="w-4 h-4 opacity-40" /> : <ChevronDown className="w-4 h-4 opacity-40" />}
      </button>
      {open && <div className="border-t border-white/06 px-5 py-4 space-y-3">{children}</div>}
    </div>
  );
}

// ── Risk badge (shared between brief and history list) ────────────────────────
function RiskBadge({ risk, score }: { risk: string; score: number | null }) {
  const m = RISK_META[risk] ?? RISK_META.MEDIUM;
  return (
    <div className={`inline-flex items-center gap-2 border rounded-lg px-3 py-1 ${m.bg}`}>
      <span className={`text-[10px] font-bold font-mono tracking-widest ${m.text}`}>{m.label}</span>
      {score !== null && <span className={`text-xs font-mono font-bold ${m.text}`}>{score}</span>}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ContractReview() {
  const [dragOver,  setDragOver]  = useState(false);
  const [file,      setFile]      = useState<File | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [inputMode, setInputMode] = useState<"upload" | "paste" | "history">("upload");
  const [phase,     setPhase]     = useState<"idle" | "reading" | "analyzing" | "done" | "error">("idle");
  const [brief,     setBrief]     = useState<Brief | null>(null);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);
  const [meta,      setMeta]      = useState<{ contractLength: number; analysisModel: string; timestamp: string } | null>(null);
  const [error,     setError]     = useState<string | null>(null);
  const [reviewId,  setReviewId]  = useState<number | null>(null);
  // Q&A state — ask questions of the uploaded document
  const [qaInput,   setQaInput]   = useState("");
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<QaItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // History state (GP-#1997 CIB-HR)
  const [history,       setHistory]       = useState<ReviewRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded,  setHistoryLoaded]  = useState(false);

  const STEPS = ["Reading document", "Extracting clauses", "Scoring risk", "Generating brief"] as const;
  const [step, setStep] = useState(0);

  const acceptedTypes = [
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
  ];
  const acceptedExts = [".pdf", ".txt", ".docx", ".doc"];

  // Load history when tab opened
  useEffect(() => {
    if (inputMode === "history" && !historyLoaded && !historyLoading) {
      loadHistory();
    }
  }, [inputMode]);

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}legal-verify/contract-reviews`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setHistory(data.reviews ?? []);
      }
    } catch { /* non-fatal */ }
    setHistoryLoading(false);
    setHistoryLoaded(true);
  }

  async function loadFromHistory(id: number) {
    setError(null);
    setPhase("analyzing");
    try {
      const res = await fetch(`${API_BASE}legal-verify/contract-reviews/${id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Could not load that review.");
      const data = await res.json();
      setBrief(data.review.brief as Brief);
      setActiveFilename(data.review.filename ?? null);
      setReviewId(data.review.id ?? null);
      setQaHistory([]);
      setMeta({
        contractLength: 0,
        analysisModel: data.review.analysisModel ?? "",
        timestamp: data.review.createdAt,
      });
      setPhase("done");
    } catch (err) {
      setPhase("error");
      setError((err as Error).message);
    }
  }

  function handleFile(f: File) {
    if (!acceptedTypes.includes(f.type) && !acceptedExts.some((e) => f.name.toLowerCase().endsWith(e))) {
      setError("Only PDF, DOCX, and TXT files are supported.");
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setError("File too large — maximum 10 MB.");
      return;
    }
    setFile(f);
    setError(null);
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, []);

  async function runAnalysis() {
    if (phase === "analyzing" || phase === "reading") return;
    setError(null);
    setBrief(null);
    setStep(0);

    try {
      let body: Record<string, string>;

      if (inputMode === "paste") {
        if (pasteText.trim().length < 50) {
          setError("Please paste at least a few sentences of contract text.");
          return;
        }
        setPhase("analyzing");
        body = { text: pasteText };
      } else {
        if (!file) { setError("Please select a file first."); return; }
        setPhase("reading");
        const content = await toBase64(file);
        body = { filename: file.name, content, mimeType: file.type || "text/plain" };
      }

      setPhase("analyzing");
      let s = 0;
      const ticker = setInterval(() => { s = Math.min(s + 1, STEPS.length - 1); setStep(s); }, 4000);

      const res = await fetch(`${API_BASE}legal-verify/contract-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });

      clearInterval(ticker);

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const data = await res.json();
      setBrief(data.brief as Brief);
      setActiveFilename(inputMode === "upload" ? (file?.name ?? null) : null);
      setReviewId(data.id ?? null);
      setQaHistory([]);
      setMeta(data.meta ?? null);
      setPhase("done");
      setStep(STEPS.length - 1);
      // Invalidate history cache so next open reflects this new entry
      setHistoryLoaded(false);
    } catch (err) {
      setPhase("error");
      setError((err as Error).message);
    }
  }

  function resetAll() {
    setPhase("idle");
    setBrief(null);
    setFile(null);
    setPasteText("");
    setError(null);
    setStep(0);
    setActiveFilename(null);
    setMeta(null);
    setReviewId(null);
    setQaInput("");
    setQaHistory([]);
  }

  const busy = phase === "reading" || phase === "analyzing";
  const riskMeta = brief ? (RISK_META[brief.overallRisk] ?? RISK_META.MEDIUM) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-4xl mx-auto px-4 md:px-8 py-10">

        {/* ── Page header ─────────────────────────────────────────────── */}
        <div className="mb-8">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-5">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Legal AI
          </Link>
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Scale className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Contract Review</h1>
              <p className="text-sm text-muted-foreground">AI intelligence brief — what's good, what's risky, what's missing</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground max-w-xl">
            Upload a contract (PDF, DOCX, or TXT) or paste the text. The AI attorney reviews every clause and returns a structured brief with good protections, risk exposures, missing provisions, and negotiation recommendations.
          </p>
          <p className="text-xs text-muted-foreground/50 mt-2">
            Sign-in required · Legal research aid only — not legal advice · Review with qualified counsel before acting
          </p>
        </div>

        {/* ── Input tabs (shown in idle/error, hidden while analyzing/done) ─ */}
        {phase === "idle" || phase === "error" ? (
          <div className="bg-card border border-border rounded-2xl p-6 mb-6">
            <div className="flex gap-1 mb-5 border-b border-border pb-4">
              {(["upload", "paste", "history"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setInputMode(m)}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                    inputMode === m
                      ? "bg-primary/10 text-primary border border-primary/30"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m === "upload" ? "📄 Upload file" : m === "paste" ? "📋 Paste text" : "🕐 History"}
                </button>
              ))}
            </div>

            {/* Upload tab */}
            {inputMode === "upload" && (
              <div>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer border-2 border-dashed rounded-xl p-10 text-center transition-all ${
                    dragOver
                      ? "border-primary bg-primary/08"
                      : file
                      ? "border-primary/50 bg-primary/04"
                      : "border-border hover:border-primary/40 hover:bg-primary/04"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.txt"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
                  />
                  {file ? (
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="w-10 h-10 text-primary" />
                      <p className="font-semibold text-sm text-foreground">{file.name}</p>
                      <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(0)} KB · {file.type || "text/plain"}</p>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setFile(null); }}
                        className="text-xs text-muted-foreground hover:text-foreground mt-1 underline"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <Upload className="w-10 h-10 text-muted-foreground" />
                      <div>
                        <p className="font-medium text-sm">Drop your contract here or click to browse</p>
                        <p className="text-xs text-muted-foreground mt-1">PDF · DOCX · TXT · max 10 MB</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Paste tab */}
            {inputMode === "paste" && (
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground block mb-2">
                  Contract text
                </label>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={12}
                  placeholder="Paste your contract text here — the entire agreement or the relevant sections…"
                  className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40 resize-y leading-relaxed font-mono"
                />
                <p className="text-xs text-muted-foreground mt-1">{pasteText.length.toLocaleString()} chars</p>
              </div>
            )}

            {/* History tab (GP-#1997 CIB-HR) */}
            {inputMode === "history" && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-xs text-muted-foreground">Your past contract analyses — click any row to restore the full brief.</p>
                  <button
                    type="button"
                    onClick={() => { setHistoryLoaded(false); loadHistory(); }}
                    disabled={historyLoading}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? "animate-spin" : ""}`} />
                    Refresh
                  </button>
                </div>

                {historyLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading history…
                  </div>
                ) : history.length === 0 ? (
                  <div className="text-center py-10 text-muted-foreground text-sm">
                    <History className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    No past reviews yet — run your first analysis above.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {history.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => loadFromHistory(r.id)}
                        className="w-full text-left border border-border rounded-xl p-4 hover:border-primary/40 hover:bg-primary/04 transition-all group"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm text-foreground truncate">
                              {r.filename ?? r.contract_type ?? "Pasted contract"}
                            </p>
                            {r.contract_type && r.filename && (
                              <p className="text-xs text-muted-foreground">{r.contract_type}</p>
                            )}
                            <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                              </span>
                              <span className="text-emerald-400">✓ {r.good_count}</span>
                              <span className="text-red-400">⚠ {r.risk_count}</span>
                              <span className="text-amber-400">○ {r.missing_count}</span>
                            </div>
                          </div>
                          {r.overall_risk && (
                            <RiskBadge risk={r.overall_risk} score={r.risk_score} />
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-start gap-2 text-sm text-red-400 bg-red-500/08 border border-red-500/20 rounded-lg px-4 py-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                {error}
              </div>
            )}

            {inputMode !== "history" && (
              <button
                type="button"
                onClick={runAnalysis}
                disabled={busy || (inputMode === "upload" ? !file : pasteText.trim().length < 50)}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Analyze contract
              </button>
            )}
          </div>
        ) : null}

        {/* ── Loading state ─────────────────────────────────────────────── */}
        {busy && (
          <div className="bg-card border border-border rounded-2xl p-10 mb-6 flex flex-col items-center text-center gap-5">
            <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-primary animate-spin" />
            </div>
            <div>
              <p className="font-semibold text-lg mb-1">{STEPS[step]}…</p>
              <p className="text-sm text-muted-foreground">AI attorney reviewing your contract — typically 15–40 seconds</p>
            </div>
            <div className="flex gap-2 mt-2">
              {STEPS.map((s, i) => (
                <div
                  key={s}
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    i <= step ? "bg-primary w-8" : "bg-muted w-4"
                  }`}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground/50 font-mono">{STEPS[step]}</p>
          </div>
        )}

        {/* ── Brief output ───────────────────────────────────────────────── */}
        {phase === "done" && brief && riskMeta && (
          <div className="space-y-4">

            {/* Overall risk card */}
            <div className={`border rounded-2xl p-6 ${riskMeta.bg}`}>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <Shield className={`w-5 h-5 ${riskMeta.text}`} />
                    <span className={`text-xs font-bold font-mono tracking-widest ${riskMeta.text}`}>
                      {riskMeta.label}
                    </span>
                    {brief.contractType && (
                      <span className="text-xs text-muted-foreground border border-border rounded px-2 py-0.5">
                        {brief.contractType}
                      </span>
                    )}
                    {activeFilename && (
                      <span className="text-xs text-muted-foreground/60 truncate max-w-[160px]" title={activeFilename}>
                        {activeFilename}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-foreground/80 leading-relaxed">{brief.summary}</p>
                </div>
                {/* Risk score gauge */}
                <div className="text-center flex-shrink-0">
                  <div className={`text-4xl font-bold font-mono ${riskMeta.text}`}>{brief.riskScore}</div>
                  <div className="text-[10px] text-muted-foreground font-mono mt-0.5">RISK / 100</div>
                  <div className="w-16 h-1.5 bg-muted rounded-full mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${riskMeta.bar}`}
                      style={{ width: `${brief.riskScore}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Snapshot counts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/08">
                {[
                  { label: "Good clauses",      value: brief.goodClauses.length,       color: "text-emerald-400" },
                  { label: "Risk clauses",       value: brief.riskClauses.length,       color: "text-red-400" },
                  { label: "Missing provisions", value: brief.missingProvisions.length, color: "text-amber-400" },
                  { label: "Key obligations",    value: brief.keyObligations.length,    color: "text-sky-400" },
                ].map(({ label, value, color }) => (
                  <div key={label} className="text-center">
                    <div className={`text-2xl font-bold font-mono ${color}`}>{value}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Good Clauses */}
            {brief.goodClauses.length > 0 && (
              <Section
                title="Protective Clauses"
                icon={<CheckCircle className="w-4 h-4 text-emerald-400" />}
                count={brief.goodClauses.length}
                accent="border-emerald-500/20 bg-emerald-500/04"
              >
                {brief.goodClauses.map((c, i) => (
                  <div key={i} className="border border-emerald-500/20 rounded-lg p-4 bg-emerald-500/06">
                    <div className="font-semibold text-sm text-emerald-300 mb-1.5">{c.title}</div>
                    {c.excerpt && (
                      <blockquote className="text-xs text-muted-foreground italic border-l-2 border-emerald-500/30 pl-3 mb-2 leading-relaxed">
                        "{c.excerpt}"
                      </blockquote>
                    )}
                    <p className="text-sm text-foreground/70">{c.reason}</p>
                  </div>
                ))}
              </Section>
            )}

            {/* Risk Clauses */}
            {brief.riskClauses.length > 0 && (
              <Section
                title="Risk Clauses"
                icon={<XCircle className="w-4 h-4 text-red-400" />}
                count={brief.riskClauses.length}
                accent="border-red-500/20 bg-red-500/04"
              >
                {brief.riskClauses.map((c, i) => (
                  <div key={i} className="border border-red-500/20 rounded-lg p-4 bg-red-500/06">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="font-semibold text-sm text-red-300">{c.title}</span>
                      <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border ${SEV_COLOR[c.severity] ?? SEV_COLOR.MEDIUM}`}>
                        {c.severity}
                      </span>
                    </div>
                    {c.excerpt && (
                      <blockquote className="text-xs text-muted-foreground italic border-l-2 border-red-500/30 pl-3 mb-2 leading-relaxed">
                        "{c.excerpt}"
                      </blockquote>
                    )}
                    <p className="text-sm text-foreground/70">{c.concern}</p>
                  </div>
                ))}
              </Section>
            )}

            {/* Missing Provisions */}
            {brief.missingProvisions.length > 0 && (
              <Section
                title="Missing Provisions"
                icon={<AlertTriangle className="w-4 h-4 text-amber-400" />}
                count={brief.missingProvisions.length}
                accent="border-amber-500/20 bg-amber-500/04"
              >
                {brief.missingProvisions.map((p, i) => (
                  <div key={i} className="border border-amber-500/15 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="font-semibold text-sm text-foreground/90">{p.title}</span>
                      <span className={`text-[10px] font-bold font-mono ${IMP_COLOR[p.importance] ?? IMP_COLOR.RECOMMENDED}`}>
                        {p.importance}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{p.description}</p>
                  </div>
                ))}
              </Section>
            )}

            {/* Key Obligations */}
            {brief.keyObligations.length > 0 && (
              <Section
                title="Key Obligations"
                icon={<ClipboardList className="w-4 h-4 text-sky-400" />}
                count={brief.keyObligations.length}
                accent="border-sky-500/20 bg-sky-500/04"
              >
                <div className="divide-y divide-border">
                  {brief.keyObligations.map((o, i) => (
                    <div key={i} className="py-3 first:pt-0 last:pb-0 flex gap-3">
                      <div className="w-24 flex-shrink-0 text-xs font-semibold text-sky-400 pt-0.5 uppercase tracking-wide">
                        {o.party}
                      </div>
                      <div className="flex-1 text-sm text-foreground/80">
                        {o.obligation}
                        {o.deadline && (
                          <span className="ml-2 text-xs text-amber-400 font-mono">⏰ {o.deadline}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Recommendations */}
            {brief.recommendations.length > 0 && (
              <Section
                title="Recommendations"
                icon={<ShieldCheck className="w-4 h-4 text-primary" />}
                count={brief.recommendations.length}
                accent="border-primary/20 bg-primary/04"
              >
                <div className="space-y-2">
                  {brief.recommendations.map((r, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-background/40">
                      <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border flex-shrink-0 mt-0.5 ${PRI_COLOR[r.priority] ?? PRI_COLOR.MEDIUM}`}>
                        {r.priority}
                      </span>
                      <p className="text-sm text-foreground/80">{r.action}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* References — where each finding comes from */}
            {brief.references && brief.references.length > 0 && (
              <Section
                title="Source References"
                icon={<BookOpen className="w-4 h-4 text-violet-400" />}
                count={brief.references.length}
                accent="border-violet-500/20 bg-violet-500/04"
              >
                <div className="space-y-3">
                  {brief.references.map((ref, i) => (
                    <div key={i} className="border border-violet-500/15 rounded-lg p-4">
                      <div className="text-xs font-semibold text-violet-300 uppercase tracking-wider mb-2">
                        {ref.clause}
                      </div>
                      {ref.sourceLocation && (
                        <blockquote className="text-xs text-muted-foreground italic border-l-2 border-violet-500/40 pl-3 mb-2 leading-relaxed">
                          "{ref.sourceLocation}"
                        </blockquote>
                      )}
                      <p className="text-sm text-foreground/70">
                        <span className="text-violet-400 font-medium">Why flagged: </span>
                        {ref.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Future Predictions */}
            {brief.futurePredictions && brief.futurePredictions.length > 0 && (
              <Section
                title="Future Predictions"
                icon={<TrendingUp className="w-4 h-4 text-amber-400" />}
                count={brief.futurePredictions.length}
                accent="border-amber-500/20 bg-amber-500/04"
              >
                <div className="space-y-3">
                  {brief.futurePredictions.map((fp, i) => {
                    const probColor = fp.probability === "HIGH"
                      ? "text-red-400 border-red-500/40"
                      : fp.probability === "MEDIUM"
                        ? "text-amber-400 border-amber-500/40"
                        : "text-emerald-400 border-emerald-500/40";
                    return (
                      <div key={i} className="border border-amber-500/15 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border flex-shrink-0 ${probColor}`}>
                            {fp.probability}
                          </span>
                          <span className="text-sm font-medium text-foreground/90">{fp.scenario}</span>
                        </div>
                        <p className="text-sm text-muted-foreground pl-1">
                          <span className="text-amber-400 font-medium">Impact: </span>
                          {fp.implication}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </Section>
            )}

            {/* Past Intelligence */}
            {brief.pastIntelligence && (
              <Section
                title="Past Intelligence & Precedent"
                icon={<Library className="w-4 h-4 text-sky-400" />}
                accent="border-sky-500/20 bg-sky-500/04"
              >
                <div className="space-y-4">
                  {brief.pastIntelligence.contractTypeContext && (
                    <div>
                      <div className="text-xs font-semibold text-sky-400 uppercase tracking-wider mb-1.5">
                        Historical Context
                      </div>
                      <p className="text-sm text-foreground/75 leading-relaxed">
                        {brief.pastIntelligence.contractTypeContext}
                      </p>
                    </div>
                  )}
                  {brief.pastIntelligence.typicalMarket && (
                    <div>
                      <div className="text-xs font-semibold text-sky-400 uppercase tracking-wider mb-1.5">
                        Market-Standard Terms
                      </div>
                      <p className="text-sm text-foreground/75 leading-relaxed">
                        {brief.pastIntelligence.typicalMarket}
                      </p>
                    </div>
                  )}
                  {brief.pastIntelligence.keyPrecedents && brief.pastIntelligence.keyPrecedents.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-sky-400 uppercase tracking-wider mb-2">
                        Key Legal Principles
                      </div>
                      <ul className="space-y-2">
                        {brief.pastIntelligence.keyPrecedents.map((p, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-foreground/75">
                            <ChevronRight className="w-3.5 h-3.5 text-sky-400 flex-shrink-0 mt-0.5" />
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Section>
            )}

            {/* Q&A — Ask questions of this document */}
            <div className="rounded-xl border border-primary/20 bg-primary/04 p-5">
              <div className="flex items-center gap-2 mb-4">
                <MessageCircle className="w-4 h-4 text-primary flex-shrink-0" />
                <h3 className="font-semibold text-sm text-foreground">Ask About This Document</h3>
                {!reviewId && (
                  <span className="text-xs text-muted-foreground/60 font-mono ml-1">(save review to enable)</span>
                )}
              </div>

              {/* Past Q&A history */}
              {qaHistory.length > 0 && (
                <div className="space-y-4 mb-4">
                  {qaHistory.map((qa, i) => (
                    <div key={i} className="rounded-lg border border-border/60 overflow-hidden">
                      <div className="bg-primary/08 px-4 py-2 flex items-center gap-2">
                        <span className="text-xs font-mono text-primary/80">Q</span>
                        <p className="text-sm font-medium text-foreground/90">{qa.question}</p>
                      </div>
                      <div className="px-4 py-3 space-y-2.5">
                        <p className="text-sm text-foreground/85 leading-relaxed">{qa.answer}</p>
                        {qa.reasoning && (
                          <p className="text-xs text-muted-foreground leading-relaxed border-l-2 border-primary/30 pl-3 italic">
                            {qa.reasoning}
                          </p>
                        )}
                        {qa.supportingText.length > 0 && (
                          <div className="space-y-1">
                            {qa.supportingText.map((t, j) => (
                              <blockquote key={j} className="text-xs text-muted-foreground/80 italic border-l-2 border-border pl-3 leading-relaxed">
                                "{t}"
                              </blockquote>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border ${
                            qa.confidence === "HIGH"
                              ? "text-emerald-400 border-emerald-500/40"
                              : qa.confidence === "MODERATE"
                                ? "text-amber-400 border-amber-500/40"
                                : "text-red-400 border-red-500/40"
                          }`}>{qa.confidence}</span>
                          <span className="text-xs text-muted-foreground/50">confidence</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (!reviewId || !qaInput.trim() || qaLoading) return;
                      const question = qaInput.trim();
                      setQaInput("");
                      setQaLoading(true);
                      try {
                        const r = await fetch(`${API_BASE}legal-verify/contract-review/${reviewId}/ask`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          credentials: "include",
                          body: JSON.stringify({ question }),
                        });
                        const d = await r.json();
                        if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
                        setQaHistory((prev) => [...prev, {
                          question: d.question,
                          answer: d.answer,
                          reasoning: d.reasoning,
                          supportingText: d.supportingText ?? [],
                          confidence: d.confidence,
                        }]);
                      } catch (err: any) {
                        setQaHistory((prev) => [...prev, {
                          question,
                          answer: `Error: ${err?.message ?? "Request failed"}`,
                          reasoning: "",
                          supportingText: [],
                          confidence: "LOW",
                        }]);
                      } finally {
                        setQaLoading(false);
                      }
                    }
                  }}
                  disabled={!reviewId || qaLoading}
                  placeholder={reviewId ? "Ask anything about this contract… (Enter to send)" : "Run an analysis first to enable Q&A"}
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-40 disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  disabled={!reviewId || !qaInput.trim() || qaLoading}
                  onClick={async () => {
                    if (!reviewId || !qaInput.trim() || qaLoading) return;
                    const question = qaInput.trim();
                    setQaInput("");
                    setQaLoading(true);
                    try {
                      const r = await fetch(`${API_BASE}legal-verify/contract-review/${reviewId}/ask`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ question }),
                      });
                      const d = await r.json();
                      if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
                      setQaHistory((prev) => [...prev, {
                        question: d.question,
                        answer: d.answer,
                        reasoning: d.reasoning,
                        supportingText: d.supportingText ?? [],
                        confidence: d.confidence,
                      }]);
                    } catch (err: any) {
                      setQaHistory((prev) => [...prev, {
                        question,
                        answer: `Error: ${err?.message ?? "Request failed"}`,
                        reasoning: "",
                        supportingText: [],
                        confidence: "LOW",
                      }]);
                    } finally {
                      setQaLoading(false);
                    }
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-primary/10 border border-primary/30 px-3 py-2 text-sm text-primary hover:bg-primary/20 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {qaLoading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Send className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Evidence Image Forensics — AI-generation detector */}
            <ImageForensicsPanel reviewId={reviewId} />

            {/* Actions + meta */}
            <div className="flex items-center justify-between gap-4 pt-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                >
                  <Upload className="w-4 h-4" /> Review another
                </button>
                <button
                  type="button"
                  onClick={() => downloadBrief(brief, activeFilename, meta?.timestamp ?? new Date().toISOString())}
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                >
                  <Download className="w-4 h-4" /> Download PDF
                </button>
              </div>
              {meta && (
                <div className="text-xs text-muted-foreground/40 font-mono text-right">
                  {meta.contractLength > 0 ? `${(meta.contractLength / 1000).toFixed(1)}k chars · ` : ""}
                  {meta.analysisModel} · {new Date(meta.timestamp).toLocaleTimeString()}
                </div>
              )}
            </div>

            {/* Disclaimer */}
            <div className="text-xs text-muted-foreground/40 border border-border/40 rounded-lg p-4 leading-relaxed">
              <strong>Legal disclaimer:</strong> This AI-generated analysis is a research aid only and does not constitute legal advice. It may contain errors or omissions. Always review contracts with qualified legal counsel before signing or acting. Guardian Posse™ is not a law firm and does not create an attorney-client relationship. CIB-CR receipt · GP-#1993 · GP-NP-109 (preparing).
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
