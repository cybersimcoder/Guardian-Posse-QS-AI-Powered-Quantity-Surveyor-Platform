/**
 * FAM-NCM — Network Configuration Monitor Dashboard
 * GP-#2545–#2554 · GP-NP-161
 *
 * Device inventory, config baseline capture, drift detection, STIG alignment,
 * change control workflow, firewall rule review, config history, posture brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Device {
  device_id: string; hostname: string; device_type: string; vendor: string | null;
  os_version: string | null; management_ip: string | null; criticality: string;
  stig_score: number | null; drift_score: number; last_checked: string | null;
}
interface Change {
  change_id: string; device_id: string; hostname: string | null; title: string;
  change_type: string; risk_level: string; status: string; requestor: string | null; created_at: string;
}
interface DriftEvent {
  event_id: string; device_id: string; hostname: string | null;
  drift_score: number; detected_at: string; acknowledged: boolean;
}
interface Brief {
  device_count: number; avg_stig_score: number; avg_drift_score: number;
  unacknowledged_drifts: number; pending_changes: number; stig_fail_count: number;
  receipt_crta: string; generated_at: string;
  regulatory_refs?: string[];
}
interface Stats {
  total_devices: number; avg_stig_score: number; avg_drift_score: number;
  unacknowledged_drifts: number; pending_changes: number;
}

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const CRIT_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30",
  high:     "text-orange-400 border-orange-500/30",
  medium:   "text-amber-400 border-amber-500/30",
  low:      "text-emerald-400 border-emerald-500/20",
};
const STATUS_STYLE: Record<string, string> = {
  pending:      "text-amber-400 border-amber-500/30",
  approved:     "text-sky-400 border-sky-500/30",
  implemented:  "text-emerald-400 border-emerald-500/30",
  denied:       "text-red-400 border-red-500/30",
  rolled_back:  "text-purple-400 border-purple-500/30",
};

export default function NetworkConfigMonitor() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [driftEvents, setDriftEvents] = useState<DriftEvent[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"devices"|"changes"|"drift"|"brief"|"tools">("devices");

  // Selected device for baseline/drift
  const [activeDevice, setActiveDevice] = useState<string | null>(null);
  const [configText, setConfigText] = useState("");
  const [driftConfig, setDriftConfig] = useState("");
  const [driftResult, setDriftResult] = useState<{is_drifted:boolean;drift_score:number;diffs:{added:string[];removed:string[]}} | null>(null);

  // Device creation form
  const [devForm, setDevForm] = useState({ hostname: "", device_type: "router", vendor: "", os_version: "", management_ip: "", location: "", criticality: "medium" });
  const [creating, setCreating] = useState(false);
  const [createResult, setCreateResult] = useState<string | null>(null);

  // Change request form
  const [chgForm, setChgForm] = useState({ device_id: "", title: "", change_type: "config_update", risk_level: "medium", requestor: "" });
  const [chgResult, setChgResult] = useState<string | null>(null);

  // Rule review
  const [rulesText, setRulesText] = useState("");
  const [ruleResult, setRuleResult] = useState<{finding_count:number;risk_score:number;findings:{severity:string;label:string}[]} | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, dd, cd, dr, bd] = await Promise.all([
        fetch(`${BASE}/ncm/stats`).then(r => r.json()),
        fetch(`${BASE}/ncm/devices?limit=20`).then(r => r.json()),
        fetch(`${BASE}/ncm/changes?limit=20`).then(r => r.json()),
        fetch(`${BASE}/ncm/drift?limit=10`).then(r => r.json()),
        fetch(`${BASE}/ncm/brief`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setDevices((dd.devices ?? []) as Device[]);
      setChanges((cd.changes ?? []) as Change[]);
      setDriftEvents((dr.drift_events ?? []) as DriftEvent[]);
      setBrief(bd as Brief);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function createDevice() {
    setCreating(true); setCreateResult(null);
    try {
      const r = await fetch(`${BASE}/ncm/devices`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(devForm),
      }).then(d => d.json()) as { device_id?: string };
      setCreateResult(`Created: ${r.device_id}`);
      setDevForm({ hostname: "", device_type: "router", vendor: "", os_version: "", management_ip: "", location: "", criticality: "medium" });
      await load();
    } finally { setCreating(false); }
  }

  async function captureBaseline() {
    if (!activeDevice || !configText) return;
    await fetch(`${BASE}/ncm/devices/${activeDevice}/baseline`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config_text: configText, captured_by: "operator" }),
    });
    setConfigText("");
    await load();
  }

  async function checkDrift() {
    if (!activeDevice || !driftConfig) return;
    const r = await fetch(`${BASE}/ncm/devices/${activeDevice}/check-drift`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_config: driftConfig }),
    }).then(d => d.json());
    setDriftResult(r as typeof driftResult);
  }

  async function requestChange() {
    if (!chgForm.device_id || !chgForm.title) return;
    const r = await fetch(`${BASE}/ncm/changes`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(chgForm),
    }).then(d => d.json()) as { change_id?: string };
    setChgResult(`Change: ${r.change_id}`);
    await load();
  }

  async function advanceChange(id: string, status: string) {
    await fetch(`${BASE}/ncm/changes/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, approver: "system-admin" }),
    });
    await load();
  }

  async function reviewRules() {
    if (!rulesText) return;
    const r = await fetch(`${BASE}/ncm/review-rules`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rules: rulesText }),
    }).then(d => d.json());
    setRuleResult(r as typeof ruleResult);
  }

  const TABS = ["devices","changes","drift","brief","tools"] as const;
  const DEVICE_TYPES = ["router","switch","firewall","loadbalancer","vpn","wireless"] as const;

  return (
    <>
      <SiteMeta title="Network Config Monitor · GP" description="FAM-NCM — Baseline config capture, drift detection, STIG alignment, change control, firewall rule review." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-NCM · GP-#2545–#2554 · GP-NP-161</p>
          <h1 className="text-2xl font-bold">Network Configuration Monitor</h1>
          <p className="text-white/40 text-sm mt-1">Baseline capture · Drift detection · 20 STIG checks · Change control · Firewall rule review · NIST CM-1–CM-11 · CMMC CM.2.061/CM.2.062</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-teal-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading network config posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-8">
                {[
                  { label: "Devices",          value: stats.total_devices,           color: "text-white/50" },
                  { label: "Avg STIG",          value: `${Math.round(stats.avg_stig_score)}%`, color: stats.avg_stig_score >= 80 ? "text-emerald-400" : stats.avg_stig_score >= 60 ? "text-amber-400" : "text-red-400" },
                  { label: "Avg Drift",         value: Math.round(stats.avg_drift_score), color: stats.avg_drift_score < 20 ? "text-emerald-400" : stats.avg_drift_score < 50 ? "text-amber-400" : "text-red-400" },
                  { label: "Unack Drifts",      value: stats.unacknowledged_drifts,   color: stats.unacknowledged_drifts > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Pending Changes",   value: stats.pending_changes,         color: stats.pending_changes > 0 ? "text-amber-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-teal-400 text-teal-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Devices */}
            {tab === "devices" && (
              <div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
                  {devices.map(d => (
                    <div key={d.device_id} onClick={() => setActiveDevice(activeDevice === d.device_id ? null : d.device_id)}
                      className={`border rounded-xl p-4 cursor-pointer transition-all ${
                        activeDevice === d.device_id ? "border-teal-500/30 bg-teal-500/5" : "border-white/8 hover:border-white/15"
                      }`}>
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CRIT_STYLE[d.criticality] ?? "text-white/30 border-white/8"}`}>{d.criticality}</span>
                            <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1.5 py-0.5 rounded">{d.device_type}</span>
                          </div>
                          <p className="text-sm font-semibold text-white/70">{d.hostname}</p>
                          {d.management_ip && <p className="text-[10px] font-mono text-white/25">{d.management_ip}</p>}
                        </div>
                        <div className="text-right shrink-0 text-[10px] font-mono text-white/20">
                          {d.stig_score !== null && <p>STIG: <span className={d.stig_score >= 80 ? "text-emerald-400" : d.stig_score >= 60 ? "text-amber-400" : "text-red-400"}>{d.stig_score}%</span></p>}
                          <p>Drift: <span className={d.drift_score < 20 ? "text-emerald-400" : "text-orange-400"}>{d.drift_score}</span></p>
                        </div>
                      </div>
                      {d.vendor && <p className="text-[9px] text-white/15">{d.vendor} {d.os_version}</p>}
                    </div>
                  ))}
                  {devices.length === 0 && (
                    <div className="col-span-full text-center py-12 border border-white/8 rounded-xl text-white/25 text-sm">
                      No devices yet — add one below.
                    </div>
                  )}
                </div>

                {/* Baseline/drift for active device */}
                {activeDevice && (
                  <div className="mb-5 grid sm:grid-cols-2 gap-4">
                    <div className="border border-teal-500/20 bg-teal-500/3 rounded-xl p-5 space-y-3">
                      <p className="text-[10px] font-mono text-teal-400/50 uppercase tracking-widest">NCMB · Capture Baseline for {activeDevice}</p>
                      <textarea value={configText} onChange={e => setConfigText(e.target.value)} rows={5}
                        placeholder="Paste golden config (running-config, show running)…"
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                      <button onClick={captureBaseline} disabled={!configText}
                        className="w-full py-2 bg-teal-500/15 border border-teal-500/30 text-teal-400 text-xs font-mono rounded-lg hover:bg-teal-500/25 transition-all disabled:opacity-50">
                        Capture Baseline
                      </button>
                    </div>
                    <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                      <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">NCMC · Check Drift for {activeDevice}</p>
                      <textarea value={driftConfig} onChange={e => setDriftConfig(e.target.value)} rows={5}
                        placeholder="Paste current config to compare against baseline…"
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                      <button onClick={checkDrift} disabled={!driftConfig}
                        className="w-full py-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                        Check Drift
                      </button>
                      {driftResult && (
                        <div className={`border rounded-lg p-3 ${driftResult.is_drifted ? "border-orange-500/25" : "border-emerald-500/25"}`}>
                          <p className={`text-sm font-bold ${driftResult.is_drifted ? "text-orange-400" : "text-emerald-400"}`}>
                            {driftResult.is_drifted ? `Drift Detected — Score: ${driftResult.drift_score}` : "No Drift ✓"}
                          </p>
                          {driftResult.is_drifted && (
                            <div className="mt-2 text-[10px] font-mono text-white/30 space-y-0.5">
                              {driftResult.diffs.added.slice(0,3).map((l, i) => <p key={`add-${i}`} className="text-emerald-400/50">+ {l}</p>)}
                              {driftResult.diffs.removed.slice(0,3).map((l, i) => <p key={`rm-${i}`} className="text-red-400/50">- {l}</p>)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Add device */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">NCMA · Add Network Device</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={devForm.hostname} onChange={e => setDevForm(p => ({ ...p, hostname: e.target.value }))}
                      placeholder="Hostname" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-teal-400" />
                    <select value={devForm.device_type} onChange={e => setDevForm(p => ({ ...p, device_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {DEVICE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={devForm.vendor} onChange={e => setDevForm(p => ({ ...p, vendor: e.target.value }))}
                      placeholder="Vendor (Cisco, Juniper…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={devForm.management_ip} onChange={e => setDevForm(p => ({ ...p, management_ip: e.target.value }))}
                      placeholder="Management IP" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={devForm.os_version} onChange={e => setDevForm(p => ({ ...p, os_version: e.target.value }))}
                      placeholder="OS version (IOS 15.9…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={devForm.criticality} onChange={e => setDevForm(p => ({ ...p, criticality: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["critical","high","medium","low"].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <button onClick={createDevice} disabled={creating || !devForm.hostname}
                    className="py-2 px-5 bg-teal-500/15 border border-teal-500/30 text-teal-400 text-xs font-mono rounded-lg hover:bg-teal-500/25 transition-all disabled:opacity-50">
                    {creating ? "Adding…" : "Add Device (NCMA)"}
                  </button>
                  {createResult && <p className="text-xs text-emerald-400 font-mono">{createResult}</p>}
                </div>
              </div>
            )}

            {/* Changes */}
            {tab === "changes" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NCME · Config Change Control — {changes.filter(c => c.status === "pending").length} pending approval</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Request Change</p>
                    <input type="text" value={chgForm.device_id} onChange={e => setChgForm(p => ({ ...p, device_id: e.target.value }))}
                      placeholder="Device ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-teal-400" />
                    <input type="text" value={chgForm.title} onChange={e => setChgForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Change title" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div className="grid grid-cols-2 gap-2">
                      <select value={chgForm.change_type} onChange={e => setChgForm(p => ({ ...p, change_type: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {["config_update","firmware_upgrade","rule_change","baseline_reset"].map(t => <option key={t} value={t}>{t.replace("_"," ")}</option>)}
                      </select>
                      <select value={chgForm.risk_level} onChange={e => setChgForm(p => ({ ...p, risk_level: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {["low","medium","high","critical"].map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <button onClick={requestChange} disabled={!chgForm.device_id || !chgForm.title}
                      className="w-full py-2 bg-teal-500/15 border border-teal-500/30 text-teal-400 text-xs font-mono rounded-lg hover:bg-teal-500/25 transition-all disabled:opacity-50">
                      Submit Change Request
                    </button>
                    {chgResult && <p className="text-xs text-emerald-400 font-mono">{chgResult}</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  {changes.map(c => (
                    <div key={c.change_id} className={`border rounded-xl p-4 flex items-start gap-3 ${c.status === "pending" ? "border-amber-500/20" : "border-white/8"}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${STATUS_STYLE[c.status] ?? "text-white/30 border-white/8"}`}>{c.status}</span>
                          <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ${CRIT_STYLE[c.risk_level] ?? "text-white/30 border-white/8"}`}>{c.risk_level}</span>
                          <span className="text-[9px] text-white/20 font-mono border border-white/8 px-1 py-0.5 rounded">{c.change_type.replace("_"," ")}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(c.created_at)}</span>
                        </div>
                        <p className="text-xs text-white/60">{c.title}</p>
                        <p className="text-[10px] font-mono text-white/20">{c.hostname ?? c.device_id}</p>
                      </div>
                      {c.status === "pending" && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={() => advanceChange(c.change_id, "approved")}
                            className="text-[9px] font-mono border border-emerald-500/30 text-emerald-400 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">approve</button>
                          <button onClick={() => advanceChange(c.change_id, "denied")}
                            className="text-[9px] font-mono border border-red-500/30 text-red-400 px-2 py-1 rounded hover:bg-red-500/10 transition-all">deny</button>
                        </div>
                      )}
                      {c.status === "approved" && (
                        <button onClick={() => advanceChange(c.change_id, "implemented")}
                          className="text-[9px] font-mono border border-sky-500/30 text-sky-400 px-2 py-1 rounded hover:bg-sky-500/10 transition-all shrink-0">mark done</button>
                      )}
                    </div>
                  ))}
                  {changes.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No change requests yet.</div>}
                </div>
              </div>
            )}

            {/* Drift events */}
            {tab === "drift" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NCMC · Drift Detection — {driftEvents.filter(d => !d.acknowledged).length} unacknowledged</p>
                <div className="space-y-2">
                  {driftEvents.map(d => (
                    <div key={d.event_id} className={`border rounded-xl p-4 flex items-start gap-3 ${!d.acknowledged ? "border-orange-500/20" : "border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${!d.acknowledged ? "text-orange-400 border-orange-500/30" : "text-white/25 border-white/10"}`}>
                            {d.acknowledged ? "ACK" : "ACTIVE"}
                          </span>
                          <span className="text-[10px] font-mono text-white/30">{d.hostname ?? d.device_id}</span>
                          <span className={`text-[10px] font-mono font-bold ${d.drift_score > 50 ? "text-red-400" : "text-amber-400"}`}>Score: {d.drift_score}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(d.detected_at)}</span>
                        </div>
                        <p className="text-[10px] text-white/20 font-mono">{d.event_id}</p>
                      </div>
                    </div>
                  ))}
                  {driftEvents.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No drift events detected yet.</div>}
                </div>
              </div>
            )}

            {/* Brief */}
            {tab === "brief" && brief && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">NCMI · Network Config Posture Brief — {fmt(brief.generated_at)}</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    { label: "Devices", value: brief.device_count, color: "text-white/50" },
                    { label: "Avg STIG", value: `${Math.round(brief.avg_stig_score)}%`, color: brief.avg_stig_score >= 80 ? "text-emerald-400" : "text-amber-400" },
                    { label: "Avg Drift", value: Math.round(brief.avg_drift_score), color: brief.avg_drift_score < 20 ? "text-emerald-400" : "text-orange-400" },
                    { label: "Unack Drifts", value: brief.unacknowledged_drifts, color: brief.unacknowledged_drifts > 0 ? "text-orange-400" : "text-emerald-400" },
                    { label: "Pending Changes", value: brief.pending_changes, color: brief.pending_changes > 0 ? "text-amber-400" : "text-emerald-400" },
                    { label: "STIG Fails", value: brief.stig_fail_count, color: brief.stig_fail_count > 0 ? "text-red-400" : "text-emerald-400" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                      <div className={`text-2xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                      <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
                    </div>
                  ))}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Regulatory Coverage</p>
                  <div className="flex flex-wrap gap-2">
                    {brief.regulatory_refs?.map(r => (
                      <span key={r} className="text-[10px] font-mono border border-white/8 text-white/30 px-2 py-0.5 rounded">{r}</span>
                    ))}
                  </div>
                  <p className="text-[9px] font-mono text-white/10 mt-3 break-all">{brief.receipt_crta?.slice(0,28)}…</p>
                </div>
              </div>
            )}

            {/* Tools */}
            {tab === "tools" && (
              <div className="grid sm:grid-cols-2 gap-5">
                {/* Firewall rule review */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">NCMF · Firewall / ACL Rule Reviewer</p>
                  <p className="text-[10px] text-white/25">Paste ACL or firewall ruleset. Flags overly permissive rules per NIST SP 800-41.</p>
                  <textarea value={rulesText} onChange={e => setRulesText(e.target.value)} rows={8}
                    placeholder={"access-list 100 permit tcp any any eq 23\naccess-list 100 permit any any\n..."}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <button onClick={reviewRules} disabled={!rulesText}
                    className="w-full py-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    Review Rules (NCMF)
                  </button>
                  {ruleResult && (
                    <div className={`border rounded-lg p-4 space-y-2 ${ruleResult.finding_count > 0 ? "border-orange-500/25" : "border-emerald-500/25"}`}>
                      <div className="flex items-center gap-2">
                        <span className={`text-lg font-bold font-mono ${ruleResult.risk_score > 50 ? "text-red-400" : ruleResult.risk_score > 20 ? "text-amber-400" : "text-emerald-400"}`}>{ruleResult.risk_score}</span>
                        <span className="text-xs text-white/40">risk score · {ruleResult.finding_count} findings</span>
                      </div>
                      {ruleResult.findings?.map((f, i) => (
                        <div key={`finding-${i}`} className={`border-l-2 pl-3 ${f.severity === "critical" ? "border-red-500" : f.severity === "high" ? "border-orange-500" : f.severity === "medium" ? "border-amber-500" : "border-white/20"}`}>
                          <p className={`text-[10px] font-mono capitalize ${f.severity === "critical" ? "text-red-400" : f.severity === "high" ? "text-orange-400" : f.severity === "medium" ? "text-amber-400" : "text-white/30"}`}>{f.severity}</p>
                          <p className="text-[10px] text-white/50">{f.label}</p>
                        </div>
                      ))}
                      {ruleResult.finding_count === 0 && <p className="text-xs text-emerald-400">No risky rules detected ✓</p>}
                    </div>
                  )}
                </div>

                {/* STIG checks list */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">NCMD · 20 STIG Check Catalog</p>
                  <p className="text-[10px] text-white/20 mb-3">Select a device from Devices tab, then use <span className="text-teal-400">GET /ncm/stig/:deviceId</span> to review and submit check results.</p>
                  <div className="space-y-1.5 max-h-80 overflow-y-auto">
                    {[
                      ["V-220505","Disable unused services","high"],
                      ["V-220506","SSH for management only","high"],
                      ["V-220507","Session timeout ≤10 min","medium"],
                      ["V-220508","15-char min passwords","medium"],
                      ["V-220509","SNMP v3 auth/priv only","high"],
                      ["V-220510","NTP with auth","medium"],
                      ["V-220511","Syslog server enabled","medium"],
                      ["V-220512","OSPF/BGP auth","high"],
                      ["V-220513","No default credentials","high"],
                      ["V-220514","Mgmt plane ACL","high"],
                      ["V-220515","Unused interfaces down","medium"],
                      ["V-220516","VLAN 1 isolated","medium"],
                      ["V-220517","STP portfast bpduguard","medium"],
                      ["V-220518","IP src routing off","medium"],
                      ["V-220519","ICMP redirects off","low"],
                      ["V-220520","Proxy-ARP off","low"],
                      ["V-220521","uRPF on edge","medium"],
                      ["V-220522","Warning banner","low"],
                      ["V-220523","AAA for mgmt","high"],
                      ["V-220524","AES-256 SSH","high"],
                    ].map(([id, name, sev]) => (
                      <div key={id} className="flex items-center gap-2 text-[10px]">
                        <span className="font-mono text-white/15 w-16 shrink-0">{id}</span>
                        <span className={`shrink-0 px-1 py-0.5 rounded border ${sev === "high" ? "text-orange-400 border-orange-500/20" : sev === "medium" ? "text-amber-400 border-amber-500/20" : "text-white/20 border-white/8"}`}>{sev}</span>
                        <span className="text-white/35">{name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-NCM Invention Manifest · GP-NP-161</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["NCMA","GP-#2545","Network Device Inventory — catalog devices, roles, OS versions"],
                  ["NCMB","GP-#2546","Config Baseline Engine — capture & store golden configs (versioned)"],
                  ["NCMC","GP-#2547","Drift Detection Engine — diff current vs baseline, drift score 0–100"],
                  ["NCMD","GP-#2548","STIG Alignment Scorer — map config state to 20 DISA STIG checks"],
                  ["NCME","GP-#2549","Config Change Control — approve/deny config changes workflow"],
                  ["NCMF","GP-#2550","Firewall/ACL Rule Reviewer — flag overly permissive rules (NIST 800-41)"],
                  ["NCMG","GP-#2551","Config Compliance Map — NIST/CMMC/PCI per-device coverage matrix"],
                  ["NCMH","GP-#2552","Config History & Audit Trail — versioned config archive with hashes"],
                  ["NCMI","GP-#2553","Network Posture Brief — CRTA-sealed exec config posture brief"],
                  ["NCMJ","GP-#2554","Config Evidence Bundle — CRTA-sealed full network config audit pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-teal-400/60 w-10 shrink-0">{id}</span>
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
