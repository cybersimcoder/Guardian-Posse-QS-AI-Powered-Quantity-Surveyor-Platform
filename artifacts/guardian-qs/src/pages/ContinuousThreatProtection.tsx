/**
 * FAM-CTP — Continuous Threat Protection Dashboard
 * GP-#2575–#2584 · GP-NP-164
 *
 * Endpoint telemetry, behavioral anomaly detection, threat hunting,
 * IoC correlation, intel feeds, alert dedup, auto-containment, forensics,
 * dwell-time tracking, full evidence bundle.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Event {
  event_id: string; endpoint_id: string; hostname: string | null; event_type: string;
  behavioral_match: string | null; severity: string; is_alert: boolean; suppressed: boolean;
  received_at: string;
}
interface IoC { ioc_id: string; ioc_type: string; value: string; threat_name: string | null; severity: string; hit_count: number; }
interface Hunt { hunt_id: string; name: string; tactic: string | null; status: string; findings: number; analyst: string | null; created_at: string; }
interface ContainmentAction { action_id: string; endpoint_id: string; hostname: string | null; action_type: string; status: string; executed_at: string; }
interface Stats {
  total_events: number; active_alerts: number; critical_events: number;
  active_iocs: number; containment_actions: number; avg_dwell_hours: number;
}
interface BehavioralPattern { id: string; name: string; severity: string; indicators: string[]; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const SEV_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30 bg-red-500/5",
  high:     "text-orange-400 border-orange-500/30",
  medium:   "text-amber-400 border-amber-500/30",
  low:      "text-emerald-400 border-emerald-500/20",
  info:     "text-white/25 border-white/10",
};

export default function ContinuousThreatProtection() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [alerts, setAlerts] = useState<Event[]>([]);
  const [iocs, setIocs] = useState<IoC[]>([]);
  const [hunts, setHunts] = useState<Hunt[]>([]);
  const [containment, setContainment] = useState<ContainmentAction[]>([]);
  const [patterns, setPatterns] = useState<BehavioralPattern[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"alerts"|"iocs"|"hunts"|"containment"|"tools">("alerts");

  // Telemetry form
  const [telForm, setTelForm] = useState({ endpoint_id: "", hostname: "", event_type: "process", raw_data: "" });
  const [telResult, setTelResult] = useState<{ severity?: string; is_alert?: boolean; behavioral_match?: { name?: string } | null; suppressed?: boolean } | null>(null);

  // IoC form
  const [iocForm, setIocForm] = useState({ ioc_type: "ip", value: "", threat_name: "", severity: "medium", source: "" });
  const [iocResult, setIocResult] = useState<string | null>(null);

  // Hunt form
  const [huntForm, setHuntForm] = useState({ name: "", hypothesis: "", tactic: "", analyst: "" });
  const [huntResult, setHuntResult] = useState<string | null>(null);

  // Containment form
  const [actForm, setActForm] = useState({ endpoint_id: "", hostname: "", action_type: "isolate", trigger_event: "" });
  const [actResult, setActResult] = useState<string | null>(null);

  // Analyze form
  const [analyzeText, setAnalyzeText] = useState("");
  const [analyzeResult, setAnalyzeResult] = useState<{ match_count: number; max_severity: string; matches: BehavioralPattern[] } | null>(null);

  // IoC correlate
  const [correlateValue, setCorrelateValue] = useState("");
  const [correlateResult, setCorrelateResult] = useState<{ match_count: number; matches: IoC[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, ad, id, hd, cd, pd] = await Promise.all([
        fetch(`${BASE}/ctp/stats`).then(r => r.json()),
        fetch(`${BASE}/ctp/alerts?limit=20`).then(r => r.json()),
        fetch(`${BASE}/ctp/iocs?limit=20`).then(r => r.json()),
        fetch(`${BASE}/ctp/hunts`).then(r => r.json()),
        fetch(`${BASE}/ctp/containment?limit=10`).then(r => r.json()),
        fetch(`${BASE}/ctp/behavioral-patterns`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setAlerts((ad.alerts ?? []) as Event[]);
      setIocs((id.iocs ?? []) as IoC[]);
      setHunts((hd.hunts ?? []) as Hunt[]);
      setContainment((cd.actions ?? []) as ContainmentAction[]);
      setPatterns((pd.patterns ?? []) as BehavioralPattern[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function ingestEvent() {
    if (!telForm.endpoint_id) return;
    let raw: Record<string, unknown> = {};
    try { raw = telForm.raw_data ? JSON.parse(telForm.raw_data) : { data: telForm.raw_data }; } catch { raw = { data: telForm.raw_data }; }
    const r = await fetch(`${BASE}/ctp/events`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...telForm, raw_data: raw }),
    }).then(d => d.json());
    setTelResult(r as typeof telResult);
    await load();
  }

  async function addIoc() {
    if (!iocForm.value) return;
    const r = await fetch(`${BASE}/ctp/iocs`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(iocForm),
    }).then(d => d.json()) as { ioc_id?: string };
    setIocResult(`Added: ${r.ioc_id}`);
    await load();
  }

  async function addHunt() {
    if (!huntForm.name) return;
    const r = await fetch(`${BASE}/ctp/hunts`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(huntForm),
    }).then(d => d.json()) as { hunt_id?: string };
    setHuntResult(`Hunt: ${r.hunt_id}`);
    await load();
  }

  async function takeAction() {
    if (!actForm.endpoint_id || !actForm.action_type) return;
    const r = await fetch(`${BASE}/ctp/containment`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(actForm),
    }).then(d => d.json()) as { action_id?: string };
    setActResult(`Action: ${r.action_id}`);
    await load();
  }

  async function analyze() {
    if (!analyzeText) return;
    const r = await fetch(`${BASE}/ctp/analyze`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: analyzeText }),
    }).then(d => d.json());
    setAnalyzeResult(r as typeof analyzeResult);
  }

  async function correlate() {
    if (!correlateValue) return;
    const r = await fetch(`${BASE}/ctp/correlate`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: correlateValue }),
    }).then(d => d.json());
    setCorrelateResult(r as typeof correlateResult);
  }

  async function suppress(id: string) {
    await fetch(`${BASE}/ctp/suppress`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: id }),
    });
    await load();
  }

  const TABS = ["alerts","iocs","hunts","containment","tools"] as const;
  const IOC_TYPES = ["ip","domain","hash","url","email","process"] as const;
  const ACTION_TYPES = ["isolate","block_ip","kill_process","quarantine_file","disable_account"] as const;
  const EVENT_TYPES = ["process","network","file","registry","login","dns"] as const;

  return (
    <>
      <SiteMeta title="Continuous Threat Protection · GP" description="FAM-CTP — Behavioral anomaly detection, IoC correlation, threat hunting, auto-containment, forensics, dwell-time." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CTP · GP-#2575–#2584 · GP-NP-164</p>
          <h1 className="text-2xl font-bold">Continuous Threat Protection</h1>
          <p className="text-white/40 text-sm mt-1">10 behavioral patterns · IoC correlation · Threat hunting · Auto-containment · Forensic artifacts · Dwell-time · NIST SI-3/SI-4/SI-7 · CMMC IR.2.092/SI.1.210</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-pink-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading threat protection posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-8">
                {[
                  { label: "Total Events",    value: stats.total_events,         color: "text-white/40" },
                  { label: "Active Alerts",   value: stats.active_alerts,        color: stats.active_alerts > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Critical",        value: stats.critical_events,      color: stats.critical_events > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Active IoCs",     value: stats.active_iocs,          color: stats.active_iocs > 0 ? "text-amber-400" : "text-white/30" },
                  { label: "Containments",    value: stats.containment_actions,  color: stats.containment_actions > 0 ? "text-sky-400" : "text-white/30" },
                  { label: "Avg Dwell (h)",   value: stats.avg_dwell_hours > 0 ? `${stats.avg_dwell_hours}h` : "—", color: stats.avg_dwell_hours > 72 ? "text-red-400" : stats.avg_dwell_hours > 24 ? "text-amber-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-pink-400 text-pink-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Alerts */}
            {tab === "alerts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CTPF · Alert Queue (Deduplicated) — {stats?.active_alerts ?? 0} active</p>
                <div className="grid sm:grid-cols-2 gap-4 mb-5">
                  {/* Telemetry ingestor */}
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">CTPA · Ingest Endpoint Event</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="text" value={telForm.endpoint_id} onChange={e => setTelForm(p => ({ ...p, endpoint_id: e.target.value }))}
                        placeholder="Endpoint ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-pink-400" />
                      <select value={telForm.event_type} onChange={e => setTelForm(p => ({ ...p, event_type: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <textarea value={telForm.raw_data} onChange={e => setTelForm(p => ({ ...p, raw_data: e.target.value }))} rows={2}
                      placeholder='{"cmd":"powershell -enc ...","process":"psexec"}' 
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                    <button onClick={ingestEvent} disabled={!telForm.endpoint_id}
                      className="w-full py-1.5 bg-pink-500/15 border border-pink-500/30 text-pink-400 text-xs font-mono rounded-lg hover:bg-pink-500/25 transition-all disabled:opacity-50">
                      Ingest Event (CTPA)
                    </button>
                    {telResult && (
                      <div className={`border rounded-lg p-2 text-xs ${telResult.is_alert ? "border-red-500/25" : "border-white/8"}`}>
                        <p className={`font-mono ${telResult.is_alert ? "text-red-400" : "text-white/30"}`}>
                          {telResult.is_alert ? `⚠ Alert: ${telResult.behavioral_match?.name ?? "match"}` : "✓ No threat"}
                          {telResult.suppressed ? " (suppressed)" : ""}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  {alerts.map(a => (
                    <div key={a.event_id} className={`border rounded-xl p-4 flex items-start gap-3 ${
                      a.severity === "critical" ? "border-red-500/25" : a.severity === "high" ? "border-orange-500/20" : "border-white/8"
                    }`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[a.severity] ?? "text-white/30 border-white/8"}`}>{a.severity}</span>
                          <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{a.event_type}</span>
                          <span className="text-[10px] font-mono text-white/30">{a.hostname ?? a.endpoint_id}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(a.received_at)}</span>
                        </div>
                        {a.behavioral_match && (
                          <p className="text-xs text-white/60">{a.behavioral_match}</p>
                        )}
                        <p className="text-[10px] font-mono text-white/15">{a.event_id}</p>
                      </div>
                      <button onClick={() => suppress(a.event_id)}
                        className="text-[9px] font-mono border border-white/10 text-white/20 px-2 py-1 rounded hover:text-white/40 transition-all shrink-0">
                        suppress
                      </button>
                    </div>
                  ))}
                  {alerts.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No active alerts — clean posture.</div>}
                </div>
              </div>
            )}

            {/* IoCs */}
            {tab === "iocs" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CTPD · IoC Registry — {iocs.length} active indicators</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add IoC</p>
                    <div className="grid grid-cols-2 gap-2">
                      <select value={iocForm.ioc_type} onChange={e => setIocForm(p => ({ ...p, ioc_type: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {IOC_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <select value={iocForm.severity} onChange={e => setIocForm(p => ({ ...p, severity: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                    <input type="text" value={iocForm.value} onChange={e => setIocForm(p => ({ ...p, value: e.target.value }))}
                      placeholder="Indicator value (IP, hash, domain…)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-pink-400" />
                    <input type="text" value={iocForm.threat_name} onChange={e => setIocForm(p => ({ ...p, threat_name: e.target.value }))}
                      placeholder="Threat name (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={addIoc} disabled={!iocForm.value}
                      className="w-full py-1.5 bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/25 transition-all disabled:opacity-50">
                      Add IoC
                    </button>
                    {iocResult && <p className="text-xs text-emerald-400 font-mono">{iocResult}</p>}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Correlate Value (CTPD)</p>
                    <input type="text" value={correlateValue} onChange={e => setCorrelateValue(e.target.value)}
                      placeholder="IP, domain, hash to check…" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400" />
                    <button onClick={correlate} disabled={!correlateValue}
                      className="w-full py-1.5 bg-amber-500/10 border border-amber-500/20 text-amber-400/70 text-xs font-mono rounded-lg hover:bg-amber-500/20 transition-all disabled:opacity-50">
                      Correlate
                    </button>
                    {correlateResult && (
                      <div className={`border rounded-lg p-2 ${correlateResult.match_count > 0 ? "border-red-500/25" : "border-white/8"}`}>
                        <p className={`text-xs font-mono ${correlateResult.match_count > 0 ? "text-red-400" : "text-emerald-400"}`}>
                          {correlateResult.match_count > 0 ? `${correlateResult.match_count} IoC match(es)` : "No IoC match ✓"}
                        </p>
                        {correlateResult.matches.slice(0,2).map(m => (
                          <p key={m.ioc_id} className="text-[9px] text-white/30 font-mono">{m.threat_name ?? m.ioc_type} · {m.severity}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {iocs.map(i => (
                    <div key={i.ioc_id} className="border border-white/8 rounded-xl p-3 flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[i.severity] ?? "text-white/30 border-white/8"}`}>{i.severity}</span>
                          <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{i.ioc_type}</span>
                          {i.hit_count > 0 && <span className="text-[9px] font-mono text-orange-400/60">hits: {i.hit_count}</span>}
                        </div>
                        <p className="text-xs font-mono text-white/60 truncate">{i.value}</p>
                        {i.threat_name && <p className="text-[9px] text-white/25">{i.threat_name}</p>}
                      </div>
                    </div>
                  ))}
                  {iocs.length === 0 && <div className="col-span-full text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No IoCs registered yet.</div>}
                </div>
              </div>
            )}

            {/* Hunts */}
            {tab === "hunts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CTPC · Threat Hunting Workbench</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Create Hunt</p>
                    <input type="text" value={huntForm.name} onChange={e => setHuntForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Hunt name" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-pink-400" />
                    <input type="text" value={huntForm.hypothesis} onChange={e => setHuntForm(p => ({ ...p, hypothesis: e.target.value }))}
                      placeholder="Hypothesis (e.g. attacker staged data in %TEMP%)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={huntForm.tactic} onChange={e => setHuntForm(p => ({ ...p, tactic: e.target.value }))}
                      placeholder="MITRE ATT&CK tactic (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={addHunt} disabled={!huntForm.name}
                      className="w-full py-1.5 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                      Create Hunt (CTPC)
                    </button>
                    {huntResult && <p className="text-xs text-emerald-400 font-mono">{huntResult}</p>}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                    <p className="text-[10px] font-mono text-white/20 mb-2 uppercase tracking-widest">CTPB · Behavioral Patterns</p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {patterns.map(p => (
                        <div key={p.id} className="flex items-start gap-2">
                          <span className={`text-[9px] font-mono border px-1 py-0.5 rounded shrink-0 ${SEV_STYLE[p.severity]}`}>{p.severity.slice(0,4)}</span>
                          <div>
                            <p className="text-[10px] text-white/50">{p.name}</p>
                            <p className="text-[9px] text-white/20 font-mono">{p.id}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  {hunts.map(h => (
                    <div key={h.hunt_id} className="border border-white/8 rounded-xl p-4 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${h.status === "completed" ? "text-emerald-400 border-emerald-500/30" : h.status === "active" ? "text-sky-400 border-sky-500/30" : "text-white/25 border-white/10"}`}>{h.status}</span>
                          {h.tactic && <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{h.tactic}</span>}
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(h.created_at)}</span>
                        </div>
                        <p className="text-xs text-white/60 font-semibold">{h.name}</p>
                        <p className="text-[10px] font-mono text-white/20">Findings: {h.findings} · Analyst: {h.analyst ?? "—"}</p>
                      </div>
                    </div>
                  ))}
                  {hunts.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No hunts active.</div>}
                </div>
              </div>
            )}

            {/* Containment */}
            {tab === "containment" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CTPG · Auto-Containment Action Log — {stats?.containment_actions ?? 0} total</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Containment Action</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={actForm.endpoint_id} onChange={e => setActForm(p => ({ ...p, endpoint_id: e.target.value }))}
                      placeholder="Endpoint ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <select value={actForm.action_type} onChange={e => setActForm(p => ({ ...p, action_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ACTION_TYPES.map(t => <option key={t} value={t}>{t.replace("_"," ")}</option>)}
                    </select>
                    <input type="text" value={actForm.hostname} onChange={e => setActForm(p => ({ ...p, hostname: e.target.value }))}
                      placeholder="Hostname (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={actForm.trigger_event} onChange={e => setActForm(p => ({ ...p, trigger_event: e.target.value }))}
                      placeholder="Trigger event ID (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={takeAction} disabled={!actForm.endpoint_id}
                    className="py-2 px-5 bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                    Log Containment (CTPG)
                  </button>
                  {actResult && <p className="text-xs text-emerald-400 font-mono">{actResult}</p>}
                </div>
                <div className="space-y-2">
                  {containment.map(a => (
                    <div key={a.action_id} className="border border-white/8 rounded-xl p-4 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[9px] font-mono border border-sky-500/30 text-sky-400 px-1.5 py-0.5 rounded">{a.action_type.replace("_"," ")}</span>
                          <span className="text-[9px] font-mono text-white/20">{a.hostname ?? a.endpoint_id}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(a.executed_at)}</span>
                        </div>
                        <p className="text-[10px] font-mono text-white/15">{a.action_id}</p>
                      </div>
                    </div>
                  ))}
                  {containment.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No containment actions logged.</div>}
                </div>
              </div>
            )}

            {/* Tools */}
            {tab === "tools" && (
              <div className="space-y-4">
                {/* Behavioral analyzer */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">CTPB · Behavioral Analyzer</p>
                  <p className="text-[10px] text-white/25">Paste any command line, script, or log text — checks against 10 behavioral patterns.</p>
                  <textarea value={analyzeText} onChange={e => setAnalyzeText(e.target.value)} rows={4}
                    placeholder="psexec \\server -c malware.exe && vssadmin delete shadows /all..."
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <button onClick={analyze} disabled={!analyzeText}
                    className="py-2 px-5 bg-pink-500/15 border border-pink-500/30 text-pink-400 text-xs font-mono rounded-lg hover:bg-pink-500/25 transition-all disabled:opacity-50">
                    Analyze (CTPB)
                  </button>
                  {analyzeResult && (
                    <div className={`border rounded-lg p-4 space-y-2 ${analyzeResult.match_count > 0 ? "border-red-500/25" : "border-white/8"}`}>
                      <p className={`text-sm font-bold font-mono ${analyzeResult.max_severity === "critical" ? "text-red-400" : analyzeResult.max_severity === "high" ? "text-orange-400" : analyzeResult.match_count > 0 ? "text-amber-400" : "text-emerald-400"}`}>
                        {analyzeResult.match_count} pattern{analyzeResult.match_count !== 1 ? "s" : ""} matched
                        {analyzeResult.match_count > 0 ? ` · ${analyzeResult.max_severity} severity` : " · Clean ✓"}
                      </p>
                      {analyzeResult.matches.map(m => (
                        <div key={m.id} className="border-l-2 border-orange-500/40 pl-3">
                          <p className="text-[10px] font-mono text-orange-400/70">{m.id} — {m.name}</p>
                          <p className="text-[9px] text-white/30">Indicators: {m.indicators.join(", ")}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-CTP Invention Manifest · GP-NP-164</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["CTPA","GP-#2575","Endpoint Telemetry Ingestor — process/network/file/registry/login/dns events"],
                  ["CTPB","GP-#2576","Behavioral Anomaly Detector — 10 behavioral signal patterns (MITRE ATT&CK)"],
                  ["CTPC","GP-#2577","Threat Hunting Workbench — saved hunts, hypothesis, tactic, findings log"],
                  ["CTPD","GP-#2578","IoC Correlation Engine — match events against IP/domain/hash/url/email IoC registry"],
                  ["CTPE","GP-#2579","Threat Intel Feed Aggregator — multi-source intel feed registration and log"],
                  ["CTPF","GP-#2580","Alert Deduplication Engine — fingerprint-based 5-min dedup + manual suppression"],
                  ["CTPG","GP-#2581","Auto-Containment Action Log — isolate/block/kill/quarantine/disable audit trail"],
                  ["CTPH","GP-#2582","Forensic Artifact Collector — SHA-256 hash-verified artifact registry"],
                  ["CTPI","GP-#2583","Attacker Dwell-Time Tracker — first-seen→detected gap analysis (hours)"],
                  ["CTPJ","GP-#2584","Threat Protection Evidence Bundle — CRTA-sealed full CTP audit pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-pink-400/60 w-10 shrink-0">{id}</span>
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
