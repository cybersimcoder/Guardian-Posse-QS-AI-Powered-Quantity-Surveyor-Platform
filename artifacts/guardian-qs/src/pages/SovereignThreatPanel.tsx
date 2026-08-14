/**
 * FAM-STA — Sovereign Threat Analytics Panel
 * GP-#2160–#2169 · GP-NP-127
 *
 * Hub-level threat intelligence console that aggregates signals from all five
 * Hub→Pi sovereignty layers (PIA · HTA · FCC · HNC · PQR), correlates them
 * into composite events, ingests STIX 2.1 feeds, dispatches FCC-bridged
 * response actions, and exports CRTA-sealed posture attestations.
 *
 * Tabs: Signal Feed · Correlations · Response · STIX Feed · Posture · Audit
 *
 * Regulatory: NIST IR-4/IR-6/SI-4/SI-7/AU-12 · CMMC IR.L2 · NERC CIP-007-6
 *             IEC 62443 SR 6.1/6.2 · EO 14028 §7
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface ThreatSignal {
  id: number; layer: string; source_node: string; signal_type: string;
  severity: string; stix_ref: string | null; baseline_delta: number;
  correlated_id: number | null; created_at: string;
}
interface Correlation {
  id: number; title: string; severity: string; layers: string[];
  node_count: number; tactic: string | null; ai_class: string | null;
  ai_confidence: number; status: string; crta_hash: string | null;
  created_at: string; resolved_at: string | null;
}
interface ResponseAction {
  id: number; correlation_id: number | null; action_type: string;
  target_node: string; target_layer: string; status: string;
  fcc_command_id: string | null; moc_ticket_id: string | null;
  actor: string; result_note: string | null; dispatched_at: string;
}
interface StixIndicator {
  id: number; stix_id: string; indicator_type: string; confidence: number;
  kill_chain: string[]; valid_from: string; valid_until: string | null;
  source_feed: string | null; match_count: number; created_at: string;
}
interface Posture {
  grade: string; score: number;
  open_correlations: number; critical_active: number;
  stix_indicators: number; pending_actions: number; signals_24h: number;
  crta_hash: string; regulations: Record<string, string>;
}
interface AuditEntry {
  id: number; action: string; actor: string; correlation_id: number | null;
  signal_id: number | null; details: Record<string, unknown>; hmac: string; created_at: string;
}

type Tab = "signals" | "correlations" | "response" | "stix" | "posture" | "audit";

const LAYER_COLORS: Record<string, string> = {
  pia: "text-indigo-400 bg-indigo-500/10 border-indigo-500/30",
  hta: "text-blue-400 bg-blue-500/10 border-blue-500/30",
  fcc: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
  hnc: "text-teal-400 bg-teal-500/10 border-teal-500/30",
  pqr: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  external: "text-orange-400 bg-orange-500/10 border-orange-500/30",
};

const SEV_COLORS: Record<string, string> = {
  info: "text-slate-400 bg-slate-500/10 border-slate-500/20",
  low: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
  medium: "text-amber-400 bg-amber-500/10 border-amber-500/30",
  high: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  critical: "text-red-400 bg-red-500/10 border-red-500/30",
};

const GRADE_COLORS: Record<string, string> = {
  A: "text-emerald-400", B: "text-green-400", C: "text-amber-400",
  D: "text-orange-400", E: "text-red-400", F: "text-red-600",
};

function Badge({ v, cls }: { v: string; cls?: string }) {
  const c = cls ?? SEV_COLORS[v] ?? "text-slate-400 bg-slate-500/10 border-slate-500/20";
  return (
    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${c}`}>{v}</span>
  );
}

function fmtDelta(d: number) {
  if (d > 2) return <span className="text-red-400 text-[10px]">↑{d.toFixed(1)}×</span>;
  if (d < -1) return <span className="text-slate-500 text-[10px]">↓</span>;
  return <span className="text-slate-600 text-[10px]">—</span>;
}

export default function SovereignThreatPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [tab, setTab] = useState<Tab>("posture");

  const [signals, setSignals] = useState<ThreatSignal[]>([]);
  const [correlations, setCorrelations] = useState<Correlation[]>([]);
  const [actions, setActions] = useState<ResponseAction[]>([]);
  const [stix, setStix] = useState<StixIndicator[]>([]);
  const [posture, setPosture] = useState<Posture | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signal ingest form
  const [sigForm, setSigForm] = useState({ layer: "pia", source_node: "", signal_type: "", severity: "medium" });
  const [sigMsg, setSigMsg] = useState<string | null>(null);

  // Response dispatch form
  const [actForm, setActForm] = useState({ correlation_id: "", action_type: "alert", target_node: "", target_layer: "pia" });
  const [actMsg, setActMsg] = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, init?: RequestInit) => hubFetch(url, init ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadAll = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [sR, cR, aR, stR, pR, auR] = await Promise.all([
        doFetch(`${API}api/sta/signals`),
        doFetch(`${API}api/sta/correlations`),
        doFetch(`${API}api/sta/response/actions`),
        doFetch(`${API}api/sta/feed/indicators`),
        doFetch(`${API}api/sta/posture`),
        doFetch(`${API}api/sta/audit`),
      ]);
      if (sR.ok)  setSignals((await sR.json() as { signals: ThreatSignal[] }).signals);
      if (cR.ok)  setCorrelations((await cR.json() as { correlations: Correlation[] }).correlations);
      if (aR.ok)  setActions((await aR.json() as { actions: ResponseAction[] }).actions);
      if (stR.ok) setStix((await stR.json() as { indicators: StixIndicator[] }).indicators);
      if (pR.ok)  setPosture(await pR.json() as Posture);
      if (auR.ok) setAudit((await auR.json() as { audit: AuditEntry[] }).audit);
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, [doFetch]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const runCorrelation = async () => {
    const r = await doFetch(`${API}api/sta/correlate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ window_minutes: 60 }) });
    if (r.ok) { await loadAll(); }
  };

  const resolveCorr = async (id: number) => {
    await doFetch(`${API}api/sta/correlations/${id}/resolve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note: "resolved from panel" }) });
    await loadAll();
  };

  const submitSignal = async () => {
    if (!sigForm.source_node || !sigForm.signal_type) { setSigMsg("source_node and signal_type required"); return; }
    const r = await doFetch(`${API}api/sta/signal`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sigForm) });
    const d = await r.json() as Record<string, unknown>;
    setSigMsg(r.ok ? `Signal #${String(d["signal_id"])} ingested · Δbaseline ${Number(d["baseline_delta"]).toFixed(2)}` : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const submitAction = async () => {
    if (!actForm.target_node) { setActMsg("target_node required"); return; }
    const body = { ...actForm, correlation_id: actForm.correlation_id ? Number(actForm.correlation_id) : undefined };
    const r = await doFetch(`${API}api/sta/response/dispatch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json() as Record<string, unknown>;
    setActMsg(r.ok ? `Action dispatched · FCC: ${String(d["fcc_command_id"])}` : String(d["error"]));
    if (r.ok) await loadAll();
  };

  const TABS: { id: Tab; label: string; badge?: number }[] = [
    { id: "posture",      label: "Posture" },
    { id: "signals",      label: "Signal Feed",   badge: signals.length },
    { id: "correlations", label: "Correlations",  badge: correlations.filter(c => c.status !== "resolved").length },
    { id: "response",     label: "Response",      badge: actions.filter(a => a.status === "pending").length },
    { id: "stix",         label: "STIX Feed",     badge: stix.length },
    { id: "audit",        label: "Audit" },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Sovereign Threat Analytics"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Threat Analytics Summary", rows: [
            { label: "Threat Signals", value: (signals ?? []).length },
            { label: "Correlations", value: (correlations ?? []).length },
            { label: "Response Actions", value: (actions ?? []).length },
            { label: "STIX Objects", value: (stix ?? []).length },
            { label: "Audit Entries", value: (audit ?? []).length },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Actions", rows: [
            { label: "Signal Msg", value: sigMsg ?? "—" },
            { label: "Action Msg", value: actMsg ?? "—" },
          ]},
        ]}
      />

      {/* Header */}
      <div className="mb-7">
        <div className="flex items-center gap-2 mb-2">
          <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-[10px] font-mono text-red-400 tracking-widest uppercase">
            Sovereign Threat Analytics · FAM-STA · GP-#2160–#2169 · GP-NP-127
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-2">Threat Analytics</h1>
        <p className="text-base text-slate-200 font-medium max-w-2xl mb-2">
          Know about threats across your Pi fleet before they become incidents.
        </p>
        <p className="text-sm text-slate-400 max-w-2xl mb-4 leading-relaxed">
          Most organizations find out about threats from breach notifications — after the damage is done.
          This panel aggregates signals from all five sovereignty layers in real time, correlates them
          into composite events, and dispatches FCC-bridged responses before a threat can move laterally.
          Every posture snapshot is CRTA-sealed so you can prove your security posture at any point in time.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "NIST IR-4",         color: "red" },
            { label: "NIST SI-4",         color: "red" },
            { label: "CMMC IR.L2-3.6.1",  color: "orange" },
            { label: "NERC CIP-007-6",    color: "amber" },
            { label: "IEC 62443 SR 6.2",  color: "slate" },
            { label: "EO 14028 §7",       color: "slate" },
          ].map(r => (
            <span key={r.label}
              className={`text-[10px] font-mono px-2 py-0.5 rounded border
                ${r.color === "red"    ? "bg-red-500/10 border-red-500/30 text-red-300"
                : r.color === "orange" ? "bg-orange-500/10 border-orange-500/30 text-orange-300"
                : r.color === "amber"  ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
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
              ${tab === t.id ? "bg-[#161620] text-white border-b-2 border-red-500" : "text-slate-400 hover:text-slate-200 hover:bg-[#12121c]"}`}>
            {t.label}
            {t.badge !== undefined && t.badge > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9px] bg-red-500/20 text-red-300 border border-red-500/40">{t.badge}</span>
            )}
          </button>
        ))}
        <button onClick={loadAll} disabled={loading}
          className="ml-auto flex items-center gap-1.5 px-3 py-2 text-xs text-slate-400 hover:text-slate-200 transition-colors disabled:opacity-40">
          {loading ? "Loading…" : "↺ Refresh"}
        </button>
      </div>

      {error && <div className="mb-4 px-4 py-2 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono">{error}</div>}

      {/* ── Posture Tab ─────────────────────────────────────────────────────── */}
      {tab === "posture" && (
        <div className="space-y-5">
          {posture ? (
            <>
              {/* Grade card */}
              <div className="bg-[#161620] border border-[#2a2a3a] rounded-2xl p-6 flex items-center gap-8">
                <div className="text-center">
                  <div className={`text-7xl font-black font-mono ${GRADE_COLORS[posture.grade] ?? "text-slate-400"}`}>
                    {posture.grade}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 font-mono">Posture Score</div>
                  <div className={`text-2xl font-bold font-mono mt-1 ${GRADE_COLORS[posture.grade]}`}>
                    {posture.score}/100
                  </div>
                </div>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {[
                    { label: "Open Correlations",   v: posture.open_correlations,  warn: posture.open_correlations > 0 },
                    { label: "Critical Active",      v: posture.critical_active,    warn: posture.critical_active > 0 },
                    { label: "Pending Actions",      v: posture.pending_actions,    warn: posture.pending_actions > 0 },
                    { label: "STIX Indicators",      v: posture.stix_indicators,    warn: false },
                    { label: "Signals (24h)",         v: posture.signals_24h,        warn: false },
                    { label: "Chain Layers",          v: 5,                          warn: false },
                  ].map(m => (
                    <div key={m.label} className="bg-[#0e0e18] rounded-xl p-3 border border-[#2a2a3a]">
                      <div className={`text-xl font-bold font-mono ${m.warn ? "text-red-400" : "text-slate-200"}`}>{m.v}</div>
                      <div className="text-[10px] text-slate-600">{m.label}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Regulatory mapping */}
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

              {/* CRTA seal */}
              <div className="bg-[#0e0e18] border border-[#2a2a3a] rounded-xl p-3">
                <div className="text-[10px] font-mono text-slate-400 mb-1">STAI CRTA Posture Seal</div>
                <div className="text-[10px] font-mono text-slate-600 break-all">{posture.crta_hash}</div>
              </div>

              {/* Run correlation */}
              <button onClick={runCorrelation} className="px-4 py-2 text-xs font-mono bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl hover:bg-red-500/20 transition-colors">
                ▶ Run Correlation Engine (STAC)
              </button>
            </>
          ) : (
            <div className="text-slate-600 text-sm font-mono">Loading posture…</div>
          )}
        </div>
      )}

      {/* ── Signal Feed Tab ─────────────────────────────────────────────────── */}
      {tab === "signals" && (
        <div className="space-y-4">
          {/* Ingest form */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-sm font-semibold text-slate-200 mb-3">STAA — Ingest Signal</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
              <select value={sigForm.layer} onChange={e => setSigForm(f => ({ ...f, layer: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["pia","hta","fcc","hnc","pqr","external"].map(l => <option key={l}>{l}</option>)}
              </select>
              <input value={sigForm.source_node} onChange={e => setSigForm(f => ({ ...f, source_node: e.target.value }))}
                placeholder="source_node" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <input value={sigForm.signal_type} onChange={e => setSigForm(f => ({ ...f, signal_type: e.target.value }))}
                placeholder="signal_type" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <select value={sigForm.severity} onChange={e => setSigForm(f => ({ ...f, severity: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["info","low","medium","high","critical"].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <button onClick={submitSignal} className="px-4 py-2 text-xs font-mono bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl hover:bg-red-500/20 transition-colors">
              Ingest Signal
            </button>
            {sigMsg && <p className="mt-2 text-xs font-mono text-slate-400">{sigMsg}</p>}
          </div>

          {/* Signal list */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["ID","Layer","Node","Type","Severity","Δbaseline","STIX","Corr","When"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {signals.map(s => (
                  <tr key={s.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                    <td className="px-3 py-2 text-slate-600">{s.id}</td>
                    <td className="px-3 py-2"><Badge v={s.layer} cls={LAYER_COLORS[s.layer]} /></td>
                    <td className="px-3 py-2 text-slate-400 max-w-[120px] truncate">{s.source_node}</td>
                    <td className="px-3 py-2 text-slate-400">{s.signal_type}</td>
                    <td className="px-3 py-2"><Badge v={s.severity} /></td>
                    <td className="px-3 py-2">{fmtDelta(s.baseline_delta)}</td>
                    <td className="px-3 py-2 text-slate-400">{s.stix_ref ? "✓" : "—"}</td>
                    <td className="px-3 py-2 text-slate-400">{s.correlated_id ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-600">{new Date(s.created_at).toLocaleTimeString()}</td>
                  </tr>
                ))}
                {!signals.length && <tr><td colSpan={9} className="px-3 py-4 text-slate-400 text-center">No signals yet</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Correlations Tab ────────────────────────────────────────────────── */}
      {tab === "correlations" && (
        <div className="space-y-4">
          <button onClick={runCorrelation} className="px-4 py-2 text-xs font-mono bg-[#161620] border border-[#2a2a3a] text-slate-400 rounded-xl hover:border-slate-500 transition-colors">
            ▶ Run Correlation Engine (STAC / STAD)
          </button>
          <div className="space-y-3">
            {correlations.map(c => (
              <div key={c.id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-sm font-semibold text-slate-200">{c.title}</span>
                  <Badge v={c.severity} />
                  <Badge v={c.status} cls={c.status === "resolved" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" : "text-slate-400 bg-slate-500/10 border-slate-500/20"} />
                  {c.tactic && <span className="text-[10px] font-mono text-slate-600">{c.tactic}</span>}
                </div>
                <div className="flex flex-wrap gap-1 text-[10px] font-mono text-slate-600 mb-2">
                  {(c.layers ?? []).map((l: string) => <Badge key={l} v={l} cls={LAYER_COLORS[l]} />)}
                  <span>{c.node_count} node{c.node_count !== 1 ? "s" : ""}</span>
                  <span>{new Date(c.created_at).toLocaleString()}</span>
                </div>
                {c.crta_hash && <div className="text-[9px] font-mono text-slate-400 truncate mb-1">CRTA: {c.crta_hash}</div>}
                {c.status !== "resolved" && (
                  <button onClick={() => resolveCorr(c.id)} className="text-[10px] font-mono text-emerald-500 hover:text-emerald-400">
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
            {!correlations.length && <div className="text-slate-400 text-sm font-mono py-4">No correlations yet — run the correlation engine above.</div>}
          </div>
        </div>
      )}

      {/* ── Response Tab ────────────────────────────────────────────────────── */}
      {tab === "response" && (
        <div className="space-y-4">
          {/* Dispatch form */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-sm font-semibold text-slate-200 mb-3">STAH — Dispatch Response Action</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
              <input value={actForm.correlation_id} onChange={e => setActForm(f => ({ ...f, correlation_id: e.target.value }))}
                placeholder="correlation_id (optional)" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <select value={actForm.action_type} onChange={e => setActForm(f => ({ ...f, action_type: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["isolate","revoke","alert","escalate","patch","quarantine"].map(a => <option key={a}>{a}</option>)}
              </select>
              <input value={actForm.target_node} onChange={e => setActForm(f => ({ ...f, target_node: e.target.value }))}
                placeholder="target_node" className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300" />
              <select value={actForm.target_layer} onChange={e => setActForm(f => ({ ...f, target_layer: e.target.value }))}
                className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-slate-300">
                {["pia","hta","fcc","hnc","pqr"].map(l => <option key={l}>{l}</option>)}
              </select>
            </div>
            <button onClick={submitAction} className="px-4 py-2 text-xs font-mono bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl hover:bg-red-500/20 transition-colors">
              Dispatch via FCC
            </button>
            {actMsg && <p className="mt-2 text-xs font-mono text-slate-400">{actMsg}</p>}
          </div>

          {/* Action list */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["ID","Action","Node","Layer","Status","FCC Cmd","Actor","When"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {actions.map(a => (
                  <tr key={a.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                    <td className="px-3 py-2 text-slate-600">{a.id}</td>
                    <td className="px-3 py-2"><Badge v={a.action_type} cls="text-orange-400 bg-orange-500/10 border-orange-500/30" /></td>
                    <td className="px-3 py-2 text-slate-400 truncate max-w-[100px]">{a.target_node}</td>
                    <td className="px-3 py-2"><Badge v={a.target_layer} cls={LAYER_COLORS[a.target_layer] ?? ""} /></td>
                    <td className="px-3 py-2"><Badge v={a.status} /></td>
                    <td className="px-3 py-2 text-slate-600 text-[9px] truncate max-w-[120px]">{a.fcc_command_id ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-600">{a.actor}</td>
                    <td className="px-3 py-2 text-slate-600">{new Date(a.dispatched_at).toLocaleTimeString()}</td>
                  </tr>
                ))}
                {!actions.length && <tr><td colSpan={8} className="px-3 py-4 text-slate-400 text-center">No response actions yet</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── STIX Feed Tab ───────────────────────────────────────────────────── */}
      {tab === "stix" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-sm font-semibold text-slate-200 mb-2">STAF — Active STIX 2.1 Indicators</div>
            <p className="text-xs text-slate-300">To ingest: POST /api/sta/feed/ingest with a STIX 2.1 bundle JSON body.</p>
          </div>
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
            <table className="w-full text-xs font-mono">
              <thead><tr className="border-b border-[#2a2a3a]">
                {["Type","Confidence","Kill Chain","Matches","Valid Until","Feed"].map(h => (
                  <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {stix.map(s => (
                  <tr key={s.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                    <td className="px-3 py-2"><Badge v={s.indicator_type} cls="text-orange-400 bg-orange-500/10 border-orange-500/30" /></td>
                    <td className="px-3 py-2 text-slate-400">{s.confidence}%</td>
                    <td className="px-3 py-2 text-slate-600">{(s.kill_chain ?? []).join(", ") || "—"}</td>
                    <td className="px-3 py-2 text-slate-300 font-bold">{s.match_count}</td>
                    <td className="px-3 py-2 text-slate-600">{s.valid_until ? new Date(s.valid_until).toLocaleDateString() : "∞"}</td>
                    <td className="px-3 py-2 text-slate-400">{s.source_feed ?? "—"}</td>
                  </tr>
                ))}
                {!stix.length && <tr><td colSpan={6} className="px-3 py-4 text-slate-400 text-center">No active STIX indicators</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Audit Tab ───────────────────────────────────────────────────────── */}
      {tab === "audit" && (
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#2a2a3a]">
            <div className="text-sm font-semibold text-slate-200">STAI Tamper-Evident Audit Log (HMAC-SHA256)</div>
          </div>
          <table className="w-full text-xs font-mono">
            <thead><tr className="border-b border-[#2a2a3a]">
              {["ID","Action","Actor","CorrID","SigID","HMAC","When"].map(h => (
                <th key={h} className="text-left px-3 py-2 text-slate-600 font-medium">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {audit.map(a => (
                <tr key={a.id} className="border-b border-[#1a1a28] hover:bg-[#0e0e18]/50">
                  <td className="px-3 py-2 text-slate-600">{a.id}</td>
                  <td className="px-3 py-2 text-slate-400">{a.action}</td>
                  <td className="px-3 py-2 text-slate-500">{a.actor}</td>
                  <td className="px-3 py-2 text-slate-400">{a.correlation_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{a.signal_id ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400 text-[9px] font-mono truncate max-w-[80px]">{a.hmac.slice(0, 12)}…</td>
                  <td className="px-3 py-2 text-slate-600">{new Date(a.created_at).toLocaleTimeString()}</td>
                </tr>
              ))}
              {!audit.length && <tr><td colSpan={7} className="px-3 py-4 text-slate-400 text-center">No audit entries yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
