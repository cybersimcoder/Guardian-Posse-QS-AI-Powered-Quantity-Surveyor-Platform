import { useState, useMemo, useCallback } from "react";
import { GitMerge, Plus, Trash2, Info, AlertTriangle, TrendingUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type RAG = "green" | "yellow" | "red" | "gray";
const RAG_STYLE: Record<RAG, { border: string; bg: string; text: string; badge: string }> = {
  green:  { border: "border-green-500/30",  bg: "bg-green-500/10",  text: "text-green-400",  badge: "bg-green-500/20  text-green-300"  },
  yellow: { border: "border-yellow-500/30", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500/20 text-yellow-300" },
  red:    { border: "border-red-500/30",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500/20   text-red-300"    },
  gray:   { border: "border-gray-700",      bg: "bg-gray-800/20",   text: "text-gray-400",  badge: "bg-gray-700    text-gray-300"    },
};

const CHANGE_TYPES = ["Scope Addition", "Scope Reduction", "Technical/Design", "Regulatory/Compliance", "Error/Omission", "Force Majeure", "Owner-Directed", "Value Engineering"];
const STATUSES = ["Pending CCB", "Approved", "Rejected", "On Hold", "Withdrawn"];
const FUNDING_SOURCES = ["Contingency Reserve", "Management Reserve", "Owner-Funded", "Insurance", "Contractor Risk", "TBD"];
const APPROVAL_THRESHOLDS = [
  { label: "PM Authority",          max: 50_000,      color: "text-green-400"  },
  { label: "Director Authority",    max: 250_000,     color: "text-yellow-400" },
  { label: "PMB Revision Required", max: 1_000_000,   color: "text-orange-400" },
  { label: "DOE CD-2 Re-approval",  max: Infinity,    color: "text-red-400"    },
];

function approvalLevel(costDelta: number): { label: string; color: string } {
  const abs = Math.abs(costDelta);
  for (const t of APPROVAL_THRESHOLDS) {
    if (abs <= t.max) return t;
  }
  return APPROVAL_THRESHOLDS[APPROVAL_THRESHOLDS.length - 1];
}

interface Change {
  id: string;
  changeId: string;
  description: string;
  type: string;
  initiator: string;
  dateSubmitted: string;
  costDelta: string;
  scheduleDelta: string;
  status: string;
  funding: string;
  remarks: string;
}

const emptyChange = (): Change => ({
  id: crypto.randomUUID(),
  changeId: "",
  description: "",
  type: "Scope Addition",
  initiator: "",
  dateSubmitted: new Date().toISOString().slice(0, 10),
  costDelta: "",
  scheduleDelta: "",
  status: "Pending CCB",
  funding: "Contingency Reserve",
  remarks: "",
});

const parseNum = (s: string) => parseFloat(s.replace(/,/g, "")) || 0;
const fmtM = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const fmtPct = (v: number) => `${v.toFixed(2)}%`;

function statusRag(status: string): RAG {
  if (status === "Approved")   return "green";
  if (status === "Rejected" || status === "Withdrawn") return "gray";
  if (status === "On Hold")    return "yellow";
  return "yellow";
}

export default function ChangeControl() {
  const [originalBac, setOriginalBac]         = useState("");
  const [totalFloat, setTotalFloat]            = useState("");
  const [contingencyBudget, setContingencyBudget] = useState("");
  const [mgmtReserve, setMgmtReserve]          = useState("");
  const [projectName, setProjectName]          = useState("");
  const [changes, setChanges]                  = useState<Change[]>([emptyChange()]);
  const [showMatrix, setShowMatrix]            = useState(false);
  const [showRef, setShowRef]                  = useState(false);

  const addChange    = useCallback(() => setChanges(c => [...c, emptyChange()]), []);
  const removeChange = useCallback((id: string) => setChanges(c => c.filter(x => x.id !== id)), []);
  const updateChange = useCallback((id: string, field: keyof Change, val: string) =>
    setChanges(c => c.map(x => x.id === id ? { ...x, [field]: val } : x)), []);

  const bac        = parseNum(originalBac);
  const floatDays  = parseNum(totalFloat);
  const contingency = parseNum(contingencyBudget);
  const mr         = parseNum(mgmtReserve);

  const parsed = useMemo(() => changes.map(ch => ({
    ...ch,
    cost:     parseNum(ch.costDelta),
    schedule: parseNum(ch.scheduleDelta),
    approval: approvalLevel(parseNum(ch.costDelta)),
    rag:      statusRag(ch.status),
  })), [changes]);

  const approved = parsed.filter(c => c.status === "Approved");
  const pending  = parsed.filter(c => c.status === "Pending CCB" || c.status === "On Hold");

  const totalApprovedCost     = approved.reduce((s, c) => s + c.cost, 0);
  const totalApprovedDays     = approved.reduce((s, c) => s + c.schedule, 0);
  const totalPendingCost      = pending.reduce((s, c) => s + c.cost, 0);
  const revisedBac            = bac > 0 ? bac + totalApprovedCost : null;
  const bacGrowthPct          = bac > 0 ? (totalApprovedCost / bac) * 100 : null;
  const floatConsumedPct      = floatDays > 0 ? (totalApprovedDays / floatDays) * 100 : null;
  const contingencyUsed       = approved.filter(c => c.funding === "Contingency Reserve").reduce((s, c) => s + c.cost, 0);
  const mrUsed                = approved.filter(c => c.funding === "Management Reserve").reduce((s, c) => s + c.cost, 0);
  const contingencyRemaining  = contingency > 0 ? contingency - contingencyUsed : null;
  const mrRemaining           = mr > 0 ? mr - mrUsed : null;

  // DOE O 413.3B triggers
  const doesTriggerRebaseline = bac > 0 && (Math.abs(totalApprovedCost) > bac * 0.10 || Math.abs(totalApprovedCost) > 5_000_000);
  const bacGrowthRag: RAG = bacGrowthPct === null ? "gray" : Math.abs(bacGrowthPct) <= 5 ? "green" : Math.abs(bacGrowthPct) <= 10 ? "yellow" : "red";
  const floatRag: RAG = floatConsumedPct === null ? "gray" : floatConsumedPct <= 25 ? "green" : floatConsumedPct <= 50 ? "yellow" : "red";

  const totalChanges = changes.length;
  const approvedCount = approved.length;
  const pendingCount  = pending.length;
  const rejectedCount = parsed.filter(c => c.status === "Rejected" || c.status === "Withdrawn").length;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 py-8 px-4">
      <SiteMeta
        title="Change Control Register & EVM Impact Calculator | Project Controls | kojie.works"
        description="Project change control log with CCB workflow tracking, EVM baseline impact (revised BAC, float consumption), approval authority matrix per DOE O 413.3B, FAR 52.234-2, and AACE RP 29R-03."
        canonical={`${BASE_URL}/change-control`}
      />

      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
            <GitMerge className="w-7 h-7 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Change Control Register & EVM Impact</h1>
            <p className="text-gray-400 mt-1">CCB workflow · Revised BAC & float · Approval authority matrix · Per DOE O 413.3B, FAR 52.234-2, AACE RP 29R-03, NQA-1</p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">

        {/* Project Baseline Inputs */}
        <div className="bg-[#111] border border-gray-800 rounded-xl p-5">
          <div className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-4">Project Baseline Parameters</div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              { label: "Project Name", value: projectName, set: setProjectName, placeholder: "Smith-East Lab D&D", type: "text" },
              { label: "Original BAC ($)", value: originalBac, set: setOriginalBac, placeholder: "12500000", type: "number" },
              { label: "Total Project Float (days)", value: totalFloat, set: setTotalFloat, placeholder: "45", type: "number" },
              { label: "Contingency Reserve ($)", value: contingencyBudget, set: setContingencyBudget, placeholder: "1250000", type: "number" },
              { label: "Management Reserve ($)", value: mgmtReserve, set: setMgmtReserve, placeholder: "625000", type: "number" },
            ].map(f => (
              <div key={f.label}>
                <label className="block text-xs text-gray-400 mb-1 uppercase tracking-wider">{f.label}</label>
                <input
                  type={f.type}
                  className="w-full bg-[#0a0a0a] border border-gray-700 rounded-lg px-3 py-2 text-gray-200 focus:border-cyan-500 outline-none"
                  value={f.value} onChange={e => f.set(e.target.value)}
                  placeholder={f.placeholder}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Summary Tiles */}
        {bac > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              {
                label: "Revised BAC",
                value: revisedBac ? fmtM(revisedBac) : "—",
                sub: `Original: ${fmtM(bac)}`,
                rag: bacGrowthRag,
              },
              {
                label: "BAC Growth",
                value: bacGrowthPct !== null ? fmtPct(bacGrowthPct) : "—",
                sub: doesTriggerRebaseline ? "⚠ DOE CD-2 re-approval triggered (>10% or >$5M)" : bacGrowthPct !== null ? "Within DOE O 413.3B threshold" : "Enter BAC to calculate",
                rag: bacGrowthRag,
              },
              {
                label: "Schedule Impact",
                value: `${totalApprovedDays >= 0 ? "+" : ""}${totalApprovedDays} days`,
                sub: floatConsumedPct !== null ? `${floatConsumedPct.toFixed(1)}% of total float consumed` : "Enter total float",
                rag: floatRag,
              },
              {
                label: "Pending Cost Exposure",
                value: fmtM(totalPendingCost),
                sub: `${pendingCount} change${pendingCount !== 1 ? "s" : ""} awaiting CCB decision`,
                rag: (totalPendingCost > bac * 0.05 ? "yellow" : "green") as RAG,
              },
            ].map(t => {
              const s = RAG_STYLE[t.rag];
              return (
                <div key={t.label} className={`rounded-xl p-4 border ${s.border} ${s.bg}`}>
                  <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">{t.label}</div>
                  <div className={`text-xl font-bold ${s.text}`}>{t.value}</div>
                  <div className="text-xs text-gray-500 mt-1">{t.sub}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Reserve Draw-Down */}
        {(contingency > 0 || mr > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: "Contingency Reserve", total: contingency, used: contingencyUsed, remaining: contingencyRemaining },
              { label: "Management Reserve",  total: mr,          used: mrUsed,          remaining: mrRemaining },
            ].filter(r => r.total > 0).map(r => {
              const pct = r.total > 0 ? (r.used / r.total) * 100 : 0;
              const rag: RAG = pct <= 50 ? "green" : pct <= 80 ? "yellow" : "red";
              const s = RAG_STYLE[rag];
              return (
                <div key={r.label} className={`rounded-xl p-4 border ${s.border} ${s.bg}`}>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs text-gray-400 uppercase tracking-wider">{r.label}</span>
                    <span className={`text-xs font-bold ${s.text}`}>{pct.toFixed(1)}% consumed</span>
                  </div>
                  <div className="h-3 bg-gray-800 rounded-full overflow-hidden mb-2">
                    <div className={`h-full rounded-full transition-all ${rag === "green" ? "bg-green-500" : rag === "yellow" ? "bg-yellow-500" : "bg-red-500"}`}
                      style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Used: <span className="text-gray-300">{fmtM(r.used)}</span></span>
                    <span className="text-gray-500">Remaining: <span className={s.text + " font-semibold"}>{r.remaining !== null ? fmtM(r.remaining) : "—"}</span></span>
                    <span className="text-gray-500">Budget: <span className="text-gray-300">{fmtM(r.total)}</span></span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Change Status Summary */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Total Submitted", value: totalChanges, color: "text-gray-300" },
            { label: "Approved", value: approvedCount, color: "text-green-400" },
            { label: "Pending / On Hold", value: pendingCount, color: "text-yellow-400" },
            { label: "Rejected / Withdrawn", value: rejectedCount, color: "text-gray-500" },
          ].map(s => (
            <div key={s.label} className="bg-[#111] border border-gray-800 rounded-xl p-4 text-center">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-1">{s.label}</div>
              <div className={`text-3xl font-bold ${s.color}`}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* DOE Rebaseline Alert */}
        {doesTriggerRebaseline && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex gap-3 items-start">
            <AlertTriangle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
            <div>
              <div className="text-red-400 font-bold text-sm mb-1">DOE O 413.3B — Performance Measurement Baseline (PMB) Revision Triggered</div>
              <p className="text-xs text-red-300">
                Approved changes have exceeded 10% of original BAC ({bacGrowthPct !== null ? fmtPct(bacGrowthPct) : "N/A"}) or $5M threshold.
                Per DOE O 413.3B §11 and Attachment F, this requires a formal PMB revision with CD-2 re-approval through the Federal Project Director (FPD).
                A revised Total Project Cost (TPC) must be submitted and an Independent Cost Review (ICR) may be required.
                FAR 52.234-2 EVMS clause also requires Government notification of significant baseline changes.
              </p>
            </div>
          </div>
        )}

        {/* Change Register Table */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
            <div className="flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-cyan-400" />
              <span className="font-semibold text-white">Change Control Register</span>
              <span className="text-xs text-gray-500">CCB = Change Control Board</span>
            </div>
            <button onClick={addChange} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-sm hover:bg-cyan-500/20 transition-colors">
              <Plus className="w-4 h-4" /> Add Change
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 uppercase tracking-wider">
                  <th className="text-left px-3 py-3 w-20">Change #</th>
                  <th className="text-left px-3 py-3 min-w-[200px]">Description</th>
                  <th className="text-left px-3 py-3 w-32">Type</th>
                  <th className="text-left px-3 py-3 w-28">Initiator</th>
                  <th className="text-left px-3 py-3 w-24">Submitted</th>
                  <th className="text-right px-3 py-3 w-28">Cost Δ ($)</th>
                  <th className="text-right px-3 py-3 w-24">Sched Δ (d)</th>
                  <th className="text-center px-3 py-3 w-28">Approval Auth.</th>
                  <th className="text-left px-3 py-3 w-32">Funding Source</th>
                  <th className="text-center px-3 py-3 w-28">Status</th>
                  <th className="text-left px-3 py-3 min-w-[120px]">Remarks</th>
                  <th className="w-8 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/50">
                {parsed.map((ch, i) => {
                  const s = RAG_STYLE[ch.rag];
                  return (
                    <tr key={ch.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-3 py-2">
                        <input
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-cyan-500 outline-none"
                          placeholder={`CR-${String(i + 1).padStart(3, "0")}`}
                          value={ch.changeId}
                          onChange={e => updateChange(ch.id, "changeId", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className="w-full bg-transparent border-b border-gray-700 focus:border-cyan-500 outline-none text-gray-200 placeholder-gray-600 py-0.5"
                          placeholder="Describe the change…"
                          value={ch.description}
                          onChange={e => updateChange(ch.id, "description", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-cyan-500 outline-none"
                          value={ch.type}
                          onChange={e => updateChange(ch.id, "type", e.target.value)}
                        >
                          {CHANGE_TYPES.map(t => <option key={t}>{t}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className="w-full bg-transparent border-b border-gray-700 focus:border-cyan-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                          placeholder="Owner / Eng"
                          value={ch.initiator}
                          onChange={e => updateChange(ch.id, "initiator", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-cyan-500 outline-none"
                          value={ch.dateSubmitted}
                          onChange={e => updateChange(ch.id, "dateSubmitted", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-right text-gray-200 focus:border-cyan-500 outline-none"
                          placeholder="0"
                          value={ch.costDelta}
                          onChange={e => updateChange(ch.id, "costDelta", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-right text-gray-200 focus:border-cyan-500 outline-none"
                          placeholder="0"
                          value={ch.scheduleDelta}
                          onChange={e => updateChange(ch.id, "scheduleDelta", e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ch.cost !== 0 ? (
                          <span className={`text-xs font-semibold ${ch.approval.color}`}>{ch.approval.label}</span>
                        ) : <span className="text-gray-600">—</span>}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-gray-200 focus:border-cyan-500 outline-none"
                          value={ch.funding}
                          onChange={e => updateChange(ch.id, "funding", e.target.value)}
                        >
                          {FUNDING_SOURCES.map(f => <option key={f}>{f}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className={`w-full rounded px-2 py-1 border focus:outline-none text-xs font-semibold ${s.border} ${s.bg} ${s.text}`}
                          value={ch.status}
                          onChange={e => updateChange(ch.id, "status", e.target.value)}
                        >
                          {STATUSES.map(st => <option key={st} className="bg-[#0a0a0a] text-gray-200">{st}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className="w-full bg-transparent border-b border-gray-700 focus:border-cyan-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                          placeholder="CCB meeting ref, justification…"
                          value={ch.remarks}
                          onChange={e => updateChange(ch.id, "remarks", e.target.value)}
                        />
                      </td>
                      <td className="px-2 py-2">
                        {changes.length > 1 && (
                          <button onClick={() => removeChange(ch.id)} className="text-gray-600 hover:text-red-400 transition-colors">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {approved.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-700 bg-[#0d0d0d] font-semibold">
                    <td colSpan={5} className="px-3 py-2 text-right text-gray-400 text-xs uppercase tracking-wider">Approved Totals</td>
                    <td className={`px-3 py-2 text-right text-sm font-bold ${totalApprovedCost >= 0 ? "text-red-400" : "text-green-400"}`}>
                      {totalApprovedCost >= 0 ? "+" : ""}{fmtM(totalApprovedCost)}
                    </td>
                    <td className={`px-3 py-2 text-right text-sm font-bold ${totalApprovedDays >= 0 ? "text-red-400" : "text-green-400"}`}>
                      {totalApprovedDays >= 0 ? "+" : ""}{totalApprovedDays}d
                    </td>
                    <td colSpan={5} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Approval Authority Matrix */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-5 py-4 border-b border-gray-800 hover:bg-white/[0.02] transition-colors"
            onClick={() => setShowMatrix(m => !m)}
          >
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              <span className="font-semibold text-white">Approval Authority Matrix</span>
              <span className="text-xs text-gray-500">DOE O 413.3B · FAR 52.234-2 · NQA-1</span>
            </div>
            <span className="text-gray-500 text-sm">{showMatrix ? "Hide" : "Show"}</span>
          </button>
          {showMatrix && (
            <div className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    tier: "PM / Contracting Officer (CO)",
                    threshold: "< $50,000 and ≤ 5 days schedule impact",
                    color: "border-green-500/30 bg-green-500/10 text-green-400",
                    requirements: ["Written Change Request (WCR) with cost & schedule justification", "PM log entry with date and approval signature", "Contingency reserve documentation update", "Weekly change log to owner"],
                  },
                  {
                    tier: "Director / Deputy PM",
                    threshold: "$50,000 – $250,000 or 6–14 days schedule impact",
                    color: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400",
                    requirements: ["Formal CCB review with minutes", "Updated cost-loaded schedule baseline", "Funding source identified (contingency vs. MR)", "Owner notification within 5 business days"],
                  },
                  {
                    tier: "PMB Revision — PM + Owner + FPD",
                    threshold: "$250,000 – $1,000,000 or 15–30 days schedule impact",
                    color: "border-orange-500/30 bg-orange-500/10 text-orange-400",
                    requirements: ["Formal Performance Measurement Baseline (PMB) revision", "Updated Control Account Plans (CAPs)", "EVMS re-baseline notification to Contracting Officer (FAR 52.234-2)", "Revised EAC and ETC submitted to owner"],
                  },
                  {
                    tier: "DOE CD-2 Re-Approval (>10% BAC or >$5M)",
                    threshold: "> $1,000,000 or > 30 days or cumulative > 10% BAC",
                    color: "border-red-500/30 bg-red-500/10 text-red-400",
                    requirements: ["Federal Project Director (FPD) review and approval", "Independent Cost Review (ICR) may be required", "Critical Decision CD-2 re-submittal per DOE O 413.3B", "Revised TPC, schedule, and scope submitted to DOE", "Congressional notification if > $100M project increase"],
                  },
                ].map(tier => (
                  <div key={tier.tier} className={`rounded-xl border p-4 ${tier.color}`}>
                    <div className="font-bold mb-0.5">{tier.tier}</div>
                    <div className="text-xs opacity-80 mb-3">{tier.threshold}</div>
                    <ul className="text-xs space-y-1 opacity-70">
                      {tier.requirements.map(r => <li key={r}>• {r}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 bg-[#0d0d0d] rounded-xl border border-gray-800 text-xs text-gray-400">
                <span className="text-cyan-400 font-semibold">NQA-1-2008 §4.3 (Change Control): </span>
                All changes to approved documents, procedures, and design bases for nuclear facilities must go through a formal change control process with documented review, approval, and implementation verification. Unauthorized changes to nuclear quality-affecting items are a 10 CFR 50 Appendix B Criterion VI violation.
              </div>
            </div>
          )}
        </div>

        {/* Reference */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors" onClick={() => setShowRef(r => !r)}>
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-300">Change Control Standards & Methodology Reference</span>
            </div>
            <span className="text-gray-500 text-sm">{showRef ? "Hide" : "Show"}</span>
          </button>
          {showRef && (
            <div className="px-5 pb-5 text-xs text-gray-400 space-y-2 border-t border-gray-800 pt-4">
              <p><span className="text-white font-semibold">Revised BAC</span> = Original BAC + Σ (approved cost change deltas). The PMB must be formally revised to reflect all approved changes. Unapproved changes may not be reflected in the PMB.</p>
              <p><span className="text-white font-semibold">BAC Growth %</span> = Σ approved deltas / Original BAC. DCMA and DOE flag projects where cumulative growth exceeds 10% as a schedule/cost risk indicator. Projects above 20% cumulative growth typically require an Independent Project Review (IPR).</p>
              <p><span className="text-white font-semibold">Float Consumption</span>: Each approved schedule change draws down the total project float. Once float reaches zero, the project is on the critical path and any additional delay becomes a direct milestone slip. Track float consumption as a leading schedule indicator.</p>
              <p><span className="text-white font-semibold">Contingency vs. Management Reserve (ANSI/EIA-748)</span>: Contingency is held in the PMB and allocated to defined risks. Management Reserve is held outside the PMB for unknown-unknowns. Both must be tracked separately. Drawing on MR requires PMB revision.</p>
              <p><span className="text-white font-semibold">FAR 52.234-2 (EVMS)</span>: For government contracts with EVMS requirements, the contractor must notify the Contracting Officer before implementing any change to the PMB that would change BAC, time-phased budget, or WBS. Failure to notify is a contract compliance violation.</p>
              <p><span className="text-white font-semibold">DOE O 413.3B §11</span>: Cumulative scope/cost changes exceeding 10% of the approved TPC or $5M (whichever is less) trigger a CD-2 re-approval. The Project Manager must formally document all changes to scope, cost, and schedule baselines.</p>
              <p><span className="text-white font-semibold">NQA-1-2008 Requirement 6 (Document Control)</span>: In nuclear facilities, change control applies to all quality-affecting documents, procedures, and design bases. All changes require documented review and approval before implementation. Post-implementation verification is required.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
