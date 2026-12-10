import { useState, useRef } from "react";
import { ShieldCheck, FileText, AlertTriangle, CheckCircle2, XCircle, ChevronDown, ChevronUp, Download, Loader2, Lock, Zap, ListChecks } from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace(/\/kojie-tools\/?$/, "/api-server");

const DOCUMENT_TYPES = [
  { value: "cybersecurity-policy",  label: "Cybersecurity Policy & Procedure" },
  { value: "training-record",       label: "Training Record / Completion Certificate" },
  { value: "ot-ics-diagram",        label: "OT/ICS Network Diagram & Asset Inventory" },
  { value: "incident-response",     label: "Incident Response Plan & Log" },
  { value: "vendor-assessment",     label: "Vendor / Supplier Security Assessment" },
  { value: "regulatory-submission", label: "Regulatory Submission (CMMC / NIST / IEC 62443)" },
];

const FRAMEWORKS = [
  { value: "cmmc-l2",     label: "CMMC Level 2",          sub: "110 practices, 14 domains" },
  { value: "nist-csf",    label: "NIST CSF 2.0",          sub: "Govern / Identify / Protect / Detect / Respond / Recover" },
  { value: "iec-62443",   label: "IEC 62443",              sub: "OT/ICS — SL-1 through SL-4" },
  { value: "nist-800-53", label: "NIST SP 800-53 Rev 5",   sub: "20 control families" },
];

const RISK_CONFIG: Record<string, { color: string; bg: string; icon: React.ReactNode }> = {
  critical: { color: "text-red-400",    bg: "bg-red-950/60 border-red-800",    icon: <XCircle className="w-4 h-4 text-red-400" /> },
  high:     { color: "text-orange-400", bg: "bg-orange-950/60 border-orange-800", icon: <AlertTriangle className="w-4 h-4 text-orange-400" /> },
  medium:   { color: "text-yellow-400", bg: "bg-yellow-950/40 border-yellow-800", icon: <AlertTriangle className="w-4 h-4 text-yellow-400" /> },
  low:      { color: "text-blue-400",   bg: "bg-blue-950/40 border-blue-800",   icon: <CheckCircle2 className="w-4 h-4 text-blue-400" /> },
  info:     { color: "text-emerald-400",bg: "bg-emerald-950/40 border-emerald-800", icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" /> },
};

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  satisfied:       { color: "text-emerald-400", label: "Satisfied" },
  partial:         { color: "text-yellow-400",  label: "Partial" },
  missing:         { color: "text-red-400",      label: "Missing" },
  "not-applicable":{ color: "text-slate-400",   label: "N/A" },
};

const PRIORITY_CONFIG: Record<string, { color: string }> = {
  immediate:   { color: "text-red-400" },
  "short-term":{ color: "text-yellow-400" },
  "long-term": { color: "text-blue-400" },
};

type Finding = { risk: string; title: string; body: string; remediation: string };
type ControlMapping = { controlId: string; controlTitle: string; status: string; evidence: string };
type Gap = { controlId: string; gapDescription: string; remediationPriority: string };
type Receipt = { receiptId: string; mac: string; issuedAt: string; payload: Record<string, unknown>; prevMac?: string };

interface AuditResult {
  overallRisk: string;
  maturityLevel: string;
  boardSummary: string;
  controlMappings: ControlMapping[];
  findings: Finding[];
  gaps: Gap[];
}

interface RunResult {
  sessionId: string;
  audit: AuditResult;
  receipts: { docCompReceipt: Receipt; docSealReceipt: Receipt; complianceReceipt: Receipt };
  meta: { inputHash: string; outputHash: string; modelLabel: string; processedAt: string; frameworkLabel: string; documentTypeLabel: string };
}

function ReceiptCard({ r, idx }: { r: Receipt; idx: number }) {
  const [open, setOpen] = useState(false);
  const labels = ["DOC-COMP-CR", "DOC-SEAL-CR", "COMPLIANCE-CR"];
  return (
    <div className="border border-slate-700 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-800/50 hover:bg-slate-700/50 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-emerald-400 bg-emerald-950/60 border border-emerald-800 px-2 py-0.5 rounded">{labels[idx]}</span>
          <span className="text-slate-300 text-sm">{r.issuedAt}</span>
          {idx > 0 && <span className="text-slate-500 text-xs">← linked</span>}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      {open && (
        <div className="px-4 py-3 bg-slate-900/40 space-y-2 text-xs font-mono">
          <div><span className="text-slate-400">MAC: </span><span className="text-emerald-300 break-all">{r.mac}</span></div>
          {r.prevMac && <div><span className="text-slate-400">prevMAC: </span><span className="text-slate-300 break-all">{r.prevMac}</span></div>}
          <div className="text-slate-400 pt-1">Payload:</div>
          <pre className="text-slate-300 whitespace-pre-wrap bg-slate-950/60 rounded p-2 max-h-40 overflow-auto">
            {JSON.stringify(r.payload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export default function NucleusAuditEngine() {
  const [docText, setDocText] = useState("");
  const [docType, setDocType] = useState("cybersecurity-policy");
  const [framework, setFramework] = useState("cmmc-l2");
  const [loading, setLoading] = useState<"session" | "process" | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"findings" | "gaps" | "controls" | "board">("findings");
  const fileRef = useRef<HTMLInputElement>(null);

  async function runAudit() {
    if (!docText.trim() || docText.trim().length < 20) {
      setError("Paste at least 20 characters of document text to audit.");
      return;
    }
    setError(null);
    setResult(null);

    setLoading("session");
    let sessionId: string;
    try {
      const r = await fetch(`${API_BASE}/api/sdk/session/init`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ framework, documentType: docType, operatorId: "kojie-tools-ui" }),
      });
      if (!r.ok) throw new Error(`Session init failed: ${r.status}`);
      const data = await r.json();
      sessionId = data.sessionId;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Session init failed");
      setLoading(null);
      return;
    }

    setLoading("process");
    try {
      const r = await fetch(`${API_BASE}/api/sdk/document/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, documentText: docText, documentType: docType, framework }),
      });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error(body.error ?? `Process failed: ${r.status}`);
      }
      const data: RunResult = await r.json();
      setResult(data);
      setActiveTab("findings");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Document process failed");
    } finally {
      setLoading(null);
    }
  }

  function downloadBundle() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `audit-bundle-${result.sessionId.slice(0, 8)}.json`;
    a.click();
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setDocText(String(ev.target?.result ?? ""));
    reader.readAsText(file);
  }

  const audit = result?.audit;
  const criticalCount  = audit?.findings?.filter(f => f.risk === "critical").length ?? 0;
  const highCount      = audit?.findings?.filter(f => f.risk === "high").length ?? 0;
  const immediateGaps  = audit?.gaps?.filter(g => g.remediationPriority === "immediate").length ?? 0;
  const satisfiedCount = audit?.controlMappings?.filter(c => c.status === "satisfied").length ?? 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="max-w-6xl mx-auto px-4 py-10">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-xl bg-emerald-950/60 border border-emerald-800">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Nucleus Audit Engine</h1>
              <p className="text-slate-400 text-sm">AI-governed document audit · PCM receipt chain · Guardian Posse Nucleus Codec SDK</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            {["CMMC L2", "NIST CSF 2.0", "IEC 62443", "NIST 800-53"].map(f => (
              <span key={f} className="text-xs border border-slate-700 text-slate-400 px-2.5 py-1 rounded-full">{f}</span>
            ))}
            <span className="text-xs border border-emerald-800 text-emerald-400 px-2.5 py-1 rounded-full bg-emerald-950/40">PCM Receipt Chain</span>
            <span className="text-xs border border-blue-800 text-blue-400 px-2.5 py-1 rounded-full bg-blue-950/40">Verifiable Audit Bundle</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* Left: Input panel */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400" /> Document Input
              </h2>

              {/* Document Type */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Document Type</label>
                <select
                  value={docType}
                  onChange={e => setDocType(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-emerald-600"
                >
                  {DOCUMENT_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              {/* Framework */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Compliance Framework</label>
                <div className="grid grid-cols-1 gap-2">
                  {FRAMEWORKS.map(f => (
                    <button
                      key={f.value}
                      onClick={() => setFramework(f.value)}
                      className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                        framework === f.value
                          ? "border-emerald-600 bg-emerald-950/50 text-white"
                          : "border-slate-700 bg-slate-800/40 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <div className="text-xs font-semibold">{f.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{f.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Document Text */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-slate-400">Document Text</label>
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="text-[10px] text-blue-400 hover:text-blue-300 border border-blue-800 rounded px-2 py-0.5"
                  >
                    Load .txt / .md
                  </button>
                </div>
                <input ref={fileRef} type="file" accept=".txt,.md,.csv,.log" className="hidden" onChange={handleFile} />
                <textarea
                  value={docText}
                  onChange={e => setDocText(e.target.value)}
                  placeholder="Paste document text here — policy, procedure, training record, incident log, vendor assessment, or regulatory submission..."
                  rows={12}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-600 resize-none font-mono text-xs leading-relaxed"
                />
                <p className="text-[10px] text-slate-500 mt-1">{docText.length.toLocaleString()} characters</p>
              </div>

              {/* Run button */}
              <button
                onClick={runAudit}
                disabled={!!loading}
                className="w-full flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-600 disabled:bg-slate-700 disabled:text-slate-400 text-white font-semibold py-3 rounded-xl transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {loading === "session" ? "Initializing session…" : "Running AI audit…"}
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Run Governed Audit
                  </>
                )}
              </button>

              {error && (
                <div className="bg-red-950/60 border border-red-800 rounded-lg px-3 py-2.5 text-sm text-red-300">
                  {error}
                </div>
              )}
            </div>

            {/* PCM Chain receipt panel (shown after run) */}
            {result && (
              <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-400" /> PCM Receipt Chain
                  </h2>
                  <button
                    onClick={downloadBundle}
                    className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 border border-blue-800 rounded px-2.5 py-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Audit Bundle
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 font-mono">Session: {result.sessionId}</p>
                <div className="space-y-2">
                  {[result.receipts.docCompReceipt, result.receipts.docSealReceipt, result.receipts.complianceReceipt].map((r, i) => (
                    <ReceiptCard key={r.receiptId} r={r} idx={i} />
                  ))}
                </div>
                <p className="text-[10px] text-slate-500">Model: {result.meta.modelLabel} · {result.meta.processedAt}</p>
              </div>
            )}
          </div>

          {/* Right: Results panel */}
          <div className="lg:col-span-3">
            {!result && !loading && (
              <div className="h-full flex items-center justify-center">
                <div className="text-center space-y-3 py-20">
                  <ListChecks className="w-12 h-12 text-slate-600 mx-auto" />
                  <p className="text-slate-400 text-sm">Audit results will appear here</p>
                  <p className="text-slate-500 text-xs max-w-xs mx-auto">Paste any compliance document, choose your framework, and run the AI-governed audit. Every result is sealed with a PCM receipt chain.</p>
                </div>
              </div>
            )}

            {loading && (
              <div className="h-full flex items-center justify-center">
                <div className="text-center space-y-3 py-20">
                  <Loader2 className="w-10 h-10 text-emerald-400 animate-spin mx-auto" />
                  <p className="text-slate-300 text-sm">
                    {loading === "session" ? "Initializing governed session…" : "AI auditor reviewing document…"}
                  </p>
                  <p className="text-slate-500 text-xs">Minting PCM receipts on completion</p>
                </div>
              </div>
            )}

            {audit && (
              <div className="space-y-4">
                {/* Summary scorecards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className={`rounded-xl p-3 border text-center ${RISK_CONFIG[audit.overallRisk]?.bg ?? "bg-slate-800 border-slate-700"}`}>
                    <div className={`text-xl font-bold ${RISK_CONFIG[audit.overallRisk]?.color ?? "text-slate-200"} uppercase`}>{audit.overallRisk}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Overall Risk</div>
                  </div>
                  <div className="rounded-xl p-3 border border-blue-800 bg-blue-950/40 text-center">
                    <div className="text-xl font-bold text-blue-300">{audit.maturityLevel}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Maturity</div>
                  </div>
                  <div className={`rounded-xl p-3 border text-center ${criticalCount > 0 ? "border-red-800 bg-red-950/40" : "border-slate-700 bg-slate-800/40"}`}>
                    <div className={`text-xl font-bold ${criticalCount > 0 ? "text-red-400" : "text-slate-300"}`}>{criticalCount + highCount}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Critical/High</div>
                  </div>
                  <div className={`rounded-xl p-3 border text-center ${immediateGaps > 0 ? "border-orange-800 bg-orange-950/40" : "border-slate-700 bg-slate-800/40"}`}>
                    <div className={`text-xl font-bold ${immediateGaps > 0 ? "text-orange-400" : "text-slate-300"}`}>{audit.gaps?.length ?? 0}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Gaps ({immediateGaps} immed.)</div>
                  </div>
                </div>

                {/* Tab bar */}
                <div className="flex gap-1 bg-slate-900/50 border border-slate-700 rounded-xl p-1">
                  {(["findings", "gaps", "controls", "board"] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors capitalize ${
                        activeTab === tab
                          ? "bg-slate-700 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {tab === "controls" ? `Controls (${satisfiedCount}✓)` : tab.charAt(0).toUpperCase() + tab.slice(1)}
                    </button>
                  ))}
                </div>

                {/* Findings tab */}
                {activeTab === "findings" && (
                  <div className="space-y-3">
                    {audit.findings?.length === 0 && (
                      <p className="text-slate-400 text-sm text-center py-6">No findings returned.</p>
                    )}
                    {audit.findings?.map((f, i) => {
                      const cfg = RISK_CONFIG[f.risk] ?? RISK_CONFIG.info;
                      return (
                        <div key={i} className={`border rounded-xl p-4 ${cfg.bg}`}>
                          <div className="flex items-center gap-2 mb-2">
                            {cfg.icon}
                            <span className={`text-xs font-bold uppercase ${cfg.color}`}>{f.risk}</span>
                            <span className="text-slate-200 text-sm font-semibold">{f.title}</span>
                          </div>
                          <p className="text-slate-300 text-sm leading-relaxed">{f.body}</p>
                          {f.remediation && (
                            <div className="mt-3 pt-3 border-t border-slate-700/50">
                              <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Remediation</p>
                              <p className="text-slate-300 text-xs leading-relaxed">{f.remediation}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Gaps tab */}
                {activeTab === "gaps" && (
                  <div className="space-y-3">
                    {audit.gaps?.length === 0 && (
                      <p className="text-slate-400 text-sm text-center py-6">No gaps identified — document appears complete for this framework.</p>
                    )}
                    {audit.gaps?.map((g, i) => {
                      const pri = PRIORITY_CONFIG[g.remediationPriority] ?? { color: "text-slate-400" };
                      return (
                        <div key={i} className="border border-slate-700 bg-slate-800/40 rounded-xl p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-xs text-blue-300 bg-blue-950/50 border border-blue-800 px-2 py-0.5 rounded">{g.controlId}</span>
                            <span className={`text-xs font-semibold capitalize ${pri.color}`}>{g.remediationPriority?.replace("-", " ")}</span>
                          </div>
                          <p className="text-slate-300 text-sm leading-relaxed">{g.gapDescription}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Control Mappings tab */}
                {activeTab === "controls" && (
                  <div className="space-y-2">
                    {audit.controlMappings?.length === 0 && (
                      <p className="text-slate-400 text-sm text-center py-6">No control mappings returned.</p>
                    )}
                    {audit.controlMappings?.map((c, i) => {
                      const st = STATUS_CONFIG[c.status] ?? { color: "text-slate-400", label: c.status };
                      return (
                        <div key={i} className="border border-slate-700 bg-slate-800/30 rounded-lg px-4 py-3">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono text-xs text-blue-300">{c.controlId}</span>
                            <span className={`text-xs font-semibold ${st.color}`}>{st.label}</span>
                          </div>
                          <p className="text-slate-300 text-xs font-semibold">{c.controlTitle}</p>
                          <p className="text-slate-400 text-xs mt-1 leading-relaxed">{c.evidence}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Board Summary tab */}
                {activeTab === "board" && (
                  <div className="border border-slate-700 bg-slate-800/40 rounded-xl p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-400" />
                      <h3 className="text-sm font-semibold text-white">Board / Executive Summary</h3>
                    </div>
                    <p className="text-slate-200 text-sm leading-relaxed">{audit.boardSummary}</p>
                    <div className="pt-4 border-t border-slate-700 grid grid-cols-3 gap-4 text-center">
                      <div>
                        <div className={`text-lg font-bold ${RISK_CONFIG[audit.overallRisk]?.color ?? "text-slate-200"} uppercase`}>{audit.overallRisk}</div>
                        <div className="text-[10px] text-slate-400">Risk Level</div>
                      </div>
                      <div>
                        <div className="text-lg font-bold text-blue-300">{audit.maturityLevel}</div>
                        <div className="text-[10px] text-slate-400">Maturity</div>
                      </div>
                      <div>
                        <div className={`text-lg font-bold ${satisfiedCount > 0 ? "text-emerald-400" : "text-slate-400"}`}>{satisfiedCount}</div>
                        <div className="text-[10px] text-slate-400">Controls Satisfied</div>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-700">
                      <p className="text-[10px] text-slate-500">
                        Framework: {result?.meta.frameworkLabel} · Document: {result?.meta.documentTypeLabel} · Model: {result?.meta.modelLabel}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Session: {result?.sessionId} · Processed: {result?.meta.processedAt}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1 font-mono break-all">
                        Input SHA-256: {result?.meta.inputHash}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer spec note */}
        <div className="mt-10 border-t border-slate-800 pt-6 text-center">
          <p className="text-xs text-slate-500">
            Nucleus Codec SDK v1.0.0 · PCM chain: CHAIN_ROOT_CR → DOC-COMP-CR → DOC-SEAL-CR → COMPLIANCE-CR ·{" "}
            VPS³ architecture (kojie.works · otcomply.com · gpcybersecurity.com) · Guardian Posse™
          </p>
        </div>
      </div>
    </div>
  );
}
