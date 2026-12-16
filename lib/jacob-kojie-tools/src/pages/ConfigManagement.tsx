import React, { useState, useMemo, useCallback, useEffect } from "react";
import { Database, Plus, Trash2, Info, FileText, GitBranch, CheckCircle, Clock, AlertCircle, ShieldAlert, RefreshCw, ExternalLink, X } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { REG_CATALOG, findReg, regMatchesArticle, type RegEntry } from "@/lib/regCatalog";

// ─── NRC Federal Register feed types ────────────────────────────────────────
type FrArticle = {
  document_number: string;
  title: string;
  abstract: string | null;
  publication_date: string;
  effective_on: string | null;
  type: string;
  html_url: string;
  pdf_url: string | null;
  agencies: { name: string }[];
  cfr_references?: { title: number; part: number }[];
  topics?: string[];
};
type RegWatchResponse = {
  source: string;
  agency: string;
  windowDays: number;
  cached: boolean;
  fetchedAt: string;
  count: number;
  articles: FrArticle[];
};
type RegWatchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; data: RegWatchResponse }
  | { status: "error"; message: string };

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const CMMC_POLICY_REGISTER_ROUTE = "/cmmc-evidence?tab=policies";
const CMMC_CM_PLAN_ID = "GP-CM-PLAN-001";

type RAG = "green" | "yellow" | "red" | "gray";
const RAG_STYLE: Record<RAG, { border: string; bg: string; text: string; badge: string; dot: string }> = {
  green:  { border: "border-green-500/30",  bg: "bg-green-500/10",  text: "text-green-400",  badge: "bg-green-500/20  text-green-300",  dot: "bg-green-400"  },
  yellow: { border: "border-yellow-500/30", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500/20 text-yellow-300", dot: "bg-yellow-400" },
  red:    { border: "border-red-500/30",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500/20   text-red-300",    dot: "bg-red-400"    },
  gray:   { border: "border-gray-700",      bg: "bg-gray-800/20",   text: "text-gray-400",  badge: "bg-gray-700    text-gray-300",    dot: "bg-gray-500"   },
};

// ─── Configuration Item (CI) ────────────────────────────────────────────────
type CIType = "Document" | "Drawing/CAD" | "Specification" | "Procedure" | "Software/Firmware" | "Hardware/Equipment" | "Facility/Structure" | "Process/Method";
type BaselineType = "Functional Baseline (FB)" | "Allocated Baseline (AB)" | "Product Baseline (PB)" | "Not Baselined";
type CIStatus = "Current" | "Under Change" | "Pending Review" | "Superseded" | "Obsolete" | "Cancelled";

const CI_TYPES: CIType[] = ["Document", "Drawing/CAD", "Specification", "Procedure", "Software/Firmware", "Hardware/Equipment", "Facility/Structure", "Process/Method"];
const BASELINE_TYPES: BaselineType[] = ["Functional Baseline (FB)", "Allocated Baseline (AB)", "Product Baseline (PB)", "Not Baselined"];
const CI_STATUSES: CIStatus[] = ["Current", "Under Change", "Pending Review", "Superseded", "Obsolete", "Cancelled"];

interface CI {
  id: string;
  ciNumber: string;
  title: string;
  type: CIType;
  baseline: BaselineType;
  currentRevision: string;
  responsibleEngineer: string;
  systemOwner: string;
  lastReviewed: string;
  status: CIStatus;
  remarks: string;
  nuclearQA: boolean;
  regulationRefs: string[];
}

function ciStatusRag(status: CIStatus): RAG {
  if (status === "Current")         return "green";
  if (status === "Under Change" || status === "Pending Review") return "yellow";
  if (status === "Superseded")      return "yellow";
  return "gray";
}

// ─── Engineering Change Notice (ECN) ────────────────────────────────────────
type ECNStatus = "Draft" | "Submitted to CCB" | "CCB Approved" | "CCB Rejected" | "On Hold" | "Implemented" | "Verified & Closed";
type ECNCategory = "Correction" | "Enhancement" | "Regulatory/Compliance" | "Safety" | "Obsolescence" | "Document Control" | "As-Built Reconciliation" | "Value Engineering";

const ECN_STATUSES: ECNStatus[] = ["Draft", "Submitted to CCB", "CCB Approved", "CCB Rejected", "On Hold", "Implemented", "Verified & Closed"];
const ECN_CATEGORIES: ECNCategory[] = ["Correction", "Enhancement", "Regulatory/Compliance", "Safety", "Obsolescence", "Document Control", "As-Built Reconciliation", "Value Engineering"];

interface ECN {
  id: string;
  ecnNumber: string;
  title: string;
  category: ECNCategory;
  affectedCIs: string;
  initiator: string;
  dateInitiated: string;
  dateRequired: string;
  status: ECNStatus;
  ccbDate: string;
  approvalAuthority: string;
  implementedRev: string;
  verifiedBy: string;
  remarks: string;
  regulationRefs: string[];
}

function ecnStatusRag(status: ECNStatus): RAG {
  if (status === "Verified & Closed")  return "green";
  if (status === "Implemented")        return "green";
  if (status === "CCB Approved")       return "yellow";
  if (status === "CCB Rejected")       return "gray";
  if (status === "On Hold")            return "red";
  if (status === "Submitted to CCB")   return "yellow";
  return "gray";
}

const emptCI = (): CI => ({
  id: crypto.randomUUID(),
  ciNumber: "",
  title: "",
  type: "Document",
  baseline: "Not Baselined",
  currentRevision: "Rev 0",
  responsibleEngineer: "",
  systemOwner: "",
  lastReviewed: new Date().toISOString().slice(0, 10),
  status: "Current",
  remarks: "",
  nuclearQA: false,
  regulationRefs: [],
});

const emptyECN = (): ECN => ({
  id: crypto.randomUUID(),
  ecnNumber: "",
  title: "",
  category: "Correction",
  affectedCIs: "",
  initiator: "",
  dateInitiated: new Date().toISOString().slice(0, 10),
  dateRequired: "",
  status: "Draft",
  ccbDate: "",
  approvalAuthority: "",
  implementedRev: "",
  verifiedBy: "",
  remarks: "",
  regulationRefs: [],
});

const STATUS_ICON: Record<ECNStatus, React.ReactElement> = {
  "Draft":              <Clock className="w-3 h-3" />,
  "Submitted to CCB":   <FileText className="w-3 h-3" />,
  "CCB Approved":       <CheckCircle className="w-3 h-3" />,
  "CCB Rejected":       <AlertCircle className="w-3 h-3" />,
  "On Hold":            <AlertCircle className="w-3 h-3" />,
  "Implemented":        <CheckCircle className="w-3 h-3" />,
  "Verified & Closed":  <CheckCircle className="w-3 h-3" />,
};

const BASELINE_COLORS: Record<BaselineType, string> = {
  "Functional Baseline (FB)": "text-blue-400   bg-blue-500/10   border-blue-500/30",
  "Allocated Baseline (AB)":  "text-purple-400 bg-purple-500/10 border-purple-500/30",
  "Product Baseline (PB)":    "text-cyan-400   bg-cyan-500/10   border-cyan-500/30",
  "Not Baselined":            "text-gray-400   bg-gray-800/30   border-gray-700",
};

// ─── Reg citation picker cell ───────────────────────────────────────────────
// Used inside both the CI Register and the ECN Log. Shows selected reg
// citations as small badges, an "+ Add" button that pops a checkbox list
// drawn from REG_CATALOG, and amber re-evaluation alerts when one of the
// cited regs has a recent Federal Register entry (passed in via `alerts`).
function RegCell({
  rowKey, selected, alerts, openId, setOpen, onToggle,
}: {
  rowKey: string;
  selected: string[];
  alerts: FrArticle[];
  openId: string | null;
  setOpen: (id: string | null) => void;
  onToggle: (regId: string) => void;
}) {
  const isOpen = openId === rowKey;
  return (
    <div className="space-y-1.5">
      {/* selected citations */}
      <div className="flex flex-wrap gap-1">
        {selected.length === 0 && (
          <span className="text-[13px] text-gray-600 italic">No regulations cited</span>
        )}
        {selected.map(rid => {
          const reg = findReg(rid);
          if (!reg) return null;
          return (
            <span
              key={rid}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-[13px] font-mono"
              title={reg.label}
            >
              {reg.id}
              <button
                onClick={() => onToggle(rid)}
                className="text-indigo-400/60 hover:text-red-400"
                title="Remove citation"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          );
        })}
        <button
          onClick={() => setOpen(isOpen ? null : rowKey)}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-gray-700 hover:border-indigo-500/50 text-gray-500 hover:text-indigo-400 text-[13px]"
          title="Add a regulation citation"
        >
          <Plus className="w-2.5 h-2.5" /> Add
        </button>
      </div>

      {/* re-evaluation alerts */}
      {alerts.length > 0 && (
        <div className="space-y-1">
          {alerts.slice(0, 2).map(a => (
            <a
              key={a.document_number}
              href={a.html_url} target="_blank" rel="noopener noreferrer"
              className="block px-1.5 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-[13px] text-amber-300 hover:bg-amber-500/20"
              title={a.title}
            >
              <div className="flex items-center gap-1">
                <ShieldAlert className="w-2.5 h-2.5 flex-shrink-0" />
                <span className="font-semibold uppercase tracking-wider">Re-eval</span>
                <span className="text-amber-400/60">· {a.publication_date}</span>
              </div>
              <div className="truncate text-amber-200/80 mt-0.5">{a.title}</div>
            </a>
          ))}
          {alerts.length > 2 && (
            <div className="text-[13px] text-amber-400/60 px-1">+{alerts.length - 2} more recent entries</div>
          )}
        </div>
      )}

      {/* picker modal — fixed position so it never clips inside table overflow */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setOpen(null)}
        >
          <div
            className="w-full max-w-md max-h-[80vh] overflow-y-auto bg-[#0a0a0a] border border-indigo-500/40 rounded-xl shadow-2xl shadow-black/80 p-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-gray-800">
              <span className="text-xs text-gray-300 uppercase tracking-wider font-semibold">Cite regulations</span>
              <button onClick={() => setOpen(null)} className="text-gray-500 hover:text-gray-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            {REG_CATALOG.map(reg => {
              const checked = selected.includes(reg.id);
              return (
                <label
                  key={reg.id}
                  className={`flex items-start gap-3 px-3 py-2 rounded cursor-pointer text-xs ${checked ? "bg-indigo-500/10" : "hover:bg-white/[0.03]"}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(reg.id)}
                    className="mt-0.5 accent-indigo-500"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[13px] text-indigo-300">{reg.id}</div>
                    <div className="text-gray-400 text-[13px] leading-snug">{reg.label}</div>
                  </div>
                  <span className="text-[13px] uppercase tracking-wider text-gray-600 flex-shrink-0 mt-0.5">{reg.authority}</span>
                </label>
              );
            })}
            <div className="mt-2 pt-2 border-t border-gray-800 text-[13px] text-gray-500 px-1">
              Tap rows to toggle. Click outside or press × to close.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConfigManagement() {
  const [projectName, setProjectName]   = useState("");
  const [systemName, setSystemName]     = useState("");
  const [ciItems, setCiItems]           = useState<CI[]>([emptCI()]);
  const [ecnItems, setEcnItems]         = useState<ECN[]>([emptyECN()]);
  const [activeTab, setActiveTab]       = useState<"ci" | "ecn">("ci");
  const [showRef, setShowRef]           = useState(false);
  const [regWatch, setRegWatch]         = useState<RegWatchState>({ status: "idle" });
  const [regPickerOpenFor, setRegPickerOpenFor] = useState<string | null>(null);
  const [showRegWatch, setShowRegWatch] = useState(true);
  const linkedPolicyKey = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("cmmcPolicyKey")?.trim() ?? "";
  }, []);
  const linkedPolicyRef = linkedPolicyKey ? `CMMC-POLICY/${linkedPolicyKey}` : "";

  // ── NRC Federal Register feed ────────────────────────────────────────────
  // Hits our /api/regwatch/nrc proxy (cached server-side for 1h). Honest
  // error state: we never silently fall back to fake data.
  const fetchRegWatch = useCallback(async (force = false) => {
    setRegWatch({ status: "loading" });
    try {
      const r = await fetch(`/api/regwatch/nrc?windowDays=90${force ? "&refresh=1" : ""}`);
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.detail || j.error || `HTTP ${r.status}`);
      }
      const data = await r.json() as RegWatchResponse;
      setRegWatch({ status: "ok", data });
    } catch (err: any) {
      setRegWatch({ status: "error", message: err?.message || "Could not reach the regulation feed" });
    }
  }, []);

  useEffect(() => { fetchRegWatch(false); }, [fetchRegWatch]);

  // CI operations
  const addCI    = useCallback(() => setCiItems(c => [...c, emptCI()]), []);
  const removeCI = useCallback((id: string) => setCiItems(c => c.filter(x => x.id !== id)), []);
  const updateCI = useCallback((id: string, field: keyof CI, val: string | boolean | string[]) =>
    setCiItems(c => c.map(x => x.id === id ? { ...x, [field]: val } : x)), []);
  const toggleCIReg = useCallback((id: string, regId: string) =>
    setCiItems(c => c.map(x => x.id === id
      ? { ...x, regulationRefs: x.regulationRefs.includes(regId) ? x.regulationRefs.filter(r => r !== regId) : [...x.regulationRefs, regId] }
      : x)), []);

  // ECN operations
  const addECN    = useCallback(() => setEcnItems(e => [...e, emptyECN()]), []);
  const removeECN = useCallback((id: string) => setEcnItems(e => e.filter(x => x.id !== id)), []);
  const updateECN = useCallback((id: string, field: keyof ECN, val: string | string[]) =>
    setEcnItems(e => e.map(x => x.id === id ? { ...x, [field]: val } : x)), []);
  const toggleECNReg = useCallback((id: string, regId: string) =>
    setEcnItems(e => e.map(x => x.id === id
      ? { ...x, regulationRefs: x.regulationRefs.includes(regId) ? x.regulationRefs.filter(r => r !== regId) : [...x.regulationRefs, regId] }
      : x)), []);

  // Metrics
  const ciMetrics = useMemo(() => {
    const byBaseline = Object.fromEntries(BASELINE_TYPES.map(b => [b, ciItems.filter(c => c.baseline === b).length]));
    const byStatus   = Object.fromEntries(CI_STATUSES.map(s => [s, ciItems.filter(c => c.status === s).length]));
    const byType     = Object.fromEntries(CI_TYPES.map(t => [t, ciItems.filter(c => c.type === t).length]));
    const nuclearQA  = ciItems.filter(c => c.nuclearQA).length;
    const underChange = ciItems.filter(c => c.status === "Under Change" || c.status === "Pending Review").length;
    return { byBaseline, byStatus, byType, nuclearQA, underChange, total: ciItems.length };
  }, [ciItems]);

  const ecnMetrics = useMemo(() => {
    const open      = ecnItems.filter(e => !["Verified & Closed", "CCB Rejected"].includes(e.status)).length;
    const pending   = ecnItems.filter(e => e.status === "Submitted to CCB").length;
    const approved  = ecnItems.filter(e => ["CCB Approved", "Implemented", "Verified & Closed"].includes(e.status)).length;
    const closed    = ecnItems.filter(e => e.status === "Verified & Closed").length;
    const safety    = ecnItems.filter(e => e.category === "Safety").length;
    const regulatory = ecnItems.filter(e => e.category === "Regulatory/Compliance").length;
    return { open, pending, approved, closed, safety, regulatory, total: ecnItems.length };
  }, [ecnItems]);

  // For each cited reg, find Federal Register articles in the watch window
  // that match it (same CFR part or a keyword match). Empty when the feed
  // hasn't loaded or errored — we never fabricate matches.
  const regAlertMap = useMemo(() => {
    const out = new Map<string, FrArticle[]>();
    if (regWatch.status !== "ok") return out;
    for (const reg of REG_CATALOG) {
      const matches = regWatch.data.articles.filter(a => regMatchesArticle(reg, a));
      if (matches.length > 0) out.set(reg.id, matches);
    }
    return out;
  }, [regWatch]);

  const parsedCIs  = useMemo(() => ciItems.map(c => {
    const alerts = c.regulationRefs.flatMap(r => regAlertMap.get(r) ?? []);
    return { ...c, rag: ciStatusRag(c.status), alerts };
  }), [ciItems, regAlertMap]);
  const parsedECNs = useMemo(() => ecnItems.map(e => {
    const alerts = e.regulationRefs.flatMap(r => regAlertMap.get(r) ?? []);
    return { ...e, rag: ecnStatusRag(e.status), alerts };
  }), [ecnItems, regAlertMap]);

  const reEvalCount = useMemo(() => {
    return parsedCIs.filter(c => c.alerts.length > 0).length
         + parsedECNs.filter(e => e.alerts.length > 0).length;
  }, [parsedCIs, parsedECNs]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 py-8 px-4">
      <SiteMeta
        title="Configuration Management Register | CI Baseline & ECN Tracking | kojie.works"
        description="Configuration Item (CI) register and Engineering Change Notice (ECN) tracker with CCB workflow. Functional/Allocated/Product baseline tracking per MIL-HDBK-61B, ANSI/EIA-649, NQA-1-2008, and 10 CFR 50 Appendix B."
        canonical={`${BASE_URL}/config-management`}
      />

      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <Database className="w-7 h-7 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Configuration Management Register</h1>
            <p className="text-gray-400 mt-1">CI baseline tracking · ECN log with CCB workflow · Nuclear QA flag · Per MIL-HDBK-61B, ANSI/EIA-649, NQA-1-2008, 10 CFR 50 Appendix B</p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">

        {/* Project Info */}
        <div className="bg-[#111] border border-gray-800 rounded-xl p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: "Project / Facility Name", value: projectName, set: setProjectName, placeholder: "Smith-East Lab — Nuclear D&D Project" },
              { label: "System / Subsystem Name", value: systemName, set: setSystemName, placeholder: "Radiological Ventilation System (RVS)" },
            ].map(f => (
              <div key={f.label}>
                <label className="block text-xs text-gray-400 mb-1 uppercase tracking-wider">{f.label}</label>
                <input
                  className="w-full bg-[#0a0a0a] border border-gray-700 rounded-lg px-3 py-2 text-gray-200 focus:border-indigo-500 outline-none"
                  value={f.value} onChange={e => f.set(e.target.value)} placeholder={f.placeholder}
                />
              </div>
            ))}
          </div>
        </div>

        {/* CMMC controlled-policy linkage */}
        <div data-testid="cmmc-policy-cm-plan" className="bg-indigo-500/[0.06] border border-indigo-500/30 rounded-xl p-5">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-indigo-400" />
                <h2 className="font-semibold text-white">CMMC Controlled Policy Documents</h2>
              </div>
              <p className="text-sm text-gray-400 mt-2 max-w-3xl leading-relaxed">
                CMMC policies are controlled configuration items under {CMMC_CM_PLAN_ID}. Each policy keeps a stable
                configuration-item reference, exact control bindings, immutable content hash, version, approval record,
                and supersession history. This linkage is documentation governance only; it is not implementation evidence.
              </p>
              {linkedPolicyRef && (
                <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs">
                  <span className="text-gray-500">Selected plan entry</span>
                  <span className="font-mono text-indigo-300">{linkedPolicyRef}</span>
                </div>
              )}
            </div>
            <a
              href={`${CMMC_POLICY_REGISTER_ROUTE}${linkedPolicyKey ? `&policyKey=${encodeURIComponent(linkedPolicyKey)}` : ""}`}
              className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 text-indigo-300 text-sm hover:bg-indigo-500/20"
            >
              Open CMMC Policy Register <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* ── NRC Federal Register Watch ─────────────────────────── */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <div className="w-full flex items-center justify-between px-5 py-4">
            <button
              type="button"
              onClick={() => setShowRegWatch(s => !s)}
              className="flex items-center gap-3 text-left flex-1 min-w-0 hover:opacity-80 transition-opacity"
            >
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 flex-shrink-0">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-white text-sm">NRC Regulation Watch — last 90 days</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  Live feed from the Federal Register API. CIs and ECNs that cite a regulation
                  with a recent rule, proposed rule, or notice are flagged for re-evaluation.
                </div>
              </div>
            </button>
            <div className="flex items-center gap-3 flex-shrink-0 pl-4">
              {regWatch.status === "ok" && (
                <span className="text-xs text-gray-500 hidden md:inline">
                  Updated {new Date(regWatch.data.fetchedAt).toLocaleString()}
                  {regWatch.data.cached && <span className="ml-1 text-gray-600">(cached)</span>}
                </span>
              )}
              <button
                type="button"
                onClick={() => fetchRegWatch(true)}
                disabled={regWatch.status === "loading"}
                className="flex items-center gap-1 px-2 py-1 rounded border border-gray-700 hover:border-gray-600 text-xs text-gray-300 disabled:opacity-50"
                title="Force refresh from Federal Register"
              >
                <RefreshCw className={`w-3 h-3 ${regWatch.status === "loading" ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowRegWatch(s => !s)}
                className="text-gray-500 text-sm hover:text-gray-300"
              >
                {showRegWatch ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          {showRegWatch && (
            <div className="px-5 pb-5 border-t border-gray-800 pt-4">
              {regWatch.status === "loading" && (
                <div className="text-xs text-gray-500 flex items-center gap-2">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Pulling latest NRC entries from Federal Register…
                </div>
              )}
              {regWatch.status === "error" && (
                <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                  <div className="font-semibold mb-1">Federal Register feed unavailable</div>
                  <div className="text-red-300/80">{regWatch.message}</div>
                  <div className="text-gray-500 mt-2">No cached data shown — we never substitute fake regulatory updates.</div>
                </div>
              )}
              {regWatch.status === "ok" && regWatch.data.articles.length === 0 && (
                <div className="text-xs text-gray-400">
                  No NRC publications in the last {regWatch.data.windowDays} days. The feed is reachable.
                </div>
              )}
              {regWatch.status === "ok" && regWatch.data.articles.length > 0 && (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {(regWatch.data as any).truncated && (
                    <div className="text-[13px] text-amber-400/80 bg-amber-500/5 border border-amber-500/20 rounded px-2 py-1">
                      Showing the {(regWatch.data as any).returnedCount ?? regWatch.data.articles.length} most-recent NRC entries.
                      Federal Register reports {(regWatch.data as any).totalCount} total in the last {regWatch.data.windowDays} days —
                      narrow the window or visit federalregister.gov for the full list.
                    </div>
                  )}
                  {regWatch.data.articles.slice(0, 25).map(a => {
                    const matchedRegs = REG_CATALOG.filter(r => regMatchesArticle(r, a));
                    return (
                      <a
                        key={a.document_number}
                        href={a.html_url} target="_blank" rel="noopener noreferrer"
                        className="block bg-[#0a0a0a] border border-gray-800 hover:border-amber-500/40 rounded-lg p-3 transition-colors group"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[13px] uppercase font-semibold tracking-wider">{a.type}</span>
                              <span>{a.publication_date}</span>
                              {a.effective_on && <span className="text-gray-600">· effective {a.effective_on}</span>}
                              <span className="text-gray-600 font-mono">{a.document_number}</span>
                            </div>
                            <div className="text-sm text-gray-200 group-hover:text-amber-300 leading-snug">{a.title}</div>
                            {matchedRegs.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {matchedRegs.map(r => (
                                  <span key={r.id} className="text-[13px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                                    matches {r.id}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <ExternalLink className="w-3 h-3 text-gray-600 group-hover:text-amber-400 flex-shrink-0 mt-1" />
                        </div>
                      </a>
                    );
                  })}
                  {regWatch.data.articles.length > 25 && (
                    <div className="text-xs text-gray-500 text-center pt-2">
                      Showing top 25 of {regWatch.data.articles.length} entries on this page (max page size 50).
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Baseline Summary Tiles */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Functional Baseline (FB)", value: ciMetrics.byBaseline["Functional Baseline (FB)"], sub: "System requirements docs", color: "text-blue-400", border: "border-blue-500/30", bg: "bg-blue-500/10" },
            { label: "Allocated Baseline (AB)",  value: ciMetrics.byBaseline["Allocated Baseline (AB)"],  sub: "Design / allocated specs", color: "text-purple-400", border: "border-purple-500/30", bg: "bg-purple-500/10" },
            { label: "Product Baseline (PB)",    value: ciMetrics.byBaseline["Product Baseline (PB)"],    sub: "As-built / product docs", color: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/10"   },
            { label: "Nuclear QA Items",         value: ciMetrics.nuclearQA, sub: "10 CFR 50 App B quality-affecting", color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/10" },
          ].map(t => (
            <div key={t.label} className={`rounded-xl p-4 border ${t.border} ${t.bg}`}>
              <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">{t.label}</div>
              <div className={`text-3xl font-bold ${t.color}`}>{t.value}</div>
              <div className="text-xs text-gray-500 mt-1">{t.sub}</div>
            </div>
          ))}
        </div>

        {/* Change Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            { label: "Total CIs",         value: ciMetrics.total,       color: "text-gray-300" },
            { label: "Under Change",      value: ciMetrics.underChange,  color: "text-yellow-400" },
            { label: "Open ECNs",         value: ecnMetrics.open,        color: "text-yellow-400" },
            { label: "Safety ECNs",       value: ecnMetrics.safety,      color: ecnMetrics.safety > 0 ? "text-red-400" : "text-gray-500" },
            { label: "Closed ECNs",       value: ecnMetrics.closed,      color: "text-green-400" },
            { label: "Re-eval Pending",   value: reEvalCount,            color: reEvalCount > 0 ? "text-amber-400" : "text-gray-500" },
          ].map(s => (
            <div key={s.label} className="bg-[#111] border border-gray-800 rounded-xl p-4 text-center">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">{s.label}</div>
              <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* Tab selector */}
        <div className="flex gap-2">
          {([["ci", "CI Register", "Configuration Items", ciMetrics.total], ["ecn", "ECN Log", "Engineering Change Notices", ecnMetrics.total]] as const).map(([key, label, sub, count]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl border text-sm font-semibold transition-all ${
                activeTab === key
                  ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300"
                  : "bg-[#111] border-gray-800 text-gray-400 hover:border-gray-600"
              }`}
            >
              {key === "ci" ? <Database className="w-4 h-4" /> : <GitBranch className="w-4 h-4" />}
              {label}
              <span className={`ml-1 px-2 py-0.5 rounded-full text-xs ${activeTab === key ? "bg-indigo-500/30 text-indigo-200" : "bg-gray-700 text-gray-400"}`}>{count}</span>
              <span className="text-xs opacity-50 hidden md:inline">— {sub}</span>
            </button>
          ))}
        </div>

        {/* ── CI Register ────────────────────────────────────────── */}
        {activeTab === "ci" && (
          <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-indigo-400" />
                <span className="font-semibold text-white">Configuration Item Register</span>
                <span className="text-xs text-gray-500">MIL-HDBK-61B §4.3 · ANSI/EIA-649 §5.2</span>
              </div>
              <button onClick={addCI} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-sm hover:bg-indigo-500/20 transition-colors">
                <Plus className="w-4 h-4" /> Add CI
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-400 uppercase tracking-wider">
                    <th className="text-left px-3 py-3 w-24">CI Number</th>
                    <th className="text-left px-3 py-3 min-w-[200px]">CI Title / Description</th>
                    <th className="text-left px-3 py-3 w-32">Type</th>
                    <th className="text-left px-3 py-3 w-36">Baseline</th>
                    <th className="text-center px-3 py-3 w-20">Rev</th>
                    <th className="text-left px-3 py-3 w-28">Responsible Eng.</th>
                    <th className="text-left px-3 py-3 w-28">System Owner</th>
                    <th className="text-center px-3 py-3 w-24">Last Reviewed</th>
                    <th className="text-center px-3 py-3 w-20">Nuc. QA</th>
                    <th className="text-center px-3 py-3 w-28">Status</th>
                    <th className="text-left px-3 py-3 min-w-[180px]">Reg Citations / Re-eval</th>
                    <th className="text-left px-3 py-3 min-w-[120px]">Remarks</th>
                    <th className="w-8 px-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/50">
                  {parsedCIs.map((ci) => {
                    const s = RAG_STYLE[ci.rag];
                    const bc = BASELINE_COLORS[ci.baseline];
                    return (
                      <tr key={ci.id} className={`hover:bg-white/[0.02] transition-colors ${ci.nuclearQA ? "border-l-2 border-orange-500/40" : ""}`}>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-indigo-500 outline-none font-mono"
                            placeholder="CI-001"
                            value={ci.ciNumber}
                            onChange={e => updateCI(ci.id, "ciNumber", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-200 placeholder-gray-600 py-0.5"
                            placeholder="e.g. Radiological Characterization Plan"
                            value={ci.title}
                            onChange={e => updateCI(ci.id, "title", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-indigo-500 outline-none"
                            value={ci.type}
                            onChange={e => updateCI(ci.id, "type", e.target.value)}
                          >
                            {CI_TYPES.map(t => <option key={t}>{t}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className={`w-full rounded px-2 py-1 border focus:outline-none text-xs font-semibold ${bc}`}
                            value={ci.baseline}
                            onChange={e => updateCI(ci.id, "baseline", e.target.value)}
                          >
                            {BASELINE_TYPES.map(b => <option key={b} className="bg-[#0a0a0a] text-gray-200">{b}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-center text-gray-200 focus:border-indigo-500 outline-none font-mono"
                            placeholder="Rev 0"
                            value={ci.currentRevision}
                            onChange={e => updateCI(ci.id, "currentRevision", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="Eng name"
                            value={ci.responsibleEngineer}
                            onChange={e => updateCI(ci.id, "responsibleEngineer", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="Owner"
                            value={ci.systemOwner}
                            onChange={e => updateCI(ci.id, "systemOwner", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="date"
                            className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-1 py-1 text-gray-300 focus:border-indigo-500 outline-none text-xs"
                            value={ci.lastReviewed}
                            onChange={e => updateCI(ci.id, "lastReviewed", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            onClick={() => updateCI(ci.id, "nuclearQA", !ci.nuclearQA)}
                            className={`w-8 h-5 rounded-full transition-all border ${ci.nuclearQA ? "bg-orange-500 border-orange-600" : "bg-gray-700 border-gray-600"}`}
                            title="Toggle Nuclear QA (10 CFR 50 Appendix B quality-affecting item)"
                          >
                            <div className={`w-3 h-3 rounded-full bg-white mx-auto transition-transform ${ci.nuclearQA ? "translate-x-1.5" : "-translate-x-1.5"}`} />
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className={`w-full rounded px-2 py-1 border focus:outline-none text-xs font-semibold ${s.border} ${s.bg} ${s.text}`}
                            value={ci.status}
                            onChange={e => updateCI(ci.id, "status", e.target.value)}
                          >
                            {CI_STATUSES.map(st => <option key={st} className="bg-[#0a0a0a] text-gray-200">{st}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <RegCell
                            rowKey={`ci-${ci.id}`}
                            selected={ci.regulationRefs}
                            alerts={ci.alerts}
                            openId={regPickerOpenFor}
                            setOpen={setRegPickerOpenFor}
                            onToggle={(regId) => toggleCIReg(ci.id, regId)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="ECN-001 open, pending PB update…"
                            value={ci.remarks}
                            onChange={e => updateCI(ci.id, "remarks", e.target.value)}
                          />
                        </td>
                        <td className="px-2 py-2">
                          {ciItems.length > 1 && (
                            <button onClick={() => removeCI(ci.id)} className="text-gray-600 hover:text-red-400 transition-colors">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* CI Type Breakdown */}
            {ciMetrics.total > 1 && (
              <div className="border-t border-gray-800 p-4">
                <div className="text-xs text-gray-400 uppercase tracking-wider mb-3">CI Breakdown by Type</div>
                <div className="flex flex-wrap gap-2">
                  {CI_TYPES.filter(t => ciMetrics.byType[t] > 0).map(t => (
                    <span key={t} className="px-2 py-1 rounded-lg bg-gray-800 border border-gray-700 text-xs text-gray-300">
                      {t}: <span className="font-bold text-indigo-400">{ciMetrics.byType[t]}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── ECN Log ────────────────────────────────────────────── */}
        {activeTab === "ecn" && (
          <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-indigo-400" />
                <span className="font-semibold text-white">Engineering Change Notice Log</span>
                <span className="text-xs text-gray-500">NQA-1 Req 6 · MIL-HDBK-61B §4.4 · 10 CFR 50 App B Criterion VI</span>
              </div>
              <button onClick={addECN} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-sm hover:bg-indigo-500/20 transition-colors">
                <Plus className="w-4 h-4" /> Add ECN
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-400 uppercase tracking-wider">
                    <th className="text-left px-3 py-3 w-24">ECN #</th>
                    <th className="text-left px-3 py-3 min-w-[180px]">Title / Change Description</th>
                    <th className="text-left px-3 py-3 w-32">Category</th>
                    <th className="text-left px-3 py-3 w-28">Affected CIs</th>
                    <th className="text-left px-3 py-3 w-24">Initiator</th>
                    <th className="text-center px-3 py-3 w-24">Initiated</th>
                    <th className="text-center px-3 py-3 w-24">Req'd By</th>
                    <th className="text-center px-3 py-3 w-28">CCB Status</th>
                    <th className="text-center px-3 py-3 w-24">CCB Date</th>
                    <th className="text-left px-3 py-3 w-24">Approval Auth.</th>
                    <th className="text-center px-3 py-3 w-20">New Rev</th>
                    <th className="text-left px-3 py-3 w-24">Verified By</th>
                    <th className="text-left px-3 py-3 min-w-[180px]">Reg Citations / Re-eval</th>
                    <th className="text-left px-3 py-3 min-w-[100px]">Remarks</th>
                    <th className="w-8 px-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/50">
                  {parsedECNs.map((ecn) => {
                    const s = RAG_STYLE[ecn.rag];
                    const isSafety = ecn.category === "Safety";
                    return (
                      <tr key={ecn.id} className={`hover:bg-white/[0.02] transition-colors ${isSafety ? "border-l-2 border-red-500/60" : ""}`}>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-indigo-500 outline-none font-mono"
                            placeholder="ECN-001"
                            value={ecn.ecnNumber}
                            onChange={e => updateECN(ecn.id, "ecnNumber", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-200 placeholder-gray-600 py-0.5"
                            placeholder="e.g. Update RCP to add revised contamination limits…"
                            value={ecn.title}
                            onChange={e => updateECN(ecn.id, "title", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className={`w-full rounded px-2 py-1 border focus:outline-none text-xs font-semibold ${isSafety ? "border-red-500/40 bg-red-500/10 text-red-300" : "border-gray-700 bg-[#0a0a0a] text-gray-200"}`}
                            value={ecn.category}
                            onChange={e => updateECN(ecn.id, "category", e.target.value)}
                          >
                            {ECN_CATEGORIES.map(c => <option key={c} className="bg-[#0a0a0a] text-gray-200">{c}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="CI-001, CI-004"
                            value={ecn.affectedCIs}
                            onChange={e => updateECN(ecn.id, "affectedCIs", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="Eng"
                            value={ecn.initiator}
                            onChange={e => updateECN(ecn.id, "initiator", e.target.value)}
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input type="date" className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-1 py-1 text-gray-300 focus:border-indigo-500 outline-none text-xs"
                            value={ecn.dateInitiated} onChange={e => updateECN(ecn.id, "dateInitiated", e.target.value)} />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input type="date" className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-1 py-1 text-gray-300 focus:border-indigo-500 outline-none text-xs"
                            value={ecn.dateRequired} onChange={e => updateECN(ecn.id, "dateRequired", e.target.value)} />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <select
                            className={`w-full rounded px-2 py-1 border focus:outline-none text-xs font-semibold ${s.border} ${s.bg} ${s.text}`}
                            value={ecn.status}
                            onChange={e => updateECN(ecn.id, "status", e.target.value)}
                          >
                            {ECN_STATUSES.map(st => <option key={st} className="bg-[#0a0a0a] text-gray-200">{st}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input type="date" className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-1 py-1 text-gray-300 focus:border-indigo-500 outline-none text-xs"
                            value={ecn.ccbDate} onChange={e => updateECN(ecn.id, "ccbDate", e.target.value)} />
                        </td>
                        <td className="px-3 py-2">
                          <input className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="PM / CCB Chair"
                            value={ecn.approvalAuthority} onChange={e => updateECN(ecn.id, "approvalAuthority", e.target.value)} />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-center text-gray-200 focus:border-indigo-500 outline-none font-mono"
                            placeholder="Rev 1"
                            value={ecn.implementedRev} onChange={e => updateECN(ecn.id, "implementedRev", e.target.value)} />
                        </td>
                        <td className="px-3 py-2">
                          <input className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="QA name"
                            value={ecn.verifiedBy} onChange={e => updateECN(ecn.id, "verifiedBy", e.target.value)} />
                        </td>
                        <td className="px-3 py-2">
                          <RegCell
                            rowKey={`ecn-${ecn.id}`}
                            selected={ecn.regulationRefs}
                            alerts={ecn.alerts}
                            openId={regPickerOpenFor}
                            setOpen={setRegPickerOpenFor}
                            onToggle={(regId) => toggleECNReg(ecn.id, regId)}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input className="w-full bg-transparent border-b border-gray-700 focus:border-indigo-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                            placeholder="CCB ref, related TDR…"
                            value={ecn.remarks} onChange={e => updateECN(ecn.id, "remarks", e.target.value)} />
                        </td>
                        <td className="px-2 py-2">
                          {ecnItems.length > 1 && (
                            <button onClick={() => removeECN(ecn.id)} className="text-gray-600 hover:text-red-400 transition-colors">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ECN Workflow Legend */}
            <div className="border-t border-gray-800 p-4">
              <div className="text-xs text-gray-500 mb-2 uppercase tracking-wider">CCB Workflow States</div>
              <div className="flex flex-wrap gap-2">
                {ECN_STATUSES.map(st => {
                  const rag = ecnStatusRag(st);
                  const s = RAG_STYLE[rag];
                  return (
                    <span key={st} className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs ${s.border} ${s.bg} ${s.text}`}>
                      {STATUS_ICON[st]}{st}
                    </span>
                  );
                })}
              </div>
              <div className="mt-3 text-xs text-gray-500">
                <span className="text-red-400 font-semibold">Safety ECNs</span> are highlighted with a red left border and require expedited CCB review per NQA-1 Req 6.
                <span className="text-orange-400 font-semibold ml-3">Nuclear QA CIs</span> (orange left border in CI Register) require 10 CFR 50 Appendix B Criterion VI compliance — every revision must be reviewed, approved, and verified.
              </div>
            </div>
          </div>
        )}

        {/* Reference */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors" onClick={() => setShowRef(r => !r)}>
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-300">Configuration Management Standards Reference</span>
            </div>
            <span className="text-gray-500 text-sm">{showRef ? "Hide" : "Show"}</span>
          </button>
          {showRef && (
            <div className="px-5 pb-5 text-xs text-gray-400 space-y-3 border-t border-gray-800 pt-4">
              <div>
                <p className="text-white font-semibold mb-1">MIL-HDBK-61B — Configuration Management Guidance</p>
                <p>The DoD handbook defining configuration identification, change control, status accounting, and configuration audits (FCA/PCA). The three baselines: <span className="text-blue-400">Functional Baseline (FB)</span> = approved system requirements (SDR/SRR output); <span className="text-purple-400">Allocated Baseline (AB)</span> = approved design documentation (PDR/CDR output); <span className="text-cyan-400">Product Baseline (PB)</span> = approved as-built product/as-built configuration (TRR/IOT&E output). Changes to each baseline require different levels of CCB authority.</p>
              </div>
              <div>
                <p className="text-white font-semibold mb-1">ANSI/EIA-649-2011 — Configuration Management Standard</p>
                <p>The commercial equivalent of MIL-HDBK-61B. Defines the 5 CM functions: Configuration Planning, Configuration Identification, Configuration Change Management, Configuration Status Accounting, and Configuration Verification & Audit. Applies to any industry including nuclear, aerospace, and data centers.</p>
              </div>
              <div>
                <p className="text-white font-semibold mb-1">NQA-1-2008 / 2009a Addenda — Requirements 4, 6, 17</p>
                <p><span className="text-white">Req 4 (Procurement Document Control)</span>: All procurement documents for nuclear quality items must include applicable technical requirements, quality requirements, and applicable NQA-1 requirements. <span className="text-white">Req 6 (Document Control)</span>: Documents affecting nuclear quality must be reviewed for adequacy and approved for release. Changes must go through the same review process as the original document. Superseded documents must be removed from use. <span className="text-white">Req 17 (QA Records)</span>: Records of all quality activities must be retained for the life of the facility plus a defined retention period.</p>
              </div>
              <div>
                <p className="text-white font-semibold mb-1">10 CFR 50 Appendix B — Quality Assurance Criteria for Nuclear Power Plants</p>
                <p><span className="text-white">Criterion VI (Document Control)</span>: Measures shall be established to control the issuance of documents that prescribe quality activities. Before implementation, documents shall be reviewed for adequacy and approved by authorized personnel. Changes shall be reviewed and approved by the same organization that performed the original review, unless an alternate procedure is established. <span className="text-white">Criterion XVII (QA Records)</span>: Sufficient records shall be maintained to furnish evidence of activities affecting quality.</p>
              </div>
              <div>
                <p className="text-white font-semibold mb-1">DOE O 414.1D — Quality Assurance</p>
                <p>Requires a graded QA approach — quality requirements are applied in proportion to the significance of the item to nuclear safety. The QA program must address: design control, procurement document control, instructions/procedures/drawings, document control, control of purchased items and services, inspection, testing, control of measuring and test equipment, handling/storage/packaging, status and traceability, nonconformance control, quality improvement (corrective action), and quality records.</p>
              </div>
              <div>
                <p className="text-white font-semibold mb-1">IEEE 828-2012 — Configuration Management in Systems and Software Engineering</p>
                <p>Defines CM planning, configuration identification (establishing CIs), configuration control (change control board, change request/notice process), configuration status accounting (tracing CI revisions), and configuration audits (functional vs. physical configuration audits). IEEE 828 is widely applied in data center infrastructure (DCIM), software-defined systems, and nuclear I&C.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
