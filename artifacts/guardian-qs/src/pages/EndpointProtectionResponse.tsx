/**
 * FAM-EPR — Endpoint Protection & Response Dashboard
 * GP-#2665–#2674 · GP-NP-173
 *
 * 15 behavioral anomaly patterns, EDR health scorecard,
 * quarantine actions, forensic timeline, live response sessions,
 * 10 threat-hunting queries, lateral movement detector.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_endpoints: number; online: number; quarantined: number; fleet_health_score: number; open_alerts: number; critical_alerts: number; anomaly_patterns: number; hunt_queries: number; }
interface EndpointRow { endpoint_id: string; hostname: string; os_type: string; status: string; health_score: number; asset_group: string | null; open_alerts: number; enrolled_at: string; }
interface AlertRow { alert_id: string; endpoint_id: string; pattern_name: string; tactic: string; severity: string; status: string; detected_at: string; mitre?: string; }
interface PatternRow { id: string; name: string; tactic: string; severity: string; description: string; mitre: string; }
interface HuntRow { id: string; name: string; platform: string; query_desc: string; severity: string; }
interface QlogRow { action_id: string; endpoint_id: string; action: string; reason: string | null; authorized_by: string | null; actioned_at: string; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
const SEV_STYLE: Record<string, string> = {
  Critical: "text-red-400 border-red-500/35", High: "text-orange-400 border-orange-500/30",
  Medium: "text-amber-400 border-amber-500/20", Low: "text-sky-400 border-sky-500/15",
};
const STATUS_STYLE: Record<string, string> = {
  online: "text-emerald-400 border-emerald-500/20", quarantined: "text-red-400 border-red-500/25",
  offline: "text-white/20 border-white/8", decommissioned: "text-white/10 border-white/5",
};
const ACT_STYLE: Record<string, string> = {
  isolate: "text-red-400 border-red-500/25", unisolate: "text-emerald-400 border-emerald-500/20",
  block_process: "text-orange-400 border-orange-500/20", kill_process: "text-orange-400 border-orange-500/15",
  delete_file: "text-amber-400 border-amber-500/20",
};

function HealthBar({ score }: { score: number }) {
  const color = score >= 80 ? "bg-emerald-500" : score >= 60 ? "bg-amber-500" : score >= 40 ? "bg-orange-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1 bg-white/8 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className={`text-[9px] font-bold font-mono w-6 text-right ${color.replace("bg-","text-")}`}>{score}</span>
    </div>
  );
}

export default function EndpointProtectionResponse() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [endpoints, setEndpoints] = useState<EndpointRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [patterns, setPatterns] = useState<PatternRow[]>([]);
  const [hunts, setHunts] = useState<HuntRow[]>([]);
  const [quarantine, setQuarantine] = useState<QlogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"endpoints"|"alerts"|"patterns"|"hunts"|"quarantine">("endpoints");

  // Endpoint form
  const [epForm, setEpForm] = useState({ hostname: "", os_type: "windows", asset_group: "", owner: "", ip_address: "" });
  const [epResult, setEpResult] = useState<string | null>(null);

  // Alert form
  const [altForm, setAltForm] = useState({ endpoint_id: "", pattern_id: "", process_name: "" });
  const [altResult, setAltResult] = useState<{ severity?: string; mitre?: string; health_penalty?: number } | null>(null);

  // Quarantine form
  const [quaForm, setQuaForm] = useState({ endpoint_id: "", action: "isolate", reason: "", authorized_by: "" });
  const [quaResult, setQuaResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, epd, ald, pd, hd, qd] = await Promise.all([
        fetch(`${BASE}/epr/stats`).then(r => r.json()),
        fetch(`${BASE}/epr/endpoints?limit=15`).then(r => r.json()),
        fetch(`${BASE}/epr/alerts?status=open&limit=20`).then(r => r.json()),
        fetch(`${BASE}/epr/patterns`).then(r => r.json()),
        fetch(`${BASE}/epr/hunts`).then(r => r.json()),
        fetch(`${BASE}/epr/quarantine`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setEndpoints((epd.endpoints ?? []) as EndpointRow[]);
      setAlerts((ald.alerts ?? []) as AlertRow[]);
      setPatterns((pd.patterns ?? []) as PatternRow[]);
      setHunts((hd.hunts ?? []) as HuntRow[]);
      setQuarantine((qd.actions ?? []) as QlogRow[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function enrollEndpoint() {
    if (!epForm.hostname) return;
    const r = await fetch(`${BASE}/epr/endpoints`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(epForm),
    }).then(d => d.json()) as { endpoint_id?: string };
    setEpResult(`Enrolled: ${r.endpoint_id}`);
    await load();
  }

  async function raiseAlert() {
    if (!altForm.endpoint_id || !altForm.pattern_id) return;
    const r = await fetch(`${BASE}/epr/alerts`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(altForm),
    }).then(d => d.json());
    setAltResult(r as { severity?: string; mitre?: string; health_penalty?: number });
    await load();
  }

  async function doQuarantine() {
    if (!quaForm.endpoint_id) return;
    const r = await fetch(`${BASE}/epr/quarantine`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(quaForm),
    }).then(d => d.json()) as { action_id?: string };
    setQuaResult(`Action: ${r.action_id}`);
    await load();
  }

  const TABS = ["endpoints","alerts","patterns","hunts","quarantine"] as const;
  const OS_TYPES = ["windows","linux","macos","ios","android"] as const;
  const ACTIONS = ["isolate","unisolate","block_process","kill_process","delete_file"] as const;

  const fleetColor = stats ? (stats.fleet_health_score >= 80 ? "text-emerald-400" : stats.fleet_health_score >= 60 ? "text-amber-400" : "text-red-400") : "text-white/20";

  return (
    <>
      <SiteMeta title="Endpoint Protection & Response · GP" description="FAM-EPR — 15 behavioral anomaly patterns, EDR health scorecard, quarantine, forensic timeline, live response, threat hunting. NIST SI-3/IR-4, CMMC SI.1.210." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-EPR · GP-#2665–#2674 · GP-NP-173</p>
          <h1 className="text-2xl font-bold">Endpoint Protection & Response</h1>
          <p className="text-white/40 text-sm mt-1">15 behavioral anomaly patterns · EDR health scorecard · Quarantine log · Forensic timeline · Live response · 10 hunt queries · Lateral movement · NIST SP 800-53 SI-3/IR-4 · CMMC SI.1.210 · CIS Controls v8 #10 #13</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-emerald-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading endpoint posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mb-8">
                {[
                  { label: "Endpoints",       value: stats.total_endpoints,       color: "text-white/40" },
                  { label: "Online",          value: stats.online,                color: "text-emerald-400" },
                  { label: "Quarantined",     value: stats.quarantined,           color: stats.quarantined > 0 ? "text-red-400" : "text-white/20" },
                  { label: "Fleet Health",    value: `${stats.fleet_health_score}/100`, color: fleetColor },
                  { label: "Open Alerts",     value: stats.open_alerts,           color: stats.open_alerts > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Critical Alerts", value: stats.critical_alerts,       color: stats.critical_alerts > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Det. Patterns",   value: stats.anomaly_patterns,      color: "text-white/30" },
                  { label: "Hunt Queries",    value: stats.hunt_queries,          color: "text-white/30" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-emerald-400 text-emerald-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Endpoints */}
            {tab === "endpoints" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EPRA · Endpoint Registry — {endpoints.length} endpoints</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Enroll Endpoint (EPRA)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={epForm.hostname} onChange={e => setEpForm(p => ({ ...p, hostname: e.target.value }))}
                      placeholder="Hostname" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400" />
                    <select value={epForm.os_type} onChange={e => setEpForm(p => ({ ...p, os_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {OS_TYPES.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                    <input type="text" value={epForm.asset_group} onChange={e => setEpForm(p => ({ ...p, asset_group: e.target.value }))}
                      placeholder="Asset group (Workstations, Servers…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={epForm.owner} onChange={e => setEpForm(p => ({ ...p, owner: e.target.value }))}
                      placeholder="Owner" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={epForm.ip_address} onChange={e => setEpForm(p => ({ ...p, ip_address: e.target.value }))}
                      placeholder="IP address" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={enrollEndpoint} disabled={!epForm.hostname}
                      className="py-2 px-5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50">
                      Enroll (EPRA) — CIS Controls v8 #1
                    </button>
                    {epResult && <p className="text-xs text-emerald-400 font-mono">{epResult}</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  {endpoints.map(ep => (
                    <div key={ep.endpoint_id} className={`border rounded-xl p-4 ${ep.status === "quarantined" ? "border-red-500/25" : ep.health_score < 60 ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${STATUS_STYLE[ep.status] ?? "border-white/8 text-white/20"}`}>{ep.status}</span>
                        <span className="text-[9px] font-mono text-white/20">{ep.os_type}</span>
                        {ep.asset_group && <span className="text-[9px] text-white/20 font-mono">{ep.asset_group}</span>}
                        {Number(ep.open_alerts) > 0 && <span className="text-[9px] font-mono text-orange-400 ml-1">{ep.open_alerts} open alert{Number(ep.open_alerts) !== 1 ? "s" : ""}</span>}
                        <span className="text-[9px] text-white/10 ml-auto font-mono">{fmt(ep.enrolled_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60 mb-1.5">{ep.hostname}</p>
                      <HealthBar score={ep.health_score} />
                    </div>
                  ))}
                  {endpoints.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No endpoints enrolled. Enroll your first endpoint above.</div>}
                </div>
              </div>
            )}

            {/* Alerts */}
            {tab === "alerts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EPRB · Process Anomaly Detector — {alerts.length} open alerts</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Raise Alert (EPRB)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={altForm.endpoint_id} onChange={e => setAltForm(p => ({ ...p, endpoint_id: e.target.value }))}
                      placeholder="Endpoint ID (EP-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400" />
                    <select value={altForm.pattern_id} onChange={e => setAltForm(p => ({ ...p, pattern_id: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select anomaly pattern…</option>
                      {patterns.map(p => <option key={p.id} value={p.id}>{p.id} — {p.name}</option>)}
                    </select>
                    <input type="text" value={altForm.process_name} onChange={e => setAltForm(p => ({ ...p, process_name: e.target.value }))}
                      placeholder="Process name (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={raiseAlert} disabled={!altForm.endpoint_id || !altForm.pattern_id}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                    Raise Alert (EPRB) — NIST IR-4
                  </button>
                  {altResult?.severity && (
                    <div className={`border rounded-lg p-2 flex items-center gap-3 ${SEV_STYLE[altResult.severity ?? ""] ?? "border-white/8"}`}>
                      <span className={`text-[9px] font-mono font-bold ${SEV_STYLE[altResult.severity]?.split(" ")[0] ?? ""}`}>{altResult.severity}</span>
                      <span className="text-[9px] font-mono text-white/20">{altResult.mitre}</span>
                      <span className="text-[9px] font-mono text-orange-400 ml-auto">−{altResult.health_penalty} health</span>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  {alerts.map(a => (
                    <div key={a.alert_id} className={`border rounded-xl p-4 ${a.severity === "Critical" ? "border-red-500/30" : a.severity === "High" ? "border-orange-500/20" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[a.severity] ?? ""}`}>{a.severity}</span>
                        <span className="text-[9px] font-mono text-white/20">{a.tactic}</span>
                        <span className="text-[9px] text-white/10 ml-auto font-mono">{fmt(a.detected_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{a.pattern_name}</p>
                      <p className="text-[9px] text-white/20 font-mono">{a.endpoint_id}</p>
                    </div>
                  ))}
                  {alerts.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No open alerts. System clean.</div>}
                </div>
              </div>
            )}

            {/* Patterns */}
            {tab === "patterns" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EPRB · Behavioral Anomaly Detection Library — {patterns.length} patterns</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {patterns.map(p => (
                    <div key={p.id} className={`border rounded-xl p-4 ${p.severity === "Critical" ? "border-red-500/20" : p.severity === "High" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{p.id}</span>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[p.severity] ?? ""}`}>{p.severity}</span>
                        <span className="text-[9px] font-mono text-white/15 ml-auto">{p.mitre}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/50 mb-0.5">{p.name}</p>
                      <p className="text-[9px] text-white/20 font-mono">{p.tactic}</p>
                      <p className="text-[8px] text-white/15 mt-1">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Hunts */}
            {tab === "hunts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EPRG · Threat Hunting Query Vault — {hunts.length} seeded queries</p>
                <div className="space-y-2">
                  {hunts.map(h => (
                    <div key={h.id} className={`border rounded-xl p-4 ${h.severity === "Critical" ? "border-red-500/20" : h.severity === "High" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{h.id}</span>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[h.severity] ?? ""}`}>{h.severity}</span>
                        <span className="text-[9px] font-mono text-sky-400/40 border border-sky-500/15 px-1 py-0.5 rounded">{h.platform}</span>
                        <span className="text-xs font-semibold text-white/50 ml-2">{h.name}</span>
                      </div>
                      <code className="text-[8px] text-white/25 font-mono leading-relaxed block mt-1 bg-white/3 px-2 py-1 rounded">{h.query_desc}</code>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quarantine */}
            {tab === "quarantine" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EPRC · Quarantine Action Log — {quarantine.length} actions</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Quarantine Action (EPRC)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={quaForm.endpoint_id} onChange={e => setQuaForm(p => ({ ...p, endpoint_id: e.target.value }))}
                      placeholder="Endpoint ID (EP-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <select value={quaForm.action} onChange={e => setQuaForm(p => ({ ...p, action: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ACTIONS.map(a => <option key={a} value={a}>{a.replace("_"," ")}</option>)}
                    </select>
                    <input type="text" value={quaForm.authorized_by} onChange={e => setQuaForm(p => ({ ...p, authorized_by: e.target.value }))}
                      placeholder="Authorized by (CISO, SOC-lead…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={quaForm.reason} onChange={e => setQuaForm(p => ({ ...p, reason: e.target.value }))}
                      placeholder="Reason / incident ref" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={doQuarantine} disabled={!quaForm.endpoint_id}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                    Execute Action (EPRC) — NIST IR-4 (Incident Handling)
                  </button>
                  {quaResult && <p className="text-xs text-emerald-400 font-mono">{quaResult}</p>}
                </div>
                <div className="space-y-2">
                  {quarantine.map(q => (
                    <div key={q.action_id} className={`border rounded-xl p-4 flex items-start gap-3 ${q.action === "isolate" ? "border-red-500/20" : "border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${ACT_STYLE[q.action] ?? "border-white/8 text-white/20"}`}>{q.action.replace("_"," ")}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(q.actioned_at)}</span>
                        </div>
                        <p className="text-[10px] text-white/40 font-mono">{q.endpoint_id}</p>
                        {q.reason && <p className="text-[9px] text-white/20">{q.reason}</p>}
                      </div>
                      {q.authorized_by && <span className="text-[9px] font-mono text-white/15 shrink-0">by {q.authorized_by}</span>}
                    </div>
                  ))}
                  {quarantine.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No quarantine actions yet.</div>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-EPR Invention Manifest · GP-NP-173</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["EPRA","GP-#2665","Endpoint Registry — device catalog + health score 0–100"],
                  ["EPRB","GP-#2666","Process Anomaly Detector — 15 behavioral patterns + MITRE ATT&CK tags"],
                  ["EPRC","GP-#2667","Quarantine Action Log — isolate/unisolate/kill/block + CRTA receipt NIST IR-4"],
                  ["EPRD","GP-#2668","Forensic Timeline Builder — ordered event chain (process/network/file/registry)"],
                  ["EPRE","GP-#2669","Live Response Session Manager — remote shell session log + CRTA seal"],
                  ["EPRF","GP-#2670","Endpoint Health Scorecard — 0–100 composite, degrades on each alert"],
                  ["EPRG","GP-#2671","Threat Hunting Query Vault — 10 seeded SIGMA-style EDR hunt queries"],
                  ["EPRH","GP-#2672","Endpoint Group Policy Tracker — policy assignment (av/edr/firewall/patch/dlp)"],
                  ["EPRI","GP-#2673","Lateral Movement Detector — east-west hop chain (SMB/WMI/RDP/pass-hash)"],
                  ["EPRJ","GP-#2674","Endpoint Evidence Bundle — CRTA-sealed full EDR compliance pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-emerald-400/60 w-10 shrink-0">{id}</span>
                    <span className="text-white/20 font-mono w-16 shrink-0">{gp}</span>
                    <span className="text-white/40">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
