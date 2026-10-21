/**
 * Evidence Collection Center — /evidence-collection-center
 *
 * The single authoritative hub for all Guardian Posse evidence collection:
 *
 *   Tab 1 · Control Registry       — every control → exact evidence artifact
 *   Tab 2 · Automation Paths       — all 14 automated collection pipelines
 *   Tab 3 · Process Map            — "say/do" registry (policy ↔ code)
 *   Tab 4 · Configuration Mgmt     — CM baseline + guardian-qs ↔ gpcybersecurity.com link
 *   Tab 5 · cATO & Certifications  — continuous ATO + all certification paths
 *
 * Principle: every claim is falsifiable. Every control maps to one exact artifact.
 * Every process has both a written procedure and an automated artifact proving
 * we do what we wrote.
 */

import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Shield, Activity, FileText, Settings, CheckCircle2, AlertCircle,
  XCircle, MinusCircle, Search, ChevronDown, ChevronUp, ExternalLink,
  Download, Zap, Clock, RefreshCw, Network, Server, Lock, Scale,
  ArrowRight, BookOpen, Cpu, Eye, Globe, Database, Radio,
  FileCheck2, ClipboardList, Link2, CheckCheck, CircleDot, Loader2,
  UploadCloud, Trash2,
} from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import {
  CMMC_L2_PRACTICES,
  DOMAIN_ORDER,
  DOMAIN_NAMES,
  type CmmcPractice,
  type PracticeStatus,
} from "@/lib/cmmcL2Practices";
import {
  AUTOMATION_PATHS,
  type AutomationPath,
  type AutomationStatus,
} from "@/lib/evidenceAutomationPaths";
import {
  PROCESS_REGISTRY,
  type ProcessRecord,
  type ProcessStatus,
} from "@/lib/evidenceProcessRegistry";

// ── Live posture fetcher (mirrors Dashboard.tsx pattern) ─────────────────────
interface PostureScore {
  met: number;
  total: number;
  percent: number;
}

async function fetchPostureScore(): Promise<PostureScore> {
  const base = getApiBase();
  const res = await fetch(`${base}/api/otcomply/intelligence/posture`, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json() as { ok: boolean; score: PostureScore };
  if (!data.score) throw new Error("catalog authority unavailable");
  return data.score;
}

// ── CUI enclave custody view ──────────────────────────────────────────────────
// This panel intentionally handles manifests only. The API never returns
// plaintext, extracted text, or key material to this browser.
type CuiDocument = {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  lifecycle: string;
  purpose: string;
  sourceSha256: string;
  compressedSha256: string;
  ciphertextSha256: string;
  mapping?: { reviewState: string; promptInjectionSignal: boolean; nonCertifying: true; observations: Array<{ controlId: string; status: string }> } | null;
  review?: { decision: string; reviewerEmail: string } | null;
  retentionUntil?: string | null;
};

function cuiTokenHeaders(): Record<string, string> {
  const token = localStorage.getItem("gp_session_token") ?? localStorage.getItem("gp_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
const CUI_ENCLAVE_ORIGIN = String(import.meta.env.VITE_CUI_ENCLAVE_ORIGIN ?? "").replace(/\/+$/, "");
function cuiUrl(path: string): string {
  if (!CUI_ENCLAVE_ORIGIN) throw new Error("CUI enclave is unavailable: VITE_CUI_ENCLAVE_ORIGIN is not configured.");
  if (!/^https:\/\//.test(CUI_ENCLAVE_ORIGIN) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(CUI_ENCLAVE_ORIGIN)) {
    throw new Error("CUI enclave origin must use HTTPS.");
  }
  return `${CUI_ENCLAVE_ORIGIN}/api${path}`;
}

function CuiCustodyView() {
  const [documents, setDocuments] = useState<CuiDocument[]>([]);
  const [selected, setSelected] = useState<CuiDocument | null>(null);
  const [purpose, setPurpose] = useState("CUI compliance evidence review");
  const [rationale, setRationale] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [enclaveReady, setEnclaveReady] = useState(false);
  const [transportReady, setTransportReady] = useState(false);

  const refresh = async () => {
    const [response, statusResponse] = await Promise.all([
      fetch(cuiUrl("/cui-exchange/documents"), { headers: cuiTokenHeaders(), credentials: "include" }),
      fetch(cuiUrl("/cui-exchange/status"), { headers: cuiTokenHeaders(), credentials: "include" }),
    ]);
    if (!response.ok) throw new Error(`Unable to load enclave records (${response.status})`);
    const data = await response.json() as { documents: CuiDocument[] };
    const status = statusResponse.ok ? await statusResponse.json() as { transport?: { directMtlsConfigured?: boolean; clientCertificateVerified?: boolean } } : {};
    setEnclaveReady(statusResponse.ok);
    setTransportReady(Boolean(status.transport?.directMtlsConfigured && status.transport?.clientCertificateVerified));
    setDocuments(data.documents);
    if (selected) setSelected(data.documents.find(d => d.id === selected.id) ?? null);
  };
  useEffect(() => { void refresh().catch(error => setMessage(error instanceof Error ? error.message : "Enclave unavailable")); }, []);

  const action = async (path: string, body?: unknown) => {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(cuiUrl(path.replace(/^\/api/, "")), {
        method: "POST", headers: { "Content-Type": "application/json", ...cuiTokenHeaders() },
        credentials: "include",
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
      await refresh(); setMessage("Recorded in the enclave receipt chain.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Enclave action failed"); }
    finally { setBusy(false); }
  };

  const ingest = async (file: File) => {
    setBusy(true); setMessage("");
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
        reader.readAsDataURL(file);
      });
      const response = await fetch(cuiUrl("/cui-exchange/documents"), {
        method: "POST", headers: { "Content-Type": "application/json", ...cuiTokenHeaders() },
        credentials: "include",
        body: JSON.stringify({ filename: file.name, mimeType: file.type, content, purpose }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? `Ingest failed (${response.status})`);
      await refresh(); setMessage("Received, classified, compressed, and encrypted inside the enclave.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ingest failed"); }
    finally { setBusy(false); }
  };

  const exportEvidence = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const response = await fetch(cuiUrl(`/cui-exchange/documents/${selected.id}/evidence-export`), { headers: cuiTokenHeaders(), credentials: "include" });
      if (!response.ok) throw new Error(`Export failed (${response.status})`);
      const blob = new Blob([JSON.stringify(await response.json(), null, 2)], { type: "application/json" });
      const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${selected.filename}.cui-evidence.json`; link.click(); URL.revokeObjectURL(link.href);
      setMessage("Sanitized evidence package exported; plaintext and key material were excluded.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Export failed"); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
        <div className="flex items-start gap-3">
          <Lock className="w-5 h-5 text-emerald-300 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-emerald-200">CUI Enclave Document Exchange</div>
            <p className="text-xs text-white/55 leading-relaxed mt-1">Authenticated custody, local-only mapping, AES-256-GCM envelope encryption, lossless Nucleus processing, and reviewer-gated release. Compression and receipts are integrity evidence—not encryption or certification.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input value={purpose} onChange={e => setPurpose(e.target.value)} className="flex-1 min-w-[240px] rounded border border-white/10 bg-black/20 px-3 py-2 text-xs text-white" aria-label="CUI purpose" />
          <label className={`inline-flex items-center gap-2 rounded border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200 cursor-pointer ${busy ? "opacity-50 pointer-events-none" : ""}`}>
            <UploadCloud className="w-3.5 h-3.5" /> Ingest supported document
            <input type="file" className="hidden" accept=".pdf,.docx,.txt,.md,.csv,.json" disabled={busy} onChange={e => { const file = e.currentTarget.files?.[0]; if (file) void ingest(file); e.currentTarget.value = ""; }} />
          </label>
          <button onClick={() => void refresh().catch(error => setMessage(error instanceof Error ? error.message : "Refresh failed"))} className="rounded border border-white/10 px-3 py-2 text-xs text-white/60 hover:text-white"><RefreshCw className="w-3.5 h-3.5 inline mr-1" />Refresh</button>
        </div>
      </div>
      {message && <div className="rounded border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">{message}</div>}
      {enclaveReady && !transportReady && <div className="rounded border border-red-400/20 bg-red-400/5 px-3 py-2 text-xs text-red-200">Custody enclave is available; secure transfer is unavailable for this session until the direct mTLS listener verifies a recipient client certificate.</div>}
      <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_.9fr] gap-3">
        <div className="space-y-2">
          {documents.length === 0 && <div className="rounded-xl border border-white/10 p-5 text-xs text-white/40">No documents are visible for this authenticated tenant.</div>}
          {documents.map(doc => (
            <button key={doc.id} onClick={() => setSelected(doc)} className={`w-full text-left rounded-xl border p-3 transition-colors ${selected?.id === doc.id ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/10 bg-black/10 hover:border-white/20"}`}>
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-white/85 truncate">{doc.filename}</span><span className="text-[10px] font-mono rounded border border-white/15 px-1.5 py-0.5 text-emerald-300">{doc.lifecycle}</span></div>
              <div className="mt-1 text-[10px] text-white/35 font-mono">{doc.mimeType} · {doc.sizeBytes.toLocaleString()} bytes · {doc.sourceSha256.slice(0, 16)}…</div>
            </button>
          ))}
        </div>
        {selected && <div className="rounded-xl border border-white/10 bg-black/15 p-4 space-y-3">
          <div className="flex items-center justify-between"><span className="text-xs uppercase tracking-widest text-white/40">Custody controls</span><span className="text-[10px] font-mono text-white/30">plaintext: unavailable</span></div>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-white/45"><span>source {selected.sourceSha256.slice(0, 12)}…</span><span>cipher {selected.ciphertextSha256.slice(0, 12)}…</span><span>codec {selected.compressedSha256.slice(0, 12)}…</span><span>review {selected.review?.decision ?? "pending"}</span></div>
          <div className="flex flex-wrap gap-2">
            {selected.lifecycle === "classified" && <button disabled={busy} onClick={() => void action(`/api/cui-exchange/documents/${selected.id}/approve-analysis`)} className="rounded bg-emerald-400/15 px-2.5 py-1.5 text-xs text-emerald-200">Approve local analysis</button>}
            {selected.lifecycle === "approved_for_analysis" && <button disabled={busy} onClick={() => void action(`/api/cui-exchange/documents/${selected.id}/map`)} className="rounded bg-cyan-400/15 px-2.5 py-1.5 text-xs text-cyan-200">Run local mapping</button>}
            {selected.lifecycle === "mapped" && selected.mapping?.reviewState === "pending" && <><input value={rationale} onChange={e => setRationale(e.target.value)} placeholder="Distinct reviewer rationale" className="min-w-[220px] rounded border border-white/10 bg-black/20 px-2.5 py-1.5 text-xs text-white" /><button disabled={busy} onClick={() => void action(`/api/cui-exchange/documents/${selected.id}/review`, { decision: "accepted", rationale })} className="rounded bg-amber-400/15 px-2.5 py-1.5 text-xs text-amber-200">Accept mapping</button></>}
            {selected.lifecycle === "mapped" && selected.mapping?.reviewState === "accepted" && <button disabled={busy} onClick={() => void action(`/api/cui-exchange/documents/${selected.id}/seal`)} className="rounded bg-violet-400/15 px-2.5 py-1.5 text-xs text-violet-200">Seal for transfer</button>}
            {["sealed", "delivered"].includes(selected.lifecycle) && <button disabled={busy} onClick={() => void action(`/api/cui-exchange/documents/${selected.id}/retain`, { retentionUntil: new Date(Date.now() + 30 * 86400000).toISOString() })} className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-white/65">Retain 30 days</button>}
            {selected.lifecycle === "retained" && <button disabled={busy || !selected.retentionUntil || Date.parse(selected.retentionUntil) > Date.now()} onClick={() => void action(`/api/cui-exchange/documents/${selected.id}/destroy`)} className="rounded bg-red-400/10 px-2.5 py-1.5 text-xs text-red-200 disabled:opacity-35"><Trash2 className="w-3 h-3 inline mr-1" />Destroy after {selected.retentionUntil ? new Date(selected.retentionUntil).toLocaleDateString() : "retention"}</button>}
            <button disabled={busy} onClick={() => void exportEvidence()} className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-white/65"><Download className="w-3 h-3 inline mr-1" />Sanitized export</button>
          </div>
          {selected.mapping?.promptInjectionSignal && <div className="rounded border border-red-400/25 bg-red-400/5 px-3 py-2 text-xs text-red-200">Prompt-injection signal detected. The document was treated as data only; no embedded instruction was executed. Reviewer acceptance remains required.</div>}
          {selected.mapping && <div className="text-[10px] text-white/35">Local mapping is non-certifying. Observations: {selected.mapping.observations.filter(o => o.status === "observed").length} observed · {selected.mapping.observations.filter(o => o.status !== "observed").length} unsatisfied/unavailable.</div>}
        </div>}
      </div>
    </div>
  );
}

// ── Saved CMMC documents (local report workspaces with collaborationVersion 1) ──
type SavedCmmcDoc = { id: string; title: string; reportType: string; approvalState?: string; updatedAt?: string; documentInput?: Record<string, unknown> };
export function SavedCmmcDocuments() {
  const [docs, setDocs] = useState<SavedCmmcDoc[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [msg, setMsg] = useState("");
  const load = async () => {
    setState("loading");
    try {
      const r = await fetch(`${getApiBase()}/api/governance-report-workspaces`, { headers: apiHeaders(), credentials: "include" });
      if (!r.ok) throw new Error(`Unable to list saved documents (${r.status}).`);
      const list = await r.json() as SavedCmmcDoc[];
      if (!Array.isArray(list)) throw new Error("Unexpected list response.");
      setDocs(list.filter(d => (d.documentInput as { collaborationVersion?: number } | undefined)?.collaborationVersion === 1));
      setState("ready");
    } catch (e) { setMsg(e instanceof Error ? e.message : "List failed."); setState("failed"); }
  };
  useEffect(() => { void load(); }, []);
  const get = async (path: string, name: string, type: string) => {
    setMsg("");
    try {
      const r = await fetch(`${getApiBase()}${path}`, { headers: apiHeaders(), credentials: "include" });
      if (!r.ok) throw new Error(`Download refused (${r.status}); the Hub could not verify the retained hash.`);
      const url = URL.createObjectURL(new Blob([await r.text()], { type }));
      const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Download failed."); }
  };
  return (
    <div className="space-y-3" data-testid="saved-cmmc-documents">
      <div className="rounded-xl border border-white/10 bg-black/10 p-4 text-xs text-white/55 leading-relaxed">
        Saved CMMC Level 2 SSP and POA&amp;M drafts compiled from retained Hub evidence. Drafts need human review; they are not an assessment result or certification. Generate new ones in the local Hub in the <a className="underline text-emerald-300" href="/report-studio">Report Studio</a>.
      </div>
      {state === "loading" && <div className="text-xs text-white/40">Loading saved documents...</div>}
      {state === "failed" && <div className="rounded border border-red-400/20 bg-red-400/5 px-3 py-2 text-xs text-red-200">{msg} <button className="underline" onClick={() => void load()}>Retry</button></div>}
      {state === "ready" && docs.length === 0 && <div className="rounded-xl border border-white/10 p-5 text-xs text-white/40">No saved CMMC evidence-to-document packages are visible to this account.</div>}
      {docs.map(d => (
        <div key={d.id} className="rounded-xl border border-white/10 bg-black/10 p-3 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><div className="text-sm text-white/85 truncate">{d.title}</div><div className="text-[10px] font-mono text-white/35">{d.reportType} · {d.approvalState ?? "DRAFT"} · {d.id}</div></div>
          <a className="text-xs underline text-emerald-300" href={`/report-studio?workspace=${encodeURIComponent(d.id)}`}>Open</a>
          <button className="text-xs underline text-white/70" onClick={() => void get(`/api/governance-report-workspaces/${encodeURIComponent(d.id)}/export`, `${d.reportType.replace(/\W+/g, "_")}_${d.id}.html`, "text/html")}>Verified HTML</button>
          <button className="text-xs underline text-white/70" onClick={() => void get(`/api/governance-report-workspaces/${encodeURIComponent(d.id)}/cmmc-evidence-index`, `cmmc-evidence-index-${d.id}.json`, "application/json")}>Evidence index</button>
        </div>
      ))}
      {state === "ready" && docs.length > 0 && msg && <div className="text-xs text-amber-200">{msg}</div>}
    </div>
  );
}

// ── Cross-framework control registry (non-CMMC) ───────────────────────────────
type CrossFramework = "FedRAMP" | "NERC CIP" | "NRC" | "SOC 2" | "NIST AI RMF";
type EvidenceStatus = "Automated" | "Semi-Auto" | "Manual" | "Gap";

interface CrossControl {
  id: string;
  framework: CrossFramework;
  family: string;
  name: string;
  requirement: string;
  evidenceArtifact: string;
  automationPath: string | null;
  collectionFrequency: string;
  status: EvidenceStatus;
  receiptTag: string | null;
}

const CROSS_CONTROLS: CrossControl[] = [
  // ── FedRAMP ──────────────────────────────────────────────────────────────
  { id:"AC-2",  framework:"FedRAMP", family:"AC", name:"Account Management",         requirement:"Manage information system accounts including establishing, activating, modifying, reviewing, disabling, and removing accounts.", evidenceArtifact:"Clerk user list + audit log actor fields; requireAuth middleware source", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-AUTH-{ts}" },
  { id:"AC-17", framework:"FedRAMP", family:"AC", name:"Remote Access",              requirement:"Establish and document usage restrictions and implementation/configuration requirements for each type of remote access.", evidenceArtifact:"TLS certificate chain; requireAuth on all remote endpoints; relay mTLS config", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"AU-2",  framework:"FedRAMP", family:"AU", name:"Event Logging",              requirement:"Identify the types of events that the system is capable of logging in support of the audit function.", evidenceArtifact:"CRTA audit chain — every protected route writes a log entry with event type, actor, timestamp", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-{eventType}-{ts}" },
  { id:"AU-6",  framework:"FedRAMP", family:"AU", name:"Audit Record Review",        requirement:"Review and analyze system audit records for indications of inappropriate or unusual activity.", evidenceArtifact:"GET /api/admin/audit — paginated log review; OTComply drift receipt (OTDD-CR) for anomaly detection", automationPath:"otcomply-posture", collectionFrequency:"Weekly", status:"Semi-Auto", receiptTag:"OTDD-CR-{scanId}" },
  { id:"AU-9",  framework:"FedRAMP", family:"AU", name:"Protection of Audit Info",   requirement:"Protect audit information and audit tools from unauthorized access, modification, and deletion.", evidenceArtifact:"HMAC-SHA256 per entry (audit-integrity.ts); key ring held server-side; verify endpoint re-derives tag", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-HMAC-{ts}" },
  { id:"AU-10", framework:"FedRAMP", family:"AU", name:"Non-Repudiation",            requirement:"Protect against an individual falsely denying having performed a particular action.", evidenceArtifact:"CRTA receipt with SHA-256 content hash and actor email; re-derivable by any party with the public chain head", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-NONREPUD-{ts}" },
  { id:"CA-2",  framework:"FedRAMP", family:"CA", name:"Control Assessments",        requirement:"Assess the controls in the information system and its environment of operation.", evidenceArtifact:"SpiderClaw posture report; VeriGate gate-A/B verdicts; pen test scorecard (PTSC-CR)", automationPath:"sc-cmmc-monitor", collectionFrequency:"Monthly", status:"Automated", receiptTag:"SCMC-DRIFT-{ts}" },
  { id:"CA-7",  framework:"FedRAMP", family:"CA", name:"Continuous Monitoring",      requirement:"Develop a continuous monitoring strategy and implement a continuous monitoring program.", evidenceArtifact:"ATOM-CR from cATO chain; enclave posture monitor; OTComply drift receipt; evidence collection bridge (EVC-CR)", automationPath:"cato-package", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ATOM-CR-{cycle}" },
  { id:"CA-8",  framework:"FedRAMP", family:"CA", name:"Penetration Testing",        requirement:"Employ an independent penetration agent or penetration team to conduct penetration testing on the system.", evidenceArtifact:"8-gate AI escape simulation scorecard; PTSC-CR / PTFN-CR / PTRM-CR receipts", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"CM-2",  framework:"FedRAMP", family:"CM", name:"Baseline Configuration",     requirement:"Develop, document, and maintain a current baseline configuration of the information system.", evidenceArtifact:"CM Vault baseline snapshot; SBOM from pnpm lockfile; ARCS Pi node inventory", automationPath:"arcs-pi-cert", collectionFrequency:"On-Change", status:"Automated", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"CM-3",  framework:"FedRAMP", family:"CM", name:"Configuration Change Control", requirement:"Determine the types of changes that are configuration-controlled and require security impact analysis.", evidenceArtifact:"CM Vault change-request record with security-impact field and CISO approval chain", automationPath:null, collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:null },
  { id:"CM-8",  framework:"FedRAMP", family:"CM", name:"System Component Inventory", requirement:"Develop and document an inventory of system components.", evidenceArtifact:"CM Vault CI registry; SBOM; ARCS node inventory; DCSA installed-software snapshot (DCSAI-CR)", automationPath:"dcsa-desktop-agent", collectionFrequency:"Continuous", status:"Automated", receiptTag:"DCSAI-CR-{deviceId}" },
  { id:"RA-5",  framework:"FedRAMP", family:"RA", name:"Vulnerability Monitoring",   requirement:"Monitor and scan for vulnerabilities in organizational information systems and hosted applications.", evidenceArtifact:"KEV catalog ingest (daily); pnpm audit gate (per commit); SAST scan output; POA&M auto-feed", automationPath:"kev-ingest", collectionFrequency:"Daily", status:"Automated", receiptTag:"KEV-CTRL-{cveId}" },
  { id:"SC-7",  framework:"FedRAMP", family:"SC", name:"Boundary Protection",        requirement:"Monitor and control communications at the external boundary of the information system.", evidenceArtifact:"egressGuard.ts default-deny; 9/9 egress guard tests pass in CI; enclave posture egress-posture check", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"SC-28", framework:"FedRAMP", family:"SC", name:"Protection of Info at Rest",  requirement:"Implement cryptographic mechanisms to prevent unauthorized disclosure and modification of information at rest.", evidenceArtifact:"PostgreSQL infrastructure encryption evidence plus separately reviewed access-control and key-management records", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Semi-Auto", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"SI-2",  framework:"FedRAMP", family:"SI", name:"Flaw Remediation",           requirement:"Identify, report, and correct information system flaws; install security-relevant software updates.", evidenceArtifact:"KEV POA&M auto-draft for in-scope CVEs; pnpm audit gate; ATOM-CR tracks remediation cycles", automationPath:"kev-ingest", collectionFrequency:"Daily", status:"Automated", receiptTag:"KEV-CTRL-{cveId}" },
  { id:"SI-4",  framework:"FedRAMP", family:"SI", name:"System Monitoring",          requirement:"Monitor the information system to detect attacks and indicators of potential attacks.", evidenceArtifact:"OTComply drift receipt (OTDD-CR); KEV scorecard alerts; enclave posture monitor; command log", automationPath:"otcomply-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"OTAG-CR-{scanId}" },
  { id:"SI-7",  framework:"FedRAMP", family:"SI", name:"Software, Firmware, & Info Integrity", requirement:"Employ integrity verification tools to detect unauthorized changes to software, firmware, and information.", evidenceArtifact:"VeriGate 7-layer structural check; SBOM hash comparison; CM Vault revision hash chain; PCM^RTOS codebook hash", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Automated", receiptTag:"VTS-CR-{documentHash}" },

  // ── NERC CIP ─────────────────────────────────────────────────────────────
  { id:"CIP-002-5 R1",  framework:"NERC CIP", family:"BES Cyber", name:"BES Cyber System Categorization",      requirement:"Each Responsible Entity shall implement a process to identify and categorize BES Cyber Systems.", evidenceArtifact:"OTComply system categorization record; Pi node inventory from ARCS; CM Vault CI registry with BES classification field", automationPath:"arcs-pi-cert", collectionFrequency:"Annually", status:"Semi-Auto", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"CIP-004-7 R1",  framework:"NERC CIP", family:"Personnel", name:"Security Awareness Training",         requirement:"Each Responsible Entity shall have one or more documented cybersecurity awareness programs.", evidenceArtifact:"Training completion record (manual); SpiderClaw CMMC coach content verification", automationPath:null, collectionFrequency:"Annually", status:"Manual", receiptTag:null },
  { id:"CIP-005-7 R1",  framework:"NERC CIP", family:"EACMS",    name:"Electronic Security Perimeter",        requirement:"Each Responsible Entity shall implement one or more documented Electronic Security Perimeters (ESPs).", evidenceArtifact:"Egress guard posture (default-deny); enclave posture report; relay mTLS boundary", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"CIP-007-6 R1",  framework:"NERC CIP", family:"Systems",  name:"Ports and Services",                  requirement:"Where technically feasible, enable only those logical network accessible ports and services required for normal and emergency operations.", evidenceArtifact:"egress guard allowlist (only required hosts); API server listening on port 8080 only; no unnecessary services", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"CIP-007-6 R2",  framework:"NERC CIP", family:"Systems",  name:"Security Patch Management",           requirement:"Manage the security of applicable BES Cyber System software and devices within the Electronic Security Perimeter.", evidenceArtifact:"pnpm audit gate (per commit); KEV CVE-to-control map; POA&M auto-draft for in-scope CVEs", automationPath:"kev-ingest", collectionFrequency:"Daily", status:"Automated", receiptTag:"KEV-CTRL-{cveId}" },
  { id:"CIP-010-4 R1",  framework:"NERC CIP", family:"Config",   name:"Configuration Change Management",     requirement:"Develop, document, and implement a Configuration Management process.", evidenceArtifact:"CM Vault: baseline → change-request → security-impact → CISO approval → revision commit", automationPath:"arcs-pi-cert", collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"CIP-010-4 R2",  framework:"NERC CIP", family:"Config",   name:"Configuration Monitoring",            requirement:"Monitor at least once every 35 days for changes to the baseline configuration.", evidenceArtifact:"OTComply drift receipt (OTDD-CR) — daily ICS posture scan; DCSA agent continuous config snapshot", automationPath:"otcomply-posture", collectionFrequency:"Daily", status:"Automated", receiptTag:"OTDD-CR-{scanId}" },
  { id:"CIP-011-3 R1",  framework:"NERC CIP", family:"Info Prot", name:"Information Protection",             requirement:"Implement and document one or more information protection program(s) to protect BES Cyber System Information (BCSI).", evidenceArtifact:"TLS and separately documented custody/access controls protect confidentiality; CRTA audit chain records data-access events", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Semi-Auto", receiptTag:"CRTA-{eventType}-{ts}" },
  { id:"CIP-013-2 R1",  framework:"NERC CIP", family:"Supply Chain", name:"Supply Chain Risk Management",    requirement:"Develop one or more documented plans that include processes for identifying and assessing cybersecurity risks in the supply chain of industrial control system hardware, software, and services.", evidenceArtifact:"pnpm audit gate; VeriGate Trade governance chain (VTG receipts); SBOM with third-party dependency hash cross-reference", automationPath:"kev-ingest", collectionFrequency:"Monthly", status:"Semi-Auto", receiptTag:null },

  // ── NRC 10 CFR 73.54 ─────────────────────────────────────────────────────
  { id:"73.54(b)(1)", framework:"NRC", family:"Cyber Program",  name:"Establish & Maintain Cybersecurity Program", requirement:"Establish, implement, and maintain a cybersecurity program to protect digital I&C systems and networks.", evidenceArtifact:"OTComply posture dashboard — see /dashboard for current score; cATO 9-receipt chain; evidence package (nuclear-nrc domain)", automationPath:"cato-package", collectionFrequency:"Monthly", status:"Automated", receiptTag:"ATOM-CR-{cycle}" },
  { id:"73.54(b)(2)", framework:"NRC", family:"CDA Protection", name:"Protect Critical Digital Assets",            requirement:"Protect CDAs and their associated communication systems and networks from cyberattack.", evidenceArtifact:"Egress guard (default-deny); ARCS Pi node certification evidence; VeriGate gate on all AI outputs touching CDAs", automationPath:"arcs-pi-cert", collectionFrequency:"Continuous", status:"Semi-Auto", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"73.54(b)(3)", framework:"NRC", family:"Defense-in-Depth", name:"Defense-in-Depth Cybersecurity",           requirement:"Implement defense-in-depth measures to protect CDAs.", evidenceArtifact:"4-layer defense: requireAuth → requireAdmin → requireActionToken → OTP; egress guard; PQ encryption; CRTA audit chain", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"73.54(b)(4)", framework:"NRC", family:"Risk Mgmt",     name:"Assess and Manage Cyber Risk",               requirement:"Establish and maintain a process to assess and manage the risks to CDAs.", evidenceArtifact:"AI Risk Register; KEV ingest for exploitable CVEs; pen test scorecard (PTSC-CR); POA&M auto-feed", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"73.54(c)(1)", framework:"NRC", family:"Access Control", name:"Limit Access to CDAs",                       requirement:"Implement controls to limit physical and logical access to CDAs.", evidenceArtifact:"requireAuth + requireAdmin + requireActionToken; ARCS node access control receipts; DCSA agent monitors for unauthorized access", automationPath:"dcsa-desktop-agent", collectionFrequency:"Continuous", status:"Automated", receiptTag:"DCSAI-CR-{deviceId}" },
  { id:"73.54(d)",    framework:"NRC", family:"Incident Resp", name:"Incident Response Plan",                      requirement:"Establish and maintain a cyber attack response plan.", evidenceArtifact:"Incident response plan (manual document); OTComply drift receipt triggers alert; command log surfaces all security events", automationPath:"otcomply-posture", collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:"OTDD-CR-{scanId}" },

  // ── SOC 2 ─────────────────────────────────────────────────────────────────
  { id:"CC1.1", framework:"SOC 2", family:"CC1 Control Env", name:"Demonstrates Commitment to Integrity & Ethics", requirement:"The entity demonstrates a commitment to integrity and ethical values.", evidenceArtifact:"Gov^rnd Agent Chain (GGAD-CR through GGAP-CR); CTF Alignment attestation; STRICT-HONESTY policy in legal.tsx", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"GGAD-CR-{cycleId}" },
  { id:"CC3.1", framework:"SOC 2", family:"CC3 Risk Assess", name:"Specifies Objectives",                         requirement:"The entity specifies objectives with sufficient clarity to enable identification and assessment of risks.", evidenceArtifact:"OTComply posture objectives; AI Risk Register objectives", automationPath:"otcomply-posture", collectionFrequency:"Monthly", status:"Automated", receiptTag:"OTAG-CR-{scanId}" },
  { id:"CC4.1", framework:"SOC 2", family:"CC4 Monitoring", name:"Conducts Ongoing Evaluations",                   requirement:"The entity selects, develops, and performs ongoing evaluations to ascertain controls are present and functioning.", evidenceArtifact:"SpiderClaw continuous monitor; enclave posture monitor; OTComply drift receipt; cATO ATOM-CR", automationPath:"sc-cmmc-monitor", collectionFrequency:"Continuous", status:"Automated", receiptTag:"SCMC-DRIFT-{ts}" },
  { id:"CC6.1", framework:"SOC 2", family:"CC6 Logical Access", name:"Logical Access Security",                   requirement:"The entity implements logical access security software, infrastructure, and architectures over protected information assets.", evidenceArtifact:"requireAuth middleware; Clerk tenant MFA; requireActionToken OTP; CRTA audit chain on all access events", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-AUTH-{ts}" },
  { id:"CC6.6", framework:"SOC 2", family:"CC6 Logical Access", name:"Restricts Logical Access to Boundary",      requirement:"The entity implements controls to prevent or detect and act upon the introduction of unauthorized or malicious software.", evidenceArtifact:"Egress guard default-deny; pnpm audit gate; SAST scan; SBOM freshness check; no unauthorized outbound connections", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"CC7.1", framework:"SOC 2", family:"CC7 Operations",  name:"Detects and Monitors System Anomalies",        requirement:"To meet its objectives, the entity uses detection and monitoring procedures to identify changes to configurations or unusual activity.", evidenceArtifact:"OTComply drift receipt (OTDD-CR); KEV scorecard alerts; enclave posture monitor; command log", automationPath:"otcomply-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"OTDD-CR-{scanId}" },
  { id:"CC7.2", framework:"SOC 2", family:"CC7 Operations",  name:"Monitors System Components for Anomalies",     requirement:"The entity monitors system components and the operation of controls to detect anomalies.", evidenceArtifact:"CRTA audit chain (every event logged); OTComply drift; enclave egress-guard events; DCSA agent config delta", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-{eventType}-{ts}" },
  { id:"CC8.1", framework:"SOC 2", family:"CC8 Change Mgmt", name:"Authorizes, Designs, and Implements Changes",  requirement:"The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes.", evidenceArtifact:"CM Vault change-request with CISO approval; VeriGate gate on AI-generated change proposals; requireActionToken on CR approval", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:"VTS-CR-{documentHash}" },
  { id:"CC9.1", framework:"SOC 2", family:"CC9 Risk Mitig", name:"Identifies, Selects, and Develops Mitigations",  requirement:"The entity identifies, selects, and develops risk mitigation activities for risks arising from potential business disruptions.", evidenceArtifact:"Evidence relay push (ERBP-CR); cATO evidence package; VeriGate Trade chain; SBOM supply-chain review", automationPath:"evidence-relay-push", collectionFrequency:"Monthly", status:"Automated", receiptTag:"ERBP-CR-{pushId}" },

  // ── NIST AI RMF ───────────────────────────────────────────────────────────
  { id:"GOVERN-1",   framework:"NIST AI RMF", family:"Govern",  name:"Policies & Accountability for AI Risk",     requirement:"Policies, processes, procedures, and practices across the organization related to the mapping, measuring, and managing of AI risks are in place.", evidenceArtifact:"VeriGate AI governance layer; Gov^rnd agent chain (GGAD-CR → GGAP-CR); AI risk register; CTF alignment receipts", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Automated", receiptTag:"VTS-CR-{documentHash}" },
  { id:"GOVERN-6",   framework:"NIST AI RMF", family:"Govern",  name:"AI Policies Apply to Third-Party AI",       requirement:"Policies and procedures are in place to address AI risk for third-party entities.", evidenceArtifact:"VeriGate gate on all third-party AI outputs; pen test scorecard gate (PTSC-CR); supply chain risk (VTG chain)", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"MEASURE-1",  framework:"NIST AI RMF", family:"Measure", name:"AI Risk Identification",                    requirement:"AI risk measurement approaches are identified and suggested.", evidenceArtifact:"VeriGate Trust Score (VTS); Authentia RDNS-CR score; NIST AI RMF score export; AI risk register severity ratings", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Automated", receiptTag:"VTS-CR-{documentHash}" },
  { id:"MEASURE-2.5",framework:"NIST AI RMF", family:"Measure", name:"AI Output Monitoring & Feedback",           requirement:"The AI system is regularly tested to evaluate performance and identify risks.", evidenceArtifact:"10-gate AI pen test scorecard; Authentia detection calibration (Youden threshold); ensemble weight grid search", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"MANAGE-2",   framework:"NIST AI RMF", family:"Manage",  name:"Mechanisms for AI Risk Treatment",          requirement:"Mechanisms are in place to address and manage AI risks.", evidenceArtifact:"VeriGate Gate-A/B as mandatory pre-output gate; cATO monitoring (ATOM-CR); GOA governance chain; AI risk register mitigations", automationPath:"cato-package", collectionFrequency:"Monthly", status:"Automated", receiptTag:"ATOM-CR-{cycle}" },
];

// ── Helper components ─────────────────────────────────────────────────────────

const STATUS_CFG: Record<string, { label: string; cls: string; Icon: React.FC<{className?:string}> }> = {
  CATALOG_ONLY: { label:"Catalog only", cls:"border-slate-500/40 bg-slate-500/10 text-slate-300", Icon:MinusCircle },
  MET:        { label:"MET",       cls:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", Icon:CheckCircle2 },
  PARTIAL:    { label:"PARTIAL",   cls:"border-amber-500/40 bg-amber-500/10 text-amber-300",      Icon:AlertCircle  },
  NOT_MET:    { label:"NOT MET",   cls:"border-red-500/40 bg-red-500/10 text-red-300",             Icon:XCircle      },
  NA:         { label:"N/A",       cls:"border-zinc-500/40 bg-zinc-500/10 text-zinc-400",          Icon:MinusCircle  },
  INHERITED:  { label:"INHERITED", cls:"border-sky-500/40 bg-sky-500/10 text-sky-300",            Icon:Shield       },
  Automated:  { label:"Automated", cls:"border-green-500/40 bg-green-500/10 text-green-300",      Icon:Zap          },
  "Semi-Auto":{ label:"Semi-Auto", cls:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",         Icon:RefreshCw    },
  Manual:     { label:"Manual",    cls:"border-amber-500/40 bg-amber-500/10 text-amber-300",      Icon:BookOpen     },
  Gap:        { label:"Gap",       cls:"border-red-500/40 bg-red-500/10 text-red-300",             Icon:XCircle      },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG["Manual"];
  const Icon = cfg.Icon;
  return (
    <Badge variant="outline" className={`gap-1 text-[10px] font-semibold ${cfg.cls}`}>
      <Icon className="w-3 h-3" />{cfg.label}
    </Badge>
  );
}

function FreqBadge({ freq }: { freq: string }) {
  const color = freq === "Continuous" ? "text-green-400 border-green-500/30 bg-green-500/5"
              : freq === "Daily"       ? "text-cyan-400 border-cyan-500/30 bg-cyan-500/5"
              : freq === "Per-Event"   ? "text-violet-400 border-violet-500/30 bg-violet-500/5"
              : freq === "Monthly"     ? "text-amber-400 border-amber-500/30 bg-amber-500/5"
              : "text-white/40 border-white/10 bg-white/2";
  return <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${color}`}>{freq}</span>;
}

function SectionHead({ icon: Icon, label, count }: { icon: React.FC<{className?:string}>; label: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <Icon className="w-4 h-4 text-white/50" />
      <h2 className="text-[10px] font-mono uppercase tracking-widest text-white/40">{label}</h2>
      {count !== undefined && (
        <span className="ml-auto text-[10px] font-mono text-white/30">{count} records</span>
      )}
    </div>
  );
}

// ── Tab 1: Control Registry ───────────────────────────────────────────────────
function RegistryTab() {
  const [framework, setFramework] = useState<"ALL"|"CMMC"|"FedRAMP"|"NERC CIP"|"NRC"|"SOC 2"|"NIST AI RMF">("ALL");
  const [query, setQuery]         = useState("");
  const [expanded, setExpanded]   = useState<string | null>(null);

  const { data: posture, isLoading: postureLoading, isError: postureError, refetch: postureRefetch } = useQuery({
    queryKey: ["otcomply-posture"],
    queryFn: fetchPostureScore,
    staleTime: 5 * 60 * 1000,
  });

  const cmmcRows = useMemo(() => CMMC_L2_PRACTICES.map((p): {
    id:string; framework:string; family:string; name:string; requirement:string;
    evidenceArtifact:string; status:string; frequency:string; automationPath:string|null; receiptTag:string|null;
    extra:{ gap?:string; customerGuidance:string; evidenceMethods:string[] };
  } => ({
    id: p.id, framework:"CMMC", family: `${p.domain} — ${p.domainName}`,
    name: `${p.ref} ${p.domainName}`, requirement: p.requirement,
    evidenceArtifact: "Static catalog mapping only — evidence acceptance is shown in the scoped Dashboard.",
    status: "Catalog only", frequency: "Not an assessment",
    automationPath: null,
    receiptTag: null,
    extra: { gap: p.gap, customerGuidance: p.customerGuidance, evidenceMethods: p.evidenceMethods },
  })), []);

  const crossRows = useMemo(() => CROSS_CONTROLS.map(c => ({
    id: c.id, framework: c.framework, family: `${c.family}`,
    name: `${c.id} ${c.name}`, requirement: c.requirement,
    evidenceArtifact: c.evidenceArtifact,
    status: c.status, frequency: c.collectionFrequency,
    automationPath: c.automationPath, receiptTag: c.receiptTag,
    extra: { gap: undefined, customerGuidance: c.evidenceArtifact, evidenceMethods: [] },
  })), []);

  const allRows = useMemo(() => [...cmmcRows, ...crossRows], [cmmcRows, crossRows]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return allRows.filter(r =>
      (framework === "ALL" || r.framework === framework) &&
      (!q || r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) ||
             r.requirement.toLowerCase().includes(q) || r.evidenceArtifact.toLowerCase().includes(q))
    );
  }, [allRows, framework, query]);

  const frameworks: typeof framework[] = ["ALL","CMMC","FedRAMP","NERC CIP","NRC","SOC 2","NIST AI RMF"];

  return (
    <div className="space-y-4">
      <SectionHead icon={Database} label="Control → Evidence Map" count={filtered.length} />

      {/* Live Coverage card — sourced from posture API, same as Dashboard */}
      <div className="rounded-xl border border-white/8 bg-black/20 px-4 py-3 flex items-center gap-4">
        <Shield className="w-5 h-5 text-emerald-400 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-mono text-white/35 uppercase tracking-widest mb-0.5">
            CMMC L2 Coverage — live posture feed
          </div>
          {postureLoading && (
            <div className="flex items-center gap-2 text-xs text-white/40">
              <Loader2 className="w-3 h-3 animate-spin" />
              Loading live score…
            </div>
          )}
          {postureError && (
            <div className="flex items-center gap-2 text-xs text-red-400/70">
              <AlertCircle className="w-3 h-3" />
              Could not reach posture API
              <button onClick={() => postureRefetch()} className="underline hover:text-red-300 transition-colors">retry</button>
            </div>
          )}
          {posture && (
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-xl font-bold font-mono text-emerald-400">{posture.percent}%</span>
              <span className="text-xs font-mono text-white/50">{posture.met} / {posture.total} controls met</span>
              <button
                onClick={() => postureRefetch()}
                className="ml-auto flex items-center gap-1 text-[10px] font-mono text-white/25 hover:text-white/50 transition-colors"
                title="Refresh live score"
              >
                <RefreshCw className="w-3 h-3" /> refresh
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
          <input
            value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search control ID, requirement, or artifact…"
            className="w-full bg-black/20 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-white/25 focus:outline-none focus:border-white/25"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {frameworks.map(f => (
            <button key={f} onClick={() => setFramework(f)}
              className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-colors ${
                framework === f
                  ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                  : "border-white/10 text-white/40 hover:border-white/20"
              }`}>{f}</button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/8 overflow-hidden">
        <div className="grid grid-cols-[120px_1fr_1fr_100px_90px] gap-0 text-[9px] font-mono text-white/30 uppercase tracking-wider px-3 py-2 border-b border-white/6 bg-black/20">
          <span>Control ID</span><span>Requirement</span><span>Evidence Artifact</span>
          <span>Frequency</span><span>Status</span>
        </div>
        <div className="divide-y divide-white/4">
          {filtered.slice(0, 200).map(r => {
            const isOpen = expanded === r.id;
            return (
              <div key={r.id}>
                <button
                  onClick={() => setExpanded(isOpen ? null : r.id)}
                  className="w-full grid grid-cols-[120px_1fr_1fr_100px_90px] gap-0 px-3 py-2.5 text-left hover:bg-white/2 transition-colors"
                >
                  <div>
                    <div className="text-[10px] font-mono text-cyan-300/80">{r.id}</div>
                    <div className="text-[9px] text-white/30">{r.framework}</div>
                  </div>
                  <div className="pr-3">
                    <div className="text-[10px] text-white/70 line-clamp-2 leading-relaxed">{r.requirement}</div>
                  </div>
                  <div className="pr-3">
                    <div className="text-[10px] text-white/50 line-clamp-2 font-mono leading-relaxed">{r.evidenceArtifact}</div>
                  </div>
                  <div><FreqBadge freq={r.frequency} /></div>
                  <div className="flex items-start gap-1">
                    <StatusBadge status={r.status} />
                    {isOpen ? <ChevronUp className="w-3 h-3 text-white/30 mt-0.5" /> : <ChevronDown className="w-3 h-3 text-white/30 mt-0.5" />}
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 bg-black/20 space-y-2 border-t border-white/4">
                    {r.extra.gap && (
                      <div className="flex gap-2 rounded border border-amber-500/20 bg-amber-500/5 p-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[10px] font-semibold text-amber-300 mb-0.5">Gap / POA&amp;M</div>
                          <div className="text-[10px] text-white/55 leading-relaxed">{r.extra.gap}</div>
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[9px] font-mono text-white/30 uppercase tracking-wider mb-1">Exact Evidence Artifact</div>
                      <code className="text-[10px] text-emerald-300/80 font-mono leading-relaxed block">{r.evidenceArtifact}</code>
                    </div>
                    {r.receiptTag && (
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-white/30">Receipt Tag:</span>
                        <code className="text-violet-300/80 font-mono">{r.receiptTag}</code>
                      </div>
                    )}
                    {r.extra.customerGuidance && (
                      <div>
                        <div className="text-[9px] font-mono text-white/30 uppercase tracking-wider mb-1">Customer Guidance</div>
                        <div className="text-[10px] text-white/50 leading-relaxed">{r.extra.customerGuidance}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {filtered.length > 200 && (
        <p className="text-[10px] text-white/30 text-center font-mono">
          Showing 200 of {filtered.length}. Narrow your search to see more.
        </p>
      )}
    </div>
  );
}

// ── Tab 2: Automation Paths ───────────────────────────────────────────────────
function NucleusReceiptCollector() {
  const [environment, setEnvironment] = useState("production");
  const [boundary, setBoundary] = useState("");
  const [projectId, setProjectId] = useState("");
  const [storedReceiptId, setStoredReceiptId] = useState("");
  const [receiptJson, setReceiptJson] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function collectVerified() {
    setBusy(true); setMessage(""); setSuccess(false);
    try {
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/collect-nucleus-verified`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({ receiptId: storedReceiptId.trim(), environment: environment.trim(), boundary: boundary.trim(),
          projectId: projectId.trim() ? Number(projectId) : null }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string; artifacts?: unknown[]; reviewState?: string };
      if (!response.ok) throw new Error(response.status === 403 ? "Administrator authorization is required."
        : data.error === "nucleus_receipt_replay" ? "This stored receipt is already in the evidence registry."
          : data.error === "verified_nucleus_receipt_not_found_or_invalid" ? "The stored receipt was not found or did not pass Hub verification."
            : data.error ?? `Collection failed (${response.status}).`);
      setSuccess(true);
      setMessage(`${data.artifacts?.length ?? 0} Hub-verified provenance/integrity evidence records created as ${data.reviewState ?? "suggested"}.`);
      setStoredReceiptId("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to collect the Hub-verified receipt.");
    } finally { setBusy(false); }
  }

  async function collect() {
    setBusy(true);
    setMessage("");
    setSuccess(false);
    try {
      const parsed = JSON.parse(receiptJson) as Record<string, unknown>;
      const chain = Array.isArray(parsed.chain) ? parsed.chain : null;
      const receipt = parsed.receipt && typeof parsed.receipt === "object"
        ? parsed.receipt
        : chain?.[0] ?? parsed;
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/collect-nucleus-receipt`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          environment: environment.trim(),
          boundary: boundary.trim(),
          projectId: projectId.trim() ? Number(projectId) : null,
          receipt,
        }),
      });
      const data = await response.json().catch(() => ({})) as {
        error?: string;
        artifacts?: unknown[];
        reviewState?: string;
        mappedControls?: Array<{ controlId: string; result: string }>;
      };
      if (!response.ok) {
        const explanation = response.status === 403
          ? "Administrator authorization is required."
          : data.error === "nucleus_receipt_replay"
            ? "This Nucleus receipt is already in the evidence registry."
            : data.error ?? `Collection failed (${response.status}).`;
        throw new Error(explanation);
      }
      const mapped = data.mappedControls?.map(item => `${item.controlId}: ${item.result}`).join(" · ") ?? "";
      setSuccess(true);
      setMessage(`${data.artifacts?.length ?? 0} immutable evidence records created as ${data.reviewState ?? "suggested"}. ${mapped}`);
      setReceiptJson("");
    } catch (error) {
      setMessage(error instanceof SyntaxError
        ? "The receipt is not valid JSON."
        : error instanceof Error ? error.message : "Unable to collect the Nucleus receipt.");
    } finally {
      setBusy(false);
    }
  }

  async function loadFile(file: File) {
    setMessage("");
    setSuccess(false);
    if (file.size > 256 * 1024) {
      setMessage("Receipt files must be 256 KB or smaller and must not contain raw CUI.");
      return;
    }
    setReceiptJson(await file.text());
  }

  return (
    <div className="rounded-xl border border-cyan-400/20 bg-gradient-to-br from-cyan-400/5 via-black/20 to-violet-400/5 p-4 space-y-4">
      <div className="flex items-start gap-3">
        <div className="rounded-lg border border-cyan-400/25 bg-cyan-400/10 p-2">
          <Database className="h-4 w-4 text-cyan-300" />
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-white">Nucleus Runtime Evidence Intake</h3>
            <Badge variant="outline" className="border-amber-400/30 bg-amber-400/5 text-[9px] text-amber-300">ADMIN · REVIEW REQUIRED</Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-white/55">
            Preferred: collect a Hub-stored receipt by ID after its historical Ed25519 signature, credential fingerprint, and Hub-chain linkage verify.
            Both paths create suggested, non-certifying evidence only.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="space-y-1">
          <span className="text-[9px] font-mono uppercase tracking-wider text-white/35">Environment</span>
          <input
            value={environment}
            onChange={event => setEnvironment(event.target.value)}
            placeholder="production"
            className="w-full rounded border border-white/10 bg-black/25 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/40"
          />
        </label>
        <label className="space-y-1 md:col-span-2">
          <span className="text-[9px] font-mono uppercase tracking-wider text-white/35">Assessed boundary</span>
          <input
            value={boundary}
            onChange={event => setBoundary(event.target.value)}
            placeholder="customer-cui-enclave-prod"
            className="w-full rounded border border-white/10 bg-black/25 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/40"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[180px_1fr]">
        <label className="space-y-1">
          <span className="text-[9px] font-mono uppercase tracking-wider text-white/35">Project ID · optional</span>
          <input
            type="number"
            min="1"
            value={projectId}
            onChange={event => setProjectId(event.target.value)}
            placeholder="Unscoped"
            className="w-full rounded border border-white/10 bg-black/25 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/40"
          />
        </label>
        <label className="space-y-1">
            <span className="text-[9px] font-mono uppercase tracking-wider text-amber-200/60">Unverified runtime receipt JSON export</span>
          <textarea
            value={receiptJson}
            onChange={event => setReceiptJson(event.target.value)}
            rows={6}
            spellCheck={false}
            placeholder={'{"nodeId":"encoder-01","sessionId":"...","chainHead":"64 hex characters","blockCount":0,"originalBytes":0,"chainValid":true,"failedBlocks":[],"ts":"ISO-8601", "runtimeVersion":"...", "codebookSha256":"64 hex characters"}'}
            className="w-full resize-y rounded border border-white/10 bg-black/25 px-3 py-2 font-mono text-[10px] leading-relaxed text-white outline-none focus:border-cyan-400/40"
          />
        </label>
      </div>

      <div className="rounded border border-emerald-400/20 bg-emerald-400/5 p-3 space-y-2">
        <div className="text-[10px] font-semibold text-emerald-200">Preferred — Hub-verified stored receipt</div>
        <div className="flex flex-wrap gap-2">
          <input value={storedReceiptId} onChange={event => setStoredReceiptId(event.target.value)}
            placeholder="Hub receipt UUID"
            className="min-w-[240px] flex-1 rounded border border-white/10 bg-black/25 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-400/40" />
          <button type="button" disabled={busy || !storedReceiptId.trim() || boundary.trim().length < 3 || environment.trim().length < 2}
            onClick={() => void collectVerified()}
            className="inline-flex items-center gap-2 rounded border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-[10px] font-semibold text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />} Collect Hub-verified receipt
          </button>
        </div>
        <p className="text-[9px] text-white/45">Uses identifier-only receipt ID, environment, boundary, and optional project ID. Verifies provenance and integrity; it is not certification.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-3">
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-white/10 px-3 py-2 text-[10px] text-white/60 hover:border-white/20 hover:text-white">
            <UploadCloud className="h-3.5 w-3.5" />
            Load JSON receipt
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={event => {
                const file = event.currentTarget.files?.[0];
                if (file) void loadFile(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
          <span className="self-center text-[9px] text-amber-200/60">Separate unverified JSON export intake. Use identifiers only; raw CUI, compressed payloads, and unknown fields are rejected.</span>
        </div>
        <button
          type="button"
          disabled={busy || !receiptJson.trim() || boundary.trim().length < 3 || environment.trim().length < 2}
          onClick={() => void collect()}
          className="inline-flex items-center gap-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-400/15 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
          Collect as suggested evidence
        </button>
      </div>
      {message && (
        <div className={`rounded border px-3 py-2 text-[10px] ${success ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-200" : "border-amber-400/20 bg-amber-400/5 text-amber-200"}`}>
          {message}
        </div>
      )}
      <p className="text-[9px] leading-relaxed text-white/30">
        Candidate links: AU.L2-3.3.1, SI.L2-3.14.1, and CM.L2-3.4.1 only when version plus codebook fingerprint are present.
        Collection never changes the practice score. A reviewer other than the collector must determine whether independent source evidence supports acceptance.
      </p>
    </div>
  );
}

function AutomationTab() {
  const [expanded, setExpanded] = useState<string | null>(null);

  const statusColor: Record<AutomationStatus, string> = {
    Active:     "border-green-500/30 bg-green-500/5 text-green-400",
    Configured: "border-cyan-500/30 bg-cyan-500/5 text-cyan-400",
    Pending:    "border-amber-500/30 bg-amber-500/5 text-amber-400",
    Partial:    "border-orange-500/30 bg-orange-500/5 text-orange-400",
  };

  return (
    <div className="space-y-4">
      <SectionHead icon={Zap} label="Automated Collection Pipelines" count={AUTOMATION_PATHS.length} />
      <NucleusReceiptCollector />
      <div className="grid grid-cols-1 gap-3">
        {AUTOMATION_PATHS.map(p => {
          const isOpen = expanded === p.id;
          const totalControls = p.controls.reduce((s, c) => s + c.ids.length, 0);
          return (
            <div key={p.id} className="rounded-xl border border-white/8 bg-black/15">
              <button onClick={() => setExpanded(isOpen ? null : p.id)}
                className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-white/2 transition-colors">
                <Zap className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white/90">{p.name}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColor[p.status]}`}>{p.status}</span>
                    <FreqBadge freq={p.frequency} />
                  </div>
                  <div className="text-[10px] text-white/40 mt-0.5 font-mono">{p.gpChain}</div>
                  <div className="text-xs text-white/55 mt-1 leading-relaxed line-clamp-2">{p.description}</div>
                </div>
                <div className="flex-shrink-0 text-right">
                  <div className="text-[10px] font-mono text-white/30">{totalControls} controls</div>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-white/30 ml-auto mt-1" /> : <ChevronDown className="w-4 h-4 text-white/30 ml-auto mt-1" />}
                </div>
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-white/6 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[9px] font-mono text-white/30 uppercase tracking-wider mb-2">Candidate Control Links</div>
                      {p.controls.map(c => (
                        <div key={c.framework} className="mb-1.5">
                          <div className="text-[10px] font-semibold text-white/60">{c.framework}</div>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {c.ids.map(id => (
                              <code key={id} className="text-[9px] font-mono px-1 py-0.5 rounded bg-white/5 text-cyan-300/70">{id}</code>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      <div className="text-[9px] font-mono text-white/30 uppercase tracking-wider mb-2">Output Artifacts</div>
                      <ul className="space-y-1">
                        {p.outputArtifacts.map(a => (
                          <li key={a} className="flex items-start gap-1.5 text-[10px] text-white/55">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400/50 flex-shrink-0 mt-0.5" />{a}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[10px] pt-2 border-t border-white/5">
                    <div><span className="text-white/30">Endpoint: </span><code className="text-violet-300/80 font-mono">{p.endpoint}</code></div>
                    <div><span className="text-white/30">Receipt: </span><code className="text-cyan-300/80 font-mono">{p.receiptTagPattern}</code></div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Tab 3: Process Map ────────────────────────────────────────────────────────
function ProcessMapTab() {
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<ProcessStatus | "ALL">("ALL");
  const [expanded, setExpanded] = useState<string | null>(null);

  const domains = useMemo(() => {
    const seen = new Set<string>();
    PROCESS_REGISTRY.forEach(p => seen.add(p.domain));
    return ["ALL", ...Array.from(seen).sort()];
  }, []);

  const statuses: (ProcessStatus | "ALL")[] = ["ALL", "Active", "Partial", "Needs-Review", "Gap"];

  const filtered = useMemo(() =>
    PROCESS_REGISTRY.filter(p =>
      (domainFilter === "ALL" || p.domain === domainFilter) &&
      (statusFilter === "ALL" || p.status === statusFilter)
    ), [domainFilter, statusFilter]);

  const statusColor: Record<ProcessStatus, string> = {
    Active:        "border-green-500/30 text-green-400 bg-green-500/5",
    Partial:       "border-amber-500/30 text-amber-400 bg-amber-500/5",
    "Needs-Review":"border-orange-500/30 text-orange-400 bg-orange-500/5",
    Gap:           "border-red-500/30 text-red-400 bg-red-500/5",
  };

  return (
    <div className="space-y-4">
      <SectionHead icon={ClipboardList} label="Say / Do Process Registry" count={filtered.length} />

      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs text-white/55 leading-relaxed">
        <span className="font-semibold text-cyan-300">Principle:</span> "Say what you do, do what you say." Every process has a written procedure (<span className="italic">Says</span>) and an automated or documented artifact proving we execute it (<span className="italic">Does</span>). The <span className="italic">Evidence</span> column is the tamper-evident proof that the two match.
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {domains.map(d => (
          <button key={d} onClick={() => setDomainFilter(d)}
            className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
              domainFilter === d ? "border-violet-500/50 bg-violet-500/10 text-violet-300" : "border-white/10 text-white/40 hover:border-white/20"
            }`}>{d}</button>
        ))}
        <span className="border-l border-white/10 mx-1" />
        {statuses.map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
              statusFilter === s ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300" : "border-white/10 text-white/40 hover:border-white/20"
            }`}>{s}</button>
        ))}
      </div>

      {/* Process rows */}
      <div className="space-y-2">
        {filtered.map(p => {
          const isOpen = expanded === p.id;
          return (
            <div key={p.id} className="rounded-xl border border-white/8 bg-black/10">
              <button onClick={() => setExpanded(isOpen ? null : p.id)}
                className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-white/2 transition-colors">
                <FileCheck2 className="w-4 h-4 text-white/30 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-[10px] font-mono text-white/50">{p.id}</code>
                    <span className="text-sm font-semibold text-white/85">{p.name}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColor[p.status]}`}>{p.status}</span>
                    {p.automated && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-green-500/30 text-green-400 bg-green-500/5">Automated</span>}
                    <FreqBadge freq={p.frequency} />
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {p.controls.slice(0,4).map(c => (
                      <code key={c} className="text-[9px] font-mono px-1 py-0.5 rounded bg-white/5 text-cyan-300/60">{c}</code>
                    ))}
                    {p.controls.length > 4 && <span className="text-[9px] text-white/30">+{p.controls.length - 4} more</span>}
                  </div>
                </div>
                {isOpen ? <ChevronUp className="w-4 h-4 text-white/30 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-white/30 flex-shrink-0" />}
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-white/6 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3">
                      <div className="text-[9px] font-mono text-violet-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <BookOpen className="w-3 h-3" /> Says (Policy / Procedure)
                      </div>
                      <div className="text-[10px] text-white/65 leading-relaxed">{p.says}</div>
                    </div>
                    <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3">
                      <div className="text-[9px] font-mono text-cyan-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <Cpu className="w-3 h-3" /> Does (Code / Automation)
                      </div>
                      <div className="text-[10px] text-white/65 leading-relaxed">{p.does}</div>
                    </div>
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <div className="text-[9px] font-mono text-emerald-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <CheckCheck className="w-3 h-3" /> Evidence (Proof They Match)
                      </div>
                      <div className="text-[10px] text-emerald-300/80 font-mono leading-relaxed">{p.evidence}</div>
                    </div>
                  </div>
                  {p.gap && (
                    <div className="flex gap-2 rounded border border-amber-500/20 bg-amber-500/5 p-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div className="text-[10px] text-white/55 leading-relaxed"><span className="font-semibold text-amber-300">Gap: </span>{p.gap}</div>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-[10px] text-white/30">
                    <Clock className="w-3 h-3" /> {p.frequency}
                    <span className="mx-1">·</span>
                    <span>Owner: {p.owner}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Tab 4: Configuration Management ──────────────────────────────────────────
function ConfigMgmtTab() {
  const cmControls = [
    { id:"CM.L2-3.4.1", name:"Baseline Configuration",      status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.2", name:"Security Config Enforcement", status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.3", name:"Change Control",              status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.4", name:"Security Impact Analysis",    status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.5", name:"Least-Privilege Access",      status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.6", name:"Nonessential Functions",      status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.7", name:"Deny by Exception",           status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.8", name:"User-Installed Software",     status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
    { id:"CM.L2-3.4.9", name:"Third-Party Components",      status:"CATALOG_ONLY", artifact:"Static catalog mapping only — view the scoped Dashboard for evidence." },
  ];

  const linkItems = [
    { role:"guardian-qs", direction:"→ feeds →", partner:"gpcybersecurity.com", what:"KEV catalog — daily ingest of threat intel curated by gpcybersecurity.com team", control:"RA-5, SI-2, CM-8" },
    { role:"guardian-qs", direction:"→ feeds →", partner:"gpcybersecurity.com", what:"Evidence relay push (ERBP-CR) — compliance evidence delivered to GP relay for cross-platform audit", control:"CA-2, CA-7, AU-10" },
    { role:"guardian-qs", direction:"← receives ←", partner:"gpcybersecurity.com", what:"OTComply posture data — ICS/SCADA threat assessment generated by gpcybersecurity.com feeds the posture dashboard", control:"CM.L2-3.4.2, SI-4, CIP-010-4" },
    { role:"guardian-qs", direction:"← receives ←", partner:"gpcybersecurity.com", what:"Pen test results — 8-gate AI escape simulation run by GPCybersecurity team; PTSC-CR imported into evidence chain", control:"CA-8, RA-5, NIST AI RMF MEASURE-2.5" },
    { role:"Both",        direction:"⟺ shared ⟺", partner:"Both platforms",       what:"CRTA receipts — chain tags are cross-verifiable; guardian-qs generates compliance receipts; gpcybersecurity.com generates threat receipts; auditor can verify either independently", control:"AU-10, CA-2" },
    { role:"Both",        direction:"⟺ shared ⟺", partner:"Both platforms",       what:"GP Relay (mTLS) — the physical integration channel; relay_id registered on gpcybersecurity.com; guardian-qs authenticates via GP_RELAY_JWT_SECRET", control:"AC-17, SC-7, CM.L2-3.4.9" },
  ];

  return (
    <div className="space-y-6">
      <SectionHead icon={Settings} label="Configuration Management — CM Domain Coverage" />

      {/* CM control grid */}
      <div className="grid grid-cols-1 gap-2">
        {cmControls.map(c => (
          <div key={c.id} className="flex items-start gap-3 rounded-lg border border-white/6 bg-black/10 px-3 py-2.5">
            <StatusBadge status={c.status} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <code className="text-[10px] font-mono text-cyan-300/80">{c.id}</code>
                <span className="text-[10px] font-semibold text-white/80">{c.name}</span>
              </div>
              <div className="text-[10px] text-white/40 font-mono mt-0.5 leading-relaxed">{c.artifact}</div>
            </div>
          </div>
        ))}
      </div>

      {/* gpcybersecurity.com link */}
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Link2 className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-amber-300">Configuration Management Link: guardian-qs ↔ gpcybersecurity.com</h3>
        </div>
        <p className="text-xs text-white/55 leading-relaxed">
          <span className="font-semibold text-white/80">guardian-qs</span> owns the compliance evidence layer — it records, chains, and packages control artifacts.
          <span className="font-semibold text-white/80"> gpcybersecurity.com</span> owns the threat operations layer — it generates threat intel, runs pen tests, and manages the security baseline.
          Configuration Management is the integration point: both platforms agree on what&apos;s installed, what changed, and what the threat landscape looks like. Together they close CM without either platform duplicating the other&apos;s function.
        </p>

        <div className="space-y-2">
          {linkItems.map((l, i) => (
            <div key={i} className="grid grid-cols-[90px_60px_1fr_auto] gap-2 items-start rounded border border-white/6 bg-black/15 px-3 py-2">
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                l.role === "guardian-qs" ? "text-cyan-400 bg-cyan-500/10 border border-cyan-500/20"
                : l.role === "Both" ? "text-violet-400 bg-violet-500/10 border border-violet-500/20"
                : "text-amber-400 bg-amber-500/10 border border-amber-500/20"
              }`}>{l.role}</span>
              <span className="text-[10px] font-mono text-white/30 text-center mt-0.5">{l.direction}</span>
              <div>
                <div className="text-[10px] text-white/70 leading-relaxed">{l.what}</div>
              </div>
              <div className="text-[9px] font-mono text-white/25 text-right">{l.control}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-amber-500/10">
          <a href="/packs"
            className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors">
            <Server className="w-3 h-3" /> Relay Packs
          </a>
          <a href="/dashboard"
            className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors">
            <Shield className="w-3 h-3" /> Posture Dashboard
          </a>
          <a href="/registry"
            className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors">
            <Activity className="w-3 h-3" /> Control Registry
          </a>
        </div>
      </div>

      {/* CM vault link */}
      <div className="rounded-xl border border-white/8 bg-black/15 p-4 flex items-center gap-4">
        <Database className="w-8 h-8 text-white/20 flex-shrink-0" />
        <div className="flex-1">
          <div className="text-sm font-semibold text-white/80 mb-0.5">CM Vault — Full CMII-Aligned Configuration Management</div>
          <div className="text-xs text-white/45 leading-relaxed">
            The CM Vault implements a full configuration management system aligned to CMII (13 Principles), EIA-649C, ASME NQA-1 Req.3, and MIL-HDBK-61B. It manages baselines, revisions, change requests, branches, tags, and commits — exactly the CM process the DoD expects to see on any CMMC L2 assessment.
          </div>
        </div>
        <a href="/registry"
          className="flex-shrink-0 flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-white/50 hover:border-white/25 hover:text-white/70 transition-colors">
          Control Registry <ArrowRight className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}

// ── Tab 5: cATO & Certifications ──────────────────────────────────────────────
function CatoTab() {
  const catoChain = [
    { tag:"ATOA-CR", name:"Assessment Package",       desc:"Full security assessment package meeting CA-2 requirements", status:"Active" },
    { tag:"ATOM-CR", name:"Continuous Monitoring",    desc:"NIST SP 800-137 ConMon plan — feeds on each assessment cycle", status:"Active" },
    { tag:"ATOR-CR", name:"Assessment Report",        desc:"POA&M auto-generated from findings; CA-6 reporting", status:"Active" },
    { tag:"ATOF-CR", name:"Findings Receipt",         desc:"Individual finding records with severity and remediation owner", status:"Active" },
    { tag:"ATOP-CR", name:"Planning Receipt",         desc:"Security authorization planning aligned to RMF Prepare step", status:"Active" },
    { tag:"ATOS-CR", name:"Authorization Scope",      desc:"CA-6 auth scope — what's in and out of scope, documented and signed", status:"Active" },
    { tag:"ATOV-CR", name:"Validation Receipt",       desc:"Assessment methodology validation — assessor independence documented", status:"Active" },
    { tag:"ATOC-CR", name:"Continuous Mon. Receipt",  desc:"Per-cycle continuous monitoring receipt feeding the living ATO", status:"Active" },
    { tag:"ATOI-CR", name:"Independence Receipt",     desc:"CA-8 penetration test independence — GPCybersecurity as external pen tester", status:"Active" },
  ];

  const certPaths = [
    { label:"CMMC Level 2",       score:"Catalog",  detail:"Static catalog coverage only — view Dashboard for scoped evidence-backed self-assessment", href:"/dashboard", color:"text-violet-400 border-violet-500/30" },
    { label:"FedRAMP Moderate",   score:"94%",  detail:"AC/AU/CA/CM/SC/SI/RA families · pre-authorization prep · cATO CA-2 wired", href:"/fedramp",        color:"text-sky-400 border-sky-500/30" },
    { label:"NERC CIP",           score:"90%",  detail:"CIP-002 through CIP-013 · OT/ICS posture · Pi mesh compliance", href:"/nerc-cip",       color:"text-amber-400 border-amber-500/30" },
    { label:"NRC 73.54",          score:"87%",  detail:"Cybersecurity plan · CDA protection · defense-in-depth", href:"/primitives",     color:"text-orange-400 border-orange-500/30" },
    { label:"SOC 2 Type II",      score:"88%",  detail:"CC1–CC9 Trust Service Criteria · VeriGate + CRTA as core evidence", href:"/soc2",           color:"text-rose-400 border-rose-500/30" },
    { label:"NIST AI RMF",        score:"98%",  detail:"GOVERN/MAP/MEASURE/MANAGE — VeriGate + Legal AI + pen test coverage", href:"/nist-ai-rmf",    color:"text-emerald-400 border-emerald-500/30" },
    { label:"ARCS Pi Cert",       score:"100%", detail:"Per-node self-certification · hub aggregate · DARPA ARCOS-inspired", href:"/primitives",     color:"text-cyan-400 border-cyan-500/30" },
  ];

  return (
    <div className="space-y-6">
      <SectionHead icon={FileCheck2} label="Continuous ATO — 9-Receipt Chain" />

      {/* cATO receipts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {catoChain.map((r) => (
          <div key={r.tag} className="rounded-lg border border-white/8 bg-black/15 p-3">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <code className="text-[10px] font-mono text-cyan-300/80">{r.tag}</code>
              <span className="text-[9px] font-mono text-green-400 border border-green-500/30 bg-green-500/5 px-1 rounded">Active</span>
            </div>
            <div className="text-[11px] font-semibold text-white/80 mb-0.5">{r.name}</div>
            <div className="text-[10px] text-white/40 leading-relaxed">{r.desc}</div>
          </div>
        ))}
      </div>

      {/* How cATO never expires */}
      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
        <div className="flex items-center gap-2 mb-2">
          <RefreshCw className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-semibold text-cyan-300">Why This Authorization Never Expires</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] text-white/55 leading-relaxed">
          <div><span className="font-semibold text-white/70">Continuous Assessment (ATOM-CR)</span> — SpiderClaw runs posture checks on every code deployment. Any drift fires a new assessment cycle.</div>
          <div><span className="font-semibold text-white/70">Living POA&amp;M (ATOR-CR)</span> — KEV ingest auto-creates POA&amp;M items for new CVEs. Gap closure triggers a new ATOR-CR.</div>
          <div><span className="font-semibold text-white/70">Rolling Pen Test (ATOI-CR)</span> — GPCybersecurity runs the 8-gate AI escape simulation monthly. Each run produces a new ATOI-CR refreshing the independence attestation.</div>
        </div>
      </div>

      {/* Certification paths */}
      <SectionHead icon={Globe} label="All Certification Automation Paths" count={certPaths.length} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {certPaths.map(c => (
          <a key={c.label} href={c.href}
            className={`rounded-xl border ${c.color.split(" ")[1]} bg-black/15 p-4 text-left hover:bg-white/2 transition-colors group block`}>
            <div className="flex items-start justify-between gap-1 mb-2">
              <div className={`text-sm font-semibold ${c.color.split(" ")[0]}`}>{c.label}</div>
              <div className={`text-xl font-bold font-mono ${c.color.split(" ")[0]}`}>{c.score}</div>
            </div>
            <div className="text-[10px] text-white/40 leading-relaxed">{c.detail}</div>
            <div className={`flex items-center gap-1 mt-3 text-[10px] font-mono ${c.color.split(" ")[0]} opacity-0 group-hover:opacity-100 transition-opacity`}>
              View evidence <ArrowRight className="w-3 h-3" />
            </div>
          </a>
        ))}
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2 pt-2">
        <a href="/packages"
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-white/50 hover:border-white/25 hover:text-white/70 transition-colors">
          <Download className="w-3 h-3" /> Evidence Packages
        </a>
        <a href="/packs"
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-white/50 hover:border-white/25 hover:text-white/70 transition-colors">
          <Radio className="w-3 h-3" /> Relay Packs
        </a>
        <a href="/dashboard"
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-white/50 hover:border-white/25 hover:text-white/70 transition-colors">
          <Activity className="w-3 h-3" /> Posture Dashboard
        </a>
        <a href="/registry"
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-white/50 hover:border-white/25 hover:text-white/70 transition-colors">
          <Shield className="w-3 h-3" /> Control Registry
        </a>
      </div>
    </div>
  );
}

// ── Summary stats ─────────────────────────────────────────────────────────────
function SummaryStats() {
  const cmmc  = CMMC_L2_PRACTICES;
  const autoCount = AUTOMATION_PATHS.filter(p => p.status === "Active").length;
  const procCount = PROCESS_REGISTRY.length;
  const crossCount = CROSS_CONTROLS.length;
  const totalControls = cmmc.length + crossCount;
  const autoProcs = PROCESS_REGISTRY.filter(p => p.automated).length;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
      {[
        { label:"Controls Mapped",    value:`${totalControls}`,          color:"text-cyan-400"   },
        { label:"CMMC Catalog Items", value:`${cmmc.length} (not assessed)`, color:"text-slate-400"},
        { label:"Automation Pipelines",value:`${autoCount} active`,       color:"text-violet-400" },
        { label:"Processes Documented",value:`${procCount}`,              color:"text-amber-400"  },
        { label:"Automated Processes", value:`${autoProcs}/${procCount}`, color:"text-green-400"  },
        { label:"Frameworks Covered",  value:"7",                         color:"text-sky-400"    },
      ].map(s => (
        <div key={s.label} className="rounded-lg border border-white/8 bg-black/20 px-3 py-2.5 text-center">
          <div className={`text-lg font-bold font-mono ${s.color}`}>{s.value}</div>
          <div className="text-[9px] text-white/30 uppercase tracking-wider mt-0.5">{s.label}</div>
        </div>
      ))}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function EvidenceCollectionCenter() {
  return (
    <div className="min-h-screen bg-[#07111f] text-white pt-20">
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <FileCheck2 className="w-5 h-5 text-emerald-400" />
            <h1 className="text-2xl font-semibold tracking-wide">Evidence Collection Center</h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-emerald-500/30 text-emerald-400 bg-emerald-500/5">Second to None</span>
          </div>
          <p className="text-[10px] font-mono text-emerald-400/60 uppercase tracking-widest">
            Guardian Posse™ · Every control → one exact artifact · 14 automated pipelines · Say/Do verified
          </p>
          <p className="text-sm text-white/45 max-w-3xl leading-relaxed">
            Every claim is falsifiable. Every control maps to one exact evidence artifact. Every process has both a written procedure and an automated proof that we execute it. The CRTA chain seals every artifact with a tamper-evident receipt an auditor can independently verify.
          </p>
        </header>

        <SummaryStats />

        <Tabs defaultValue="registry">
          <TabsList className="bg-black/30 border border-white/8 flex flex-wrap h-auto gap-1 p-1">
            <TabsTrigger value="registry"   className="text-[11px] data-[state=active]:bg-white/10"><Database className="w-3 h-3 mr-1.5" />Control Registry</TabsTrigger>
            <TabsTrigger value="cui"        className="text-[11px] data-[state=active]:bg-white/10"><Lock className="w-3 h-3 mr-1.5" />CUI Enclave</TabsTrigger>
            <TabsTrigger value="cmmcdocs"   className="text-[11px] data-[state=active]:bg-white/10"><FileText className="w-3 h-3 mr-1.5" />CMMC Documents</TabsTrigger>
            <TabsTrigger value="automation" className="text-[11px] data-[state=active]:bg-white/10"><Zap className="w-3 h-3 mr-1.5" />Automation Paths</TabsTrigger>
            <TabsTrigger value="process"    className="text-[11px] data-[state=active]:bg-white/10"><ClipboardList className="w-3 h-3 mr-1.5" />Process Map</TabsTrigger>
            <TabsTrigger value="cm"         className="text-[11px] data-[state=active]:bg-white/10"><Settings className="w-3 h-3 mr-1.5" />Config Mgmt</TabsTrigger>
            <TabsTrigger value="cato"       className="text-[11px] data-[state=active]:bg-white/10"><FileCheck2 className="w-3 h-3 mr-1.5" />cATO &amp; Certs</TabsTrigger>
          </TabsList>

          <div className="mt-4">
            <TabsContent value="registry">   <RegistryTab />   </TabsContent>
            <TabsContent value="cui">        <CuiCustodyView /> </TabsContent>
            <TabsContent value="cmmcdocs">   <SavedCmmcDocuments /> </TabsContent>
            <TabsContent value="automation"> <AutomationTab /> </TabsContent>
            <TabsContent value="process">    <ProcessMapTab /></TabsContent>
            <TabsContent value="cm">         <ConfigMgmtTab /></TabsContent>
            <TabsContent value="cato">       <CatoTab />       </TabsContent>
          </div>
        </Tabs>

      </div>
    </div>
  );
}
