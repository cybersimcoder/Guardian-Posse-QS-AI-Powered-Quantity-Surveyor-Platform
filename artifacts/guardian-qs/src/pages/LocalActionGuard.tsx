/**
 * FAM-LAG — Local Action Guard Dashboard
 * GP-#2270–#2279 · GP-NP-136 · "Human-in-the-Loop Sovereign Action Gate"
 *
 * Simplicity of use: one text box → risk-scored action card → Approve / Deny
 * Connection with protection: every decision is CRTA-sealed before execution
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

// ─── types ────────────────────────────────────────────────────────────────────
interface ActionStep { step: number; description: string; target?: string }

interface QueueItem {
  id: number;
  intent: string;
  structured_plan: ActionStep[];
  risk_score: number;
  risk_label: string;
  category: string;
  status: string;
  policy_triggered: string | null;
  proposed_at: string;
}

interface LogItem {
  id: number;
  intent: string;
  risk_score: number;
  risk_label: string;
  category: string;
  status: "approved" | "denied" | "executed";
  crta_tag: string | null;
  decided_by: string | null;
  deny_reason: string | null;
  decided_at: string | null;
}

interface Policy {
  id: number;
  label: string;
  pattern: string;
  action: "allow" | "block";
  priority: number;
}

// ─── sub-components ───────────────────────────────────────────────────────────
function RiskBadge({ score, label }: { score: number; label: string }) {
  const cfg = label === "HIGH"
    ? "bg-red-500/15 border-red-500/30 text-red-400"
    : label === "MEDIUM"
      ? "bg-amber-500/15 border-amber-500/30 text-amber-400"
      : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400";
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono font-bold tracking-widest ${cfg}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${label === "HIGH" ? "bg-red-400 animate-pulse" : label === "MEDIUM" ? "bg-amber-400" : "bg-emerald-400"}`} />
      RISK {score} · {label}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, string> = {
    executed: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
    approved: "bg-blue-500/10 border-blue-500/25 text-blue-400",
    denied:   "bg-red-500/10 border-red-500/25 text-red-400",
    pending:  "bg-amber-500/10 border-amber-500/25 text-amber-400",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[9px] font-mono font-bold tracking-widest uppercase ${cfg[status] ?? cfg.pending}`}>
      {status}
    </span>
  );
}

function RiskBar({ score }: { score: number }) {
  const color = score >= 70 ? "bg-red-500" : score >= 40 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="h-1 bg-[#161620] rounded-full overflow-hidden mt-1">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${score}%` }} />
    </div>
  );
}

function ActionCard({ item, onApprove, onDeny, approving, denying }: {
  item: QueueItem;
  onApprove: (id: number) => void;
  onDeny: (id: number) => void;
  approving: boolean;
  denying: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const plan: ActionStep[] = Array.isArray(item.structured_plan) ? item.structured_plan : [];
  const isHigh = item.risk_score >= 70;

  return (
    <div className={`bg-[#0f1316] rounded-xl border transition-colors ${isHigh ? "border-red-500/30" : "border-[#2a2a3a] hover:border-[#3a3a4a]"}`}>
      {/* Header */}
      <div className="p-4">
        <div className="flex items-start gap-3 mb-2">
          <div className={`mt-0.5 flex-shrink-0 h-8 w-8 rounded-lg flex items-center justify-center text-sm font-bold ${
            isHigh ? "bg-red-500/15 text-red-400" : item.risk_label === "MEDIUM" ? "bg-amber-500/15 text-amber-400" : "bg-emerald-500/10 text-emerald-400"
          }`}>
            {item.category.slice(0, 2)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm text-slate-200 leading-snug mb-1 break-words">"{item.intent}"</div>
            <div className="flex flex-wrap items-center gap-2">
              <RiskBadge score={item.risk_score} label={item.risk_label} />
              {item.policy_triggered && (
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-blue-500/10 border-blue-500/25 text-blue-400">
                  POLICY: {item.policy_triggered}
                </span>
              )}
              <span className="text-[9px] font-mono text-slate-600">
                {new Date(item.proposed_at).toLocaleTimeString()}
              </span>
            </div>
          </div>
        </div>

        <RiskBar score={item.risk_score} />
      </div>

      {/* Plan (expandable) */}
      <div className="px-4 pb-2">
        <button
          onClick={() => setExpanded(e => !e)}
          className="text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
        >
          {expanded ? "▼" : "▶"} {plan.length} action step{plan.length !== 1 ? "s" : ""} — {expanded ? "collapse" : "review plan"}
        </button>
        {expanded && plan.length > 0 && (
          <div className="mt-2 space-y-1.5 pl-3 border-l border-[#2a2a3a]">
            {plan.map(s => (
              <div key={s.step} className="flex gap-2 text-xs">
                <span className="font-mono text-slate-700 flex-shrink-0 w-4">{s.step}.</span>
                <div>
                  <span className="text-slate-500">{s.description}</span>
                  {s.target && <span className="text-slate-700 ml-1 font-mono text-[10px]">→ {s.target}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 px-4 pb-4">
        <button
          onClick={() => onApprove(item.id)}
          disabled={approving || denying}
          className={`flex-1 py-2.5 rounded-lg border text-xs font-mono font-bold tracking-wider transition-all ${
            approving
              ? "bg-emerald-500/5 border-emerald-500/15 text-emerald-500/40 cursor-not-allowed"
              : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
          }`}
        >
          {approving ? "Sealing…" : "✓ Approve & Execute"}
        </button>
        <button
          onClick={() => onDeny(item.id)}
          disabled={approving || denying}
          className={`flex-1 py-2.5 rounded-lg border text-xs font-mono font-bold tracking-wider transition-all ${
            denying
              ? "bg-red-500/5 border-red-500/15 text-red-500/40 cursor-not-allowed"
              : "bg-red-500/10 border-red-500/25 text-red-400 hover:bg-red-500/20 cursor-pointer"
          }`}
        >
          {denying ? "Sealing…" : "✕ Deny"}
        </button>
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function LocalActionGuard() {
  const [queue, setQueue]         = useState<QueueItem[]>([]);
  const [log, setLog]             = useState<LogItem[]>([]);
  const [policies, setPolicies]   = useState<Policy[]>([]);
  const [intent, setIntent]       = useState("");
  const [proposing, setProposing] = useState(false);
  const [proposeError, setProposeError] = useState("");
  const [proposeResult, setProposeResult] = useState<{ riskScore: number; riskLabel: string; category: string } | null>(null);
  const [activeIds, setActiveIds] = useState<Record<number, "approving" | "denying">>({});
  const [tab, setTab]             = useState<"queue" | "log" | "policies">("queue");

  // Policy form
  const [pLabel, setPLabel]     = useState("");
  const [pPattern, setPPattern] = useState("");
  const [pAction, setPAction]   = useState<"allow" | "block">("block");

  const base = getApiBase();

  const load = useCallback(async () => {
    try {
      const [qRes, lRes, pRes] = await Promise.all([
        fetch(`${base}/lag/queue`),
        fetch(`${base}/lag/log`),
        fetch(`${base}/lag/policies`),
      ]);
      const [q, l, p] = await Promise.all([qRes.json(), lRes.json(), pRes.json()]);
      setQueue(q.queue ?? []);
      setLog(l.log ?? []);
      setPolicies(p.policies ?? []);
    } catch { /* nothing to show yet */ }
  }, [base]);

  useEffect(() => { load(); }, [load]);

  async function propose() {
    if (!intent.trim()) return;
    setProposeError("");
    setProposeResult(null);
    setProposing(true);
    try {
      const res = await fetch(`${base}/lag/propose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: intent.trim() }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      setProposeResult({ riskScore: d.riskScore, riskLabel: d.riskLabel, category: d.category });
      setIntent("");
      await load();
    } catch {
      setProposeError("Failed to propose action.");
    } finally {
      setProposing(false);
    }
  }

  async function approve(id: number) {
    setActiveIds(m => ({ ...m, [id]: "approving" }));
    try {
      await fetch(`${base}/lag/approve/${id}`, { method: "POST" });
      await load();
    } finally {
      setActiveIds(m => { const n = { ...m }; delete n[id]; return n; });
    }
  }

  async function deny(id: number) {
    setActiveIds(m => ({ ...m, [id]: "denying" }));
    try {
      await fetch(`${base}/lag/deny/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      await load();
    } finally {
      setActiveIds(m => { const n = { ...m }; delete n[id]; return n; });
    }
  }

  async function createPolicy() {
    if (!pLabel || !pPattern) return;
    try {
      await fetch(`${base}/lag/policies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: pLabel, pattern: pPattern, action: pAction }),
      });
      setPLabel(""); setPPattern(""); setPAction("block");
      await load();
    } catch { /* ignore */ }
  }

  const pendingCount   = queue.length;
  const executedCount  = log.filter(l => l.status === "executed").length;
  const deniedCount    = log.filter(l => l.status === "denied").length;
  const highRiskPending = queue.filter(q => q.risk_score >= 70).length;

  return (
    <div className="command-readable min-h-screen bg-[#080b0d] text-slate-200 p-4 md:p-6">
      <SiteMeta title="Local Action Guard — Guardian Posse" description="Review and control local agent actions." />

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-[9px] font-mono tracking-widest uppercase text-emerald-500/70 border border-emerald-500/20 px-2 py-0.5 rounded">
            FAM-LAG · GP-#2270–#2279
          </span>
          <span className="text-[9px] font-mono tracking-widest uppercase text-amber-500/60 border border-amber-500/15 px-2 py-0.5 rounded">
            GP-NP-136 · Patent Pending
          </span>
          {highRiskPending > 0 && (
            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded border bg-red-500/15 border-red-500/30 text-red-400 animate-pulse">
              {highRiskPending} HIGH-RISK PENDING
            </span>
          )}
        </div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-100 mb-1">Local Action Guard</h1>
        <p className="text-sm text-slate-500 max-w-2xl">
          Every Desktop Agent action is risk-scored and presented for your approval before it executes.
          Your decision is cryptographically sealed — approve or deny, the record is permanent.
        </p>
      </div>

      {/* ── Stats ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Awaiting Approval", value: pendingCount, color: pendingCount > 0 ? "text-amber-400" : "text-slate-200" },
          { label: "Executed & Sealed", value: executedCount, color: "text-emerald-400" },
          { label: "Denied & Sealed",   value: deniedCount,   color: "text-red-400" },
          { label: "Policy Rules",      value: policies.length, color: "text-blue-400" },
        ].map(s => (
          <div key={s.label} className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3">
            <div className={`text-2xl font-mono font-bold ${s.color}`}>{s.value}</div>
            <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Command composer ─────────────────────────────────────────────────── */}
      <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4 mb-6">
        <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-3">
          LGAB · Propose an action — natural language, agent does the rest
        </div>
        <div className="flex gap-2">
          <input
            value={intent}
            onChange={e => setIntent(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); propose(); } }}
            placeholder='e.g. "scan the LAN for new devices" or "send the audit report to the team"'
            className="flex-1 bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40 font-mono transition-colors"
          />
          <button
            onClick={propose}
            disabled={proposing || !intent.trim()}
            className={`px-4 py-3 rounded-lg border text-xs font-mono font-bold tracking-wider transition-all flex-shrink-0 ${
              proposing || !intent.trim()
                ? "bg-emerald-500/5 border-emerald-500/15 text-emerald-500/40 cursor-not-allowed"
                : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
            }`}
          >
            {proposing ? "Parsing…" : "Propose →"}
          </button>
        </div>
        {proposeError && <div className="mt-2 text-xs text-red-400 font-mono">{proposeError}</div>}
        {proposeResult && (
          <div className="mt-2 flex items-center gap-2 text-xs font-mono text-slate-500">
            <span className="text-emerald-500">✓</span>
            Action proposed — risk {proposeResult.riskScore} ({proposeResult.riskLabel}) · category {proposeResult.category} · added to approval queue
          </div>
        )}
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 mb-5 border-b border-[#2a2a3a]">
        {([
          ["queue",    `Approval Queue (${pendingCount})`],
          ["log",      `Sealed Audit Log (${log.length})`],
          ["policies", `Policy Rules (${policies.length})`],
        ] as const).map(([t, label]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono font-bold tracking-widest uppercase transition-colors border-b-2 -mb-px ${
              tab === t ? "border-emerald-500 text-emerald-400" : "border-transparent text-slate-600 hover:text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Queue tab ───────────────────────────────────────────────────────── */}
      {tab === "queue" && (
        <div>
          {queue.length === 0 ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-10 text-center">
              <div className="text-2xl mb-3">✓</div>
              <div className="text-sm text-slate-400 font-mono mb-1">No actions awaiting approval</div>
              <div className="text-xs text-slate-600">Propose an action above — it will appear here for your review before executing.</div>
            </div>
          ) : (
            <div className="space-y-3">
              {queue.map(item => (
                <ActionCard
                  key={item.id}
                  item={item}
                  onApprove={approve}
                  onDeny={deny}
                  approving={activeIds[item.id] === "approving"}
                  denying={activeIds[item.id] === "denying"}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Log tab ─────────────────────────────────────────────────────────── */}
      {tab === "log" && (
        <div className="space-y-1.5">
          {log.length === 0 ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center">
              <div className="text-xs font-mono text-slate-600">No sealed records yet — approve or deny an action to create a permanent record.</div>
            </div>
          ) : (
            log.map(item => (
              <div key={item.id} className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <StatusBadge status={item.status} />
                      <RiskBadge score={item.risk_score} label={item.risk_label} />
                      <span className="text-[9px] font-mono text-slate-700">{item.category}</span>
                    </div>
                    <div className="text-xs text-slate-400 truncate mb-1">"{item.intent}"</div>
                    {item.deny_reason && (
                      <div className="text-[10px] text-red-400/60 font-mono">Reason: {item.deny_reason}</div>
                    )}
                    {item.crta_tag && (
                      <div className="text-[9px] font-mono text-slate-700 truncate">
                        CRTA {item.crta_tag.slice(0, 24)}…
                      </div>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-[10px] text-slate-600 font-mono">
                      {item.decided_at ? new Date(item.decided_at).toLocaleTimeString() : "—"}
                    </div>
                    {item.decided_by && (
                      <div className="text-[9px] text-slate-700">{item.decided_by.split("@")[0]}</div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Policies tab ────────────────────────────────────────────────────── */}
      {tab === "policies" && (
        <div className="space-y-4">
          {/* Create policy */}
          <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-3">LGAF · New Policy Rule</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
              <input
                value={pLabel}
                onChange={e => setPLabel(e.target.value)}
                placeholder="Rule name (e.g. Block File Delete)"
                className="bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40"
              />
              <input
                value={pPattern}
                onChange={e => setPPattern(e.target.value)}
                placeholder="Regex pattern (e.g. delete|rm\b)"
                className="bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40"
              />
              <div className="flex gap-2">
                <select
                  value={pAction}
                  onChange={e => setPAction(e.target.value as "allow" | "block")}
                  className="flex-1 bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-400 focus:outline-none focus:border-emerald-500/40"
                >
                  <option value="block">Block (auto-deny)</option>
                  <option value="allow">Allow (auto-approve)</option>
                </select>
                <button
                  onClick={createPolicy}
                  disabled={!pLabel || !pPattern}
                  className={`px-3 py-2 rounded-lg border text-xs font-mono font-bold transition-all ${
                    !pLabel || !pPattern
                      ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500/30 cursor-not-allowed"
                      : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                  }`}
                >
                  Add
                </button>
              </div>
            </div>
            <div className="text-[9px] text-slate-700 font-mono">Pattern is a JS regex tested against the action intent. Block auto-denies. Allow auto-approves.</div>
          </div>

          {/* Policy list */}
          {policies.length === 0 ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-6 text-center text-xs font-mono text-slate-600">
              No policy rules yet. Add a rule above to automatically allow or block classes of actions.
            </div>
          ) : (
            policies.map(p => (
              <div key={p.id} className={`flex items-center gap-3 bg-[#0f1316] border rounded-xl px-4 py-3 ${
                p.action === "block" ? "border-red-500/15" : "border-emerald-500/15"
              }`}>
                <div className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${
                  p.action === "block"
                    ? "bg-red-500/10 border-red-500/25 text-red-400"
                    : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                }`}>
                  {p.action}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-300">{p.label}</div>
                  <div className="text-[10px] font-mono text-slate-600">/{p.pattern}/i · priority {p.priority}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Invention registry ──────────────────────────────────────────────── */}
      <div className="mt-10 pt-6 border-t border-[#1a1a24]">
        <div className="text-[9px] font-mono tracking-widest uppercase text-slate-700 mb-3">
          FAM-LAG Invention Registry · GP-#2270–#2279 · GP-NP-136
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {[
            ["LGAA", "GP-#2270", "Action Queue Engine"],
            ["LGAB", "GP-#2271", "Intent Parser"],
            ["LGAC", "GP-#2272", "Risk Assessor"],
            ["LGAD", "GP-#2273", "Approval Gate"],
            ["LGAE", "GP-#2274", "Execution Sealer (CRTA)"],
            ["LGAF", "GP-#2275", "Policy Rule Engine"],
            ["LGAG", "GP-#2276", "Offline Action Queue"],
            ["LGAH", "GP-#2277", "Action Audit Trail"],
            ["LGAI", "GP-#2278", "Command Library"],
            ["LGAQ", "GP-#2279", "Evidence Package"],
          ].map(([code, gp, name]) => (
            <div key={code} className="flex items-center gap-2 py-0.5">
              <span className="text-[9px] font-mono text-emerald-500/60 w-10 flex-shrink-0">{code}</span>
              <span className="text-[9px] font-mono text-slate-700 w-16 flex-shrink-0">{gp}</span>
              <span className="text-[10px] text-slate-600">{name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
