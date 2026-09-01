/**
 * CMMC L2 Evidence Hub — /cmmc-evidence
 *
 * Full hub: compliance scorecard, evidence table with OT Comply links + remarks,
 * PoAM tracker, evidence file uploads, Excel/PDF exports, email report.
 */
import { Fragment, useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, FileText, Download, Mail, Upload, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, Clock, ExternalLink, RefreshCw,
  FileSpreadsheet, FileText as FilePdf, MessageSquare, Paperclip, Search, Filter,
  Send, X, Plus, Loader2, Cpu, HardDrive, Package, Activity,
} from "lucide-react";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { openPrintReport } from "@/lib/print-report";
import { useAdminActionGate } from "@/components/AdminActionGate";
import { CMMC_L2_PRACTICES } from "@workspace/cmmc-l2-practices";

const API = getApiBase();

// ── Brand tokens ──────────────────────────────────────────────────────────────
const bg     = "#0a0e1a";
const card   = "#0f1629";
const text   = "#f0f4ff";
const muted  = "rgba(240,244,255,0.60)";
const navy   = "#1a237e";
const teal   = "#2dd4bf";
const violet = "#a78bfa";
const amber  = "#fbbf24";
const emerald= "#34d399";
const rose   = "#fb7185";
const sky    = "#38bdf8";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Practice {
  id: string;
  domain: string;
  domainFull: string;
  level: "L1" | "L2";
  title: string;
  description: string;
  status: "MET" | "PARTIAL" | "NOT_MET" | "N/A";
  mechanism: string;
  gpReceipt: string;
  otComplyLink: string;
  otComplyApiLink: string;
  hasOtComplyEvidence: boolean;
  remarks: string;
}

interface EvidenceArtifact {
  id: string;
  sourceType: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  description: string;
  collectedAt: string;
  receipt: { id?: string; tag?: string; prevTag?: string; ts?: string } | null;
  otcomplyDelivery: null | {
    provider: "otcomply";
    recordId: string;
    bundleId: string | null;
    status: string;
    providerHash: string | null;
    localSha256: string;
    controlIds: string[];
    uploadedAt: string;
    generatedDocumentation: null | {
      kind: "generated-draft";
      basis: "SANS Institute example documentation";
      status: "review-required";
      documentId: string | null;
    };
  };
  links: Array<{ id: number; controlId: string; state: "suggested" | "accepted" | "rejected"; rationale: string; reviewedAt?: string | null }>;
}

interface CmmcPolicy {
  id: string;
  projectId: number | null;
  policyKey: string;
  cmPlanRef: string;
  title: string;
  version: string;
  content: string;
  controlIds: string[];
  contentSha256: string;
  status: "draft" | "pending_review" | "approved" | "rejected" | "superseded";
  createdBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRationale: string | null;
  documentationOnly: true;
  complianceEffect: "none";
  configurationManagement: {
    planId: string;
    entryId: string;
    relationship: "controlled-document";
    route: string;
    evidenceEffect: "none";
  };
}

interface DomainSummary {
  domain: string; domainFull: string; total: number; met: number;
  partial: number; notMet: number; na: number; pct: number;
}

interface HubStatus {
  score: { total: number; met: number; partial: number; notMet: number; na: number; applicable: number; pct: number; sprs: number };
  domains: DomainSummary[];
  evidenceItemsRecorded: number;
  poamCount: number;
  readyForAssessment: boolean;
  evidencePosture?: {
    totalControls: number;
    applicableControls: number;
    approvedDocumentation: number;
    acceptedImplementationEvidence: number;
    evidenceComplete: number;
    policiesInDraft: number;
    policiesPendingReview: number;
  };
  generatedAt: string;
  baseline: {
    framework: string;
    cmmcVersion: string;
    nistBaseline: string;
    requirementCount: number;
    domainCount: number;
    phaseStatus: string;
    lastReviewed: string;
    sources: { label: string; url: string }[];
  };
}

interface PoamItem {
  poamId: string; practiceId: string; domain: string; domainFull: string;
  title: string; status: string; weakness: string; scheduledCompletion: string;
  resourcesRequired: string; milestones: { milestone: string; date: string }[];
  notes: string[];
}


interface EvidenceCoverageControl {
  id: string; domain: string; domainFull: string; title: string; postureStatus: string;
  documentation: { total: number; approved: number; pendingReview: number; draft: number };
  implementation: { accepted: number; pendingReview: number; rejected: number };
  hasApprovedDocumentation: boolean; hasAcceptedImplementationEvidence: boolean;
  evidenceComplete: boolean; evidenceNeeded: string[]; scoringEffect: "none";
}

interface EvidenceCoverage {
  summary: {
    total: number; withApprovedDocumentation: number;
    withAcceptedImplementationEvidence: number; evidenceComplete: number; needingEvidence: number;
  };
  controls: EvidenceCoverageControl[];
}

// ── Status color helpers ──────────────────────────────────────────────────────

function statusColor(s: string): string {
  return s === "MET" ? emerald : s === "PARTIAL" ? amber : s === "NOT_MET" ? rose : muted;
}
function statusBg(s: string): string {
  return s === "MET" ? `${emerald}18` : s === "PARTIAL" ? `${amber}18` : s === "NOT_MET" ? `${rose}18` : "rgba(240,244,255,0.05)";
}
function statusBorder(s: string): string {
  return s === "MET" ? `${emerald}40` : s === "PARTIAL" ? `${amber}40` : s === "NOT_MET" ? `${rose}40` : "rgba(240,244,255,0.12)";
}

// ── Tab nav ───────────────────────────────────────────────────────────────────

type Tab = "overview" | "evidence" | "coverage" | "policies" | "poam" | "exports" | "uploads" | "inventory";

function TabNav({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "overview",  label: "Overview",        icon: <Shield size={13} /> },
    { id: "evidence",  label: "Evidence Table",  icon: <FileText size={13} /> },
    { id: "coverage",  label: "110-Control Coverage", icon: <CheckCircle2 size={13} /> },
    { id: "policies",  label: "Policy Register", icon: <Shield size={13} /> },
    { id: "poam",      label: "PoAM",            icon: <AlertTriangle size={13} /> },
    { id: "exports",   label: "Export & Email",  icon: <Download size={13} /> },
    { id: "uploads",   label: "Evidence Uploads",icon: <Upload size={13} /> },
    { id: "inventory", label: "System Inventory", icon: <Cpu size={13} /> },
  ];
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 28 }}>
      {tabs.map(t => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "8px 16px", borderRadius: 8, fontSize: 12.5, fontWeight: 600,
            fontFamily: "ui-monospace, monospace",
            background: active === t.id ? teal : "transparent",
            color: active === t.id ? "#0a0e1a" : muted,
            border: `1px solid ${active === t.id ? teal : "rgba(255,255,255,0.12)"}`,
            cursor: "pointer", transition: "all 0.15s",
          }}
        >
          {t.icon}{t.label}
        </button>
      ))}
    </div>
  );
}

// ── Score ring ────────────────────────────────────────────────────────────────

function ScoreRing({ pct, size = 120 }: { pct: number; size?: number }) {
  const r = (size - 16) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * (pct / 100);
  const color = pct >= 90 ? emerald : pct >= 70 ? amber : rose;
  return (
    <svg width={size} height={size} style={{ flexShrink: 0 }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={12} />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={12}
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
        transform={`rotate(-90 ${size/2} ${size/2})`}
        style={{ transition: "stroke-dasharray 0.8s ease" }} />
      <text x={size/2} y={size/2 - 6} textAnchor="middle" fill={color}
        fontSize={size === 120 ? 22 : 14} fontWeight={700} fontFamily="'Cormorant Garamond', serif">
        {pct}%
      </text>
      <text x={size/2} y={size/2 + 12} textAnchor="middle" fill={muted} fontSize={9} fontFamily="ui-monospace, monospace">
        CMMC L2
      </text>
    </svg>
  );
}

// ── Overview tab ──────────────────────────────────────────────────────────────

function OverviewTab({ status }: { status: HubStatus | null }) {
  if (!status) return <div style={{ color: muted, fontSize: 13, textAlign: "center", padding: "60px 0" }}>Loading scorecard…</div>;
  const { score, domains } = status;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Top summary row */}
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
        {/* Score ring card */}
        <div style={{ background: card, border: `1px solid ${navy}80`, borderRadius: 14, padding: "28px 24px", display: "flex", gap: 28, alignItems: "center", flex: "0 0 auto" }}>
          <ScoreRing pct={score.pct} size={120} />
          <div>
            <div style={{ fontSize: 11, fontFamily: "ui-monospace, monospace", color: teal, textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 8 }}>CMMC Level 2 Score</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 24px" }}>
              {[
                { label: "MET",     val: score.met,     color: emerald },
                { label: "PARTIAL", val: score.partial,  color: amber   },
                { label: "NOT MET", val: score.notMet,   color: rose    },
                { label: "N/A",     val: score.na,       color: muted   },
              ].map(r => (
                <div key={r.label}>
                  <span style={{ fontSize: 18, fontWeight: 700, color: r.color, fontFamily: "'Cormorant Garamond', serif" }}>{r.val}</span>
                  <span style={{ fontSize: 10, color: muted, marginLeft: 6, fontFamily: "ui-monospace, monospace" }}>{r.label}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12, padding: "6px 12px", background: `${navy}40`, borderRadius: 6, fontSize: 12 }}>
              <span style={{ color: muted }}>SPRS Estimate: </span>
              <span style={{ color: score.sprs >= 0 ? emerald : rose, fontWeight: 700, fontFamily: "'Cormorant Garamond', serif", fontSize: 16 }}>{score.sprs}</span>
            </div>
          </div>
        </div>

        {/* Status cards */}
        <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 12 }}>
          {[
            { label: "Open PoAM Items",   val: status.poamCount,               color: status.poamCount === 0 ? emerald : amber },
            { label: "Evidence Recorded", val: status.evidenceItemsRecorded,    color: teal },
            { label: "Evidence Posture", val: status.readyForAssessment ? "READY" : "IN PROGRESS", color: status.readyForAssessment ? emerald : amber },
            { label: "Evidence Complete", val: status.evidencePosture?.evidenceComplete ?? 0, color: status.evidencePosture?.evidenceComplete ? emerald : amber },
            { label: "Applicable Practices", val: score.applicable,             color: sky },
          ].map(c => (
            <div key={c.label} style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 12, padding: "18px 16px" }}>
              <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>{c.label}</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: c.color, fontFamily: "'Cormorant Garamond', serif" }}>{c.val}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ background: `${sky}0d`, border: `1px solid ${sky}40`, borderRadius: 12, padding: "16px 18px" }}>
        <div style={{ color: sky, fontSize: 11, fontWeight: 700, fontFamily: "ui-monospace, monospace", textTransform: "uppercase", letterSpacing: "0.1em" }}>
          Current CMMC baseline
        </div>
        <div style={{ color: text, fontSize: 13, marginTop: 7 }}>
          {status.baseline.requirementCount} requirements across {status.baseline.domainCount} domains · {status.baseline.nistBaseline}
        </div>
        <div style={{ color: amber, fontSize: 12, marginTop: 5 }}>{status.baseline.phaseStatus}</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 9 }}>
          {status.baseline.sources.map(source => (
            <a key={source.url} href={source.url} target="_blank" rel="noreferrer" style={{ color: sky, fontSize: 11 }}>
              {source.label} ↗
            </a>
          ))}
          <span style={{ color: muted, fontSize: 11 }}>Reviewed {status.baseline.lastReviewed}</span>
        </div>
      </div>

      {/* Domain table */}
      <div style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: text }}>Domain-by-Domain Breakdown</div>
          <div style={{ fontSize: 11, color: muted, fontFamily: "ui-monospace, monospace", marginTop: 2 }}>All 14 CMMC L2 domains · self-assessed against NIST SP 800-171 Revision 2</div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: `${navy}60` }}>
                {["Domain","Name","Total","MET","PARTIAL","NOT MET","N/A","Score"].map(h => (
                  <th key={h} style={{ padding: "10px 14px", textAlign: h === "Name" ? "left" : "center", color: muted, fontFamily: "ui-monospace, monospace", fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {domains.map((d, i) => (
                <tr key={d.domain} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.015)" }}>
                  <td style={{ padding: "9px 14px", fontFamily: "ui-monospace, monospace", fontWeight: 700, color: sky }}>{d.domain}</td>
                  <td style={{ padding: "9px 14px", color: text, whiteSpace: "nowrap" }}>{d.domainFull}</td>
                  <td style={{ padding: "9px 14px", textAlign: "center", color: muted }}>{d.total}</td>
                  <td style={{ padding: "9px 14px", textAlign: "center", color: emerald, fontWeight: 700 }}>{d.met}</td>
                  <td style={{ padding: "9px 14px", textAlign: "center", color: d.partial > 0 ? amber : muted }}>{d.partial}</td>
                  <td style={{ padding: "9px 14px", textAlign: "center", color: d.notMet > 0 ? rose : muted }}>{d.notMet}</td>
                  <td style={{ padding: "9px 14px", textAlign: "center", color: muted }}>{d.na}</td>
                  <td style={{ padding: "9px 14px", textAlign: "center" }}>
                    <span style={{ color: d.pct >= 90 ? emerald : d.pct >= 70 ? amber : rose, fontWeight: 700, fontFamily: "'Cormorant Garamond', serif", fontSize: 14 }}>{d.pct}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* OT Comply link */}
      <div style={{ background: `${teal}0a`, border: `1px solid ${teal}30`, borderRadius: 12, padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: teal, fontFamily: "ui-monospace, monospace" }}>OT Comply Intelligence</div>
          <div style={{ fontSize: 12, color: muted, marginTop: 3 }}>Evidence uploaded through OT Comply is linked per-practice in the Evidence Table tab. Use the Document Intelligence API to inspect parsed records.</div>
        </div>
        <a href="https://otcomply.com" target="_blank" rel="noreferrer" style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", background: `${teal}20`, border: `1px solid ${teal}50`, borderRadius: 8, color: teal, fontSize: 12, fontWeight: 700, fontFamily: "ui-monospace, monospace", textDecoration: "none", whiteSpace: "nowrap" }}>
          Open OT Comply <ExternalLink size={11} />
        </a>
      </div>
    </div>
  );
}

// ── Evidence table tab ────────────────────────────────────────────────────────

function EvidenceTableTab({ token }: { token: string | null }) {
  const [practices, setPractices] = useState<Practice[]>([]);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState("");
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText]   = useState("");
  const [savingId, setSavingId]   = useState<string | null>(null);
  const [expanded, setExpanded]   = useState<string | null>(null);
  const [evidenceControl, setEvidenceControl] = useState<Practice | null>(null);
  const [evidenceArtifacts, setEvidenceArtifacts] = useState<EvidenceArtifact[]>([]);
  const [evidencePolicies, setEvidencePolicies] = useState<CmmcPolicy[]>([]);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [evidenceError, setEvidenceError] = useState("");
  const [policyWarning, setPolicyWarning] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [exportProjectId, setExportProjectId] = useState("");
  const [collectionResult, setCollectionResult] = useState("");
  const [otcomplyWorkingId, setOtcomplyWorkingId] = useState<string | null>(null);
  const [otcomplyResult, setOtcomplyResult] = useState("");
  const evidenceRequestRef = useRef(0);

  const authHeaders = useCallback((json = false) => {
    const headers: Record<string, string> = {};
    if (json) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;
    return headers;
  }, [token]);

  async function openEvidence(practice: Practice) {
    const requestId = ++evidenceRequestRef.current;
    setEvidenceControl(practice);
    setEvidenceArtifacts([]);
    setEvidencePolicies([]);
    setEvidenceLoading(true);
    setEvidenceError("");
    setPolicyWarning("");
    try {
      const artifactResponse = await fetch(`${API}/api/cmmc-hub/evidence/artifacts?controlId=${encodeURIComponent(practice.id)}`, {
        headers: authHeaders(), credentials: "include",
      });
      if (!artifactResponse.ok) throw new Error(`Evidence service returned ${artifactResponse.status}`);
      const artifactData = await artifactResponse.json();
      if (requestId === evidenceRequestRef.current) {
        setEvidenceArtifacts(artifactData.artifacts ?? []);
      }
      const policyResponse = await fetch(`${API}/api/cmmc-hub/policies?controlId=${encodeURIComponent(practice.id)}`, {
        headers: authHeaders(), credentials: "include",
      });
      if (policyResponse.ok) {
        const policyData = await policyResponse.json();
        if (requestId === evidenceRequestRef.current) setEvidencePolicies(policyData.policies ?? []);
      } else if (requestId === evidenceRequestRef.current) {
        setPolicyWarning(`Policy records are temporarily unavailable (${policyResponse.status}); collected evidence remains visible.`);
      }
    } catch (error) {
      if (requestId === evidenceRequestRef.current) {
        setEvidenceArtifacts([]);
        setEvidenceError(error instanceof Error ? error.message : "Evidence could not be loaded");
      }
    } finally {
      if (requestId === evidenceRequestRef.current) setEvidenceLoading(false);
    }
  }

  async function collectHostEvidence() {
    setCollecting(true);
    setEvidenceError("");
    setCollectionResult("");
    try {
      const r = await fetch(`${API}/api/cmmc-hub/evidence/collect-host`, {
        method: "POST",
        headers: authHeaders(true),
        credentials: "include",
        body: JSON.stringify(exportProjectId.trim() ? { projectId: Number(exportProjectId) } : {}),
      });
      if (!r.ok) throw new Error(`Collector returned ${r.status}`);
      const data = await r.json();
      setCollectionResult(
        `${data.artifacts?.length ?? 0} observations collected as suggested evidence · run ${data.runId}`,
      );
      if (evidenceControl) await openEvidence(evidenceControl);
    } catch (error) {
      setEvidenceError(error instanceof Error ? error.message : "Host collection failed");
    } finally {
      setCollecting(false);
    }
  }

  async function exportOscal() {
    const projectQuery = exportProjectId.trim()
      ? `?projectId=${encodeURIComponent(exportProjectId.trim())}`
      : "";
    const r = await fetch(`${API}/api/cmmc-hub/evidence/export/oscal${projectQuery}`, {
      headers: authHeaders(), credentials: "include",
    });
    if (!r.ok) { setEvidenceError(`OSCAL export returned ${r.status}`); return; }
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cmmc-oscal-assessment-results.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadArtifact(artifact: EvidenceArtifact) {
    const r = await fetch(`${API}/api/cmmc-hub/evidence/artifacts/${artifact.id}/download`, {
      headers: authHeaders(), credentials: "include",
    });
    if (!r.ok) { setEvidenceError(`Artifact download returned ${r.status}`); return; }
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = artifact.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function sendToOTComply(artifact: EvidenceArtifact) {
    if (!evidenceControl) return;
    setOtcomplyWorkingId(artifact.id);
    setOtcomplyResult("");
    setEvidenceError("");
    try {
      const response = await fetch(
        `${API}/api/cmmc-hub/evidence/artifacts/${encodeURIComponent(artifact.id)}/otcomply-upload`,
        {
          method: "POST",
          headers: authHeaders(true),
          credentials: "include",
          body: JSON.stringify({ controlIds: [evidenceControl.id] }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        const message = data.error === "otcomply_not_configured"
          ? "OTComply upload is not configured on the server."
          : `OTComply upload failed: ${data.error ?? response.status}`;
        throw new Error(message);
      }
      const draftWarning = data.delivery?.generatedDocumentation
        ? " Generated SANS-example documentation is a review-required draft and is not implementation evidence."
        : "";
      setOtcomplyResult(
        `${data.reused ? "Existing" : "New"} OTComply record ${data.delivery.recordId} · ${data.delivery.status}.${draftWarning}`,
      );
      await openEvidence(evidenceControl);
    } catch (error) {
      setEvidenceError(error instanceof Error ? error.message : "OTComply upload failed");
    } finally {
      setOtcomplyWorkingId(null);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const r = await fetch(`${API}/api/cmmc-hub/evidence`, { headers, credentials: "include" });
      if (r.ok) { const d = await r.json(); setPractices(d.practices ?? []); }
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function saveRemarks(id: string, remarks: string) {
    setSavingId(id);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      await fetch(`${API}/api/cmmc-hub/evidence/${id}/remarks`, {
        method: "PATCH", headers, credentials: "include", body: JSON.stringify({ remarks }),
      });
      setPractices(prev => prev.map(p => p.id === id ? { ...p, remarks } : p));
      setEditingId(null);
    } finally { setSavingId(null); }
  }

  const domains = ["ALL", ...Array.from(new Set(practices.map(p => p.domain))).sort()];
  const statuses = ["ALL", "MET", "PARTIAL", "NOT_MET", "N/A"];

  const filtered = practices.filter(p => {
    if (domainFilter !== "ALL" && p.domain !== domainFilter) return false;
    if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return p.id.toLowerCase().includes(q) || p.title.toLowerCase().includes(q) ||
             p.domainFull.toLowerCase().includes(q) || p.mechanism.toLowerCase().includes(q);
    }
    return true;
  });

  if (loading) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "80px 0", gap: 10, color: muted }}>
      <Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} />
      <span style={{ fontSize: 13, fontFamily: "ui-monospace, monospace" }}>Loading 110 practices…</span>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Filters */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: muted }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search practice ID, title, mechanism…"
            style={{ width: "100%", background: card, border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "8px 10px 8px 32px", color: text, fontSize: 12.5, fontFamily: "ui-monospace, monospace", boxSizing: "border-box" }}
          />
        </div>
        <select value={domainFilter} onChange={e => setDomainFilter(e.target.value)}
          style={{ background: card, border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "8px 10px", color: text, fontSize: 12, fontFamily: "ui-monospace, monospace" }}>
          {domains.map(d => <option key={d} value={d}>{d === "ALL" ? "All Domains" : d}</option>)}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          style={{ background: card, border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "8px 10px", color: text, fontSize: 12, fontFamily: "ui-monospace, monospace" }}>
          {statuses.map(s => <option key={s} value={s}>{s === "ALL" ? "All Statuses" : s}</option>)}
        </select>
        <button onClick={load} style={{ display: "flex", alignItems: "center", gap: 5, padding: "8px 12px", background: "transparent", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, color: muted, fontSize: 12, cursor: "pointer" }}>
          <RefreshCw size={12} /> Refresh
        </button>
        <button data-testid="btn-collect-live-host" onClick={collectHostEvidence} disabled={collecting}
          style={{ display: "flex", alignItems: "center", gap: 5, padding: "8px 12px", background: `${teal}12`, border: `1px solid ${teal}45`, borderRadius: 8, color: teal, fontSize: 12, cursor: collecting ? "wait" : "pointer" }}>
          {collecting ? <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> : <Activity size={12} />}
          {collecting ? "Collecting…" : "Collect Live Host"}
        </button>
        <button data-testid="btn-export-oscal" onClick={exportOscal}
          style={{ display: "flex", alignItems: "center", gap: 5, padding: "8px 12px", background: `${violet}12`, border: `1px solid ${violet}45`, borderRadius: 8, color: violet, fontSize: 12, cursor: "pointer" }}>
          <Download size={12} /> OSCAL 1.1.2
        </button>
        <input
          aria-label="Project ID for collection and OSCAL export"
          value={exportProjectId}
          onChange={e => setExportProjectId(e.target.value.replace(/\D/g, ""))}
          placeholder="Project ID (owners)"
          inputMode="numeric"
          style={{ width: 142, background: card, border: "1px solid rgba(255,255,255,.12)", borderRadius: 8, padding: "8px 10px", color: text, fontSize: 11 }}
        />
        {collectionResult && (
          <div data-testid="collection-result" role="status" style={{ flexBasis: "100%", color: emerald, fontSize: 11.5, fontFamily: "ui-monospace, monospace" }}>
            {collectionResult}
          </div>
        )}
        <button
          onClick={() => {
            const byDomain: Record<string, typeof filtered> = {};
            for (const p of filtered) {
              (byDomain[p.domain] ??= []).push(p);
            }
            const statusColor: Record<string, string> = {
              MET: "#22c55e", PARTIAL: "#f59e0b", "NOT MET": "#ef4444", "N/A": "#94a3b8",
            };
            const rows = filtered.map(p => `
              <tr>
                <td style="padding:6px 8px;font-family:monospace;font-size:11px">${p.id}</td>
                <td style="padding:6px 8px;font-size:12px">${p.domain ?? ""}</td>
                <td style="padding:6px 8px;text-align:center">
                  <span style="display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;background:${statusColor[p.status] ?? "#6b7280"}22;color:${statusColor[p.status] ?? "#6b7280"}">${p.status}</span>
                </td>
                <td style="padding:6px 8px;font-size:11px;max-width:260px">${(p as any).mechanism ?? (p as any).evidence ?? ""}</td>
                <td style="padding:6px 8px;font-size:11px;color:#64748b">${(p as any).remarks ?? ""}</td>
              </tr>`).join("");
            const summary = Object.entries(
              filtered.reduce<Record<string, number>>((acc, p) => { acc[p.status] = (acc[p.status] ?? 0) + 1; return acc; }, {})
            ).map(([s, n]) => `<span style="margin-right:16px"><b>${n}</b> ${s}</span>`).join("");
            const bodyHtml = `
              <h2 style="font-family:monospace;font-size:13px;color:#334155;margin:0 0 8px">CMMC L2 Compliance Scorecard</h2>
              <p style="font-size:12px;color:#64748b;margin:0 0 16px">${summary}</p>
              <table style="width:100%;border-collapse:collapse;font-family:sans-serif">
                <thead>
                  <tr style="background:#f1f5f9">
                    <th style="padding:6px 8px;font-size:11px;text-align:left;color:#475569">Practice</th>
                    <th style="padding:6px 8px;font-size:11px;text-align:left;color:#475569">Domain</th>
                    <th style="padding:6px 8px;font-size:11px;text-align:left;color:#475569">Status</th>
                    <th style="padding:6px 8px;font-size:11px;text-align:left;color:#475569">Mechanism / Evidence</th>
                    <th style="padding:6px 8px;font-size:11px;text-align:left;color:#475569">Remarks</th>
                  </tr>
                </thead>
                <tbody>${rows}</tbody>
              </table>`;
            openPrintReport("CMMC L2 Compliance Scorecard", bodyHtml);
          }}
          data-testid="btn-export-scorecard-pdf"
          style={{ display: "flex", alignItems: "center", gap: 5, padding: "8px 12px", background: "transparent", border: `1px solid rgba(99,179,237,0.35)`, borderRadius: 8, color: "#63b3ed", fontSize: 12, cursor: "pointer" }}
        >
          <FilePdf size={12} /> Print / Export PDF
        </button>
        <span style={{ fontSize: 11, color: muted, fontFamily: "ui-monospace, monospace" }}>{filtered.length} / {practices.length} practices</span>
      </div>

      {/* Table */}
      <div style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: `${navy}70` }}>
                {["Practice","Domain","Lvl","Status","GP Receipt","Mechanism / Evidence","OT Comply","Remarks",""].map(h => (
                  <th key={h} style={{ padding: "10px 12px", textAlign: "left", color: muted, fontFamily: "ui-monospace, monospace", fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, i) => (
                <Fragment key={p.id}>
                  <tr
                    style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.015)", cursor: "pointer" }}
                    onClick={() => setExpanded(expanded === p.id ? null : p.id)}
                  >
                    <td style={{ padding: "9px 12px", fontFamily: "ui-monospace, monospace", fontWeight: 700, color: sky, whiteSpace: "nowrap", fontSize: 11 }}>{p.id}</td>
                    <td style={{ padding: "9px 12px", color: muted, fontFamily: "ui-monospace, monospace", fontSize: 11 }}>{p.domain}</td>
                    <td style={{ padding: "9px 12px" }}>
                      <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 4, background: p.level === "L1" ? `${teal}20` : `${violet}20`, color: p.level === "L1" ? teal : violet, fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>{p.level}</span>
                    </td>
                    <td style={{ padding: "9px 12px" }}>
                      <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 5, background: statusBg(p.status), color: statusColor(p.status), border: `1px solid ${statusBorder(p.status)}`, fontFamily: "ui-monospace, monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                        {p.status === "NOT_MET" ? "NOT MET" : p.status}
                      </span>
                    </td>
                    <td style={{ padding: "9px 12px", fontFamily: "ui-monospace, monospace", fontSize: 10, color: violet, whiteSpace: "nowrap" }}>{p.gpReceipt}</td>
                    <td style={{ padding: "9px 12px", color: "rgba(240,244,255,0.80)", maxWidth: 280, lineHeight: 1.5 }}>
                      <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: expanded === p.id ? "normal" : "nowrap", maxWidth: 280 }}>{p.mechanism}</div>
                    </td>
                    <td style={{ padding: "9px 12px" }}>
                      <button
                        data-testid={`otc-evidence-${p.id}`}
                        onClick={e => e.stopPropagation()}
                        title="View OT Comply evidence for this practice"
                        onMouseDown={() => openEvidence(p)}
                        style={{ display: "flex", alignItems: "center", gap: 4, color: teal, fontSize: 11, fontFamily: "ui-monospace, monospace", background: "transparent", border: 0, padding: 0, cursor: "pointer", whiteSpace: "nowrap" }}
                      >
                        <FileText size={10} /> OTC Evidence
                      </button>
                    </td>
                    <td style={{ padding: "9px 12px", maxWidth: 200 }}>
                      {editingId === p.id ? (
                        <div style={{ display: "flex", gap: 4 }} onClick={e => e.stopPropagation()}>
                          <input
                            autoFocus value={editText} onChange={e => setEditText(e.target.value)}
                            onKeyDown={e => { if (e.key === "Enter") saveRemarks(p.id, editText); if (e.key === "Escape") setEditingId(null); }}
                            style={{ flex: 1, background: "#0a0e1a", border: `1px solid ${teal}60`, borderRadius: 5, padding: "4px 8px", color: text, fontSize: 11, fontFamily: "ui-monospace, monospace", minWidth: 120 }}
                          />
                          <button onClick={() => saveRemarks(p.id, editText)} disabled={savingId === p.id}
                            style={{ padding: "4px 8px", background: `${teal}20`, border: `1px solid ${teal}50`, borderRadius: 5, color: teal, fontSize: 10, cursor: "pointer" }}>
                            {savingId === p.id ? <Loader2 size={10} style={{ animation: "spin 1s linear infinite" }} /> : "✓"}
                          </button>
                          <button onClick={() => setEditingId(null)}
                            style={{ padding: "4px 6px", background: "transparent", border: "none", color: muted, cursor: "pointer" }}>
                            <X size={10} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={e => e.stopPropagation()}>
                          <span style={{ color: p.remarks ? text : muted, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 160 }}>
                            {p.remarks || "(add remark)"}
                          </span>
                          <button onClick={() => { setEditingId(p.id); setEditText(p.remarks); }}
                            style={{ background: "transparent", border: "none", color: muted, cursor: "pointer", padding: 2, flexShrink: 0 }}>
                            <MessageSquare size={10} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "9px 8px", color: muted }}>
                      {expanded === p.id ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </td>
                  </tr>
                  {expanded === p.id && (
                    <tr key={`${p.id}-exp`} style={{ background: `${navy}30` }}>
                      <td colSpan={9} style={{ padding: "14px 20px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          <div style={{ fontSize: 12, color: text, fontWeight: 600 }}>{p.title}</div>
                          <div style={{ fontSize: 12, color: muted, lineHeight: 1.6 }}>{p.description}</div>
                          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 11, fontFamily: "ui-monospace, monospace" }}>
                            <span style={{ color: muted }}>Domain: <span style={{ color: sky }}>{p.domainFull}</span></span>
                            <span style={{ color: muted }}>Receipt: <span style={{ color: violet }}>{p.gpReceipt}</span></span>
                            <span style={{ color: muted }}>Level: <span style={{ color: p.level === "L1" ? teal : violet }}>{p.level}</span></span>
                          </div>
                          <button onClick={() => openEvidence(p)}
                            style={{ display: "inline-flex", alignItems: "center", gap: 5, color: teal, fontSize: 11, fontFamily: "ui-monospace, monospace", background: "transparent", border: 0, padding: 0, cursor: "pointer" }}>
                            <FileText size={11} /> View collected evidence for {p.id}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* OT Comply note */}
      <div style={{ padding: "12px 16px", background: `${teal}08`, border: `1px solid ${teal}25`, borderRadius: 10, fontSize: 11.5, color: muted, lineHeight: 1.6 }}>
        <strong style={{ color: teal }}>Auditable evidence linking: </strong>
        Each row opens owner-scoped records from the durable evidence registry. Machine observations enter pending review and never change a practice status automatically.
      </div>

      <AnimatePresence>
        {evidenceControl && (
          <motion.div data-testid="evidence-viewer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setEvidenceControl(null)}
            style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(2,6,18,.78)", display: "flex", justifyContent: "flex-end" }}>
            <motion.aside initial={{ x: 60 }} animate={{ x: 0 }} exit={{ x: 60 }} onClick={e => e.stopPropagation()}
              style={{ width: "min(620px,100%)", height: "100%", overflowY: "auto", background: bg, borderLeft: `1px solid ${teal}35`, padding: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
                <div>
                  <div style={{ color: teal, fontFamily: "ui-monospace,monospace", fontSize: 11, fontWeight: 700 }}>{evidenceControl.id}</div>
                  <h2 style={{ margin: "5px 0", fontSize: 22 }}>{evidenceControl.title}</h2>
                  <div style={{ color: muted, fontSize: 12 }}>Collected evidence · independent review required</div>
                </div>
                <button aria-label="Close evidence viewer" onClick={() => setEvidenceControl(null)}
                  style={{ background: "transparent", border: 0, color: muted, cursor: "pointer" }}><X size={20} /></button>
              </div>
              {evidenceLoading && <div style={{ color: muted }}><Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> Loading evidence…</div>}
              {evidenceError && <div role="alert" style={{ color: rose, padding: 12, border: `1px solid ${rose}40`, borderRadius: 8 }}>{evidenceError}</div>}
              {policyWarning && <div role="status" style={{ color: amber, padding: 12, border: `1px solid ${amber}40`, borderRadius: 8 }}>{policyWarning}</div>}
              {!evidenceLoading && !evidenceError && evidenceArtifacts.length === 0 && evidencePolicies.length === 0 && (
                <div data-testid="evidence-empty-state" style={{ padding: 24, border: "1px dashed rgba(255,255,255,.16)", borderRadius: 12, color: muted, lineHeight: 1.7 }}>
                  <strong style={{ color: text }}>No collected records for this practice.</strong><br />
                  Run the live collector for host-observable practices or upload a scoped policy, procedure, log, screenshot, or test result. No placeholder evidence has been created.
                </div>
              )}
              {!evidenceLoading && evidencePolicies.length > 0 && (
                <section data-testid="practice-policy-evidence" style={{ display: "grid", gap: 10 }}>
                  <div style={{ color: violet, fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}>
                    Linked policy documentation
                  </div>
                  {evidencePolicies.map(policy => (
                    <article key={policy.id} style={{ padding: 16, borderRadius: 12, border: `1px solid ${violet}35`, background: `${violet}08` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <strong style={{ fontSize: 13 }}>{policy.title} · v{policy.version}</strong>
                        <span style={{ color: policy.status === "approved" ? emerald : policy.status === "rejected" ? rose : amber, fontSize: 10, fontFamily: "ui-monospace,monospace", textTransform: "uppercase" }}>
                          {policy.status.replace("_", " ")}
                        </span>
                      </div>
                      <p style={{ color: muted, fontSize: 11.5, lineHeight: 1.65, marginBottom: 8 }}>
                        Documentation evidence only. Approval does not mark {evidenceControl.id} MET and does not prove implementation.
                      </p>
                      {policy.configurationManagement && (
                        <div style={{ color: muted, fontSize: 10.5, marginBottom: 8 }}>
                          CM plan: {policy.configurationManagement.planId} ·{" "}
                          <a
                            href={`${policy.configurationManagement.route}?cmmcPolicyKey=${encodeURIComponent(policy.policyKey)}`}
                            style={{ color: sky }}
                          >
                            {policy.configurationManagement.entryId}
                          </a>
                        </div>
                      )}
                      <details>
                        <summary style={{ color: violet, cursor: "pointer", fontSize: 11 }}>Inspect exact policy text and review record</summary>
                        <pre style={{ whiteSpace: "pre-wrap", color: text, fontFamily: "inherit", fontSize: 11.5, lineHeight: 1.7, marginTop: 12 }}>{policy.content}</pre>
                        <div style={{ color: muted, fontSize: 10.5, wordBreak: "break-all" }}>SHA-256: {policy.contentSha256}</div>
                        {policy.reviewedBy && <div style={{ color: muted, fontSize: 10.5, marginTop: 4 }}>Reviewed by {policy.reviewedBy} · {policy.reviewedAt ? new Date(policy.reviewedAt).toLocaleString() : ""}</div>}
                        {policy.reviewRationale && <div style={{ color: muted, fontSize: 10.5, marginTop: 4 }}>Review rationale: {policy.reviewRationale}</div>}
                      </details>
                    </article>
                  ))}
                </section>
              )}
              <div style={{ display: "grid", gap: 12 }}>
                {otcomplyResult && (
                  <div data-testid="otcomply-upload-result" style={{ color: emerald, fontSize: 11.5, padding: 10, border: `1px solid ${emerald}40`, borderRadius: 8 }}>
                    {otcomplyResult}
                  </div>
                )}
                {evidenceArtifacts.map(artifact => {
                  let observation: any = null;
                  try { observation = JSON.parse(artifact.description); } catch { /* manual artifact */ }
                  const link = artifact.links.find(l => l.controlId === evidenceControl.id);
                  const stale = observation?.freshnessHours &&
                    Date.now() - Date.parse(observation.observedAt) > observation.freshnessHours * 3_600_000;
                  return (
                    <article key={artifact.id} style={{ padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,.1)", background: card }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <strong style={{ fontSize: 13 }}>{observation?.title ?? artifact.filename}</strong>
                        <span style={{ color: link?.state === "accepted" ? emerald : link?.state === "rejected" ? rose : amber, fontSize: 10, fontFamily: "ui-monospace,monospace", textTransform: "uppercase" }}>
                          {stale ? "stale" : link?.state ?? "unlinked"}
                        </span>
                      </div>
                      <p style={{ color: muted, fontSize: 12, lineHeight: 1.6 }}>{observation?.summary ?? artifact.description}</p>
                      <dl style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: "6px 10px", margin: 0, fontSize: 11 }}>
                        <dt style={{ color: muted }}>Source</dt><dd style={{ margin: 0 }}>{artifact.sourceType}</dd>
                        <dt style={{ color: muted }}>Collected</dt><dd style={{ margin: 0 }}>{new Date(artifact.collectedAt).toLocaleString()}</dd>
                        <dt style={{ color: muted }}>Collector</dt><dd style={{ margin: 0 }}>{observation?.collector ? `${observation.collector.id} ${observation.collector.version}` : "Manual / OTComply"}</dd>
                        <dt style={{ color: muted }}>Scope</dt><dd style={{ margin: 0 }}>{observation?.scope ? `${observation.scope.environment} · ${observation.scope.host}` : "See artifact"}</dd>
                        <dt style={{ color: muted }}>SHA-256</dt><dd style={{ margin: 0, wordBreak: "break-all", fontFamily: "ui-monospace,monospace" }}>{artifact.sha256}</dd>
                      </dl>
                      {artifact.otcomplyDelivery && (
                        <div data-testid={`otcomply-delivery-${artifact.id}`} style={{ marginTop: 10, padding: 10, borderRadius: 8, border: `1px solid ${teal}35`, color: muted, fontSize: 11 }}>
                          <div style={{ color: teal, fontWeight: 700 }}>OTComply · {artifact.otcomplyDelivery.status}</div>
                          <div>Record: {artifact.otcomplyDelivery.recordId}</div>
                          {artifact.otcomplyDelivery.providerHash && <div style={{ wordBreak: "break-all" }}>Provider hash: {artifact.otcomplyDelivery.providerHash}</div>}
                          {artifact.otcomplyDelivery.generatedDocumentation && (
                            <div style={{ color: amber, marginTop: 5 }}>
                              Generated draft based on SANS Institute example documentation · human review required · not implementation evidence.
                            </div>
                          )}
                        </div>
                      )}
                      {artifact.sizeBytes > 0 && (
                        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 12 }}>
                          <button onClick={() => downloadArtifact(artifact)}
                            style={{ display: "inline-flex", color: sky, fontSize: 11, border: 0, padding: 0, background: "transparent", cursor: "pointer" }}>Download integrity-checked artifact</button>
                          <button
                            onClick={() => sendToOTComply(artifact)}
                            disabled={otcomplyWorkingId === artifact.id}
                            data-testid={`send-otcomply-${artifact.id}`}
                            style={{ display: "inline-flex", alignItems: "center", gap: 5, color: teal, fontSize: 11, border: 0, padding: 0, background: "transparent", cursor: "pointer" }}
                          >
                            {otcomplyWorkingId === artifact.id ? <Loader2 size={11} /> : <Send size={11} />}
                            {artifact.otcomplyDelivery ? "Retry / inspect OTComply handoff" : "Send scoped evidence to OTComply"}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── PoAM tab ──────────────────────────────────────────────────────────────────

function PoamTab({ token }: { token: string | null }) {
  const [items, setItems]     = useState<PoamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [noteId, setNoteId]   = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const r = await fetch(`${API}/api/cmmc-hub/poam`, { headers, credentials: "include" });
      if (r.ok) { const d = await r.json(); setItems(d.items ?? []); }
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function addNote(practiceId: string) {
    if (!noteText.trim()) return;
    setSavingNote(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      await fetch(`${API}/api/cmmc-hub/poam/${practiceId}/note`, {
        method: "POST", headers, credentials: "include", body: JSON.stringify({ note: noteText }),
      });
      setNoteId(null); setNoteText(""); load();
    } finally { setSavingNote(false); }
  }

  if (loading) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "80px 0", gap: 10, color: muted }}>
      <Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} />
      <span style={{ fontSize: 13 }}>Loading PoAM items…</span>
    </div>
  );

  if (items.length === 0) return (
    <div style={{ textAlign: "center", padding: "80px 0" }}>
      <CheckCircle2 size={48} style={{ color: emerald, margin: "0 auto 16px" }} />
      <div style={{ fontSize: 18, fontWeight: 700, color: emerald, marginBottom: 8 }}>No open PoAM items</div>
      <div style={{ fontSize: 13, color: muted }}>All applicable CMMC L2 practices are MET or N/A.</div>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: text }}>Plan of Action & Milestones</div>
          <div style={{ fontSize: 11, color: muted, fontFamily: "ui-monospace, monospace", marginTop: 2 }}>{items.length} open items · DoD 12-column format · 90-day remediation window</div>
        </div>
      </div>

      {items.map((item, i) => (
        <div key={item.poamId} style={{
          background: card, borderRadius: 12,
          border: `1px solid ${item.status === "PARTIAL" ? `${amber}40` : `${rose}40`}`,
          borderLeft: `4px solid ${item.status === "PARTIAL" ? amber : rose}`,
          overflow: "hidden",
        }}>
          <div style={{ padding: "16px 20px", cursor: "pointer", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}
            onClick={() => setExpanded(expanded === item.poamId ? null : item.poamId)}>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, fontFamily: "ui-monospace, monospace", fontWeight: 700, color: item.status === "PARTIAL" ? amber : rose, background: item.status === "PARTIAL" ? `${amber}18` : `${rose}18`, padding: "2px 8px", borderRadius: 4 }}>{item.poamId}</span>
                <span style={{ fontSize: 10, fontFamily: "ui-monospace, monospace", color: sky }}>{item.practiceId}</span>
                <span style={{ fontSize: 10, fontFamily: "ui-monospace, monospace", color: muted }}>{item.domain} · {item.domainFull}</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: text, marginBottom: 4 }}>{item.title}</div>
              <div style={{ fontSize: 11.5, color: muted, lineHeight: 1.6 }}>{item.weakness}</div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace" }}>Due</div>
              <div style={{ fontSize: 12, color: amber, fontWeight: 700, fontFamily: "ui-monospace, monospace" }}>{item.scheduledCompletion}</div>
              <div style={{ marginTop: 6 }}>
                {expanded === item.poamId ? <ChevronUp size={13} color={muted} /> : <ChevronDown size={13} color={muted} />}
              </div>
            </div>
          </div>

          <AnimatePresence>
            {expanded === item.poamId && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: "hidden" }}>
                <div style={{ padding: "0 20px 18px", borderTop: `1px solid rgba(255,255,255,0.06)` }}>
                  {/* Milestones */}
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 10, fontFamily: "ui-monospace, monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Milestones</div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {item.milestones.map((m, mi) => (
                        <div key={mi} style={{ background: `${navy}40`, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 8, padding: "8px 12px", fontSize: 11 }}>
                          <div style={{ color: teal, fontFamily: "ui-monospace, monospace", fontSize: 10 }}>{m.date}</div>
                          <div style={{ color: text, marginTop: 2 }}>{m.milestone}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Notes */}
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 10, fontFamily: "ui-monospace, monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Corrective Action Notes</div>
                    {item.notes.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {item.notes.map((n, ni) => (
                          <div key={ni} style={{ fontSize: 11.5, color: "rgba(240,244,255,0.75)", lineHeight: 1.6, padding: "6px 10px", background: "rgba(255,255,255,0.03)", borderRadius: 6, borderLeft: `2px solid ${teal}50` }}>
                            {n}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: muted }}>No notes yet.</div>
                    )}
                  </div>

                  {/* Add note */}
                  {noteId === item.poamId ? (
                    <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                      <input
                        autoFocus value={noteText} onChange={e => setNoteText(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") addNote(item.practiceId); if (e.key === "Escape") { setNoteId(null); setNoteText(""); } }}
                        placeholder="Add corrective action note…"
                        style={{ flex: 1, background: "#0a0e1a", border: `1px solid ${teal}50`, borderRadius: 7, padding: "8px 12px", color: text, fontSize: 12, fontFamily: "ui-monospace, monospace" }}
                      />
                      <button onClick={() => addNote(item.practiceId)} disabled={savingNote}
                        style={{ padding: "8px 14px", background: `${teal}20`, border: `1px solid ${teal}50`, borderRadius: 7, color: teal, cursor: "pointer", fontSize: 12 }}>
                        {savingNote ? <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> : <Send size={12} />}
                      </button>
                      <button onClick={() => { setNoteId(null); setNoteText(""); }}
                        style={{ padding: "8px 10px", background: "transparent", border: "none", color: muted, cursor: "pointer" }}>
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => setNoteId(item.poamId)}
                      style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", background: "transparent", border: `1px dashed rgba(255,255,255,0.15)`, borderRadius: 7, color: muted, cursor: "pointer", fontSize: 11 }}>
                      <Plus size={11} /> Add note
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}

// ── Exports tab ───────────────────────────────────────────────────────────────

function ExportsTab({ token }: { token: string | null }) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [emailTo, setEmailTo]   = useState("");
  const [emailNote, setEmailNote] = useState("");
  const [emailType, setEmailType] = useState<"compliance" | "poam" | "status">("status");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailResult, setEmailResult] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function download(path: string, filename: string, key: string) {
    setErr(null); setDownloading(key);
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const r = await fetch(`${API}${path}`, { headers, credentials: "include" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
      setDone(key); setTimeout(() => setDone(null), 3000);
    } catch (e) { setErr(e instanceof Error ? e.message : "Download failed"); }
    finally { setDownloading(null); }
  }

  async function sendEmail() {
    if (!emailTo.includes("@")) { setEmailResult({ error: "Enter a valid email address" }); return; }
    setSendingEmail(true); setEmailResult(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const r = await fetch(`${API}/api/cmmc-hub/export/email`, {
        method: "POST", headers, credentials: "include",
        body: JSON.stringify({ to: emailTo, reportType: emailType, note: emailNote }),
      });
      const d = await r.json();
      if (!r.ok) setEmailResult({ error: d.error ?? "Failed to send" });
      else setEmailResult({ ok: true });
    } catch { setEmailResult({ error: "Network error" }); }
    finally { setSendingEmail(false); }
  }

  const exports = [
    {
      key: "compliance", label: "Compliance Scorecard",
      desc: "All 110 practices · Status · Mechanism · OT Comply links · Remarks",
      icon: <FileSpreadsheet size={18} />, color: emerald,
      xlsxPath: "/api/cmmc-hub/export/compliance.xlsx",
      xlsxFile: `gp-cmmc-compliance-${new Date().toISOString().slice(0,10)}.xlsx`,
    },
    {
      key: "poam", label: "Plan of Action & Milestones",
      desc: "DoD 12-column PoAM · Partial + Not Met items · Milestones · Notes",
      icon: <AlertTriangle size={18} />, color: amber,
      xlsxPath: "/api/cmmc-hub/export/poam.xlsx",
      xlsxFile: `gp-cmmc-poam-${new Date().toISOString().slice(0,10)}.xlsx`,
    },
    {
      key: "status-xlsx", label: "Full Status Report (Excel)",
      desc: "Executive summary · Domain breakdown · Compliance detail · PoAM summary — 3 sheets",
      icon: <FileSpreadsheet size={18} />, color: sky,
      xlsxPath: "/api/cmmc-hub/export/status-report.xlsx",
      xlsxFile: `gp-cmmc-status-report-${new Date().toISOString().slice(0,10)}.xlsx`,
    },
    {
      key: "status-pdf", label: "Full Status Report (PDF)",
      desc: "Printable PDF · Score card · Domain table · PoAM · Evidence list · Suitable for email or audit binder",
      icon: <FilePdf size={18} />, color: rose,
      pdfPath: "/api/cmmc-hub/export/status-report.pdf",
      pdfFile: `gp-cmmc-status-report-${new Date().toISOString().slice(0,10)}.pdf`,
    },
  ] as const;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Export cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 14 }}>
        {exports.map(exp => (
          <div key={exp.key} style={{ background: card, border: `1px solid ${exp.color}35`, borderTop: `3px solid ${exp.color}60`, borderRadius: 12, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div style={{ padding: 10, borderRadius: 9, background: `${exp.color}18`, color: exp.color, flexShrink: 0 }}>{exp.icon}</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: text, marginBottom: 4 }}>{exp.label}</div>
                <div style={{ fontSize: 11.5, color: muted, lineHeight: 1.6 }}>{exp.desc}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: "auto", flexWrap: "wrap" }}>
              {done === exp.key && <span style={{ fontSize: 11, color: emerald, display: "flex", alignItems: "center", gap: 4 }}><CheckCircle2 size={11} /> Downloaded</span>}
              {err && downloading === null && exp.key === done && <span style={{ fontSize: 11, color: rose }}>{err}</span>}
              {"xlsxPath" in exp && (
                <button
                  onClick={() => download(exp.xlsxPath, exp.xlsxFile, exp.key)}
                  disabled={downloading === exp.key}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, background: `${exp.color}20`, border: `1px solid ${exp.color}50`, color: exp.color, fontWeight: 700, fontSize: 12, fontFamily: "ui-monospace, monospace", cursor: downloading === exp.key ? "wait" : "pointer" }}
                >
                  {downloading === exp.key ? <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> : <Download size={12} />}
                  {downloading === exp.key ? "Building…" : "Download Excel"}
                </button>
              )}
              {"pdfPath" in exp && (
                <button
                  onClick={() => download(exp.pdfPath, exp.pdfFile, exp.key)}
                  disabled={downloading === exp.key}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, background: `${exp.color}20`, border: `1px solid ${exp.color}50`, color: exp.color, fontWeight: 700, fontSize: 12, fontFamily: "ui-monospace, monospace", cursor: downloading === exp.key ? "wait" : "pointer" }}
                >
                  {downloading === exp.key ? <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} /> : <Download size={12} />}
                  {downloading === exp.key ? "Building…" : "Download PDF"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Email section */}
      <div style={{ background: card, border: `1px solid ${violet}35`, borderRadius: 14, padding: "22px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <Mail size={18} style={{ color: violet }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: text }}>Email Report</div>
            <div style={{ fontSize: 11.5, color: muted }}>Send any report as an Excel attachment via Guardian Posse email</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input value={emailTo} onChange={e => setEmailTo(e.target.value)}
              placeholder="recipient@example.com"
              style={{ flex: 2, minWidth: 200, background: "#0a0e1a", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "9px 14px", color: text, fontSize: 12.5, fontFamily: "ui-monospace, monospace" }}
            />
            <select value={emailType} onChange={e => setEmailType(e.target.value as typeof emailType)}
              style={{ flex: 1, minWidth: 180, background: card, border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "9px 14px", color: text, fontSize: 12, fontFamily: "ui-monospace, monospace" }}>
              <option value="status">Full Status Report</option>
              <option value="compliance">Compliance Scorecard</option>
              <option value="poam">PoAM Only</option>
            </select>
          </div>
          <textarea value={emailNote} onChange={e => setEmailNote(e.target.value)}
            placeholder="Optional note to include in the email body…"
            rows={2}
            style={{ background: "#0a0e1a", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "9px 14px", color: text, fontSize: 12.5, fontFamily: "ui-monospace, monospace", resize: "vertical" }}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              onClick={sendEmail} disabled={sendingEmail || !emailTo}
              style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 20px", borderRadius: 8, background: sendingEmail ? `${violet}10` : `${violet}20`, border: `1px solid ${violet}50`, color: violet, fontWeight: 700, fontSize: 12.5, fontFamily: "ui-monospace, monospace", cursor: sendingEmail ? "wait" : "pointer" }}
            >
              {sendingEmail ? <Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> : <Send size={13} />}
              {sendingEmail ? "Sending…" : "Send Report"}
            </button>
            {emailResult?.ok && <span style={{ fontSize: 12, color: emerald, display: "flex", alignItems: "center", gap: 5 }}><CheckCircle2 size={13} /> Sent successfully</span>}
            {emailResult?.error && <span style={{ fontSize: 12, color: rose, display: "flex", alignItems: "center", gap: 5 }}><AlertTriangle size={13} /> {emailResult.error}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Inventory tab ─────────────────────────────────────────────────────────────

interface InventoryScan {
  id: number;
  pi_id: string;
  pi_hostname: string | null;
  pi_ip: string | null;
  pending_updates: number;
  cmmc_flags: Record<string, Record<string, unknown>>;
  ai_narrative: string | null;
  crta_tag: string | null;
  scanned_at: string;
  package_count: number | null;
  service_count: number | null;
}

interface InventoryDetail {
  id: number;
  pi_id: string;
  hardware_json: {
    model?: string; ram_kb?: number;
    interfaces?: string[]; usb?: string[]; serial?: string;
  };
  software_json: {
    packages?: { name: string; version: string }[];
    pip?: { name: string; version: string }[];
    count?: number;
  };
  services_json: string[];
  pending_updates: number;
  scanned_at: string;
}

function InventoryTab({ token }: { token: string | null }) {
  const [scans, setScans]           = useState<InventoryScan[]>([]);
  const [loading, setLoading]       = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [detail, setDetail]         = useState<Record<number, InventoryDetail>>({});
  const [loadingDetail, setLoadingDetail] = useState<number | null>(null);
  const [analyzing, setAnalyzing]   = useState<number | null>(null);
  const [pkgSearch, setPkgSearch]   = useState("");

  const headers = (): Record<string, string> => {
    const h: Record<string, string> = {};
    if (token) h["Authorization"] = `Bearer ${token}`;
    return h;
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/api/cmmc-inventory/scans`, { headers: headers() });
      if (r.ok) { const d = await r.json(); setScans(d.scans ?? []); }
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function loadDetail(scanId: number, piId: string) {
    if (detail[scanId]) { setExpandedId(expandedId === scanId ? null : scanId); return; }
    setLoadingDetail(scanId);
    try {
      const r = await fetch(`${API}/api/cmmc-inventory/scans/${encodeURIComponent(piId)}/detail`, { headers: headers() });
      if (r.ok) { const d = await r.json(); setDetail(prev => ({ ...prev, [scanId]: d.scan })); }
    } finally { setLoadingDetail(null); setExpandedId(scanId); }
  }

  async function analyze(scanId: number) {
    setAnalyzing(scanId);
    try {
      const r = await fetch(`${API}/api/cmmc-inventory/analyze/${scanId}`, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" } });
      if (r.ok) { const d = await r.json(); setScans(prev => prev.map(s => s.id === scanId ? { ...s, ai_narrative: d.narrative } : s)); }
    } finally { setAnalyzing(null); }
  }

  function downloadJson(piId: string) {
    const url = `${API}/api/cmmc-inventory/export/${encodeURIComponent(piId)}`;
    const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.click();
  }

  function formatBytes(kb: number) {
    if (kb < 1024) return `${kb} KB`;
    return `${(kb / 1024).toFixed(0)} MB`;
  }

  function flagColor(pass: unknown) { return pass ? emerald : rose; }

  const controlLabels: Record<string, string> = {
    "CM.L2-3.4.1": "3.4.1 Inventory",
    "CM.L2-3.4.2": "3.4.2 Config",
    "CM.L2-3.4.6": "3.4.6 Least-Func",
    "CM.L2-3.4.7": "3.4.7 Services",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Header */}
      <div style={{ background: card, border: `1px solid ${sky}30`, borderRadius: 14, padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ padding: 10, background: `${sky}15`, borderRadius: 10, color: sky }}><Cpu size={18} /></div>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: text }}>System Hardware & Software Inventory</div>
            <div style={{ fontSize: 11.5, color: muted, marginTop: 2 }}>
              CM.L2-3.4.1 / 3.4.2 evidence · collected by CMMC-Pi agent, LSOA, or SpiderClaw offline model
            </div>
          </div>
        </div>
        <button onClick={load} style={{ display: "flex", alignItems: "center", gap: 5, padding: "7px 14px", background: "transparent", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, color: muted, cursor: "pointer", fontSize: 11, fontFamily: "ui-monospace, monospace" }}>
          <RefreshCw size={11} /> Refresh
        </button>
      </div>

      {/* Intro / install tip */}
      {!loading && scans.length === 0 && (
        <div style={{ background: `${amber}08`, border: `1px solid ${amber}30`, borderRadius: 12, padding: "18px 22px" }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: amber, marginBottom: 8 }}>No inventory collected yet</div>
          <div style={{ fontSize: 12, color: muted, lineHeight: 1.75 }}>
            Install the <strong style={{ color: text }}>CMMC-Pi agent</strong> on any Raspberry Pi or Ubuntu host. It will collect hardware details, installed packages (dpkg), and running services every 6 hours and report them here as CM.L2-3.4.1 evidence.
          </div>
          <div style={{ marginTop: 10, padding: "8px 14px", background: "rgba(0,0,0,0.3)", borderRadius: 8, fontFamily: "ui-monospace, monospace", fontSize: 11, color: sky }}>
            Install from Guardian Hub → Pi Scripts → cmmc-pi
          </div>
          <div style={{ marginTop: 10, fontSize: 11.5, color: muted }}>
            The LSOA Desktop Agent and SpiderClaw offline model also submit inventory when they perform a LAN scan.
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ textAlign: "center", padding: "40px 0", color: muted, fontSize: 13 }}>
          <Loader2 size={20} style={{ animation: "spin 1s linear infinite", marginBottom: 8 }} /><br />Loading inventory…
        </div>
      )}

      {/* Pi inventory cards */}
      {!loading && scans.map(scan => {
        const flags = scan.cmmc_flags ?? {};
        const flag341 = flags["CM.L2-3.4.1"];
        const flag342 = flags["CM.L2-3.4.2"];
        const flag346 = flags["CM.L2-3.4.6"];
        const flag347 = flags["CM.L2-3.4.7"];
        const flaggedSvcs: string[] = (flag346?.flaggedServices as string[]) ?? [];
        const flaggedPkgs: string[] = (flag346?.flaggedPackages as string[]) ?? [];
        const pass342 = flag342?.pass as boolean | undefined;
        const pass346 = flag346?.pass as boolean | undefined;
        const isExpanded = expandedId === scan.id;
        const det = detail[scan.id];

        return (
          <div key={scan.id} style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, overflow: "hidden" }}>

            {/* Card header */}
            <div style={{ padding: "16px 20px", borderBottom: isExpanded ? `1px solid rgba(255,255,255,0.06)` : "none" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ padding: 8, background: `${teal}15`, borderRadius: 8, color: teal }}><HardDrive size={14} /></div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: sky, fontFamily: "ui-monospace, monospace" }}>{scan.pi_id}</div>
                    <div style={{ fontSize: 11, color: muted, marginTop: 2 }}>
                      {scan.pi_hostname && <span>{scan.pi_hostname} · </span>}
                      {scan.pi_ip && <span>{scan.pi_ip} · </span>}
                      <span>Scanned {new Date(scan.scanned_at).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button onClick={() => analyze(scan.id)} disabled={analyzing === scan.id}
                    style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", background: `${violet}15`, border: `1px solid ${violet}35`, borderRadius: 7, color: violet, fontSize: 11, fontWeight: 700, fontFamily: "ui-monospace, monospace", cursor: "pointer" }}>
                    {analyzing === scan.id ? <Loader2 size={11} style={{ animation: "spin 1s linear infinite" }} /> : <Activity size={11} />}
                    {analyzing === scan.id ? "Analyzing…" : "AI Analysis"}
                  </button>
                  <button onClick={() => downloadJson(scan.pi_id)}
                    style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", background: `${teal}12`, border: `1px solid ${teal}30`, borderRadius: 7, color: teal, fontSize: 11, fontFamily: "ui-monospace, monospace", cursor: "pointer" }}>
                    <Download size={11} /> Export JSON
                  </button>
                  <button onClick={() => loadDetail(scan.id, scan.pi_id)}
                    style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", background: `${sky}12`, border: `1px solid ${sky}30`, borderRadius: 7, color: sky, fontSize: 11, fontFamily: "ui-monospace, monospace", cursor: "pointer" }}>
                    {loadingDetail === scan.id ? <Loader2 size={11} style={{ animation: "spin 1s linear infinite" }} /> : (isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}
                    {isExpanded ? "Collapse" : "View Full Inventory"}
                  </button>
                </div>
              </div>

              {/* Stats row */}
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Package size={12} style={{ color: sky }} />
                  <span style={{ fontSize: 12, color: text, fontWeight: 600 }}>{scan.package_count ?? 0}</span>
                  <span style={{ fontSize: 11, color: muted }}>packages</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Activity size={12} style={{ color: teal }} />
                  <span style={{ fontSize: 12, color: text, fontWeight: 600 }}>{scan.service_count ?? 0}</span>
                  <span style={{ fontSize: 11, color: muted }}>running services</span>
                </div>
                {scan.pending_updates > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "2px 8px", background: `${amber}18`, border: `1px solid ${amber}40`, borderRadius: 5 }}>
                    <AlertTriangle size={10} style={{ color: amber }} />
                    <span style={{ fontSize: 11, color: amber, fontWeight: 700 }}>{scan.pending_updates} pending updates</span>
                  </div>
                )}
                {flaggedSvcs.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "2px 8px", background: `${rose}18`, border: `1px solid ${rose}40`, borderRadius: 5 }}>
                    <AlertTriangle size={10} style={{ color: rose }} />
                    <span style={{ fontSize: 11, color: rose, fontWeight: 700 }}>{flaggedSvcs.length} suspicious service{flaggedSvcs.length > 1 ? "s" : ""}</span>
                  </div>
                )}
                {flaggedPkgs.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "2px 8px", background: `${rose}18`, border: `1px solid ${rose}40`, borderRadius: 5 }}>
                    <AlertTriangle size={10} style={{ color: rose }} />
                    <span style={{ fontSize: 11, color: rose, fontWeight: 700 }}>{flaggedPkgs.length} risky package{flaggedPkgs.length > 1 ? "s" : ""}</span>
                  </div>
                )}
              </div>

              {/* CMMC control badges */}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                {Object.entries(controlLabels).map(([ctrl, label]) => {
                  const f = flags[ctrl];
                  const pass = f?.pass as boolean | undefined;
                  const color = pass === undefined ? muted : pass ? emerald : rose;
                  return (
                    <span key={ctrl} style={{ fontSize: 9.5, padding: "2px 7px", borderRadius: 4, background: `${color}15`, border: `1px solid ${color}40`, color, fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>
                      {pass === undefined ? "●" : pass ? "✓" : "⚠"} {label}
                    </span>
                  );
                })}
                {/* CM.L2-3.4.1 always collected */}
                {flag341 && (
                  <span style={{ fontSize: 9.5, padding: "2px 7px", borderRadius: 4, background: `${emerald}15`, border: `1px solid ${emerald}40`, color: emerald, fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>
                    ✓ 3.4.1 Evidence
                  </span>
                )}
                <span style={{ fontSize: 9.5, color: muted, fontFamily: "ui-monospace, monospace", padding: "2px 0" }}>
                  CRTA: {scan.crta_tag?.slice(0, 12)}…
                </span>
              </div>

              {/* AI narrative */}
              {scan.ai_narrative && (
                <div style={{ marginTop: 14, padding: "12px 14px", background: `${violet}08`, border: `1px solid ${violet}25`, borderRadius: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: violet, fontFamily: "ui-monospace, monospace", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>
                    AI Compliance Narrative · SpiderClaw / Ollama
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(240,244,255,0.85)", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{scan.ai_narrative}</div>
                </div>
              )}
            </div>

            {/* Expanded detail — hardware + packages + services */}
            {isExpanded && det && (
              <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 18 }}>

                {/* Hardware */}
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: teal, fontFamily: "ui-monospace, monospace", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 10 }}>Hardware</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
                    {det.hardware_json?.model && (
                      <div style={{ padding: "10px 14px", background: `${teal}08`, border: `1px solid ${teal}20`, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", marginBottom: 3 }}>Model</div>
                        <div style={{ fontSize: 12, color: text, fontWeight: 600 }}>{det.hardware_json.model}</div>
                      </div>
                    )}
                    {det.hardware_json?.ram_kb && (
                      <div style={{ padding: "10px 14px", background: `${teal}08`, border: `1px solid ${teal}20`, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", marginBottom: 3 }}>RAM</div>
                        <div style={{ fontSize: 12, color: text, fontWeight: 600 }}>{formatBytes(det.hardware_json.ram_kb)}</div>
                      </div>
                    )}
                    {(det.hardware_json?.interfaces ?? []).length > 0 && (
                      <div style={{ padding: "10px 14px", background: `${teal}08`, border: `1px solid ${teal}20`, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", marginBottom: 3 }}>Network Interfaces</div>
                        <div style={{ fontSize: 12, color: text, fontWeight: 600 }}>{det.hardware_json.interfaces!.join(", ")}</div>
                      </div>
                    )}
                    {(det.hardware_json?.usb ?? []).length > 0 && (
                      <div style={{ padding: "10px 14px", background: `${teal}08`, border: `1px solid ${teal}20`, borderRadius: 8, gridColumn: "span 2" }}>
                        <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", marginBottom: 3 }}>USB Devices ({det.hardware_json.usb!.length})</div>
                        <div style={{ fontSize: 11, color: text }}>{det.hardware_json.usb!.slice(0, 5).join(" · ")}</div>
                      </div>
                    )}
                    {det.hardware_json?.serial && (
                      <div style={{ padding: "10px 14px", background: `${teal}08`, border: `1px solid ${teal}20`, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", marginBottom: 3 }}>Serial</div>
                        <div style={{ fontSize: 11, color: violet, fontFamily: "ui-monospace, monospace" }}>{det.hardware_json.serial}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Installed packages */}
                {(det.software_json?.packages ?? []).length > 0 && (
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: sky, fontFamily: "ui-monospace, monospace", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                        Installed Packages ({det.software_json.count ?? det.software_json.packages!.length})
                      </div>
                      <div style={{ position: "relative" }}>
                        <Search size={11} style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", color: muted }} />
                        <input
                          value={pkgSearch}
                          onChange={e => setPkgSearch(e.target.value)}
                          placeholder="Filter packages…"
                          style={{ paddingLeft: 26, paddingRight: 10, paddingTop: 5, paddingBottom: 5, background: "#0a0e1a", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 7, color: text, fontSize: 11, fontFamily: "ui-monospace, monospace", width: 180 }}
                        />
                      </div>
                    </div>
                    <div style={{ maxHeight: 280, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 4 }}>
                      {(det.software_json.packages ?? [])
                        .filter(p => !pkgSearch || p.name.toLowerCase().includes(pkgSearch.toLowerCase()))
                        .slice(0, 200)
                        .map((pkg, i) => {
                          const isRisky = ["telnet","rsh-client","rsh-server","nis","talk","talkd","vsftpd","tftp"].includes(pkg.name);
                          return (
                            <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 10px", background: isRisky ? `${rose}10` : "rgba(255,255,255,0.02)", borderRadius: 5, border: isRisky ? `1px solid ${rose}30` : "none" }}>
                              <span style={{ fontSize: 11, color: isRisky ? rose : text, fontFamily: "ui-monospace, monospace", fontWeight: isRisky ? 700 : 400 }}>{pkg.name}</span>
                              <span style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace" }}>{pkg.version}</span>
                            </div>
                          );
                        })}
                    </div>
                    {(det.software_json.packages ?? []).length > 200 && (
                      <div style={{ fontSize: 11, color: muted, textAlign: "center", padding: "8px 0" }}>
                        Showing 200 of {det.software_json.packages!.length} — use the filter to search
                      </div>
                    )}
                  </div>
                )}

                {/* Running services */}
                {(det.services_json ?? []).length > 0 && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: violet, fontFamily: "ui-monospace, monospace", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 10 }}>
                      Running Services ({det.services_json.length})
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {det.services_json.map((svc, i) => {
                        const isSuspicious = ["telnet","rsh","vsftpd","tftpd","finger","rpcbind","nis","xinetd"].some(s => svc.toLowerCase().includes(s));
                        return (
                          <span key={i} style={{ fontSize: 10.5, padding: "3px 9px", borderRadius: 5, fontFamily: "ui-monospace, monospace", background: isSuspicious ? `${rose}15` : `${violet}10`, border: `1px solid ${isSuspicious ? rose : violet}30`, color: isSuspicious ? rose : violet, fontWeight: isSuspicious ? 700 : 400 }}>
                            {isSuspicious ? "⚠ " : ""}{svc}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Python packages */}
                {(det.software_json?.pip ?? []).length > 0 && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: amber, fontFamily: "ui-monospace, monospace", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 8 }}>
                      Python Packages — pip3 ({det.software_json.pip!.length})
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {det.software_json.pip!.slice(0, 60).map((p, i) => (
                        <span key={i} style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, fontFamily: "ui-monospace, monospace", background: `${amber}10`, border: `1px solid ${amber}25`, color: amber }}>
                          {p.name} {p.version}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* CM control mapping note */}
      {!loading && scans.length > 0 && (
        <div style={{ padding: "12px 16px", background: `${teal}08`, border: `1px solid ${teal}25`, borderRadius: 10, fontSize: 11.5, color: muted, lineHeight: 1.7 }}>
          <strong style={{ color: teal }}>CMMC Evidence Mapping — </strong>
          This inventory constitutes direct evidence for <strong style={{ color: text }}>CM.L2-3.4.1</strong> (baseline configuration and component inventory), <strong style={{ color: text }}>CM.L2-3.4.2</strong> (security configuration settings), and <strong style={{ color: text }}>CM.L2-3.4.6/3.4.7</strong> (least functionality). Upload the exported JSON to the Evidence Uploads tab to link it formally to these controls.
        </div>
      )}
    </div>
  );
}

// ── All-control evidence coverage ────────────────────────────────────────────

function EvidenceCoverageTab({ token }: { token: string | null }) {
  const [coverage, setCoverage] = useState<EvidenceCoverage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "complete" | "needs-evidence">("all");

  useEffect(() => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    setLoading(true);
    fetch(`${API}/api/cmmc-hub/evidence/coverage`, { headers, credentials: "include" })
      .then(async response => {
        if (!response.ok) throw new Error(`Coverage service returned ${response.status}`);
        return response.json();
      })
      .then(setCoverage)
      .catch(reason => setError(reason instanceof Error ? reason.message : "Coverage could not be loaded"))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <div style={{ padding: 60, textAlign: "center", color: muted }}>Loading all 110 controls…</div>;
  if (error || !coverage) return <div role="alert" style={{ color: rose, padding: 16, border: `1px solid ${rose}40`, borderRadius: 10 }}>{error || "Coverage unavailable"}</div>;

  const controls = coverage.controls.filter(control =>
    filter === "all" || (filter === "complete" ? control.evidenceComplete : !control.evidenceComplete)
  );
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ padding: 18, borderRadius: 12, background: `${teal}0b`, border: `1px solid ${teal}35` }}>
        <strong>Evidence coverage is not the CMMC score.</strong>
        <p style={{ margin: "6px 0 0", color: muted, lineHeight: 1.65, fontSize: 12 }}>
          Every control is listed below. A control is evidence-complete only when it has independently approved documentation and accepted implementation evidence. Neither condition changes its MET/PARTIAL/NOT MET posture automatically.
        </p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
        {[
          ["Total controls", coverage.summary.total, text],
          ["Approved documentation", coverage.summary.withApprovedDocumentation, violet],
          ["Accepted implementation", coverage.summary.withAcceptedImplementationEvidence, sky],
          ["Evidence complete", coverage.summary.evidenceComplete, emerald],
          ["Still needs evidence", coverage.summary.needingEvidence, amber],
        ].map(([label, value, color]) => (
          <div key={String(label)} style={{ padding: 14, background: card, border: "1px solid rgba(255,255,255,.09)", borderRadius: 10 }}>
            <div style={{ color: muted, fontSize: 10 }}>{label}</div>
            <div style={{ color: String(color), fontSize: 25, fontWeight: 700 }}>{value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {(["all", "complete", "needs-evidence"] as const).map(option => (
          <button key={option} onClick={() => setFilter(option)} style={{ padding: "7px 12px", borderRadius: 7, border: `1px solid ${filter === option ? teal : "rgba(255,255,255,.12)"}`, background: filter === option ? `${teal}18` : "transparent", color: filter === option ? teal : muted, cursor: "pointer" }}>
            {option === "all" ? "All 110" : option === "complete" ? "Evidence complete" : "Needs evidence"}
          </button>
        ))}
      </div>
      <div style={{ overflowX: "auto", border: "1px solid rgba(255,255,255,.09)", borderRadius: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
          <thead><tr style={{ background: `${navy}70` }}>
            {["Control", "Requirement", "Approved policy", "Accepted implementation", "Evidence status", "Posture"].map(heading => (
              <th key={heading} style={{ textAlign: "left", padding: 11, color: muted, whiteSpace: "nowrap" }}>{heading}</th>
            ))}
          </tr></thead>
          <tbody>{controls.map(control => (
            <tr key={control.id} style={{ borderTop: "1px solid rgba(255,255,255,.06)" }}>
              <td style={{ padding: 11, color: teal, fontFamily: "ui-monospace,monospace", whiteSpace: "nowrap" }}>{control.id}</td>
              <td style={{ padding: 11, minWidth: 280 }}>{control.title}</td>
              <td style={{ padding: 11, color: control.documentation.approved ? emerald : amber }}>{control.documentation.approved}</td>
              <td style={{ padding: 11, color: control.implementation.accepted ? emerald : amber }}>{control.implementation.accepted}</td>
              <td style={{ padding: 11, color: control.evidenceComplete ? emerald : amber }}>{control.evidenceComplete ? "Complete" : control.evidenceNeeded.join(" + ").replaceAll("_", " ")}</td>
              <td style={{ padding: 11, color: statusColor(control.postureStatus) }}>{control.postureStatus}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

// ── Policy register tab ──────────────────────────────────────────────────────

function PolicyRegisterTab({ token }: { token: string | null }) {
  const [policies, setPolicies] = useState<CmmcPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { gate, AdminGateModal } = useAdminActionGate();

  const headers = useCallback((json = false, actionToken?: string) => {
    const result: Record<string, string> = {};
    if (json) result["Content-Type"] = "application/json";
    if (token) result.Authorization = `Bearer ${token}`;
    if (actionToken) result["X-Admin-Action-Token"] = actionToken;
    return result;
  }, [token]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/cmmc-hub/policies`, {
        headers: headers(),
        credentials: "include",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Policy service returned ${response.status}`);
      setPolicies(data.policies ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Policies could not be loaded");
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => { void load(); }, [load]);

  async function seedDrafts() {
    setWorkingId("seed");
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API}/api/cmmc-hub/policies/seed`, {
        method: "POST",
        headers: headers(true),
        credentials: "include",
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Draft creation returned ${response.status}`);
      setMessage(data.created > 0
        ? `${data.created} honest draft templates created for review.`
        : "Draft templates already exist; no duplicate records were created.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Drafts could not be created");
    } finally {
      setWorkingId(null);
    }
  }

  async function submit(policy: CmmcPolicy) {
    setWorkingId(policy.id);
    setError("");
    try {
      const response = await fetch(`${API}/api/cmmc-hub/policies/${policy.id}/submit`, {
        method: "POST",
        headers: headers(true),
        credentials: "include",
        body: "{}",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Submit returned ${response.status}`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Policy could not be submitted");
    } finally {
      setWorkingId(null);
    }
  }

  function review(policy: CmmcPolicy, decision: "approved" | "rejected") {
    const rationale = window.prompt(
      `${decision === "approved" ? "Approval" : "Rejection"} rationale (required):`,
      decision === "approved"
        ? "Reviewed for scope, responsibility, evidence, and CMMC practice linkage."
        : "",
    );
    if (!rationale?.trim()) return;
    gate("review_cmmc_policy", async actionToken => {
      setWorkingId(policy.id);
      setError("");
      try {
        const response = await fetch(`${API}/api/cmmc-hub/policies/${policy.id}/review`, {
          method: "PATCH",
          headers: headers(true, actionToken),
          credentials: "include",
          body: JSON.stringify({ decision, rationale: rationale.trim() }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? `Review returned ${response.status}`);
        await load();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Policy review failed");
      } finally {
        setWorkingId(null);
      }
    });
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <AdminGateModal />
      <div style={{ padding: 18, background: `${violet}08`, border: `1px solid ${violet}35`, borderRadius: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <strong style={{ color: text, fontSize: 13 }}>CMMC Policy Approval Register</strong>
            <p style={{ color: muted, fontSize: 11.5, lineHeight: 1.6, margin: "5px 0 0" }}>
              Creates explicit drafts for review. An approved policy is documentation evidence only; it never changes a practice score or marks a practice MET.
            </p>
          </div>
          <button data-testid="create-policy-drafts" onClick={seedDrafts} disabled={workingId === "seed"}
            style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 14px", borderRadius: 8, border: `1px solid ${violet}55`, background: `${violet}18`, color: violet, cursor: "pointer", fontWeight: 700 }}>
            {workingId === "seed" ? <Loader2 size={13} /> : <Plus size={13} />}
            Create needed policy drafts
          </button>
        </div>
      </div>
      {message && <div style={{ color: emerald, fontSize: 12 }}>{message}</div>}
      {error && <div role="alert" style={{ color: rose, fontSize: 12 }}>{error}</div>}
      {loading ? <div style={{ color: muted }}>Loading policy register…</div> : policies.length === 0 ? (
        <div data-testid="policy-empty-state" style={{ padding: 28, textAlign: "center", color: muted, border: "1px dashed rgba(255,255,255,.16)", borderRadius: 12 }}>
          No policy records exist. Draft creation is explicit and idempotent; opening this page does not create records.
        </div>
      ) : policies.map(policy => (
        <article key={policy.id} data-testid={`policy-${policy.id}`} style={{ background: card, border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 14, alignItems: "flex-start" }}>
            <div>
              <strong style={{ color: text, fontSize: 13 }}>{policy.title}</strong>
              <div style={{ color: muted, fontSize: 10.5, marginTop: 4 }}>Version {policy.version} · {policy.controlIds.join(", ")}</div>
              {policy.configurationManagement && (
                <div style={{ color: muted, fontSize: 10.5, marginTop: 4 }}>
                  Controlled by {policy.configurationManagement.planId} ·{" "}
                  <a
                    data-testid={`cm-plan-link-${policy.id}`}
                    href={`${policy.configurationManagement.route}?cmmcPolicyKey=${encodeURIComponent(policy.policyKey)}`}
                    style={{ color: sky }}
                  >
                    {policy.configurationManagement.entryId}
                  </a>
                </div>
              )}
            </div>
            <span style={{ color: policy.status === "approved" ? emerald : policy.status === "rejected" ? rose : amber, fontSize: 10, textTransform: "uppercase", fontFamily: "ui-monospace,monospace" }}>
              {policy.status.replace("_", " ")}
            </span>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary style={{ color: violet, fontSize: 11, cursor: "pointer" }}>Inspect policy text and immutable content hash</summary>
            <pre style={{ color: text, whiteSpace: "pre-wrap", fontFamily: "inherit", lineHeight: 1.7, fontSize: 11.5 }}>{policy.content}</pre>
            <div style={{ color: muted, wordBreak: "break-all", fontSize: 10 }}>SHA-256: {policy.contentSha256}</div>
          </details>
          {policy.reviewRationale && <p style={{ color: muted, fontSize: 11 }}>Review rationale: {policy.reviewRationale}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            {(policy.status === "draft" || policy.status === "rejected") && (
              <button onClick={() => submit(policy)} disabled={workingId === policy.id} style={{ padding: "7px 11px", borderRadius: 7, background: `${sky}16`, color: sky, border: `1px solid ${sky}40`, cursor: "pointer" }}>
                Submit for review
              </button>
            )}
            {policy.status === "pending_review" && (
              <>
                <button onClick={() => review(policy, "approved")} disabled={workingId === policy.id} style={{ padding: "7px 11px", borderRadius: 7, background: `${emerald}16`, color: emerald, border: `1px solid ${emerald}40`, cursor: "pointer" }}>Approve with OTP</button>
                <button onClick={() => review(policy, "rejected")} disabled={workingId === policy.id} style={{ padding: "7px 11px", borderRadius: 7, background: `${rose}16`, color: rose, border: `1px solid ${rose}40`, cursor: "pointer" }}>Reject with OTP</button>
              </>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

// ── Uploads tab ───────────────────────────────────────────────────────────────

function UploadsTab({ token }: { token: string | null }) {
  const [artifacts, setArtifacts] = useState<EvidenceArtifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedControls, setSelectedControls] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [uploadResult, setUploadResult] = useState<{ ok?: boolean; error?: string; name?: string } | null>(null);
  const [otcomplyWorkingId, setOtcomplyWorkingId] = useState<string | null>(null);
  const [otcomplyResult, setOtcomplyResult] = useState<{ id: string; message: string; isError: boolean } | null>(null);
  const [otcomplyStatus, setOtcomplyStatus] = useState<{ configured: boolean; status: string; error?: string } | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const r = await fetch(`${API}/api/cmmc-hub/evidence/artifacts`, { headers, credentials: "include" });
      if (r.ok) {
        const d = await r.json();
        setArtifacts(d.artifacts ?? []);
      }

      await fetch(`${API}/api/cmmc-hub/evidence/coverage`, { headers, credentials: "include" });

      const otRes = await fetch(`${API}/api/cmmc-hub/evidence/otcomply/status`, { headers, credentials: "include" });
      if (otRes.ok) {
        setOtcomplyStatus(await otRes.json());
      }
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  function getMimeType(file: File) {
    if (file.type) return file.type;
    const ext = file.name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case "pdf": return "application/pdf";
      case "txt": return "text/plain";
      case "doc": return "application/msword";
      case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      case "png": return "image/png";
      case "jpg":
      case "jpeg": return "image/jpeg";
      case "zip": return "application/zip";
      default: return "application/octet-stream";
    }
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setUploadResult({ error: "Select a file first" }); return; }
    if (selectedControls.length === 0) { setUploadResult({ error: "Select at least one control ID" }); return; }

    setUploading(true); setUploadResult(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const cType = getMimeType(file);

      const urlRes = await fetch(`${API}/api/cmmc-hub/evidence/upload-url`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ name: file.name, size: file.size, contentType: cType })
      });
      if (!urlRes.ok) {
        const d = await urlRes.json().catch(() => ({}));
        throw new Error(d.error || "Failed to get upload URL");
      }
      const { uploadURL, uploadToken } = await urlRes.json();

      const putRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": cType },
        body: file
      });
      if (!putRes.ok) throw new Error("Failed to upload file to storage");

      const artRes = await fetch(`${API}/api/cmmc-hub/evidence/artifacts`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          uploadToken,
          name: file.name,
          size: file.size,
          contentType: cType,
          description,
          controlIds: selectedControls
        })
      });
      if (!artRes.ok) {
        const d = await artRes.json().catch(() => ({}));
        throw new Error(d.error || "Failed to finalize artifact");
      }

      setUploadResult({ ok: true, name: file.name });
      setDescription("");
      setSelectedControls([]);
      if (fileRef.current) fileRef.current.value = "";
      await load();
    } catch (e) {
      setUploadResult({ error: e instanceof Error ? e.message : "Upload failed" });
    } finally {
      setUploading(false);
    }
  }

  async function sendToOTComply(artifact: EvidenceArtifact) {
    setOtcomplyWorkingId(artifact.id);
    setOtcomplyResult(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const response = await fetch(
        `${API}/api/cmmc-hub/evidence/artifacts/${encodeURIComponent(artifact.id)}/otcomply-upload`,
        {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({})
        }
      );
      const data = await response.json();
      if (!response.ok) {
        let message = `OTComply upload failed: ${data.error ?? response.status}`;
        if (data.error === "otcomply_not_configured") {
          message = "OTComply upload is not configured on the server.";
        } else if (data.error === "otcomply_client_not_configured") {
          message = "OTComply client is not configured for this workspace.";
        } else if (data.error === "endpoint_not_allowed") {
          message = "OTComply endpoint is not allowed by current policy.";
        }
        throw new Error(message);
      }
      const draftWarning = data.delivery?.generatedDocumentation
        ? " Generated SANS-example documentation is a review-required draft and is not implementation evidence."
        : "";
      setOtcomplyResult({
        id: artifact.id,
        isError: false,
        message: `${data.reused ? "Existing" : "New"} OTComply record ${data.delivery?.recordId ?? data.recordId} · ${data.delivery?.status ?? data.status}.${draftWarning}`
      });
      await load();
    } catch (error) {
      setOtcomplyResult({
        id: artifact.id,
        isError: true,
        message: error instanceof Error ? error.message : "OTComply upload failed"
      });
    } finally {
      setOtcomplyWorkingId(null);
    }
  }

  function formatBytes(b: number) {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }

  function toggleControl(id: string) {
    setSelectedControls(prev => prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {otcomplyStatus && !otcomplyStatus.configured && (
        <div style={{ padding: "14px 18px", background: "rgba(255,100,100,0.1)", border: `1px solid rgba(255,100,100,0.3)`, borderRadius: 10, display: "flex", alignItems: "center", gap: 12 }}>
          <AlertTriangle size={18} style={{ color: rose }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: text, fontFamily: "ui-monospace, monospace" }}>OTComply Integration Not Configured</div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>{otcomplyStatus.error || otcomplyStatus.status || "Check environment configuration. Local artifacts will not be delivered."}</div>
          </div>
        </div>
      )}
      {otcomplyStatus?.configured && (
        <div style={{ padding: "14px 18px", background: `${teal}15`, border: `1px solid ${teal}40`, borderRadius: 10, display: "flex", alignItems: "center", gap: 12 }}>
          <CheckCircle2 size={18} style={{ color: teal }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: text, fontFamily: "ui-monospace, monospace" }}>OTComply Integration Active</div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>Evidence artifacts will be securely delivered to your OTComply instance.</div>
          </div>
        </div>
      )}

      {/* Upload Module */}
      <div style={{ background: card, border: `1px solid ${sky}40`, borderRadius: 14, overflow: "hidden", boxShadow: `0 4px 20px -8px ${sky}15` }}>
        <div style={{ padding: "18px 24px", borderBottom: `1px solid rgba(255,255,255,0.06)`, display: "flex", alignItems: "center", gap: 12, background: "rgba(255,255,255,0.015)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: 10, background: `${sky}20`, color: sky }}>
            <Upload size={18} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: text, fontFamily: "ui-monospace, monospace", textTransform: "uppercase", letterSpacing: "0.05em" }}>Secure Evidence Upload</div>
            <div style={{ fontSize: 11.5, color: muted }}>Direct-to-storage artifact binding · Select one or more CMMC practices</div>
          </div>
        </div>

        <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
            {/* Left Column: File & Meta */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label htmlFor="file-upload" style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.1em", color: muted, marginBottom: 8, fontWeight: 700 }}>1. Artifact File</label>
                <input
                  id="file-upload"
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.txt,.zip"
                  style={{ width: "100%", background: "#0a0e1a", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "10px 14px", color: text, fontSize: 13, fontFamily: "ui-monospace, monospace", transition: "border-color 0.2s ease" }}
                  onFocus={(e) => e.target.style.borderColor = sky}
                  onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.12)"}
                />
              </div>

              <div>
                <label htmlFor="file-desc" style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.1em", color: muted, marginBottom: 8, fontWeight: 700 }}>2. Description (optional)</label>
                <input
                  id="file-desc"
                  value={description} onChange={e => setDescription(e.target.value)}
                  placeholder="e.g. 'Access control policy v2.3 approved 2026-08-01'"
                  style={{ width: "100%", background: "#0a0e1a", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: "10px 14px", color: text, fontSize: 13, fontFamily: "ui-monospace, monospace", boxSizing: "border-box", transition: "border-color 0.2s ease" }}
                  onFocus={(e) => e.target.style.borderColor = sky}
                  onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.12)"}
                />
              </div>

              <div style={{ padding: "12px 14px", background: "rgba(240,244,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 11.5, color: muted, lineHeight: 1.6 }}>
                <span style={{ color: sky, fontWeight: 700 }}>Note:</span> Local finalization securely stores the evidence artifact, but neither uploading here nor delivering to OTComply automatically changes your compliance posture. Posture changes require assessor review.
              </div>
            </div>

            {/* Right Column: Controls */}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.1em", color: muted, marginBottom: 8, fontWeight: 700 }}>
                <span>3. Bind Practices</span>
                <span style={{ color: selectedControls.length > 0 ? sky : muted }}>{selectedControls.length} Selected</span>
              </label>

              <div style={{ flex: 1, maxHeight: 220, overflowY: "auto", background: "#0a0e1a", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, padding: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                {CMMC_L2_PRACTICES.map(p => (
                  <label key={p.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 10px", cursor: "pointer", borderRadius: 6, background: selectedControls.includes(p.id) ? `${sky}15` : "transparent", transition: "background 0.15s ease" }}>
                    <input type="checkbox" checked={selectedControls.includes(p.id)} onChange={() => toggleControl(p.id)} style={{ marginTop: 2 }} />
                    <div style={{ fontSize: 12, fontFamily: "ui-monospace, monospace", color: selectedControls.includes(p.id) ? text : muted, lineHeight: 1.4 }}>
                      <strong style={{ color: selectedControls.includes(p.id) ? sky : text, display: "inline-block", width: 95 }}>{p.id}</strong> {p.requirement}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 8, paddingTop: 20, borderTop: "1px dashed rgba(255,255,255,0.06)" }}>
            <button onClick={handleUpload} disabled={uploading}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 24px", borderRadius: 8, background: `${sky}20`, border: `1px solid ${sky}50`, color: sky, fontWeight: 700, fontSize: 13, fontFamily: "ui-monospace, monospace", cursor: uploading ? "wait" : "pointer", transition: "all 0.2s ease" }}>
              {uploading ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <HardDrive size={14} />}
              {uploading ? "Committing Evidence…" : "Finalize & Bind Artifact"}
            </button>

            <AnimatePresence>
              {uploadResult?.ok && (
                <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} style={{ fontSize: 12.5, color: emerald, display: "flex", alignItems: "center", gap: 6, fontFamily: "ui-monospace, monospace", fontWeight: 600 }}>
                  <CheckCircle2 size={14} /> {uploadResult.name} bound successfully
                </motion.div>
              )}
              {uploadResult?.error && (
                <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} style={{ fontSize: 12.5, color: rose, display: "flex", alignItems: "center", gap: 6, fontFamily: "ui-monospace, monospace", fontWeight: 600 }}>
                  <AlertTriangle size={14} /> {uploadResult.error}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Artifacts List */}
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: text, fontFamily: "ui-monospace, monospace", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Bound Artifacts <span style={{ color: sky }}>({artifacts.length})</span>
          </div>
          <button onClick={load} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", background: "rgba(255,255,255,0.03)", border: `1px solid rgba(255,255,255,0.12)`, borderRadius: 8, color: text, cursor: "pointer", fontSize: 11.5, fontWeight: 600, fontFamily: "ui-monospace, monospace", transition: "all 0.2s ease" }}
            onMouseOver={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}>
            <RefreshCw size={12} /> Refresh Ledger
          </button>
        </div>

        {loading ? (
          <div style={{ color: muted, fontSize: 13, textAlign: "center", padding: "60px 0", fontFamily: "ui-monospace, monospace", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <Loader2 size={24} style={{ animation: "spin 1s linear infinite", color: sky }} />
            Reading evidence ledger…
          </div>
        ) : artifacts.length === 0 ? (
          <div style={{ color: muted, fontSize: 13, textAlign: "center", padding: "60px 0", background: card, border: "1px dashed rgba(255,255,255,0.1)", borderRadius: 12, fontFamily: "ui-monospace, monospace" }}>
            No evidence artifacts recorded yet.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {artifacts.map((a: EvidenceArtifact) => (
              <div key={a.id} style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 12, display: "flex", flexDirection: "column", overflow: "hidden", transition: "border-color 0.2s ease" }}
                onMouseOver={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.16)")}
                onMouseOut={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)")}>

                <div style={{ padding: "18px 20px", display: "flex", alignItems: "flex-start", gap: 16 }}>
                  <div style={{ padding: 12, background: `${sky}15`, border: `1px solid ${sky}30`, borderRadius: 10, color: sky, flexShrink: 0 }}>
                    <FileText size={18} />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: text, marginBottom: 6, wordBreak: "break-all" }}>{a.filename}</div>

                    <div style={{ display: "flex", gap: "12px 24px", flexWrap: "wrap", fontSize: 11.5, color: muted, fontFamily: "ui-monospace, monospace" }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}><HardDrive size={12} /> {formatBytes(a.sizeBytes)}</span>
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Shield size={12} /> SHA256: <span style={{ color: text }}>{a.sha256.substring(0, 16)}</span></span>
                      {a.collectedAt && <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Clock size={12} /> {new Date(a.collectedAt).toLocaleDateString()}</span>}
                    </div>

                    {a.description && (
                      <div style={{ fontSize: 12.5, color: "rgba(240,244,255,0.8)", marginTop: 12, lineHeight: 1.5, borderLeft: `2px solid ${sky}40`, paddingLeft: 10 }}>
                        {a.description}
                      </div>
                    )}

                    {a.links && a.links.length > 0 && (
                      <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {a.links.map(l => (
                          <div key={l.id} style={{ padding: "4px 10px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, fontSize: 11.5, fontFamily: "ui-monospace, monospace", color: text, display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ color: sky, fontWeight: 700 }}>{l.controlId}</span>
                            <span style={{ color: l.state === "accepted" ? emerald : l.state === "rejected" ? rose : amber }}>{l.state.toUpperCase()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* OTComply Actions */}
                <div style={{ padding: "14px 20px", background: "rgba(255,255,255,0.015)", borderTop: "1px solid rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: text, display: "flex", alignItems: "center", gap: 6, fontFamily: "ui-monospace, monospace" }}>
                      <Activity size={14} style={{ color: teal }} /> OTComply Ledger
                    </div>

                    {a.otcomplyDelivery ? (
                      <span style={{ fontSize: 11, padding: "4px 10px", background: `${emerald}15`, border: `1px solid ${emerald}40`, borderRadius: 6, color: emerald, fontFamily: "ui-monospace, monospace", fontWeight: 600 }}>
                        DELIVERED: {a.otcomplyDelivery.status.toUpperCase()}
                      </span>
                    ) : (
                      <span style={{ fontSize: 11, padding: "4px 10px", background: `rgba(255,255,255,0.05)`, border: `1px solid rgba(255,255,255,0.1)`, borderRadius: 6, color: muted, fontFamily: "ui-monospace, monospace" }}>
                        NOT DELIVERED
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <AnimatePresence>
                      {otcomplyResult?.id === a.id && (
                        <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} style={{ fontSize: 11.5, color: otcomplyResult.isError ? rose : emerald, fontFamily: "ui-monospace, monospace", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                          {otcomplyResult.isError ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
                          {otcomplyResult.message}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <button
                      onClick={() => sendToOTComply(a)}
                      disabled={otcomplyWorkingId === a.id || !!(otcomplyStatus && !otcomplyStatus.configured)}
                      style={{
                        display: "flex", alignItems: "center", gap: 8,
                        padding: "8px 16px", background: `${teal}15`, border: `1px solid ${teal}40`, borderRadius: 8,
                        color: (otcomplyStatus && !otcomplyStatus.configured) ? muted : teal,
                        opacity: (otcomplyStatus && !otcomplyStatus.configured) ? 0.5 : 1,
                        fontSize: 11.5, fontWeight: 700, fontFamily: "ui-monospace, monospace",
                        cursor: (otcomplyWorkingId === a.id || (otcomplyStatus && !otcomplyStatus.configured)) ? "not-allowed" : "pointer", transition: "all 0.2s ease"
                      }}
                      onMouseOver={(e) => !otcomplyWorkingId && (!otcomplyStatus || otcomplyStatus.configured) && (e.currentTarget.style.background = `${teal}25`)}
                      onMouseOut={(e) => !otcomplyWorkingId && (!otcomplyStatus || otcomplyStatus.configured) && (e.currentTarget.style.background = `${teal}15`)}
                    >
                      {otcomplyWorkingId === a.id ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Send size={14} />}
                      {a.otcomplyDelivery ? "RETRY DELIVERY" : "DELIVER TO OTCOMPLY"}
                    </button>
                  </div>
                </div>

              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CmmcEvidence() {
  const { isLoaded, isSignedIn } = useAuth();
  const token: string | null = isLoaded && isSignedIn ? (localStorage.getItem("gp_token")) : null;

  const [tab, setTab]     = useState<Tab>(() => {
    if (typeof window === "undefined") return "overview";
    return new URLSearchParams(window.location.search).get("tab") === "policies"
      ? "policies"
      : "overview";
  });
  const [status, setStatus] = useState<HubStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const r = await fetch(`${API}/api/cmmc-hub/status`, { headers, credentials: "include" });
      if (r.ok) setStatus(await r.json());
    } finally { setLoadingStatus(false); }
  }, [token]);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  return (
    <div style={{ minHeight: "100vh", background: bg, color: text, fontFamily: "'Raleway', sans-serif" }}>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        * { box-sizing: border-box; }
        input, textarea, select { outline: none; }
        input::placeholder, textarea::placeholder { color: rgba(240,244,255,0.30); }
      `}</style>

      {/* Hero */}
      <section style={{ padding: "56px 28px 32px", maxWidth: 1100, margin: "0 auto" }}>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
            <div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 6, border: `1px solid ${teal}40`, background: `${teal}12`, fontSize: 9.5, fontFamily: "ui-monospace, monospace", letterSpacing: "0.2em", color: teal, fontWeight: 700, textTransform: "uppercase", marginBottom: 12 }}>
                <Shield size={10} /> Guardian Posse · CMMC L2 Evidence Hub
              </div>
              <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(28px,4vw,48px)", fontWeight: 700, margin: "0 0 8px", lineHeight: 1.1, color: text }}>
                CMMC Level 2{" "}
                <span style={{ background: `linear-gradient(90deg, ${teal}, ${violet})`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                  Evidence Hub
                </span>
              </h1>
              <p style={{ color: muted, fontSize: 13.5, lineHeight: 1.7, maxWidth: 640, margin: 0 }}>
                110-practice compliance scorecard · OT Comply evidence links · Inline remarks · DoD PoAM tracking · Excel & PDF exports · Email reports · Evidence artifact uploads
              </p>
            </div>
            {!loadingStatus && status && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexShrink: 0 }}>
                <ScoreRing pct={status.score.pct} size={80} />
                <div>
                  <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace" }}>SPRS</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: status.score.sprs >= 0 ? emerald : rose, fontFamily: "'Cormorant Garamond', serif" }}>{status.score.sprs}</div>
                </div>
              </div>
            )}
          </div>

          {/* Auth notice */}
          {isLoaded && !isSignedIn && (
            <div style={{ padding: "10px 16px", borderRadius: 9, background: `${amber}0e`, border: `1px solid ${amber}35`, fontSize: 12.5, color: muted, display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <AlertTriangle size={13} style={{ color: amber, flexShrink: 0 }} />
              Sign in to download exports and access the full evidence hub. Scorecard data shown in read-only mode.
            </div>
          )}
        </motion.div>
      </section>

      {/* Content */}
      <section style={{ padding: "0 28px 80px", maxWidth: 1100, margin: "0 auto" }}>
        <TabNav active={tab} onChange={setTab} />

        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {tab === "overview"  && <OverviewTab status={status} />}
            {tab === "evidence"  && <EvidenceTableTab token={token} />}
            {tab === "coverage"  && <EvidenceCoverageTab token={token} />}
            {tab === "policies"  && <PolicyRegisterTab token={token} />}
            {tab === "poam"      && <PoamTab token={token} />}
            {tab === "exports"   && <ExportsTab token={token} />}
            {tab === "uploads"   && <UploadsTab token={token} />}
            {tab === "inventory" && <InventoryTab token={token} />}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Coach callout */}
      <section style={{ padding: "0 28px 60px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, padding: "22px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: text, marginBottom: 4 }}>CMMC Coach — Guided Remediation</div>
            <div style={{ fontSize: 12, color: muted }}>Use the CMMC L1 Coach or L2 Coach to get plain-English guidance, auto-generate policy templates, and record evidence for individual controls.</div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <a href="/spiderclaw-cmmc-coach" style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", background: `${emerald}18`, border: `1px solid ${emerald}45`, borderRadius: 8, color: emerald, fontSize: 12, fontWeight: 700, fontFamily: "ui-monospace, monospace", textDecoration: "none" }}>
              L1 Coach (17)
            </a>
            <a href="/spiderclaw-cmmc-l2" style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", background: `${violet}18`, border: `1px solid ${violet}45`, borderRadius: 8, color: violet, fontSize: 12, fontWeight: 700, fontFamily: "ui-monospace, monospace", textDecoration: "none" }}>
              L2 Coach (110)
            </a>
          </div>
        </div>
      </section>

      {/* Disclaimer */}
      <section style={{ padding: "0 28px 60px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ padding: "16px 20px", borderRadius: 10, background: card, border: `1px solid rgba(255,255,255,0.06)`, fontSize: 11.5, color: muted, lineHeight: 1.75, display: "flex", gap: 10 }}>
          <AlertTriangle size={13} style={{ color: amber, flexShrink: 0, marginTop: 2 }} />
          <span>
            <strong style={{ color: text }}>Evidence hub disclaimer — </strong>
            This hub is a self-generated posture artifact produced by the Guardian Posse platform. It supports pre-assessment preparation, federal program engagement, and continuous posture monitoring. It is not a certification or third-party audit opinion. Formal CMMC L2 certification requires a C3PAO assessment. Federal engagement delivered via{" "}
            <a href="https://brownfederalservices.com" target="_blank" rel="noopener noreferrer" style={{ color: teal }}>Brown Federal Services (BFS)</a>.
          </span>
        </div>
      </section>

      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&display=swap" />
    </div>
  );
}
