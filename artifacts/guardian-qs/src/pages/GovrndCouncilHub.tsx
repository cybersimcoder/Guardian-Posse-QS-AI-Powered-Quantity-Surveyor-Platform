/**
 * Gov^rnd Council Hub — canonical council command center
 * GP-#2190–#2199 (FAM-GPCR) · GP-NP-130
 *
 * Consolidates every Gov^rnd governance surface in one place:
 * - Live council decision feed (GPCRR) with CRTA seals
 * - Cross-family bridge status (GPCRG): STA · SVC · SCM
 * - Pending SCM change orders awaiting council vote (SCMF gate)
 * - Feedback loop outcomes (GPCRF) from the operational chain
 * - STAG governance signal count from STA
 * - Posture export (GPCRQ) with regulatory map
 *
 * Links out to: /gov-agent-chain · /ai-governer · /sovereign-threat
 *               /sovereign-vulnerability · /sovereign-config
 *               /govrnd-hive-mind · /govrnd-cross-chain
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { Link } from "wouter";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface Decision {
  id: number; agent_id: string; verdict: string;
  council_epoch: string | null; layers_affected: string[];
  ai_confidence: number; sta_signal_id: number | null;
  scm_change_id: number | null; fcc_command_id: string | null;
  crta_hash: string; dispatched_at: string | null; created_at: string;
}
interface Feedback {
  id: number; decision_id: number; source_layer: string;
  outcome: string; agent_id: string; verdict: string;
  crta_hash: string; recorded_at: string;
}
interface Bridge {
  family: string; status: string; count: number;
}
interface Correlate {
  gov_decisions_7d: { verdict: string; n: number }[];
  sta_gov_signals_7d: number;
  svc_open_vulns: number;
  scm_pending_changes: number;
}
interface PendingOrder {
  id: number; node_id: string; change_summary: string;
  requested_by: string; status: string; requested_at: string;
}
interface AuditEntry {
  id: number; action: string; actor: string;
  decision_id: number | null; hmac: string; created_at: string;
}

type Tab = "overview" | "decisions" | "scm-gate" | "feedback" | "audit";

const VERDICT_CLS: Record<string, string> = {
  "approve":         "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
  "council-approve": "text-emerald-500 bg-emerald-500/10 border-emerald-500/40",
  "reject":          "text-red-400 bg-red-500/10 border-red-500/30",
  "escalate":        "text-orange-400 bg-orange-500/10 border-orange-500/30",
  "defer":           "text-amber-400 bg-amber-500/10 border-amber-500/30",
  "pending":         "text-slate-400 bg-slate-500/10 border-slate-500/20",
};

const OUTCOME_CLS: Record<string, string> = {
  mitigated:  "text-emerald-400",
  closed:     "text-emerald-500",
  persisted:  "text-amber-400",
  worsened:   "text-red-400",
  escalated:  "text-orange-400",
  pending:    "text-slate-500",
};

function Badge({ v, map }: { v: string; map: Record<string, string> }) {
  return (
    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${map[v] ?? "text-slate-400 bg-slate-500/10 border-slate-500/20"}`}>
      {v}
    </span>
  );
}

const GOV_LINKS = [
  { label: "Gov Agent Chain",     path: "/gov-agent-chain",         desc: "FAM-GGA · 8-agent decision chain" },
  { label: "AI Governor",         path: "/ai-governer",             desc: "FAM-QPCM · Nuclear D&D governance" },
  { label: "Hive Mind",           path: "/govrnd-hive-mind",        desc: "FAM-GPGV · 12-agent orbital" },
  { label: "Cross-Chain",         path: "/govrnd-cross-chain",      desc: "FAM-GPCC · integrity attestation" },
  { label: "Threat Analytics",    path: "/sovereign-threat",        desc: "FAM-STA · STAG signal feed" },
  { label: "Vulnerability Chain", path: "/sovereign-vulnerability", desc: "FAM-SVC · CVE lifecycle" },
  { label: "Config Management",   path: "/sovereign-config",        desc: "FAM-SCM · baseline + drift gate" },
];

export default function GovrndCouncilHub() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [tab, setTab] = useState<Tab>("overview");

  const [bridges,    setBridges]   = useState<Bridge[]>([]);
  const [correlate,  setCorrelate] = useState<Correlate | null>(null);
  const [decisions,  setDecisions] = useState<Decision[]>([]);
  const [feedback,   setFeedback]  = useState<Feedback[]>([]);
  const [pending,    setPending]   = useState<PendingOrder[]>([]);
  const [audit,      setAudit]     = useState<AuditEntry[]>([]);
  const [loading,    setLoading]   = useState(false);
  const [error,      setError]     = useState<string | null>(null);

  // Decision form
  const [dForm, setDForm] = useState({
    agent_id: "GGAC", verdict: "approve", council_epoch: "",
    rationale: "", ai_confidence: "0.9",
  });
  const [dMsg, setDMsg] = useState<string | null>(null);

  // SCM gate form
  const [gForm, setGForm] = useState({ change_id: "", verdict: "approve", rationale: "" });
  const [gMsg,  setGMsg]  = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, init?: RequestInit) => hubFetch(url, init ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [bR, cR, decR, fbR, pendR, aR] = await Promise.all([
        doFetch(`${API}api/gpcr/bridge-status`),
        doFetch(`${API}api/gpcr/correlate`),
        doFetch(`${API}api/gpcr/decisions`),
        doFetch(`${API}api/gpcr/feedback`),
        doFetch(`${API}api/scm/change-orders?status=pending`),
        doFetch(`${API}api/gpcr/audit`),
      ]);
      if (bR.ok) setBridges((await bR.json() as { bridges: Bridge[] }).bridges);
      if (cR.ok) setCorrelate(await cR.json() as Correlate);
      if (decR.ok) setDecisions((await decR.json() as { decisions: Decision[] }).decisions);
      if (fbR.ok) setFeedback((await fbR.json() as { feedback: Feedback[] }).feedback);
      if (pendR.ok) setPending((await pendR.json() as { change_orders: PendingOrder[] }).change_orders);
      if (aR.ok) setAudit((await aR.json() as { audit: AuditEntry[] }).audit);
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, [doFetch]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const registerDecision = async () => {
    if (!dForm.agent_id) { setDMsg("agent_id required"); return; }
    const r = await doFetch(`${API}api/gpcr/decision`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...dForm, ai_confidence: parseFloat(dForm.ai_confidence) }),
    });
    const d = await r.json() as Record<string, unknown>;
    setDMsg(r.ok ? String(d["message"]) : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const councilVote = async () => {
    if (!gForm.change_id) { setGMsg("change_id required"); return; }
    const r = await doFetch(`${API}api/gpcr/scm-gate/${gForm.change_id}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verdict: gForm.verdict, rationale: gForm.rationale, agent_id: "GGAC" }),
    });
    const d = await r.json() as Record<string, unknown>;
    setGMsg(r.ok ? String(d["message"]) : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const dispatch = async (id: number) => {
    await doFetch(`${API}api/gpcr/decisions/${id}/dispatch`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    await loadAll();
  };

  const TABS: { id: Tab; label: string; badge?: number }[] = [
    { id: "overview",  label: "Overview" },
    { id: "decisions", label: "Decisions",  badge: decisions.filter(d => !d.dispatched_at).length },
    { id: "scm-gate",  label: "SCM Gate",   badge: pending.length },
    { id: "feedback",  label: "Feedback",   badge: feedback.filter(f => f.outcome === "worsened").length },
    { id: "audit",     label: "Audit" },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">

      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="h-2 w-2 rounded-full bg-fuchsia-500 animate-pulse" />
          <span className="text-xs font-mono text-fuchsia-500/80 tracking-widest uppercase">
            Gov^rnd Council Hub · FAM-GPCR · GP-#2190–#2199 · GP-NP-130
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Gov^rnd Council</h1>
        <p className="text-sm text-slate-500 max-w-2xl">
          Canonical council command center. Every GGA agent decision is CRTA-sealed,
          fanned out to STA as a governance signal, gates SCM change orders,
          and receives operational feedback from the full sovereignty chain.
        </p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {["NIST AI RMF GOVERN 1.1","NIST AI RMF MANAGE 2.2","EO 14110 §5","EU AI Act Art. 14","NIST CA-7","CMMC CA.L2-3.12.3"].map(r => (
            <span key={r} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#0e0e18] border border-[#2a2a3a] text-slate-600">{r}</span>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-5 border-b border-[#1e1e2e] pb-2">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-mono rounded-t transition-colors flex items-center gap-1.5
              ${tab === t.id ? "bg-[#161620] text-slate-100 border-b-2 border-fuchsia-500" : "text-slate-500 hover:text-slate-300"}`}>
            {t.label}
            {t.badge !== undefined && t.badge > 0 && (
              <span className="px-1 py-0.5 rounded text-[9px] bg-fuchsia-500/20 text-fuchsia-400 border border-fuchsia-500/30">{t.badge}</span>
            )}
          </button>
        ))}
        <button onClick={loadAll} disabled={loading}
          className="ml-auto px-3 py-1.5 text-[10px] font-mono text-slate-500 hover:text-slate-300 disabled:opacity-40">
          {loading ? "refreshing…" : "↺ refresh"}
        </button>
      </div>

      {error && <div className="mb-4 px-4 py-2 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono">{error}</div>}

      {/* ── Overview ─────────────────────────────────────────────────────────── */}
      {tab === "overview" && (
        <div className="space-y-5">
          {/* KPI row */}
          {correlate && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Council Decisions",   v: decisions.length,                   accent: "fuchsia" },
                { label: "Gov STA Signals",     v: correlate.sta_gov_signals_7d,       accent: "blue" },
                { label: "Open Vulns (SVC)",    v: correlate.svc_open_vulns,           accent: "orange" },
                { label: "SCM Pending Changes", v: correlate.scm_pending_changes,      accent: "violet" },
              ].map(k => (
                <div key={k.label} className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
                  <div className={`text-2xl font-bold font-mono text-${k.accent}-400`}>{k.v}</div>
                  <div className="text-[10px] text-slate-600 mt-1">{k.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Bridge status — GPCRG */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">GPCRG — Sovereign Bridge Status</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {bridges.map(b => (
                <div key={b.family} className="flex items-center gap-3 bg-[#0e0e18] rounded-lg px-3 py-2 border border-[#2a2a3a]">
                  <span className={`h-2 w-2 rounded-full ${b.status === "connected" ? "bg-emerald-500" : "bg-red-500"}`} />
                  <div>
                    <div className="text-xs font-mono text-slate-300">FAM-{b.family}</div>
                    <div className="text-[10px] text-slate-600">{b.count} records</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick register decision */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">GPCRR — Register Council Decision → GPCRS Fan-out to STA</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-3">
              <select value={dForm.agent_id} onChange={e => setDForm(f => ({ ...f, agent_id: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["GGAD","GGAV","GGAW","GGAM","GGAH","GGAC","GGAP","GGASD"].map(a => <option key={a}>{a}</option>)}
              </select>
              <select value={dForm.verdict} onChange={e => setDForm(f => ({ ...f, verdict: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["approve","council-approve","reject","escalate","defer","pending"].map(v => <option key={v}>{v}</option>)}
              </select>
              <input value={dForm.council_epoch} onChange={e => setDForm(f => ({ ...f, council_epoch: e.target.value }))}
                placeholder="epoch (optional)" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <input value={dForm.ai_confidence} onChange={e => setDForm(f => ({ ...f, ai_confidence: e.target.value }))}
                placeholder="confidence 0–1" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <input value={dForm.rationale} onChange={e => setDForm(f => ({ ...f, rationale: e.target.value }))}
                placeholder="rationale" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
            </div>
            <button onClick={registerDecision} className="px-4 py-2 text-xs font-mono bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-400 rounded-xl hover:bg-fuchsia-500/20 transition-colors">
              Register Decision
            </button>
            {dMsg && <p className="mt-2 text-xs font-mono text-slate-400">{dMsg}</p>}
          </div>

          {/* Gov^rnd nav grid */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Gov^rnd Network</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {GOV_LINKS.map(l => (
                <Link key={l.path} href={l.path}
                  className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 hover:border-fuchsia-500/40 transition-colors block">
                  <div className="text-xs font-mono text-slate-300">{l.label}</div>
                  <div className="text-[10px] text-slate-600 mt-0.5">{l.desc}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Decisions ─────────────────────────────────────────────────────────── */}
      {tab === "decisions" && (
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
          <table className="w-full text-xs font-mono">
            <thead><tr className="border-b border-[#2a2a3a]">
              {["ID","Agent","Verdict","Epoch","Layers","Confidence","STA Signal","FCC Dispatched","CRTA","Actions"].map(h => (
                <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {decisions.map(d => (
                <tr key={d.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                  <td className="px-3 py-2 text-slate-600">{d.id}</td>
                  <td className="px-3 py-2 text-fuchsia-400 font-mono">{d.agent_id}</td>
                  <td className="px-3 py-2"><Badge v={d.verdict} map={VERDICT_CLS} /></td>
                  <td className="px-3 py-2 text-slate-600">{d.council_epoch ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-500">{(d.layers_affected as unknown as string[]).join(", ") || "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{(d.ai_confidence * 100).toFixed(0)}%</td>
                  <td className="px-3 py-2">{d.sta_signal_id ? <span className="text-emerald-500">#{d.sta_signal_id}</span> : <span className="text-slate-700">—</span>}</td>
                  <td className="px-3 py-2">{d.dispatched_at ? <span className="text-emerald-400">✓</span> : <span className="text-slate-700">—</span>}</td>
                  <td className="px-3 py-2 text-slate-800 text-[9px] truncate max-w-[50px]">{d.crta_hash.slice(0,10)}…</td>
                  <td className="px-3 py-2">
                    {!d.dispatched_at && (
                      <button onClick={() => dispatch(d.id)} className="text-[10px] text-fuchsia-500 hover:text-fuchsia-400 font-mono">
                        Dispatch (GPCRD)
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!decisions.length && <tr><td colSpan={10} className="px-3 py-4 text-slate-700 text-center">No decisions yet — register one above</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* ── SCM Gate ─────────────────────────────────────────────────────────── */}
      {tab === "scm-gate" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-violet-500/20 rounded-xl p-4">
            <div className="text-xs font-mono text-violet-400/80 uppercase tracking-widest mb-1">SCM Council Gate — Gov^rnd verdict required for config changes</div>
            <p className="text-[10px] text-slate-600 mb-3">
              Critical SCM change orders route here for council approval. A GGAC verdict is CRTA-sealed,
              fans out to STA as a governance signal, and unlocks the FCC dispatch gate.
            </p>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <input value={gForm.change_id} onChange={e => setGForm(f => ({ ...f, change_id: e.target.value }))}
                placeholder="SCM change_order_id" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <select value={gForm.verdict} onChange={e => setGForm(f => ({ ...f, verdict: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                <option value="approve">Approve</option>
                <option value="reject">Reject</option>
              </select>
              <input value={gForm.rationale} onChange={e => setGForm(f => ({ ...f, rationale: e.target.value }))}
                placeholder="rationale" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
            </div>
            <button onClick={councilVote} className="px-4 py-2 text-xs font-mono bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-400 rounded-xl hover:bg-fuchsia-500/20 transition-colors">
              Submit Council Verdict (GGAC)
            </button>
            {gMsg && <p className="mt-2 text-xs font-mono text-slate-400">{gMsg}</p>}
          </div>

          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#2a2a3a]">
              <div className="text-xs font-mono text-slate-600">Pending SCM Change Orders</div>
            </div>
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["ID","Node","Summary","Requested By","Status","Requested"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {pending.map(o => (
                  <tr key={o.id} className="border-b border-[#1a1a28]">
                    <td className="px-3 py-2 text-slate-400">{o.id}</td>
                    <td className="px-3 py-2 text-slate-300 truncate">{o.node_id}</td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[150px]">{o.change_summary}</td>
                    <td className="px-3 py-2 text-slate-600">{o.requested_by}</td>
                    <td className="px-3 py-2"><span className="text-amber-400 text-[10px]">{o.status}</span></td>
                    <td className="px-3 py-2 text-slate-600">{new Date(o.requested_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {!pending.length && <tr><td colSpan={6} className="px-3 py-4 text-slate-700 text-center">No pending SCM change orders</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Feedback ─────────────────────────────────────────────────────────── */}
      {tab === "feedback" && (
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2a2a3a]">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest">GPCRF — Operational Feedback Loop</div>
          </div>
          <table className="w-full text-xs font-mono">
            <thead><tr className="border-b border-[#2a2a3a]">
              {["ID","Decision","Agent","Verdict","Layer","Outcome","CRTA","Recorded"].map(h => (
                <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {feedback.map(f => (
                <tr key={f.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                  <td className="px-3 py-2 text-slate-600">{f.id}</td>
                  <td className="px-3 py-2 text-slate-500">#{f.decision_id}</td>
                  <td className="px-3 py-2 text-fuchsia-400">{f.agent_id}</td>
                  <td className="px-3 py-2"><Badge v={f.verdict} map={VERDICT_CLS} /></td>
                  <td className="px-3 py-2 text-slate-500">{f.source_layer}</td>
                  <td className={`px-3 py-2 font-mono ${OUTCOME_CLS[f.outcome] ?? "text-slate-400"}`}>{f.outcome}</td>
                  <td className="px-3 py-2 text-slate-800 text-[9px]">{f.crta_hash.slice(0,10)}…</td>
                  <td className="px-3 py-2 text-slate-600">{new Date(f.recorded_at).toLocaleString()}</td>
                </tr>
              ))}
              {!feedback.length && <tr><td colSpan={8} className="px-3 py-4 text-slate-700 text-center">No feedback yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Audit ────────────────────────────────────────────────────────────── */}
      {tab === "audit" && (
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2a2a3a]">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest">GPCRI Tamper-Evident Audit Log (HMAC-SHA256)</div>
          </div>
          <table className="w-full text-xs font-mono">
            <thead><tr className="border-b border-[#2a2a3a]">
              {["ID","Action","Actor","Decision","HMAC","When"].map(h => (
                <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {audit.map(a => (
                <tr key={a.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                  <td className="px-3 py-2 text-slate-600">{a.id}</td>
                  <td className="px-3 py-2 text-slate-400">{a.action}</td>
                  <td className="px-3 py-2 text-slate-500">{a.actor}</td>
                  <td className="px-3 py-2 text-slate-700">{a.decision_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-800 text-[9px] truncate">{a.hmac.slice(0,12)}…</td>
                  <td className="px-3 py-2 text-slate-600">{new Date(a.created_at).toLocaleTimeString()}</td>
                </tr>
              ))}
              {!audit.length && <tr><td colSpan={6} className="px-3 py-4 text-slate-700 text-center">No audit entries yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
