import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, ShieldCheck, Upload, FileText, AlertTriangle,
  CheckCircle2, ArrowRight, Loader2, Clock, Hash,
  Link2, Zap, ChevronDown, ChevronRight, ExternalLink,
  Send, RotateCcw, Info, Download,
} from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface CyberAnalysis {
  docTypeDetected:      string;
  aiGeneratedFlag:      boolean;
  aiConfidence:         number;
  riskScore:            number;
  threatClassification: string[];
  complianceGaps:       string[];
  keyFindings:          string[];
  recommendations:      string[];
  summary:              string;
}

interface SubmitResult {
  ok:           boolean;
  docId:        string;
  fingerprint:  string;
  chainTag:     string;
  prevTag:      string | null;
  chainHmac:    string;
  submittedAt:  string;
  analysisMs:   number;
  analysis:     CyberAnalysis;
  postureDocument: {
    documentType: string;
    version: string;
    generatedAt: string;
    sourceDocument: { docId: string; docName: string; fingerprint: string };
    frameworks: string[];
    controlMappings: Array<{
      framework: string;
      controlId: string;
      title: string;
      status: "evidence-found" | "gap-indicated";
      confidence: "high" | "medium";
      evidence: string;
      basis: string;
    }>;
    coverage: {
      mappedControls: number;
      evidenceFound: number;
      gapsIndicated: number;
      frameworksCovered: number;
    };
    limitations: string[];
  };
  reused: boolean;
  intelligenceStatus: "complete" | "unavailable";
  intelligenceError: string | null;
  intelligence: null | {
    reused: boolean;
    parseId: string;
    docHash: string;
    sourceId: string;
    parserVersion: string;
    receipts: Record<string, {
      tag: string;
      overall?: number;
      driftScore?: number;
      alert?: boolean;
      baselineN?: number;
    }>;
  };
  proofPackage: null | {
    packageId: string;
    packageHash: string;
    status: "generated" | "partial" | "reviewer-required";
    generatedAt: string;
    portfolioReferences: Array<{
      reference: string;
      status: string;
      relevance: string;
    }>;
    unresolvedStates: string[];
    reviewerLimitations: string[];
  };
  receipt: {
    type: string; docId: string; fingerprint: string;
    compressedPayload: string; chainTag: string; prevTag: string | null;
    chainHmac: string; submittedAt: string; node: string;
  };
}

interface DocListItem {
  docId: string; docName: string; docType: string;
  fingerprint: string; submittedAt: string;
  riskScore: number | null; aiFlag: boolean | null;
  mappedControls: number; gapSignals: number;
  pushStatus: "pending" | "pushed" | "error"; chainTag: string;
  intelligenceStatus: "complete" | "unavailable";
  packageId: string | null;
  packageStatus: "generated" | "partial" | "reviewer-required" | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function riskColor(score: number): string {
  if (score >= 75) return "text-red-400";
  if (score >= 50) return "text-amber-400";
  if (score >= 25) return "text-yellow-400";
  return "text-cyan-400";
}
function riskBg(score: number): string {
  if (score >= 75) return "bg-red-900/30 border-red-700/40";
  if (score >= 50) return "bg-amber-900/30 border-amber-700/40";
  if (score >= 25) return "bg-yellow-900/30 border-yellow-700/40";
  return "bg-cyan-900/30 border-cyan-700/40";
}
function riskLabel(score: number): string {
  if (score >= 75) return "HIGH RISK";
  if (score >= 50) return "MEDIUM RISK";
  if (score >= 25) return "LOW-MEDIUM RISK";
  return "LOW RISK";
}
function fmtMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}
function shortHash(h: string): string { return h.slice(0, 12) + "…"; }

// ── Main component ─────────────────────────────────────────────────────────────

export default function CyberDocUpload() {
  const [docText,   setDocText]   = useState("");
  const [docName,   setDocName]   = useState("");
  const [docType,   setDocType]   = useState("Unknown");
  const [dragging,  setDragging]  = useState(false);
  const [submitting,setSubmitting]= useState(false);
  const [result,    setResult]    = useState<SubmitResult | null>(null);
  const [error,     setError]     = useState<string | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [history,   setHistory]   = useState<DocListItem[]>([]);
  const [pushing,   setPushing]   = useState(false);
  const [pushMsg,   setPushMsg]   = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load history on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/cyberdoc/list`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.docs) setHistory(d.docs.slice(0, 10)); })
      .catch(() => {});
  }, [result]);

  // Drag & drop file reader
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      setDocText((ev.target?.result as string) ?? "");
      if (!docName) setDocName(file.name.replace(/\.[^.]+$/, ""));
    };
    reader.readAsText(file);
  }, [docName]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      setDocText((ev.target?.result as string) ?? "");
      if (!docName) setDocName(file.name.replace(/\.[^.]+$/, ""));
    };
    reader.readAsText(file);
  };

  const handleSubmit = async () => {
    if (docText.trim().length < 30) {
      setError("Please enter at least 30 characters of document text.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch(`${API_BASE}/api/cyberdoc/submit`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ text: docText, docName: docName || "untitled", docType }),
      });
      const data = await r.json() as SubmitResult;
      if (!r.ok || !data.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${r.status}`);
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePush = async () => {
    setPushing(true);
    setPushMsg(null);
    try {
      const r = await fetch(`${API_BASE}/api/cyberdoc/push-gpcyber`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
      });
      const d = await r.json() as { ok: boolean; message?: string; pushed?: number };
      setPushMsg(d.ok
        ? `✓ ${d.pushed ?? 0} document(s) forwarded to gpcybersecurity.com`
        : `Relay returned an error — gpcybersecurity.com may not be reachable yet.`);
    } catch {
      setPushMsg("Network error reaching relay endpoint.");
    } finally {
      setPushing(false);
    }
  };

  const handlePackageDownload = async () => {
    if (!result?.proofPackage) return;
    try {
      const response = await fetch(
        `${API_BASE}/api/cyberdoc/${encodeURIComponent(result.docId)}/proof-package?download=1`,
        { headers: apiHeaders() },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${result.proofPackage.packageId}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("The review package could not be downloaded.");
    }
  };

  const reset = () => {
    setResult(null); setError(null); setDocText(""); setDocName(""); setDocType("Unknown");
  };

  const a = result?.analysis;

  return (
    <div className="min-h-screen bg-[#04090f] text-slate-100 pb-24">
      {/* Header */}
      <div className="border-b border-slate-800 bg-[#05101e]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-cyan-900/40 border border-cyan-700/30">
              <Shield className="w-6 h-6 text-cyan-400" />
            </div>
            <div className="flex-1">
              <h1 className="text-xl font-bold text-white">Cybersecurity Document Audit</h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Analyze unstructured documents for fingerprint-bound, reviewer-ready control mapping signals.
              </p>
            </div>
            <a
              href="https://otcomply.com"
              target="_blank"
              rel="noreferrer"
              data-testid="cyberdoc-otcomply-link"
              className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200"
            >
              otcomply.com <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Pipeline badge */}
          <div className="mt-4 flex flex-wrap gap-2 items-center text-xs text-slate-400">
            {["Project Scope", "Control Mapping", "CyberDoc Analysis", "Human Review", "Evidence Package"].map((step, i, arr) => (
              <span key={step} className="flex items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded font-mono border ${
                  i === 2
                    ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
                    : "bg-slate-800 border-slate-700 text-slate-300"
                }`}>
                  {step}
                </span>
                {i < arr.length - 1 && <ChevronRight className="w-3 h-3 text-slate-600" />}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* ── Upload form ── */}
        {!result && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-6 space-y-5">
              {/* Drag & drop zone */}
              <div
                className={`relative rounded-lg border-2 border-dashed transition-colors cursor-pointer ${
                  dragging ? "border-cyan-500 bg-cyan-900/10" : "border-slate-700 hover:border-cyan-700"
                }`}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => document.getElementById("file-input")?.click()}
              >
                <input id="file-input" type="file" accept=".txt,.pdf,.doc,.docx,.md" className="hidden" onChange={handleFileInput} />
                <div className="flex flex-col items-center gap-2 py-8 text-center pointer-events-none">
                  <Upload className="w-8 h-8 text-slate-500" />
                  <p className="text-sm text-slate-400">Drop a document or <span className="text-cyan-400">click to browse</span></p>
                  <p className="text-xs text-slate-600">.txt · .md · .pdf (text extracted) · .doc</p>
                </div>
              </div>

              {/* Or paste text */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-400 uppercase tracking-wide">Or paste document text</label>
                <textarea
                  ref={textareaRef}
                  value={docText}
                  onChange={e => setDocText(e.target.value)}
                  rows={7}
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 px-3 py-2.5 focus:outline-none focus:border-cyan-600 resize-y font-mono"
                  placeholder="Paste cybersecurity policy, audit finding, incident report, or other document text here…"
                />
                <p className="text-xs text-slate-600">{docText.length.toLocaleString()} characters</p>
              </div>

              {/* Metadata row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-400 uppercase tracking-wide">Document Name</label>
                  <input
                    type="text"
                    value={docName}
                    onChange={e => setDocName(e.target.value)}
                    placeholder="e.g. CDA-Inventory-2026-Q2"
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 text-sm text-slate-200 placeholder-slate-600 px-3 py-2 focus:outline-none focus:border-cyan-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-400 uppercase tracking-wide">Document Type</label>
                  <select
                    value={docType}
                    onChange={e => setDocType(e.target.value)}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 text-sm text-slate-200 px-3 py-2 focus:outline-none focus:border-cyan-600"
                  >
                    {["Unknown", "Policy", "Assessment", "Audit Report", "Incident Report", "Procedure", "Risk Register", "Baseline Config", "Other"].map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 text-red-400 text-sm bg-red-900/20 border border-red-800/40 rounded-lg px-3 py-2.5">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={submitting || docText.trim().length < 30}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-semibold px-4 py-3 transition-colors"
              >
                {submitting
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing…</>
                  : <><Zap className="w-4 h-4" /> Run Cybersecurity Analysis</>}
              </button>
            </div>
          </motion.div>
        )}

        {/* ── Analysis result ── */}
        <AnimatePresence>
          {result && a && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Top score row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Risk score */}
                <div className={`rounded-xl border p-4 text-center ${riskBg(a.riskScore)}`}>
                  <p className="text-xs text-slate-400 mb-1 uppercase tracking-wide">Risk Score</p>
                  <p className={`text-4xl font-bold ${riskColor(a.riskScore)}`}>{a.riskScore}</p>
                  <p className={`text-xs font-semibold mt-1 ${riskColor(a.riskScore)}`}>{riskLabel(a.riskScore)}</p>
                </div>
                {/* AI detection */}
                <div className={`rounded-xl border p-4 text-center ${a.aiGeneratedFlag ? "bg-red-900/20 border-red-700/30" : "bg-slate-800/60 border-slate-700"}`}>
                  <p className="text-xs text-slate-400 mb-1 uppercase tracking-wide">AI Detection</p>
                  {a.aiGeneratedFlag
                    ? <AlertTriangle className="w-8 h-8 text-red-400 mx-auto my-1" />
                    : <CheckCircle2 className="w-8 h-8 text-cyan-400 mx-auto my-1" />}
                  <p className={`text-sm font-semibold ${a.aiGeneratedFlag ? "text-red-400" : "text-cyan-400"}`}>
                    {a.aiGeneratedFlag ? "AI-Generated" : "Human-Authored"}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{a.aiConfidence}% confidence</p>
                </div>
                {/* Doc type */}
                <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-4 text-center">
                  <p className="text-xs text-slate-400 mb-1 uppercase tracking-wide">Doc Type</p>
                  <FileText className="w-7 h-7 text-sky-400 mx-auto my-1" />
                  <p className="text-sm font-semibold text-sky-300">{a.docTypeDetected}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{fmtMs(result.analysisMs)} · local AI</p>
                </div>
              </div>

              {/* Summary */}
              <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Executive Summary</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{a.summary}</p>
              </div>

              {/* Threat classification */}
              {a.threatClassification.length > 0 && (
                <div className="rounded-xl border border-amber-800/30 bg-amber-900/10 p-4">
                  <h3 className="text-xs font-semibold text-amber-400 uppercase tracking-wide mb-2">Threat Classification</h3>
                  <div className="flex flex-wrap gap-2">
                    {a.threatClassification.map(t => (
                      <span key={t} className="px-2.5 py-1 rounded-full bg-amber-900/40 border border-amber-700/30 text-xs text-amber-300 font-medium">{t}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Compliance gaps */}
              {a.complianceGaps.length > 0 && (
                <div className="rounded-xl border border-red-800/30 bg-red-900/10 p-4">
                  <h3 className="text-xs font-semibold text-red-400 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Compliance Gaps
                  </h3>
                  <ul className="space-y-1.5">
                    {a.complianceGaps.map((g, i) => (
                      <li key={i} className="text-sm text-red-300 flex items-start gap-2">
                        <span className="text-red-600 mt-0.5">•</span>{g}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Key findings + recommendations side by side */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {a.keyFindings.length > 0 && (
                  <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Key Findings</h3>
                    <ul className="space-y-1.5">
                      {a.keyFindings.map((f, i) => (
                        <li key={i} className="text-sm text-slate-300 flex items-start gap-2">
                          <span className="text-cyan-500 mt-0.5">▸</span>{f}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {a.recommendations.length > 0 && (
                  <div className="rounded-xl border border-sky-800/30 bg-sky-900/10 p-4">
                    <h3 className="text-xs font-semibold text-sky-400 uppercase tracking-wide mb-2">Recommendations</h3>
                    <ul className="space-y-1.5">
                      {a.recommendations.map((r, i) => (
                        <li key={i} className="text-sm text-sky-300 flex items-start gap-2">
                          <ArrowRight className="w-3 h-3 mt-1 flex-shrink-0" />{r}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {result.postureDocument && (
                <div data-testid="cyber-posture-document" className="rounded-xl border border-sky-800/40 bg-sky-950/20 overflow-hidden">
                  <div className="px-4 py-3 border-b border-sky-800/30 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-sky-300 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" /> Cybersecurity Posture Document
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Evidence-linked control map · v{result.postureDocument.version} · not a compliance determination
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="px-2 py-1 rounded bg-sky-900/40 text-sky-300">
                        {result.postureDocument.coverage.mappedControls} mapped
                      </span>
                      <span className="px-2 py-1 rounded bg-amber-900/30 text-amber-300">
                        {result.postureDocument.coverage.gapsIndicated} gap signals
                      </span>
                    </div>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {result.postureDocument.frameworks.map(framework => (
                        <span key={framework} className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs text-slate-300">
                          {framework}
                        </span>
                      ))}
                    </div>
                    {result.postureDocument.controlMappings.length > 0 ? (
                      <div className="space-y-2">
                        {result.postureDocument.controlMappings.map(mapping => (
                          <div key={`${mapping.framework}:${mapping.controlId}`} className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-200">
                                  <span className="font-mono text-sky-300">{mapping.controlId}</span>
                                  <span className="text-slate-500"> · {mapping.framework}</span>
                                </p>
                                <p className="text-sm text-slate-300 mt-0.5">{mapping.title}</p>
                              </div>
                              <span className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                mapping.status === "gap-indicated"
                                  ? "bg-amber-900/40 text-amber-300 border border-amber-700/30"
                                  : "bg-cyan-900/40 text-cyan-300 border border-cyan-700/30"
                              }`}>
                                {mapping.status === "gap-indicated" ? "Gap indicated" : "Evidence found"}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-2 leading-relaxed">“{mapping.evidence}”</p>
                            <p className="text-[10px] text-slate-600 mt-1">{mapping.basis} · {mapping.confidence} confidence</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">No control evidence was detected. The controls remain unassessed.</p>
                    )}
                    <p className="text-xs text-slate-600 leading-relaxed">
                      This document maps only evidence detected in the submitted text. A reviewer must validate the complete source and current framework publication before making a compliance decision.
                    </p>
                  </div>
                </div>
              )}

              <div data-testid="portfolio-proof-pipeline" className="rounded-xl border border-violet-800/40 bg-violet-950/20 overflow-hidden">
                <div className="px-4 py-3 border-b border-violet-800/30 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-violet-300 flex items-center gap-2">
                      <Link2 className="w-4 h-4" /> Shared Intelligence & Review Package
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      CyberDoc → OTComply intelligence → reviewer-bound portfolio proof
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="https://otcomply.com"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-violet-300 hover:text-violet-200"
                    >
                      Open otcomply.com <ExternalLink className="w-3 h-3" />
                    </a>
                    <span className={`px-2 py-1 rounded-full text-[10px] font-semibold border ${
                      result.proofPackage?.status === "generated"
                        ? "bg-cyan-900/40 text-cyan-300 border-cyan-700/30"
                        : result.proofPackage?.status === "reviewer-required"
                          ? "bg-amber-900/40 text-amber-300 border-amber-700/30"
                          : "bg-slate-800 text-slate-300 border-slate-700"
                    }`}>
                      {result.proofPackage?.status ?? "package unavailable"}
                    </span>
                  </div>
                </div>
                <div className="p-4 space-y-4">
                  <div className="grid sm:grid-cols-4 gap-2">
                    {[
                      ["1", "CyberDoc", "complete"],
                      ["2", "Control map", "complete"],
                      ["3", "OTComply", result.intelligenceStatus],
                      ["4", "Review package", result.proofPackage ? result.proofPackage.status : "unavailable"],
                    ].map(([step, label, status]) => (
                      <div key={step} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                        <p className="text-[10px] text-violet-400 font-mono">STAGE {step}</p>
                        <p className="text-xs text-slate-200 font-semibold mt-1">{label}</p>
                        <p className="text-[10px] text-slate-500 mt-1">{status}</p>
                      </div>
                    ))}
                  </div>

                  {result.intelligence ? (
                    <div className="space-y-2">
                      <Row label="OTComply Parse ID" value={result.intelligence.parseId} />
                      <Row label="Parser" value={result.intelligence.parserVersion} />
                      <Row label="Bound Document Hash" value={shortHash(result.intelligence.docHash)} full={result.intelligence.docHash} />
                      <div className="grid sm:grid-cols-2 gap-2">
                        {Object.entries(result.intelligence.receipts).map(([name, receipt]) => (
                          <div key={name} className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
                            <p className="text-[10px] font-semibold text-violet-300">{name}</p>
                            <p className="text-xs font-mono text-slate-400 mt-1" title={receipt.tag}>{shortHash(receipt.tag)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-800/30 bg-amber-950/20 p-3 text-xs text-amber-300">
                      OTComply intelligence is unavailable. The CyberDoc receipt remains valid, but the package is partial and requires independent review.
                    </div>
                  )}

                  {result.proofPackage && (
                    <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-200">Reviewer Package</p>
                          <p className="text-[11px] font-mono text-slate-500 mt-1">{result.proofPackage.packageId}</p>
                        </div>
                        <button
                          onClick={handlePackageDownload}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg border border-violet-700/50 text-violet-300 text-xs font-semibold hover:border-violet-500"
                        >
                          <Download className="w-3.5 h-3.5" /> Download JSON
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Package hash: <span className="font-mono" title={result.proofPackage.packageHash}>{shortHash(result.proofPackage.packageHash)}</span>
                      </p>
                      <div className="space-y-2">
                        {result.proofPackage.portfolioReferences.map(reference => (
                          <div key={reference.reference} className="text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-violet-300 font-semibold">{reference.reference}</p>
                              <span className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-slate-400">
                                {reference.status.replaceAll("-", " ")}
                              </span>
                            </div>
                            <p className="text-slate-500">{reference.relevance}</p>
                          </div>
                        ))}
                      </div>
                      {result.proofPackage.unresolvedStates.length > 0 && (
                        <ul className="space-y-1 text-xs text-amber-300">
                          {result.proofPackage.unresolvedStates.map(state => <li key={state}>• {state}</li>)}
                        </ul>
                      )}
                      <p className="text-[10px] text-slate-600">
                        Evidence observations only. Not a compliance certification, legal opinion, patent-status statement, or freedom-to-operate determination.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Nucleus chain receipt (collapsible) */}
              <div className="rounded-xl border border-cyan-800/30 bg-cyan-900/10">
                <button
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-cyan-400"
                  onClick={() => setShowReceipt(!showReceipt)}
                >
                  <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Nucleus Chain Receipt</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showReceipt ? "rotate-180" : ""}`} />
                </button>
                {showReceipt && (
                  <div className="px-4 pb-4 space-y-2 font-mono text-xs text-cyan-300">
                    <Row label="Receipt Type"  value={result.receipt.type} />
                    <Row label="Doc ID"         value={result.docId} />
                    <Row label="Fingerprint"    value={shortHash(result.fingerprint)} full={result.fingerprint} />
                    <Row label="Chain Tag"      value={shortHash(result.chainTag)} full={result.chainTag} />
                    <Row label="Prev Tag"       value={result.prevTag ? shortHash(result.prevTag) : "genesis"} />
                    <Row label="HMAC-SHA-384"   value={shortHash(result.chainHmac)} full={result.chainHmac} />
                    <Row label="Compressed Payload" value={shortHash(result.receipt.compressedPayload)} />
                    <Row label="Node"           value={result.receipt.node} />
                    <Row label="Timestamp"      value={result.submittedAt} />
                  </div>
                )}
              </div>

              {/* Actions row */}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={handlePush}
                  disabled={pushing}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-semibold transition-colors"
                >
                  {pushing
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Forwarding…</>
                    : <><Send className="w-4 h-4" /> Forward to gpcybersecurity.com</>}
                </button>
                <button
                  onClick={reset}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-600 text-slate-300 text-sm font-medium transition-colors"
                >
                  <RotateCcw className="w-4 h-4" /> Analyze Another
                </button>
                <a
                  href="https://gpcybersecurity.com"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-cyan-800/40 text-cyan-400 text-sm font-medium hover:border-cyan-600 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" /> GP Cybersecurity
                </a>
              </div>

              {pushMsg && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-center gap-2 text-sm rounded-lg px-3 py-2.5 border ${
                    pushMsg.startsWith("✓")
                      ? "bg-cyan-900/20 border-cyan-700/30 text-cyan-300"
                      : "bg-red-900/20 border-red-700/30 text-red-300"
                  }`}
                >
                  {pushMsg.startsWith("✓") ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  {pushMsg}
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── How it works ── */}
        {!result && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
              <Info className="w-4 h-4 text-slate-500" /> How the Evidence Pipeline works
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-500">
              {[
                ["1. Project Scope", "Start from Projects to define the engagement and assessment scope before submitting supporting material here."],
                ["2. Control Mapping", "CyberDoc proposes mappings to supported framework controls; a proposal is an evidence signal, not proof that a control is implemented."],
                ["3. CyberDoc Analysis", "Local analysis fingerprints the submitted text, scores risk, and returns candidate findings with stated limitations."],
                ["4. Human Review", "A reviewer decides whether the candidate evidence is relevant and sufficient. The retained CyberDoc result includes a tamper-evident receipt."],
                ["5. Package Flow", "Reviewed artifacts and receipts can be assembled into an evidence package for authorization or audit preparation."],
              ].map(([title, desc]) => (
                <div key={title} className="space-y-1">
                  <p className="font-semibold text-cyan-400/80">{title}</p>
                  <p className="leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Submission history ── */}
        {history.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" /> Recent Submissions
            </h3>
            <div className="space-y-2">
              {history.map(d => (
                <div key={d.docId} className="flex items-center justify-between gap-3 text-xs rounded-lg bg-slate-800/60 border border-slate-700/50 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-300 truncate">{d.docName}</p>
                    <p className="text-slate-600 mt-0.5 font-mono">{d.docId} · {new Date(d.submittedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {d.riskScore != null && (
                      <span className={`font-bold ${riskColor(d.riskScore)}`}>{d.riskScore}</span>
                    )}
                    {d.mappedControls > 0 && (
                      <span className="text-sky-400 font-mono" title="Mapped controls">{d.mappedControls} controls</span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full font-medium ${
                      d.pushStatus === "pushed"  ? "bg-cyan-900/40 text-cyan-400 border border-cyan-700/30" :
                      d.pushStatus === "error"   ? "bg-red-900/40 text-red-400 border border-red-700/30" :
                      "bg-slate-700 text-slate-400 border border-slate-600"
                    }`}>
                      {d.pushStatus}
                    </span>
                    {d.aiFlag && <AlertTriangle className="w-3.5 h-3.5 text-amber-400" aria-label="AI-generated flag" />}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Receipt row helper ─────────────────────────────────────────────────────────

function Row({ label, value, full }: { label: string; value: string; full?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(full ?? value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  return (
    <div className="flex items-start gap-3">
      <span className="text-cyan-700 w-32 flex-shrink-0">{label}</span>
      <button onClick={copy} title={full ?? value} className="text-left break-all hover:text-cyan-200 transition-colors">
        {value}{" "}
        {full && <span className="text-cyan-800 text-[10px]">{copied ? "✓ copied" : "(copy)"}</span>}
      </button>
    </div>
  );
}
