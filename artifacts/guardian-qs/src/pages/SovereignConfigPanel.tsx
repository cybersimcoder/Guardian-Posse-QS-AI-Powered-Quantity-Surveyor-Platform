/**
 * FAM-SCM — Sovereign Configuration Management Panel
 * GP-#2180–#2189 · GP-NP-129
 *
 * Fleet-wide configuration lifecycle console: create HMAC-sealed baselines,
 * broadcast them to Pi nodes via FCC, detect unauthorized drift, govern
 * change orders through an approval workflow, and post-change attest with
 * CRTA seals. OSCAL-aligned posture export feeds RMF/ATO packages.
 *
 * Tabs: Posture · Baselines · Drift · Change Orders · Audit
 *
 * Regulatory: NIST CM-2/3/4/6/7/8 · NIST SP 800-128 · CMMC CM.L2
 *             NERC CIP-010-4 · IEC 62443 SR 7.6 · EO 14028 §4(d)
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface Baseline {
  id: number; node_id: string; node_layer: string; baseline_name: string;
  config_hash: string; hmac: string; version: number; status: string;
  broadcast_id: string | null; distributed_at: string | null;
  created_by: string; created_at: string;
}
interface DriftEvent {
  id: number; node_id: string; baseline_id: number | null;
  delta_keys: string[]; delta_summary: string; severity: string;
  sta_signal_sent: boolean; status: string;
  detected_at: string; remediated_at: string | null;
}
interface ChangeOrder {
  id: number; node_id: string; baseline_id: number | null;
  change_summary: string; requested_by: string; approved_by: string | null;
  status: string; fcc_command_id: string | null;
  requested_at: string; approved_at: string | null; applied_at: string | null;
}
interface AuditEntry {
  id: number; action: string; actor: string; node_id: string | null;
  baseline_id: number | null; drift_id: number | null; change_id: number | null;
  details: Record<string, unknown>; hmac: string; created_at: string;
}
interface Posture {
  grade: string; score: number;
  nodes_baselined: number; open_drift_events: number;
  open_change_orders: number; dispatched_changes: number;
  crta_hash: string; regulations: Record<string, string>;
}

type Tab = "posture" | "baselines" | "drift" | "changes" | "audit";

const GRADE_CLS: Record<string, string> = {
  A: "text-emerald-400", B: "text-green-400", C: "text-amber-400",
  D: "text-orange-400",  E: "text-red-400",   F: "text-red-600",
};
const SEV_CLS: Record<string, string> = {
  critical: "text-red-400 bg-red-500/10 border-red-500/30",
  high:     "text-orange-400 bg-orange-500/10 border-orange-500/30",
  medium:   "text-amber-400 bg-amber-500/10 border-amber-500/30",
  low:      "text-slate-400 bg-slate-500/10 border-slate-500/20",
};
const CO_STATUS: Record<string, string> = {
  pending:    "text-amber-400 bg-amber-500/10 border-amber-500/30",
  approved:   "text-blue-400 bg-blue-500/10 border-blue-500/30",
  dispatched: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
  applied:    "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
  verified:   "text-emerald-500 bg-emerald-500/10 border-emerald-500/40",
  rejected:   "text-red-500 bg-red-500/10 border-red-500/30",
};

function Badge({ v, map }: { v: string; map: Record<string, string> }) {
  return (
    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${map[v] ?? "text-slate-400 bg-slate-500/10 border-slate-500/20"}`}>
      {v}
    </span>
  );
}

export default function SovereignConfigPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [tab, setTab] = useState<Tab>("posture");

  const [posture,  setPosture]  = useState<Posture | null>(null);
  const [bases,    setBases]    = useState<Baseline[]>([]);
  const [drifts,   setDrifts]   = useState<DriftEvent[]>([]);
  const [orders,   setOrders]   = useState<ChangeOrder[]>([]);
  const [audit,    setAudit]    = useState<AuditEntry[]>([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  // Baseline form
  const [bForm, setBForm] = useState({ node_id: "", node_layer: "pi", baseline_name: "default" });
  const [bMsg,  setBMsg]  = useState<string | null>(null);

  // Drift form
  const [dForm, setDForm] = useState({ node_id: "", delta_summary: "", severity: "medium" });
  const [dMsg,  setDMsg]  = useState<string | null>(null);

  // Change-order form
  const [coForm, setCoForm] = useState({ node_id: "", change_summary: "", requested_by: "panel" });
  const [coMsg,  setCoMsg]  = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, init?: RequestInit) => hubFetch(url, init ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [pR, bR, dR, oR, aR] = await Promise.all([
        doFetch(`${API}api/scm/posture`),
        doFetch(`${API}api/scm/baselines`),
        doFetch(`${API}api/scm/drift`),
        doFetch(`${API}api/scm/change-orders`),
        doFetch(`${API}api/scm/audit`),
      ]);
      if (pR.ok) setPosture(await pR.json() as Posture);
      if (bR.ok) setBases((await bR.json() as { baselines: Baseline[] }).baselines);
      if (dR.ok) setDrifts((await dR.json() as { drift_events: DriftEvent[] }).drift_events);
      if (oR.ok) setOrders((await oR.json() as { change_orders: ChangeOrder[] }).change_orders);
      if (aR.ok) setAudit((await aR.json() as { audit: AuditEntry[] }).audit);
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, [doFetch]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const createBaseline = async () => {
    if (!bForm.node_id) { setBMsg("node_id required"); return; }
    const r = await doFetch(`${API}api/scm/baseline`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...bForm, config_payload: { captured_at: new Date().toISOString() } }),
    });
    const d = await r.json() as Record<string, unknown>;
    setBMsg(r.ok ? String(d["message"]) : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const broadcast = async (id: number) => {
    const r = await doFetch(`${API}api/scm/baselines/${id}/broadcast`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    const d = await r.json() as Record<string, unknown>;
    setBMsg(r.ok ? String(d["message"]) : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const reportDrift = async () => {
    if (!dForm.node_id) { setDMsg("node_id required"); return; }
    const r = await doFetch(`${API}api/scm/drift`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dForm),
    });
    const d = await r.json() as Record<string, unknown>;
    setDMsg(r.ok ? String(d["message"]) : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const ackDrift = async (id: number) => {
    await doFetch(`${API}api/scm/drift/${id}/acknowledge`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    await loadAll();
  };

  const createOrder = async () => {
    if (!coForm.node_id || !coForm.change_summary) { setCoMsg("node_id and summary required"); return; }
    const r = await doFetch(`${API}api/scm/change-order`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(coForm),
    });
    const d = await r.json() as Record<string, unknown>;
    setCoMsg(r.ok ? String(d["message"]) : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const approveOrder = async (id: number) => {
    await doFetch(`${API}api/scm/change-orders/${id}/approve`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved_by: "panel-admin" }),
    });
    await loadAll();
  };

  const rejectOrder = async (id: number) => {
    await doFetch(`${API}api/scm/change-orders/${id}/reject`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rejection_note: "Rejected via panel" }),
    });
    await loadAll();
  };

  const TABS: { id: Tab; label: string; badge?: number }[] = [
    { id: "posture",   label: "Posture" },
    { id: "baselines", label: "Baselines",     badge: bases.length },
    { id: "drift",     label: "Drift Events",  badge: drifts.filter(d => d.status === "open").length },
    { id: "changes",   label: "Change Orders", badge: orders.filter(o => o.status === "pending").length },
    { id: "audit",     label: "Audit" },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Sovereign Config Management"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Config Management Summary", rows: [
            { label: "Baselines", value: (bases ?? []).length },
            { label: "Drift Events", value: (drifts ?? []).length },
            { label: "Change Orders", value: (orders ?? []).length },
            { label: "Audit Entries", value: (audit ?? []).length },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Actions", rows: [
            { label: "Baseline Msg", value: bMsg ?? "—" },
            { label: "Drift Msg", value: dMsg ?? "—" },
            { label: "Change Order Msg", value: coMsg ?? "—" },
          ]},
        ]}
      />

      {/* Header */}
      <div className="mb-7">
        <div className="flex items-center gap-2 mb-2">
          <span className="h-2 w-2 rounded-full bg-violet-500 animate-pulse" />
          <span className="text-[10px] font-mono text-violet-400 tracking-widest uppercase">
            Sovereign Configuration Management · FAM-SCM · GP-#2180–#2189 · GP-NP-129
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-2">Config Management</h1>
        <p className="text-base text-slate-200 font-medium max-w-2xl mb-2">
          Lock down every Pi node configuration — and get an immediate alert if anything changes without approval.
        </p>
        <p className="text-sm text-slate-400 max-w-2xl mb-4 leading-relaxed">
          Configuration drift is how attackers persist after an initial compromise. This panel creates
          HMAC-sealed baselines for every Pi node — a mathematical fingerprint of its "known good" state.
          Any unauthorized change triggers an instant STA signal. Approved changes go through a council
          gate before FCC dispatch, and every action is CRTA-sealed for your audit package.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "NIST CM-2",        color: "violet" },
            { label: "NIST CM-3",        color: "violet" },
            { label: "NIST CM-6",        color: "violet" },
            { label: "CMMC CM.L2-3.4.1", color: "blue" },
            { label: "NERC CIP-010-4",   color: "amber" },
            { label: "NIST SP 800-128",  color: "slate" },
            { label: "EO 14028 §4(d)",   color: "slate" },
          ].map(r => (
            <span key={r.label}
              className={`text-[10px] font-mono px-2 py-0.5 rounded border
                ${r.color === "violet" ? "bg-violet-500/10 border-violet-500/30 text-violet-300"
                : r.color === "blue"   ? "bg-blue-500/10   border-blue-500/30   text-blue-300"
                : r.color === "amber"  ? "bg-amber-500/10  border-amber-500/30  text-amber-300"
                : "bg-[#0e0e18] border-[#2a2a3a] text-slate-400"}`}>
              {r.label}
            </span>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-5 border-b border-[#1e1e2e] pb-2">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-t transition-colors flex items-center gap-1.5
              ${tab === t.id ? "bg-[#161620] text-white border-b-2 border-violet-500" : "text-slate-400 hover:text-slate-200 hover:bg-[#12121c]"}`}>
            {t.label}
            {t.badge !== undefined && t.badge > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9px] bg-violet-500/20 text-violet-300 border border-violet-500/40">{t.badge}</span>
            )}
          </button>
        ))}
        <button onClick={loadAll} disabled={loading}
          className="ml-auto flex items-center gap-1.5 px-3 py-2 text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40 transition-colors">
          {loading ? "Loading…" : "↺ Refresh"}
        </button>
      </div>

      {error && <div className="mb-4 px-4 py-2 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono">{error}</div>}

      {/* ── Posture ──────────────────────────────────────────────────────────── */}
      {tab === "posture" && (
        <div className="space-y-5">
          {posture ? (
            <>
              <div className="bg-[#161620] border border-[#2a2a3a] rounded-2xl p-6 flex items-center gap-8">
                <div className="text-center">
                  <div className={`text-7xl font-black font-mono ${GRADE_CLS[posture.grade] ?? "text-slate-400"}`}>{posture.grade}</div>
                  <div className="text-xs text-slate-600 mt-1 font-mono">Config Posture</div>
                  <div className={`text-2xl font-bold font-mono mt-1 ${GRADE_CLS[posture.grade]}`}>{posture.score}/100</div>
                </div>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: "Nodes Baselined",   v: posture.nodes_baselined,      warn: posture.nodes_baselined === 0 },
                    { label: "Open Drift Events", v: posture.open_drift_events,    warn: posture.open_drift_events > 0 },
                    { label: "Open Changes",      v: posture.open_change_orders,   warn: posture.open_change_orders > 0 },
                    { label: "Dispatched",        v: posture.dispatched_changes,   warn: false },
                  ].map(m => (
                    <div key={m.label} className="bg-[#0e0e18] rounded-xl p-3 border border-[#2a2a3a]">
                      <div className={`text-xl font-bold font-mono ${m.warn ? "text-orange-400" : "text-slate-200"}`}>{m.v}</div>
                      <div className="text-[10px] text-slate-600">{m.label}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
                <div className="text-sm font-semibold text-slate-200 mb-3">Regulatory Compliance</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(posture.regulations).map(([reg, status]) => (
                    <div key={reg} className="flex items-center gap-2 text-xs font-mono">
                      <span className={status === "met" ? "text-emerald-400" : "text-amber-400"}>{status === "met" ? "✓" : "⚠"}</span>
                      <span className="text-slate-500">{reg}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#0e0e18] border border-[#2a2a3a] rounded-xl p-3">
                <div className="text-[10px] font-mono text-slate-400 mb-1">SCMI CRTA Posture Seal</div>
                <div className="text-[10px] font-mono text-slate-600 break-all">{posture.crta_hash}</div>
              </div>
            </>
          ) : <div className="text-slate-600 text-sm font-mono">Loading posture…</div>}
        </div>
      )}

      {/* ── Baselines ────────────────────────────────────────────────────────── */}
      {tab === "baselines" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-sm font-semibold text-slate-200 mb-3">SCMA — Create Sealed Baseline</div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <input value={bForm.node_id} onChange={e => setBForm(f => ({ ...f, node_id: e.target.value }))}
                placeholder="node_id" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <select value={bForm.node_layer} onChange={e => setBForm(f => ({ ...f, node_layer: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["pi","hub","mac"].map(l => <option key={l}>{l}</option>)}
              </select>
              <input value={bForm.baseline_name} onChange={e => setBForm(f => ({ ...f, baseline_name: e.target.value }))}
                placeholder="baseline_name" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
            </div>
            <button onClick={createBaseline} className="px-4 py-2 text-xs font-mono bg-violet-500/10 border border-violet-500/30 text-violet-400 rounded-xl hover:bg-violet-500/20 transition-colors">
              Seal Baseline (SCMA)
            </button>
            {bMsg && <p className="mt-2 text-xs font-mono text-slate-400">{bMsg}</p>}
          </div>

          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["ID","Node","Layer","Name","v","Hash","Status","Broadcast","Actions"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {bases.map(b => (
                  <tr key={b.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                    <td className="px-3 py-2 text-slate-600">{b.id}</td>
                    <td className="px-3 py-2 text-slate-300 truncate max-w-[80px]">{b.node_id}</td>
                    <td className="px-3 py-2 text-slate-600">{b.node_layer}</td>
                    <td className="px-3 py-2 text-slate-500">{b.baseline_name}</td>
                    <td className="px-3 py-2 text-violet-400">{b.version}</td>
                    <td className="px-3 py-2 text-slate-400 text-[9px] truncate max-w-[60px]">{b.config_hash.slice(0,10)}…</td>
                    <td className="px-3 py-2">
                      <span className={`text-[10px] border rounded px-1 py-0.5 ${b.status === "active" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" : "text-slate-600 bg-slate-500/10 border-slate-500/20"}`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-400">{b.broadcast_id ? "✓" : "—"}</td>
                    <td className="px-3 py-2">
                      {b.status === "active" && !b.broadcast_id && (
                        <button onClick={() => broadcast(b.id)}
                          className="text-[10px] text-violet-500 hover:text-violet-400 font-mono">
                          Broadcast (SCMB)
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!bases.length && <tr><td colSpan={9} className="px-3 py-4 text-slate-400 text-center">No baselines yet</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Drift Events ─────────────────────────────────────────────────────── */}
      {tab === "drift" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-sm font-semibold text-slate-200 mb-3">SCMD — Report Configuration Drift</div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <input value={dForm.node_id} onChange={e => setDForm(f => ({ ...f, node_id: e.target.value }))}
                placeholder="node_id" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <input value={dForm.delta_summary} onChange={e => setDForm(f => ({ ...f, delta_summary: e.target.value }))}
                placeholder="delta summary" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <select value={dForm.severity} onChange={e => setDForm(f => ({ ...f, severity: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["critical","high","medium","low"].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <button onClick={reportDrift} className="px-4 py-2 text-xs font-mono bg-violet-500/10 border border-violet-500/30 text-violet-400 rounded-xl hover:bg-violet-500/20 transition-colors">
              Report Drift
            </button>
            {dMsg && <p className="mt-2 text-xs font-mono text-slate-400">{dMsg}</p>}
          </div>

          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["ID","Node","Severity","Summary","Status","Detected","Actions"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {drifts.map(d => (
                  <tr key={d.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                    <td className="px-3 py-2 text-slate-600">{d.id}</td>
                    <td className="px-3 py-2 text-slate-300 truncate">{d.node_id}</td>
                    <td className="px-3 py-2"><Badge v={d.severity} map={SEV_CLS} /></td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[150px]">{d.delta_summary || "—"}</td>
                    <td className="px-3 py-2">
                      <span className={`text-[10px] border rounded px-1 py-0.5 ${d.status === "open" ? "text-amber-400 bg-amber-500/10 border-amber-500/30" : "text-slate-600 bg-slate-500/10 border-slate-500/20"}`}>
                        {d.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{new Date(d.detected_at).toLocaleString()}</td>
                    <td className="px-3 py-2">
                      {d.status === "open" && (
                        <button onClick={() => ackDrift(d.id)} className="text-xs text-slate-300 hover:text-slate-300 font-mono">
                          Acknowledge
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!drifts.length && <tr><td colSpan={7} className="px-3 py-4 text-slate-400 text-center">No drift events</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Change Orders ────────────────────────────────────────────────────── */}
      {tab === "changes" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-sm font-semibold text-slate-200 mb-3">SCMF — Request Governed Change Order</div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <input value={coForm.node_id} onChange={e => setCoForm(f => ({ ...f, node_id: e.target.value }))}
                placeholder="node_id" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <input value={coForm.change_summary} onChange={e => setCoForm(f => ({ ...f, change_summary: e.target.value }))}
                placeholder="change summary" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <input value={coForm.requested_by} onChange={e => setCoForm(f => ({ ...f, requested_by: e.target.value }))}
                placeholder="requested_by" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
            </div>
            <button onClick={createOrder} className="px-4 py-2 text-xs font-mono bg-violet-500/10 border border-violet-500/30 text-violet-400 rounded-xl hover:bg-violet-500/20 transition-colors">
              Submit Change Request
            </button>
            {coMsg && <p className="mt-2 text-xs font-mono text-slate-400">{coMsg}</p>}
          </div>

          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["ID","Node","Summary","Requested By","Status","FCC Cmd","Requested","Actions"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {orders.map(o => (
                  <tr key={o.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                    <td className="px-3 py-2 text-slate-600">{o.id}</td>
                    <td className="px-3 py-2 text-slate-300 truncate">{o.node_id}</td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[120px]">{o.change_summary}</td>
                    <td className="px-3 py-2 text-slate-600">{o.requested_by}</td>
                    <td className="px-3 py-2"><Badge v={o.status} map={CO_STATUS} /></td>
                    <td className="px-3 py-2 text-slate-400 text-[9px] truncate max-w-[80px]">{o.fcc_command_id?.slice(-12) ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-600">{new Date(o.requested_at).toLocaleDateString()}</td>
                    <td className="px-3 py-2 flex gap-2">
                      {o.status === "pending" && <>
                        <button onClick={() => approveOrder(o.id)} className="text-[10px] text-emerald-500 hover:text-emerald-400 font-mono">Approve</button>
                        <button onClick={() => rejectOrder(o.id)} className="text-[10px] text-red-500 hover:text-red-400 font-mono">Reject</button>
                      </>}
                    </td>
                  </tr>
                ))}
                {!orders.length && <tr><td colSpan={8} className="px-3 py-4 text-slate-400 text-center">No change orders yet</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Audit ────────────────────────────────────────────────────────────── */}
      {tab === "audit" && (
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2a2a3a]">
            <div className="text-sm font-semibold text-slate-200">SCMI Tamper-Evident Audit Log (HMAC-SHA256)</div>
          </div>
          <table className="w-full text-xs font-mono">
            <thead><tr className="border-b border-[#2a2a3a]">
              {["ID","Action","Actor","Node","BaselineID","DriftID","ChangeID","HMAC","When"].map(h => (
                <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {audit.map(a => (
                <tr key={a.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                  <td className="px-3 py-2 text-slate-600">{a.id}</td>
                  <td className="px-3 py-2 text-slate-400">{a.action}</td>
                  <td className="px-3 py-2 text-slate-500">{a.actor}</td>
                  <td className="px-3 py-2 text-slate-600 truncate max-w-[60px]">{a.node_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{a.baseline_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{a.drift_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{a.change_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400 text-[9px] truncate max-w-[60px]">{a.hmac.slice(0, 12)}…</td>
                  <td className="px-3 py-2 text-slate-600">{new Date(a.created_at).toLocaleTimeString()}</td>
                </tr>
              ))}
              {!audit.length && <tr><td colSpan={9} className="px-3 py-4 text-slate-400 text-center">No audit entries yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
