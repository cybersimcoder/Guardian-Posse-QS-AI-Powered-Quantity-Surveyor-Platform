/**
 * FAM-DLP — Data Loss Prevention Dashboard
 * GP-#2495–#2504 · GP-NP-156
 *
 * Data classification, exfiltration events, policy engine, blocking gate,
 * violation management, org risk score, compliance mapping, channel coverage.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats {
  total_events: number; blocked_events: number; warned_events: number;
  total_violations: number; open_violations: number; active_policies: number;
}
interface DlpEvent {
  event_id: string; user_id: string; data_type: string; channel: string;
  action_taken: string; bytes: number | null; description: string | null;
  risk_score: number; violation_created: string | null; created_at: string;
}
interface Violation {
  violation_id: string; event_id: string; user_id: string; status: string;
  severity: string; analyst: string | null; data_type: string; channel: string;
  opened_at: string;
}
interface Policy {
  policy_id: string; name: string; data_type: string; channel: string;
  action: string; is_active: boolean;
}
interface ChannelCoverage {
  channel: string; has_policy: boolean; coverage_score: number;
}
interface Posture {
  posture_score: number; posture_level: string; total_events: number;
  blocked_events: number; open_violations: number; active_policies: number;
  receipt_crta: string; generated_at: string;
}

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const ACTION_STYLE: Record<string, string> = {
  block: "text-red-400 border-red-500/30 bg-red-500/5",
  warn:  "text-amber-400 border-amber-500/30 bg-amber-500/5",
  allow: "text-emerald-400 border-emerald-500/20 bg-emerald-500/3",
};

const DATA_TYPE_COLORS: Record<string, string> = {
  classified: "text-red-400", cui: "text-orange-400",
  phi: "text-pink-400", pci: "text-purple-400",
  pii: "text-amber-400", ip: "text-sky-400", internal: "text-white/40",
};

export default function DataLossPrevention() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [events, setEvents] = useState<DlpEvent[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [channels, setChannels] = useState<{ channel_coverage: ChannelCoverage[]; overall_coverage_pct: number } | null>(null);
  const [posture, setPosture] = useState<Posture | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"events"|"violations"|"policies"|"channels"|"ingest"|"posture">("events");

  // Evaluate form
  const [evalForm, setEvalForm] = useState({ data_type: "pii", channel: "email" });
  const [evalResult, setEvalResult] = useState<{ decision: string; data_type_label?: string } | null>(null);

  // Event form
  const [evtForm, setEvtForm] = useState({ user_id: "", data_type: "pii", channel: "email", description: "", bytes: "" });
  const [submitting, setSubmitting] = useState(false);
  const [evtResult, setEvtResult] = useState<Record<string,unknown> | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, evd, vid, pd, chd, pod] = await Promise.all([
        fetch(`${BASE}/dlp/stats`).then(r => r.json()),
        fetch(`${BASE}/dlp/events?limit=15`).then(r => r.json()),
        fetch(`${BASE}/dlp/violations?limit=15`).then(r => r.json()),
        fetch(`${BASE}/dlp/policies`).then(r => r.json()),
        fetch(`${BASE}/dlp/channels`).then(r => r.json()),
        fetch(`${BASE}/dlp/posture`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setEvents((evd.events ?? []) as DlpEvent[]);
      setViolations((vid.violations ?? []) as Violation[]);
      setPolicies((pd.policies ?? []) as Policy[]);
      setChannels(chd as { channel_coverage: ChannelCoverage[]; overall_coverage_pct: number });
      setPosture(pod as Posture);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function evaluate() {
    const r = await fetch(`${BASE}/dlp/evaluate`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(evalForm),
    }).then(d => d.json());
    setEvalResult(r as { decision: string; data_type_label?: string });
  }

  async function submitEvent() {
    setSubmitting(true); setEvtResult(null);
    try {
      const r = await fetch(`${BASE}/dlp/events`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...evtForm, bytes: evtForm.bytes ? Number(evtForm.bytes) : undefined }),
      }).then(d => d.json());
      setEvtResult(r as Record<string,unknown>);
      await load();
    } finally { setSubmitting(false); }
  }

  async function updateViolation(id: string, status: string) {
    await fetch(`${BASE}/dlp/violations/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  const DATA_TYPES = ["pii","pci","phi","cui","classified","ip","internal"] as const;
  const CHANNELS   = ["email","usb","cloud_upload","print","clipboard","screenshot","api","other"] as const;
  const TABS = ["events","violations","policies","channels","ingest","posture"] as const;

  return (
    <>
      <SiteMeta title="Data Loss Prevention · GP" description="FAM-DLP — Classification engine, exfil detection, policy enforcement, CRTA-sealed evidence." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-DLP · GP-#2495–#2504 · GP-NP-156</p>
          <h1 className="text-2xl font-bold">Data Loss Prevention</h1>
          <p className="text-white/40 text-sm mt-1">Classification · Exfil detection · Policy enforcement · NIST AC-4/SC-28 · CMMC AC.2.006 · HIPAA · GDPR</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-sky-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading DLP posture…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
                {[
                  { label: "Total Events",     value: stats.total_events,     color: "text-white/50" },
                  { label: "Blocked",          value: stats.blocked_events,   color: stats.blocked_events > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Warned",           value: stats.warned_events,    color: stats.warned_events > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Violations",       value: stats.total_violations, color: stats.total_violations > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Open Violations",  value: stats.open_violations,  color: stats.open_violations > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Active Policies",  value: stats.active_policies,  color: "text-sky-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Posture bar */}
            {posture && (
              <div className="flex items-center gap-4 border border-white/8 bg-white/2 rounded-xl px-5 py-3 mb-6">
                <span className="text-[10px] font-mono text-white/25 uppercase whitespace-nowrap">DLP Posture</span>
                <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${
                    posture.posture_score >= 80 ? "bg-emerald-500" : posture.posture_score >= 60 ? "bg-amber-500" : "bg-red-500"
                  } opacity-70`} style={{ width: `${posture.posture_score}%` }} />
                </div>
                <span className={`text-sm font-bold font-mono w-12 text-right ${
                  posture.posture_score >= 80 ? "text-emerald-400" : posture.posture_score >= 60 ? "text-amber-400" : "text-red-400"
                }`}>{posture.posture_score}</span>
                <span className={`text-[9px] font-mono uppercase border px-1.5 py-0.5 rounded ${
                  posture.posture_level === "strong" ? "text-emerald-400 border-emerald-500/30" :
                  posture.posture_level === "adequate" ? "text-amber-400 border-amber-500/30" :
                  "text-red-400 border-red-500/30"
                }`}>{posture.posture_level}</span>
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-sky-400 text-sky-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Events */}
            {tab === "events" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DLPB · Exfiltration Events — last 15</p>
                {events.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No events yet — use Ingest tab to submit DLP events.</div>
                ) : (
                  <div className="space-y-2">
                    {events.map(e => (
                      <div key={e.event_id} className="flex items-start gap-3 border border-white/8 rounded-xl px-4 py-3">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded mt-0.5 ${ACTION_STYLE[e.action_taken] ?? "text-white/30 border-white/8"}`}>
                          {e.action_taken.toUpperCase()}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-0.5">
                            <span className={`text-[10px] font-mono font-semibold ${DATA_TYPE_COLORS[e.data_type] ?? "text-white/40"}`}>{e.data_type.toUpperCase()}</span>
                            <span className="text-[10px] text-white/30 font-mono">via {e.channel}</span>
                            <span className="text-[10px] text-white/20 font-mono">{e.user_id}</span>
                            {e.bytes && <span className="text-[10px] text-white/20 font-mono">{(e.bytes/1024).toFixed(1)} KB</span>}
                            <span className="text-[10px] text-white/15 ml-auto">{fmt(e.created_at)}</span>
                          </div>
                          {e.description && <p className="text-xs text-white/50">{e.description}</p>}
                        </div>
                        <div className={`text-[9px] font-mono w-6 text-right ${
                          e.risk_score >= 40 ? "text-red-400" : e.risk_score >= 20 ? "text-amber-400" : "text-white/20"
                        }`}>{e.risk_score}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Violations */}
            {tab === "violations" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DLPE · Violation Manager</p>
                {violations.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No violations yet.</div>
                ) : (
                  <div className="space-y-3">
                    {violations.map(v => (
                      <div key={v.violation_id} className={`border rounded-xl p-4 ${
                        v.status === "open" ? "border-orange-500/20" :
                        v.status === "escalated" ? "border-red-500/25" : "border-white/8"
                      }`}>
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                          <div>
                            <p className="text-sm text-white/70 font-mono">{v.violation_id}</p>
                            <p className="text-[10px] text-white/25">{v.user_id} · {v.data_type?.toUpperCase()} via {v.channel} · {fmt(v.opened_at)}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${
                              v.severity === "high" ? "text-red-400 border-red-500/30" : "text-amber-400 border-amber-500/30"
                            }`}>{v.severity}</span>
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${
                              v.status === "open" ? "text-orange-400 border-orange-500/30" :
                              v.status === "resolved" ? "text-emerald-400 border-emerald-500/30" :
                              v.status === "escalated" ? "text-red-400 border-red-500/30" : "text-amber-400 border-amber-500/30"
                            }`}>{v.status}</span>
                          </div>
                        </div>
                        {v.status !== "resolved" && (
                          <div className="flex flex-wrap gap-1.5">
                            {["reviewing","resolved","escalated"].filter(s => s !== v.status).map(s => (
                              <button key={s} onClick={() => updateViolation(v.violation_id, s)}
                                className="text-[10px] font-mono border border-white/10 text-white/30 px-2 py-0.5 rounded hover:text-white/50 hover:border-white/20 transition-all capitalize">
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Policies */}
            {tab === "policies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DLPC · Active Policy Engine — {policies.filter(p => p.is_active).length} active</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {policies.map(p => (
                    <div key={p.policy_id} className="flex items-center gap-3 border border-white/8 rounded-xl px-4 py-3">
                      <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded shrink-0 ${ACTION_STYLE[p.action] ?? "text-white/30 border-white/8"}`}>
                        {p.action.toUpperCase()}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white/60 truncate">{p.name}</p>
                        <p className="text-[10px] text-white/25 font-mono">{p.data_type} → {p.channel}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Channel Coverage */}
            {tab === "channels" && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm text-white/40">DLPH · Channel Coverage Monitor</p>
                  {channels && (
                    <span className={`text-[10px] font-mono ${channels.overall_coverage_pct >= 80 ? "text-emerald-400" : "text-amber-400"}`}>
                      {channels.overall_coverage_pct}% covered
                    </span>
                  )}
                </div>
                {channels && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {channels.channel_coverage.map(ch => (
                      <div key={ch.channel} className={`border rounded-xl px-4 py-3 flex items-center gap-3 ${
                        ch.has_policy ? "border-emerald-500/15" : "border-red-500/20"
                      }`}>
                        <span className={`text-lg ${ch.has_policy ? "text-emerald-400" : "text-red-400/50"}`}>
                          {ch.has_policy ? "✓" : "✗"}
                        </span>
                        <div className="flex-1">
                          <p className="text-sm text-white/60 font-mono">{ch.channel}</p>
                          <p className="text-[10px] text-white/25">{ch.has_policy ? "Policy active" : "No policy defined"}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Ingest */}
            {tab === "ingest" && (
              <div className="grid sm:grid-cols-2 gap-5">
                {/* Evaluate */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">DLPD · Policy Evaluation (no logging)</p>
                  <select value={evalForm.data_type} onChange={e => setEvalForm(p => ({ ...p, data_type: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {DATA_TYPES.map(t => <option key={t} value={t}>{t.toUpperCase()}</option>)}
                  </select>
                  <select value={evalForm.channel} onChange={e => setEvalForm(p => ({ ...p, channel: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {CHANNELS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button onClick={evaluate}
                    className="w-full py-2 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/25 transition-all">
                    Evaluate Policy
                  </button>
                  {evalResult && (
                    <div className={`border rounded-lg p-3 ${ACTION_STYLE[evalResult.decision] ?? "border-white/8"}`}>
                      <p className="text-lg font-bold font-mono">{evalResult.decision?.toUpperCase()}</p>
                      <p className="text-[10px] text-white/40">{evalResult.data_type_label}</p>
                    </div>
                  )}
                </div>

                {/* Submit event */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">DLPB · Ingest DLP Event (logged)</p>
                  <input type="text" value={evtForm.user_id} onChange={e => setEvtForm(p => ({ ...p, user_id: e.target.value }))}
                    placeholder="User ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                  <select value={evtForm.data_type} onChange={e => setEvtForm(p => ({ ...p, data_type: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {DATA_TYPES.map(t => <option key={t} value={t}>{t.toUpperCase()}</option>)}
                  </select>
                  <select value={evtForm.channel} onChange={e => setEvtForm(p => ({ ...p, channel: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {CHANNELS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input type="number" value={evtForm.bytes} onChange={e => setEvtForm(p => ({ ...p, bytes: e.target.value }))}
                    placeholder="Bytes transferred (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <textarea value={evtForm.description} onChange={e => setEvtForm(p => ({ ...p, description: e.target.value }))}
                    placeholder="Describe the event…" rows={2}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <button onClick={submitEvent} disabled={submitting || !evtForm.user_id}
                    className="w-full py-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    {submitting ? "Submitting…" : "Submit DLP Event"}
                  </button>
                  {evtResult && (
                    <div className="border border-white/8 rounded-lg p-3 text-xs space-y-1">
                      {Object.entries(evtResult).filter(([,v]) => v !== null).map(([k,v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <span className="text-white/25">{k}</span>
                          <span className={`font-mono ${
                            k === "action_taken" ? ACTION_STYLE[String(v)]?.split(" ")[0] ?? "text-white/50" : "text-white/50"
                          }`}>{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Posture report */}
            {tab === "posture" && posture && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">DLPI · DLP Posture Report — {fmt(posture.generated_at)}</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">Posture Score</p>
                    <div className={`text-4xl font-bold font-mono mb-1 ${
                      posture.posture_score >= 80 ? "text-emerald-400" :
                      posture.posture_score >= 60 ? "text-amber-400" : "text-red-400"
                    }`}>{posture.posture_score}</div>
                    <p className="text-xs text-white/30 capitalize">{posture.posture_level}</p>
                    <p className="text-[9px] font-mono text-white/15 mt-3 break-all">{posture.receipt_crta}</p>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">Regulatory Alignment</p>
                    {["NIST SP 800-53 AC-4","NIST SP 800-53 SC-28","CMMC AC.2.006","CMMC SC.3.177","HIPAA §164.312(e)","PCI DSS 3.4","GDPR Art 32"].map(r => (
                      <div key={r} className="flex items-center gap-2">
                        <span className="text-emerald-400 text-xs">✓</span>
                        <span className="text-xs text-white/40">{r}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-DLP Invention Manifest · GP-NP-156</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["DLPA","GP-#2495","Data Classification Engine — PII/PCI/PHI/CUI/classified/IP with risk weights"],
                  ["DLPB","GP-#2496","Exfiltration Detector — event capture across email/USB/cloud/print/clipboard"],
                  ["DLPC","GP-#2497","DLP Policy Engine — org-defined allow/warn/block rules per data+channel"],
                  ["DLPD","GP-#2498","Blocking Decision Gate — real-time policy evaluation before action executes"],
                  ["DLPE","GP-#2499","Violation Case Manager — detect→review→resolved/escalated lifecycle"],
                  ["DLPF","GP-#2500","Risk Scorer — per data-type risk weight → org DLP risk score (0–100)"],
                  ["DLPG","GP-#2501","Compliance Mapper — HIPAA/PCI-DSS/GDPR/CMMC/FISMA coverage per rule"],
                  ["DLPH","GP-#2502","Channel Coverage Monitor — coverage score across all 8 exfil channels"],
                  ["DLPI","GP-#2503","DLP Posture Report — CRTA-sealed exec DLP posture summary"],
                  ["DLPJ","GP-#2504","Evidence Bundle — CRTA-sealed violation evidence per case"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-sky-400/60 w-10 shrink-0">{id}</span>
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
