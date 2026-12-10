/**
 * GP RMF / SSP / SAR Compliance Hub
 * ─────────────────────────────────────────────────────────────────────────────
 * Bridges the full NIST SP 800-37 Rev.2 Risk Management Framework lifecycle
 * with cryptographic receipt chains. Covers SSP, SAP, SAR, POA&M, ATO, and
 * continuous monitoring for GP demo systems, white-label deployments, and
 * fielded Pi units requiring regulatory authorization.
 *
 * API surface: POST /api/rmf/{sspc,sspv,sapc,sarv,sara,poam,atoa,cmrp,inhr,rmfh}
 *              GET  /api/rmf/{…}/chain
 *
 * FAM-RMF GP-#1837–#1846 · GP-NP-94
 */

import { FileText, ShieldCheck, ClipboardList, AlertTriangle,
         CheckCircle2, Clock, GitBranch, Lock, BarChart3,
         BookOpen, ChevronRight, RefreshCw, Layers } from "lucide-react";

function getApiBase(): string { return (import.meta.env.VITE_API_BASE as string | undefined) ?? ""; }

// ── RMF lifecycle steps ───────────────────────────────────────────────────────

const RMF_STEPS = [
  { id: "PREPARE",     label: "Prepare",     ref: "Task P-1…P-19",   color: "text-slate-400" },
  { id: "CATEGORIZE",  label: "Categorize",  ref: "FIPS 199 / SP 800-60", color: "text-blue-400" },
  { id: "SELECT",      label: "Select",      ref: "SP 800-53 Rev.5",  color: "text-violet-400" },
  { id: "IMPLEMENT",   label: "Implement",   ref: "SSP → SSPC/SSPV",  color: "text-amber-400" },
  { id: "ASSESS",      label: "Assess",      ref: "SAP → SAR",        color: "text-orange-400" },
  { id: "AUTHORIZE",   label: "Authorize",   ref: "ATO → POA&M",      color: "text-green-400" },
  { id: "MONITOR",     label: "Monitor",     ref: "SP 800-137 CMRP",  color: "text-teal-400" },
] as const;

// ── Inventory ─────────────────────────────────────────────────────────────────

const INVENTORY = [
  { gp: "GP-#1837", code: "SSPC-CR", name: "SSP Control Implementation Receipt",    rmfStep: "IMPLEMENT", route: "/api/rmf/sspc" },
  { gp: "GP-#1838", code: "SSPV-CR", name: "SSP Version Receipt",                   rmfStep: "IMPLEMENT", route: "/api/rmf/sspv" },
  { gp: "GP-#1839", code: "SAPC-CR", name: "SAP Control Assessment Receipt",        rmfStep: "ASSESS",    route: "/api/rmf/sapc" },
  { gp: "GP-#1840", code: "SARV-CR", name: "SAR Finding Receipt (per-control)",     rmfStep: "ASSESS",    route: "/api/rmf/sarv" },
  { gp: "GP-#1841", code: "SARA-CR", name: "SAR Aggregate Roll-Up Receipt",         rmfStep: "ASSESS",    route: "/api/rmf/sara" },
  { gp: "GP-#1842", code: "POAM-CR", name: "POA&M Item Receipt",                    rmfStep: "AUTHORIZE", route: "/api/rmf/poam" },
  { gp: "GP-#1843", code: "ATOA-CR", name: "ATO Authorization Receipt",             rmfStep: "AUTHORIZE", route: "/api/rmf/atoa" },
  { gp: "GP-#1844", code: "CMRP-CR", name: "Continuous Monitoring Report Receipt",  rmfStep: "MONITOR",   route: "/api/rmf/cmrp" },
  { gp: "GP-#1845", code: "INHR-CR", name: "Control Inheritance Receipt (CSP/INHR)",rmfStep: "SELECT",    route: "/api/rmf/inhr" },
  { gp: "GP-#1846", code: "RMFH-CR", name: "RMF Head Receipt (governance anchor)", rmfStep: "MONITOR",   route: "/api/rmf/rmfh" },
];

const STEP_COLOR: Record<string, string> = {
  PREPARE:    "text-slate-400 border-slate-700/40",
  CATEGORIZE: "text-blue-400 border-blue-800/40",
  SELECT:     "text-violet-400 border-violet-800/40",
  IMPLEMENT:  "text-amber-400 border-amber-800/40",
  ASSESS:     "text-orange-400 border-orange-800/40",
  AUTHORIZE:  "text-green-400 border-green-800/40",
  MONITOR:    "text-teal-400 border-teal-800/40",
};

// ── Frameworks bridged ────────────────────────────────────────────────────────

const FRAMEWORKS = [
  { id: "NIST-RMF",   label: "NIST SP 800-37 Rev.2",   note: "Full 7-step lifecycle" },
  { id: "SP800-53",   label: "NIST SP 800-53 Rev.5",   note: "Control implementation + inheritance" },
  { id: "SP800-53A",  label: "NIST SP 800-53A Rev.5",  note: "SAP + SAR finding chains" },
  { id: "SP800-18",   label: "NIST SP 800-18 Rev.1",   note: "SSP control statements + versioning" },
  { id: "SP800-137",  label: "NIST SP 800-137",        note: "Continuous monitoring receipts" },
  { id: "FEDRAMP",    label: "FedRAMP",                note: "Baseline + inheritance + ATO" },
  { id: "FISMA",      label: "FISMA / OMB A-130",      note: "Authorization chain + POA&M" },
  { id: "CMMC",       label: "CMMC L1–L3",            note: "SSP control mapping + SAR findings" },
  { id: "CNSSI-1253", label: "CNSSI No. 1253",        note: "NSS categorization + baseline" },
  { id: "NRC",        label: "NRC 10 CFR 73.54",      note: "Nuclear cyber — SSP + ATO chain" },
];

// ── Novel claims summary ──────────────────────────────────────────────────────

const NOVEL_CLAIMS = [
  {
    code: "SAPC-CR",
    claim: "Assessment method sealed BEFORE assessment begins — prevents post-facto methodology substitution.",
    refs: ["SP 800-53A Rev.5 §CA-7", "NIST RMF Task A-1"],
  },
  {
    code: "INHR-CR",
    claim: "SP 800-53 control inheritance agreement cryptographically sealed — unauthorized removal of inherited controls detectable.",
    refs: ["FedRAMP CIS/CRM", "SP 800-53 Rev.5 §PM-8"],
  },
  {
    code: "CVSU-CR (STG)",
    claim: "CVE+STIG atomic sync: SPLIT_STATE sealed when bundles diverge (bridges into STG family).",
    refs: ["DISA STIG", "NVD CVE"],
  },
  {
    code: "ATOA-CR",
    claim: "Conditional ATO conditions hash sealed — unauthorized condition removal detectable.",
    refs: ["SP 800-37 Task R-4", "FedRAMP ATO package"],
  },
  {
    code: "RMFH-CR",
    claim: "AUTHORIZED only when ATO=AUTHORIZE AND openPoamCount ≤ acceptablePoamThreshold — governance composite in one anchor.",
    refs: ["SP 800-37 Rev.2 Task M-4", "OMB A-130"],
  },
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function RmfHub() {
  const apiBase = getApiBase();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6 space-y-8">

      {/* ── Header ── */}
      <div className="border border-slate-800 rounded-xl p-6 bg-slate-900/50">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-violet-400 shrink-0" />
            <div>
              <h1 className="text-2xl font-bold text-white">RMF / SSP / SAR Compliance Hub</h1>
              <p className="text-sm text-slate-400 mt-1">
                NIST SP 800-37 Rev.2 full lifecycle · SSP · SAP · SAR · POA&amp;M · ATO · Continuous Monitoring
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs font-mono text-violet-400 border border-violet-800/40 rounded px-1.5 py-0.5">
              FAM-RMF · GP-#1837–#1846
            </span>
            <span className="text-xs font-mono text-slate-600 border border-slate-800 rounded px-1.5 py-0.5">
              GP-NP-94 filed · TOTAL_INVENTIONS → 845
            </span>
          </div>
        </div>
        <p className="mt-4 text-sm text-slate-400 max-w-3xl">
          Cryptographic HMAC receipt chains binding every RMF document artifact — System Security Plans,
          Security Assessment Plans, Security Assessment Reports, Plans of Action &amp; Milestones, and
          Authorizations to Operate — into a tamper-evident chain. Covers GP demo systems, white-label
          hub deployments, and fielded Pi units requiring formal regulatory authorization.
        </p>
      </div>

      {/* ── RMF Lifecycle Chain ── */}
      <div className="border border-slate-800 rounded-xl p-6 bg-slate-900/30">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <GitBranch className="w-4 h-4" /> NIST SP 800-37 Rev.2 Lifecycle
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {RMF_STEPS.map((step, i) => (
            <div key={step.id} className="flex items-center gap-2">
              <div className="border border-slate-700 rounded-lg px-3 py-2 bg-slate-900 text-center min-w-[100px]">
                <div className={`text-xs font-bold ${step.color}`}>{step.label}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{step.ref}</div>
              </div>
              {i < RMF_STEPS.length - 1 && (
                <ChevronRight className="w-3 h-3 text-slate-600 shrink-0" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ── Receipt Inventory ── */}
      <div className="border border-slate-800 rounded-xl p-6 bg-slate-900/30">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <ClipboardList className="w-4 h-4" /> Receipt Inventory — 10 GP Mechanisms
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-500 uppercase tracking-wider">
                <th className="text-left py-2 pr-4 font-medium">GP-#</th>
                <th className="text-left py-2 pr-4 font-medium">Code</th>
                <th className="text-left py-2 pr-4 font-medium">Mechanism</th>
                <th className="text-left py-2 pr-4 font-medium">RMF Step</th>
                <th className="text-left py-2 font-medium">Route</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {INVENTORY.map((inv) => (
                <tr key={inv.gp} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2 pr-4">
                    <span className="font-mono text-xs text-slate-500">{inv.gp}</span>
                  </td>
                  <td className="py-2 pr-4">
                    <span className="font-mono text-xs font-semibold text-violet-300">{inv.code}</span>
                  </td>
                  <td className="py-2 pr-4 text-slate-300">{inv.name}</td>
                  <td className="py-2 pr-4">
                    <span className={`text-xs font-mono border rounded px-1.5 py-0.5 ${STEP_COLOR[inv.rmfStep]}`}>
                      {inv.rmfStep}
                    </span>
                  </td>
                  <td className="py-2">
                    <span className="font-mono text-xs text-slate-500">{apiBase}{inv.route}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Novel Claims ── */}
      <div className="border border-slate-800 rounded-xl p-6 bg-slate-900/30">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4" /> Key Novel Claims (GP-NP-94)
        </h2>
        <div className="space-y-3">
          {NOVEL_CLAIMS.map((nc) => (
            <div key={nc.code} className="border border-slate-800 rounded-lg p-4 bg-slate-900/60">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs text-violet-400 border border-violet-800/40 rounded px-1.5 py-0.5 shrink-0 mt-0.5">
                  {nc.code}
                </span>
                <div>
                  <p className="text-sm text-slate-300">{nc.claim}</p>
                  <p className="text-xs text-slate-500 mt-1">{nc.refs.join(" · ")}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Frameworks Bridged ── */}
      <div className="border border-slate-800 rounded-xl p-6 bg-slate-900/30">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Layers className="w-4 h-4" /> Regulatory Frameworks Bridged
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {FRAMEWORKS.map((fw) => (
            <div key={fw.id} className="border border-slate-800 rounded-lg p-3 bg-slate-900/60">
              <div className="text-xs font-semibold text-violet-300">{fw.label}</div>
              <div className="text-xs text-slate-500 mt-1">{fw.note}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── API Endpoints ── */}
      <div className="border border-slate-800 rounded-xl p-6 bg-slate-900/30">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <BarChart3 className="w-4 h-4" /> Live API Endpoints
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {INVENTORY.map((inv) => (
            <div key={inv.code} className="flex items-center gap-3 border border-slate-800/60 rounded-lg px-3 py-2 bg-slate-900/40">
              <span className="text-xs font-mono text-green-500 w-12 shrink-0">POST</span>
              <span className="font-mono text-xs text-slate-400 flex-1">{apiBase}{inv.route}</span>
              <span className="font-mono text-xs text-violet-400 shrink-0">{inv.code}</span>
            </div>
          ))}
          {INVENTORY.map((inv) => (
            <div key={`chain-${inv.code}`} className="flex items-center gap-3 border border-slate-800/60 rounded-lg px-3 py-2 bg-slate-900/40">
              <span className="text-xs font-mono text-blue-500 w-12 shrink-0">GET</span>
              <span className="font-mono text-xs text-slate-400 flex-1">{apiBase}{inv.route}/chain</span>
              <span className="font-mono text-xs text-slate-600 shrink-0">chain</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="border border-slate-800 rounded-xl px-5 py-3 bg-slate-900/30 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <span>GP-NP-94 filed · FAM-RMF GP-#1837–#1846</span>
        <span className="font-mono">TOTAL_INVENTIONS → 845</span>
      </div>

    </div>
  );
}
