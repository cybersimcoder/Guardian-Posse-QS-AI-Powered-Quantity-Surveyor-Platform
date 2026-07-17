import { useState, useRef } from "react";
import { GraduationCap, FileText, ShieldCheck, ChevronDown, ChevronUp, Download, Loader2, Lock, Zap, ListChecks, AlertTriangle, CheckCircle2, XCircle, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace(/\/kojie-tools\/?$/, "/api-server");

const EDU_DOC_TYPES = [
  { value: "ai-course-material",  label: "AI-Generated Course Material",             sub: "Pre-publish governance receipt" },
  { value: "course-curriculum",   label: "Course Curriculum & Lesson Content",        sub: "Scope, objectives, learning outcomes" },
  { value: "instructor-credential",label: "Instructor Credential & Qualification",    sub: "Certification, licensure, experience" },
  { value: "assessment-result",   label: "Student / Trainee Assessment Result",       sub: "Scores, competency evidence, rubrics" },
  { value: "training-completion", label: "Training Completion Record & Certificate",  sub: "Attendance, hours, passing threshold" },
  { value: "accreditation-doc",   label: "Accreditation & Regulatory Submission",     sub: "FERPA / Title IV / agency filings" },
];

const EDU_FRAMEWORKS = [
  { value: "cmmc-at",       label: "CMMC AT Domain",          sub: "Awareness & Training — AT.L1-3.2.1, AT.L2-3.2.2", clients: "Defense contractors" },
  { value: "dod-8140",      label: "DoD 8140",                sub: "Cyberspace Workforce — role-based training + cert", clients: "DoD / Gov agencies" },
  { value: "ferpa",         label: "FERPA",                   sub: "Student record privacy — 34 CFR Part 99", clients: "K-12 / Higher Ed" },
  { value: "hipaa-training",label: "HIPAA Workforce Training", sub: "45 CFR § 164.530(b) — mandatory annual training", clients: "Healthcare orgs" },
  { value: "title-iv",      label: "Title IV / HEA",          sub: "Federal financial aid — SAP, disbursement rules", clients: "Higher Ed / Title IV" },
  { value: "section-508",   label: "Section 508 / WCAG 2.1",  sub: "Accessible content for federal agency delivery", clients: "Gov / K-12 / Ed tech" },
];

const RISK_CONFIG: Record<string, { color: string; bg: string; icon: React.ReactNode }> = {
  critical: { color: "text-red-400",     bg: "bg-red-950/60 border-red-800",       icon: <XCircle className="w-4 h-4 text-red-400" /> },
  high:     { color: "text-orange-400",  bg: "bg-orange-950/60 border-orange-800", icon: <AlertTriangle className="w-4 h-4 text-orange-400" /> },
  medium:   { color: "text-yellow-400",  bg: "bg-yellow-950/40 border-yellow-800", icon: <AlertTriangle className="w-4 h-4 text-yellow-400" /> },
  low:      { color: "text-blue-400",    bg: "bg-blue-950/40 border-blue-800",     icon: <CheckCircle2 className="w-4 h-4 text-blue-400" /> },
  info:     { color: "text-emerald-400", bg: "bg-emerald-950/40 border-emerald-800", icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" /> },
};

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  satisfied:        { color: "text-emerald-400", label: "Satisfied" },
  partial:          { color: "text-yellow-400",  label: "Partial" },
  missing:          { color: "text-red-400",     label: "Missing" },
  "not-applicable": { color: "text-slate-400",   label: "N/A" },
};

type Finding      = { risk: string; title: string; body: string; remediation: string };
type ControlMap   = { controlId: string; controlTitle: string; status: string; evidence: string };
type Gap          = { controlId: string; gapDescription: string; remediationPriority: string };
type Receipt      = { receiptId: string; mac: string; issuedAt: string; payload: Record<string, unknown>; prevMac?: string };

interface AuditResult {
  overallRisk: string; maturityLevel: string; boardSummary: string;
  controlMappings: ControlMap[]; findings: Finding[]; gaps: Gap[];
}
interface RunResult {
  sessionId: string; audit: AuditResult;
  receipts: { docCompReceipt: Receipt; docSealReceipt: Receipt; complianceReceipt: Receipt };
  meta: { inputHash: string; outputHash: string; modelLabel: string; processedAt: string; frameworkLabel: string; documentTypeLabel: string };
}

function ReceiptCard({ r, idx }: { r: Receipt; idx: number }) {
  const [open, setOpen] = useState(false);
  const labels = ["DOC-COMP-CR", "DOC-SEAL-CR", "COMPLIANCE-CR"];
  return (
    <div className="border border-slate-700 rounded-lg overflow-hidden">
      <button className="w-full flex items-center justify-between px-4 py-3 bg-slate-800/50 hover:bg-slate-700/50 transition-colors text-left" onClick={() => setOpen(o => !o)}>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-violet-400 bg-violet-950/60 border border-violet-800 px-2 py-0.5 rounded">{labels[idx]}</span>
          <span className="text-slate-300 text-sm">{r.issuedAt}</span>
          {idx > 0 && <span className="text-slate-500 text-xs">← chained</span>}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      {open && (
        <div className="px-4 py-3 bg-slate-900/40 space-y-2 text-xs font-mono">
          <div><span className="text-slate-400">MAC: </span><span className="text-violet-300 break-all">{r.mac}</span></div>
          {r.prevMac && <div><span className="text-slate-400">prevMAC: </span><span className="text-slate-300 break-all">{r.prevMac}</span></div>}
          <div className="text-slate-400 pt-1">Payload:</div>
          <pre className="text-slate-300 whitespace-pre-wrap bg-slate-950/60 rounded p-2 max-h-40 overflow-auto">{JSON.stringify(r.payload, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}

export default function AuthentiaadAudit() {
  const [docText, setDocText]     = useState("");
  const [docType, setDocType]     = useState("ai-course-material");
  const [framework, setFramework] = useState("cmmc-at");
  const [loading, setLoading]     = useState<"session" | "process" | null>(null);
  const [result, setResult]       = useState<RunResult | null>(null);
  const [error, setError]         = useState<string | null>(null);
  const [tab, setTab]             = useState<"findings" | "gaps" | "controls" | "board">("findings");
  const [showSpec, setShowSpec]   = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function runAudit() {
    if (docText.trim().length < 20) { setError("Paste at least 20 characters of content to audit."); return; }
    setError(null); setResult(null);

    setLoading("session");
    let sessionId: string;
    try {
      const r = await fetch(`${API_BASE}/api/sdk/session/init`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ framework, documentType: docType, operatorId: "authentiaad-ui" }),
      });
      if (!r.ok) throw new Error(`Session init ${r.status}`);
      sessionId = (await r.json()).sessionId;
    } catch (e) { setError(e instanceof Error ? e.message : "Session init failed"); setLoading(null); return; }

    setLoading("process");
    try {
      const r = await fetch(`${API_BASE}/api/sdk/document/process`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, documentText: docText, documentType: docType, framework }),
      });
      if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error((b as { error?: string }).error ?? `Process ${r.status}`); }
      setResult(await r.json()); setTab("findings");
    } catch (e) { setError(e instanceof Error ? e.message : "Process failed"); }
    finally { setLoading(null); }
  }

  function downloadBundle() {
    if (!result) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
    a.download = `edu-audit-${result.sessionId.slice(0, 8)}.json`;
    a.click();
  }

  const audit = result?.audit;
  const critHigh      = (audit?.findings?.filter(f => f.risk === "critical" || f.risk === "high").length ?? 0);
  const immediateGaps = (audit?.gaps?.filter(g => g.remediationPriority === "immediate").length ?? 0);
  const satisfied     = (audit?.controlMappings?.filter(c => c.status === "satisfied").length ?? 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950/20 to-slate-950 text-slate-100">
      <div className="max-w-6xl mx-auto px-4 py-10">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-violet-950/60 border border-violet-800">
              <GraduationCap className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-white tracking-tight">AuthentiAAD Education Governance</h1>
                <a href="https://authentiaad.com" target="_blank" rel="noopener noreferrer"
                   className="text-violet-400 hover:text-violet-300">
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
              <p className="text-slate-400 text-sm">VPS² — authentiaad.com ↔ kojie.works · AI-governed education document audit · PCM receipt chain</p>
            </div>
          </div>

          {/* VPS² topology badge strip */}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <div className="flex items-center gap-1.5 bg-violet-950/50 border border-violet-800 rounded-full px-3 py-1 text-xs text-violet-300 font-semibold">
              <span className="w-2 h-2 rounded-full bg-violet-400 inline-block" />
              VPS(PT) authentiaad.com
            </div>
            <span className="text-slate-500 text-xs">↔</span>
            <div className="flex items-center gap-1.5 bg-emerald-950/50 border border-emerald-800 rounded-full px-3 py-1 text-xs text-emerald-300 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
              VPS(IN) kojie.works engine
            </div>
            <span className="text-slate-500 text-xs">↔</span>
            <div className="flex items-center gap-1.5 bg-red-950/50 border border-red-800 rounded-full px-3 py-1 text-xs text-red-300 font-semibold">
              <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />
              VPS(CO) gpcybersecurity.com
            </div>
          </div>

          {/* Client vertical tags */}
          <div className="flex flex-wrap gap-2 mt-3">
            {["Defense / CMMC AT", "DoD 8140", "Healthcare HIPAA", "K-12 / Higher Ed", "Gov agencies", "OT/ICS training"].map(t => (
              <span key={t} className="text-[11px] border border-slate-700 text-slate-400 px-2.5 py-0.5 rounded-full">{t}</span>
            ))}
          </div>
        </div>

        {/* VPS² Integration Spec accordion */}
        <div className="mb-6 border border-violet-800/50 rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-5 py-4 bg-violet-950/30 hover:bg-violet-950/50 transition-colors text-left"
            onClick={() => setShowSpec(s => !s)}
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-violet-400" />
              <span className="text-sm font-semibold text-violet-200">VPS² Integration Spec — How authentiaad.com Connects</span>
            </div>
            {showSpec ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>
          {showSpec && (
            <div className="px-5 py-4 bg-slate-900/50 space-y-5 text-sm">
              <p className="text-slate-300">authentiaad.com acts as <strong className="text-violet-300">VPS(PT)</strong> — the pass-through node. It sends governed documents to the kojie.works engine (VPS(IN)) via two API calls, receives a sealed PCM receipt chain back, and stores the receipts alongside the education record. No raw student data leaves the platform — only the document text and a session token transit the link.</p>

              <div className="space-y-3">
                <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
                  <p className="text-xs font-semibold text-violet-300 mb-2">STEP 1 — Initialize a governed session</p>
                  <pre className="text-xs text-slate-300 overflow-auto">{`POST https://kojie.works/api/sdk/session/init
Authorization: Bearer <KOJIE_SDK_API_KEY>
Content-Type: application/json

{
  "operatorId": "authentiaad-prod",
  "framework":  "cmmc-at",          // or ferpa / dod-8140 / hipaa-training etc.
  "documentType": "training-completion"
}

→ { sessionId, chainRootReceipt }   // store chainRootReceipt with your record`}</pre>
                </div>

                <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
                  <p className="text-xs font-semibold text-violet-300 mb-2">STEP 2 — Submit document for AI governance</p>
                  <pre className="text-xs text-slate-300 overflow-auto">{`POST https://kojie.works/api/sdk/document/process
Authorization: Bearer <KOJIE_SDK_API_KEY>
Content-Type: application/json

{
  "sessionId":    "<from step 1>",
  "documentType": "training-completion",
  "framework":    "cmmc-at",
  "documentText": "<extracted text from your LMS record>"
}

→ {
    audit: { overallRisk, maturityLevel, boardSummary,
             findings, gaps, controlMappings },
    receipts: { docCompReceipt, docSealReceipt, complianceReceipt },
    meta: { inputHash, outputHash, modelLabel, processedAt }
  }`}</pre>
                </div>

                <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
                  <p className="text-xs font-semibold text-violet-300 mb-2">STEP 3 — Store receipts & surface compliance badge</p>
                  <pre className="text-xs text-slate-300 overflow-auto">{`// Store in authentiaad DB alongside the education record:
{
  "recordId":          "<your internal LMS record ID>",
  "governedAt":        complianceReceipt.issuedAt,
  "framework":         "cmmc-at",
  "overallRisk":       audit.overallRisk,
  "maturityLevel":     audit.maturityLevel,
  "chainRootMac":      chainRootReceipt.mac,
  "complianceMac":     complianceReceipt.mac,
  "inputHash":         meta.inputHash,
  "auditBundleJson":   JSON.stringify(fullResult)
}

// Surface to learner / employer / auditor:
// - Compliance badge (maturity level + framework)
// - "Download governed audit bundle" link
// - SHA-256 input hash for independent verification`}</pre>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {[
                    { title: "Supported Frameworks", items: ["CMMC AT Domain", "DoD 8140", "FERPA", "HIPAA Training", "Title IV / HEA", "Section 508"] },
                    { title: "Supported Doc Types",  items: ["AI-Generated Course Material", "Curriculum & Lessons", "Instructor Credentials", "Assessment Results", "Training Completion", "Accreditation Docs"] },
                    { title: "Receipt Chain",        items: ["CHAIN_ROOT_CR (session)", "DOC-COMP-CR (input hash)", "DOC-SEAL-CR (AI output)", "COMPLIANCE-CR (posture)", "Offline-verifiable", "HMAC-SHA256 keyed"] },
                  ].map(col => (
                    <div key={col.title} className="bg-slate-900/50 rounded-lg p-3">
                      <p className="text-xs font-semibold text-slate-300 mb-2">{col.title}</p>
                      <ul className="space-y-1">{col.items.map(i => <li key={i} className="text-xs text-slate-400 flex items-start gap-1.5"><span className="text-violet-500 mt-0.5">•</span>{i}</li>)}</ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* Left: Input panel */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400" /> Education Document
              </h2>

              {/* Doc Type */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Document Type</label>
                <div className="space-y-1.5">
                  {EDU_DOC_TYPES.map(t => (
                    <button key={t.value} onClick={() => setDocType(t.value)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                        docType === t.value
                          ? "border-violet-600 bg-violet-950/50 text-white"
                          : "border-slate-700 bg-slate-800/40 text-slate-300 hover:border-slate-500"
                      }`}>
                      <div className="text-xs font-semibold">{t.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{t.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Framework */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Compliance Framework</label>
                <div className="space-y-1.5">
                  {EDU_FRAMEWORKS.map(f => (
                    <button key={f.value} onClick={() => setFramework(f.value)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                        framework === f.value
                          ? "border-violet-600 bg-violet-950/50 text-white"
                          : "border-slate-700 bg-slate-800/40 text-slate-300 hover:border-slate-500"
                      }`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{f.label}</span>
                        <span className="text-[9px] text-slate-500">{f.clients}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{f.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Document text + results */}
          <div className="lg:col-span-3 space-y-4">
            {/* Text input */}
            <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Document Content</label>
                <button onClick={() => fileRef.current?.click()}
                  className="text-[10px] text-blue-400 hover:text-blue-300 border border-blue-800 rounded px-2 py-0.5">
                  Load file
                </button>
              </div>
              <input ref={fileRef} type="file" accept=".txt,.md,.csv,.log" className="hidden" onChange={e => {
                const f = e.target.files?.[0]; if (!f) return;
                const r = new FileReader(); r.onload = ev => setDocText(String(ev.target?.result ?? "")); r.readAsText(f);
              }} />
              <textarea value={docText} onChange={e => setDocText(e.target.value)}
                placeholder="Paste course content, training record, instructor credential, assessment result, or accreditation document text here…"
                rows={10}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-violet-600 resize-none font-mono leading-relaxed" />
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-slate-500">{docText.length.toLocaleString()} characters</p>
                <button onClick={runAudit} disabled={!!loading}
                  className="flex items-center gap-2 bg-violet-700 hover:bg-violet-600 disabled:bg-slate-700 disabled:text-slate-400 text-white font-semibold px-5 py-2 rounded-lg transition-colors text-sm">
                  {loading ? <><Loader2 className="w-4 h-4 animate-spin" />{loading === "session" ? "Starting…" : "Auditing…"}</> : <><Zap className="w-4 h-4" />Run Governed Audit</>}
                </button>
              </div>
              {error && <div className="bg-red-950/60 border border-red-800 rounded-lg px-3 py-2.5 text-sm text-red-300">{error}</div>}
            </div>

            {/* Results */}
            {!result && !loading && (
              <div className="flex items-center justify-center py-16 border border-slate-800 rounded-xl">
                <div className="text-center space-y-2">
                  <ListChecks className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-slate-400 text-sm">Audit results appear here</p>
                  <p className="text-slate-500 text-xs max-w-xs mx-auto">Each result is sealed with a HMAC-SHA256 PCM receipt chain — verifiable offline by authentiaad.com or any auditor.</p>
                </div>
              </div>
            )}
            {loading && (
              <div className="flex items-center justify-center py-16 border border-slate-800 rounded-xl">
                <div className="text-center space-y-2">
                  <Loader2 className="w-8 h-8 text-violet-400 animate-spin mx-auto" />
                  <p className="text-slate-300 text-sm">{loading === "session" ? "Initializing governed session…" : "AI auditor reviewing education document…"}</p>
                </div>
              </div>
            )}

            {audit && (
              <div className="space-y-4">
                {/* Scorecards */}
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: "Risk", value: audit.overallRisk?.toUpperCase(), color: RISK_CONFIG[audit.overallRisk]?.color ?? "text-slate-200", bg: RISK_CONFIG[audit.overallRisk]?.bg ?? "bg-slate-800 border-slate-700" },
                    { label: "Maturity", value: audit.maturityLevel, color: "text-violet-300", bg: "bg-violet-950/40 border-violet-800" },
                    { label: "Crit/High", value: String(critHigh), color: critHigh > 0 ? "text-red-400" : "text-slate-300", bg: critHigh > 0 ? "bg-red-950/40 border-red-800" : "bg-slate-800/40 border-slate-700" },
                    { label: "Gaps", value: String(audit.gaps?.length ?? 0), color: immediateGaps > 0 ? "text-orange-400" : "text-slate-300", bg: immediateGaps > 0 ? "bg-orange-950/40 border-orange-800" : "bg-slate-800/40 border-slate-700" },
                  ].map(c => (
                    <div key={c.label} className={`rounded-xl p-3 border text-center ${c.bg}`}>
                      <div className={`text-lg font-bold ${c.color}`}>{c.value}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{c.label}</div>
                    </div>
                  ))}
                </div>

                {/* Tabs */}
                <div className="flex gap-1 bg-slate-900/50 border border-slate-700 rounded-xl p-1">
                  {(["findings","gaps","controls","board"] as const).map(t => (
                    <button key={t} onClick={() => setTab(t)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors capitalize ${tab === t ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"}`}>
                      {t === "controls" ? `Controls (${satisfied}✓)` : t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>

                {/* Findings */}
                {tab === "findings" && (
                  <div className="space-y-3">
                    {audit.findings?.length === 0 && <p className="text-slate-400 text-sm text-center py-6">No findings returned.</p>}
                    {audit.findings?.map((f, i) => {
                      const c = RISK_CONFIG[f.risk] ?? RISK_CONFIG.info;
                      return (
                        <div key={i} className={`border rounded-xl p-4 ${c.bg}`}>
                          <div className="flex items-center gap-2 mb-2">{c.icon}<span className={`text-xs font-bold uppercase ${c.color}`}>{f.risk}</span><span className="text-slate-200 text-sm font-semibold">{f.title}</span></div>
                          <p className="text-slate-300 text-sm leading-relaxed">{f.body}</p>
                          {f.remediation && <div className="mt-3 pt-3 border-t border-slate-700/50"><p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Remediation</p><p className="text-slate-300 text-xs leading-relaxed">{f.remediation}</p></div>}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Gaps */}
                {tab === "gaps" && (
                  <div className="space-y-3">
                    {audit.gaps?.length === 0 && <p className="text-slate-400 text-sm text-center py-6">No gaps — document appears complete for this framework.</p>}
                    {audit.gaps?.map((g, i) => (
                      <div key={i} className="border border-slate-700 bg-slate-800/40 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-mono text-xs text-violet-300 bg-violet-950/50 border border-violet-800 px-2 py-0.5 rounded">{g.controlId}</span>
                          <span className={`text-xs font-semibold capitalize ${g.remediationPriority === "immediate" ? "text-red-400" : g.remediationPriority === "short-term" ? "text-yellow-400" : "text-blue-400"}`}>{g.remediationPriority?.replace("-"," ")}</span>
                        </div>
                        <p className="text-slate-300 text-sm leading-relaxed">{g.gapDescription}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Controls */}
                {tab === "controls" && (
                  <div className="space-y-2">
                    {audit.controlMappings?.length === 0 && <p className="text-slate-400 text-sm text-center py-6">No control mappings returned.</p>}
                    {audit.controlMappings?.map((c, i) => {
                      const st = STATUS_CONFIG[c.status] ?? { color: "text-slate-400", label: c.status };
                      return (
                        <div key={i} className="border border-slate-700 bg-slate-800/30 rounded-lg px-4 py-3">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono text-xs text-violet-300">{c.controlId}</span>
                            <span className={`text-xs font-semibold ${st.color}`}>{st.label}</span>
                          </div>
                          <p className="text-slate-300 text-xs font-semibold">{c.controlTitle}</p>
                          <p className="text-slate-400 text-xs mt-1 leading-relaxed">{c.evidence}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Board */}
                {tab === "board" && (
                  <div className="border border-slate-700 bg-slate-800/40 rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-violet-400" /><h3 className="text-sm font-semibold text-white">Board / Executive Summary</h3></div>
                      <button onClick={downloadBundle} className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 border border-blue-800 rounded px-2.5 py-1">
                        <Download className="w-3.5 h-3.5" /> Audit Bundle
                      </button>
                    </div>
                    <p className="text-slate-200 text-sm leading-relaxed">{audit.boardSummary}</p>
                    <div className="pt-4 border-t border-slate-700 grid grid-cols-3 gap-4 text-center">
                      <div><div className={`text-lg font-bold uppercase ${RISK_CONFIG[audit.overallRisk]?.color ?? "text-slate-200"}`}>{audit.overallRisk}</div><div className="text-[10px] text-slate-400">Risk Level</div></div>
                      <div><div className="text-lg font-bold text-violet-300">{audit.maturityLevel}</div><div className="text-[10px] text-slate-400">Maturity</div></div>
                      <div><div className={`text-lg font-bold ${satisfied > 0 ? "text-emerald-400" : "text-slate-400"}`}>{satisfied}</div><div className="text-[10px] text-slate-400">Controls Satisfied</div></div>
                    </div>
                    <div className="pt-3 border-t border-slate-700 text-[10px] text-slate-500 space-y-1">
                      <p>Framework: {result?.meta.frameworkLabel} · Type: {result?.meta.documentTypeLabel}</p>
                      <p>Session: {result?.sessionId} · Model: {result?.meta.modelLabel} · {result?.meta.processedAt}</p>
                      <p className="font-mono break-all">Input SHA-256: {result?.meta.inputHash}</p>
                    </div>
                  </div>
                )}

                {/* Receipt chain */}
                <div className="bg-slate-900/60 border border-slate-700 rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-slate-300 uppercase tracking-wide flex items-center gap-2"><Lock className="w-3.5 h-3.5 text-violet-400" /> PCM Receipt Chain</p>
                  {[result!.receipts.docCompReceipt, result!.receipts.docSealReceipt, result!.receipts.complianceReceipt].map((r, i) => (
                    <ReceiptCard key={r.receiptId} r={r} idx={i} />
                  ))}
                  <p className="text-[10px] text-slate-500 font-mono">Session: {result?.sessionId}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-10 border-t border-slate-800 pt-6 text-center">
          <p className="text-xs text-slate-500">
            AuthentiAAD Education Governance · VPS² (authentiaad.com ↔ kojie.works) · PCM chain: CHAIN_ROOT_CR → DOC-COMP-CR → DOC-SEAL-CR → COMPLIANCE-CR · Guardian Posse™ Nucleus Codec SDK v1.0.0
          </p>
        </div>
      </div>
    </div>
  );
}
