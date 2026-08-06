/**
 * ContractReview.tsx — AI-powered contract intelligence brief.
 *
 * Users upload a PDF, TXT, or paste contract text.
 * The API returns a structured brief: summary, good clauses (green),
 * risk clauses (red), missing provisions (amber), obligations, recommendations.
 */

import { useState, useCallback, useRef } from "react";
import { Link } from "wouter";
import {
  Upload, FileText, AlertTriangle, CheckCircle, XCircle,
  ChevronDown, ChevronUp, Loader2, ShieldCheck, Shield,
  ClipboardList, Scale, ArrowLeft,
} from "lucide-react";
import Header from "@/components/Header";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface GoodClause    { title: string; excerpt: string; reason: string }
interface RiskClause    { title: string; excerpt: string; concern: string; severity: "LOW" | "MEDIUM" | "HIGH" }
interface MissingProv   { title: string; description: string; importance: "RECOMMENDED" | "IMPORTANT" | "CRITICAL" }
interface Obligation    { party: string; obligation: string; deadline: string | null }
interface Recommendation{ action: string; priority: "LOW" | "MEDIUM" | "HIGH" }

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
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const RISK_META = {
  LOW:      { label: "LOW RISK",      bg: "bg-emerald-500/12 border-emerald-500/30", text: "text-emerald-400", bar: "bg-emerald-500" },
  MEDIUM:   { label: "MEDIUM RISK",   bg: "bg-amber-500/12 border-amber-500/30",     text: "text-amber-400",   bar: "bg-amber-500" },
  HIGH:     { label: "HIGH RISK",     bg: "bg-orange-500/12 border-orange-500/30",   text: "text-orange-400",  bar: "bg-orange-500" },
  CRITICAL: { label: "CRITICAL RISK", bg: "bg-red-500/12 border-red-500/30",         text: "text-red-400",     bar: "bg-red-500" },
};

const SEV_COLOR = {
  LOW:    "border-amber-500/30 bg-amber-500/08 text-amber-300",
  MEDIUM: "border-orange-500/30 bg-orange-500/08 text-orange-300",
  HIGH:   "border-red-500/30 bg-red-500/10 text-red-300",
};

const IMP_COLOR = {
  RECOMMENDED: "text-sky-400",
  IMPORTANT:   "text-amber-400",
  CRITICAL:    "text-red-400",
};

const PRI_COLOR = {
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

// ── Collapsible section ───────────────────────────────────────────────────────

function Section({ title, icon, count, accent, children }: {
  title: string; icon: React.ReactNode; count: number;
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
          <span className="text-xs font-mono opacity-60 ml-1">({count})</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 opacity-40" /> : <ChevronDown className="w-4 h-4 opacity-40" />}
      </button>
      {open && <div className="border-t border-white/06 px-5 py-4 space-y-3">{children}</div>}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ContractReview() {
  const [dragOver,  setDragOver]  = useState(false);
  const [file,      setFile]      = useState<File | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [inputMode, setInputMode] = useState<"upload" | "paste">("upload");
  const [phase,     setPhase]     = useState<"idle" | "reading" | "analyzing" | "done" | "error">("idle");
  const [brief,     setBrief]     = useState<Brief | null>(null);
  const [meta,      setMeta]      = useState<{ contractLength: number; analysisModel: string; timestamp: string } | null>(null);
  const [error,     setError]     = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const STEPS = ["Reading document", "Extracting clauses", "Scoring risk", "Generating brief"] as const;
  const [step, setStep] = useState(0);

  const acceptedTypes = [
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
  ];
  const acceptedExts = [".pdf", ".txt", ".docx", ".doc"];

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

    const base = getApiBase();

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
      // Animate step counter during analysis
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
      setMeta(data.meta ?? null);
      setPhase("done");
      setStep(STEPS.length - 1);
    } catch (err) {
      setPhase("error");
      setError((err as Error).message);
    }
  }

  const busy = phase === "reading" || phase === "analyzing";
  const riskMeta = brief ? (RISK_META[brief.overallRisk] ?? RISK_META["MEDIUM"]) : null;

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
            Upload a contract (PDF or TXT) or paste the text. The AI attorney reviews every clause and returns a structured brief: good protections, risk exposures, missing provisions, and negotiation recommendations.
          </p>
          <p className="text-xs text-muted-foreground/50 mt-2">
            Sign-in required. This is a legal research aid — not legal advice. Review all output with qualified counsel before acting.
          </p>
        </div>

        {/* ── Input tabs ─────────────────────────────────────────────── */}
        {phase === "idle" || phase === "error" ? (
          <div className="bg-card border border-border rounded-2xl p-6 mb-6">
            <div className="flex gap-1 mb-5 border-b border-border pb-4">
              {(["upload", "paste"] as const).map((m) => (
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
                  {m === "upload" ? "📄 Upload file" : "📋 Paste text"}
                </button>
              ))}
            </div>

            {inputMode === "upload" ? (
              <div>
                {/* Drop zone */}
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
                    accept=".pdf,.txt"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
                    accept=".pdf,.docx,.doc,.txt"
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
            ) : (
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

            {error && (
              <div className="mt-4 flex items-start gap-2 text-sm text-red-400 bg-red-500/08 border border-red-500/20 rounded-lg px-4 py-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={runAnalysis}
              disabled={busy || (inputMode === "upload" ? !file : pasteText.trim().length < 50)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Analyze contract
            </button>
          </div>
        ) : null}

        {/* ── Loading state ─────────────────────────────────────────── */}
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

        {/* ── Brief output ───────────────────────────────────────────── */}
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
                  { label: "Good clauses",    value: brief.goodClauses.length,       color: "text-emerald-400" },
                  { label: "Risk clauses",     value: brief.riskClauses.length,       color: "text-red-400" },
                  { label: "Missing provisions", value: brief.missingProvisions.length, color: "text-amber-400" },
                  { label: "Key obligations",  value: brief.keyObligations.length,    color: "text-sky-400" },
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
                      <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border ${SEV_COLOR[c.severity]}`}>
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
                      <span className={`text-[10px] font-bold font-mono ${IMP_COLOR[p.importance]}`}>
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
                      <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border flex-shrink-0 mt-0.5 ${PRI_COLOR[r.priority]}`}>
                        {r.priority}
                      </span>
                      <p className="text-sm text-foreground/80">{r.action}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Review another / meta */}
            <div className="flex items-center justify-between gap-4 pt-2 flex-wrap">
              <button
                type="button"
                onClick={() => { setPhase("idle"); setBrief(null); setFile(null); setPasteText(""); setError(null); setStep(0); }}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
              >
                <Upload className="w-4 h-4" /> Review another contract
              </button>
              {meta && (
                <div className="text-xs text-muted-foreground/40 font-mono text-right">
                  {(meta.contractLength / 1000).toFixed(1)}k chars analyzed · {meta.analysisModel} · {new Date(meta.timestamp).toLocaleTimeString()}
                </div>
              )}
            </div>

            {/* Disclaimer */}
            <div className="text-xs text-muted-foreground/40 border border-border/40 rounded-lg p-4 leading-relaxed">
              <strong>Legal disclaimer:</strong> This AI-generated analysis is a research aid only and does not constitute legal advice. It may contain errors or omissions. Always review contracts with qualified legal counsel before signing or acting. Guardian Posse™ is not a law firm and does not create an attorney-client relationship.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
