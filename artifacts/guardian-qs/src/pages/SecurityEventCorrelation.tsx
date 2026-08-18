/**
 * FAM-SEC — Security Event Correlation Dashboard
 * GP-#2685–#2694 · GP-NP-175
 *
 * SIEM-grade correlation: 15 rules, event ingestion, alert dedup,
 * incident case manager, escalation workflow, 6 TI feeds,
 * MITRE ATT&CK chain, evidence artifact vault, analytics.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_events: number; high_severity_events: number; open_alerts: number; critical_alerts: number; open_cases: number; correlation_rules: number; ti_feeds: number; }
interface EventRow { event_id: string; source_type: string; event_type: string; severity: string; description: string; user_name: string | null; src_ip: string | null; occurred_at: string; correlated: boolean; }
interface AlertRow { alert_id: string; rule_id: string; rule_name: string; tactic: string; severity: string; status: string; entity: string | null; fired_at: string; }
interface CaseRow { case_id: string; title: string; severity: string; status: string; tier: number; assigned_to: string | null; sla_hours: number; sla_at_risk: boolean; opened_at: string; }
interface RuleRow { id: string; name: string; tactic: string; severity: string; description: string; logic: string; }
interface TiFeed { id: string; name: string; type: string; confidence: string; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
const SEV_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/35", high: "text-orange-400 border-orange-500/30",
  High: "text-orange-400 border-orange-500/30", Critical: "text-red-400 border-red-500/35",
  medium: "text-amber-400 border-amber-500/20", Medium: "text-amber-400 border-amber-500/20",
  low: "text-sky-400 border-sky-500/15", Low: "text-sky-400 border-sky-500/15",
};
const CASE_STATUS_STYLE: Record<string, string> = {
  open: "text-red-400 border-red-500/25", triage: "text-orange-400 border-orange-500/20",
  contain: "text-amber-400 border-amber-500/20", eradicate: "text-yellow-400 border-yellow-500/20",
  recover: "text-sky-400 border-sky-500/15", closed: "text-white/20 border-white/8",
};
const SOURCE_COLOR: Record<string, string> = {
  auth: "text-sky-400", endpoint: "text-emerald-400", network: "text-orange-400",
  cloud: "text-cyan-400", email: "text-yellow-400", iam: "text-purple-400",
  vuln: "text-red-400", ids: "text-red-400",
};
const SOURCE_TYPES = ["auth","endpoint","network","cloud","email","iam","vuln","ids"] as const;
const CASE_STATUSES = ["open","triage","contain","eradicate","recover","closed"] as const;

export default function SecurityEventCorrelation() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [rules, setRules] = useState<RuleRow[]>([]);
  const [tiFeeds, setTiFeeds] = useState<TiFeed[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"events"|"alerts"|"cases"|"rules"|"ti">("events");

  // Event form
  const [evtForm, setEvtForm] = useState({ source_type: "auth", source_host: "", event_type: "", severity: "medium", user_name: "", src_ip: "", description: "" });
  const [evtResult, setEvtResult] = useState<string | null>(null);

  // Correlation form
  const [corrForm, setCorrForm] = useState({ rule_id: "", event_ids: "", entity: "" });
  const [corrResult, setCorResult] = useState<{ alert_id?: string; rule_name?: string; severity?: string; deduplicated?: boolean } | null>(null);

  // Case form
  const [caseForm, setCaseForm] = useState({ title: "", severity: "high", tactic: "", tier: 1, assigned_to: "", alert_ids: "" });
  const [caseResult, setCaseResult] = useState<string | null>(null);

  // TI lookup form
  const [tiForm, setTiForm] = useState({ feed_id: "", indicator: "", indicator_type: "ip", match_result: "clean" });
  const [tiResult, setTiResult] = useState<{ lookup_id?: string; match_result?: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, evd, ald, csd, rd, tfd] = await Promise.all([
        fetch(`${BASE}/sec/stats`).then(r => r.json()),
        fetch(`${BASE}/sec/events?limit=15`).then(r => r.json()),
        fetch(`${BASE}/sec/alerts?status=open`).then(r => r.json()),
        fetch(`${BASE}/sec/cases`).then(r => r.json()),
        fetch(`${BASE}/sec/rules`).then(r => r.json()),
        fetch(`${BASE}/sec/ti/feeds`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setEvents((evd.events ?? []) as EventRow[]);
      setAlerts((ald.alerts ?? []) as AlertRow[]);
      setCases((csd.cases ?? []) as CaseRow[]);
      setRules((rd.rules ?? []) as RuleRow[]);
      setTiFeeds((tfd.feeds ?? []) as TiFeed[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function ingestEvent() {
    if (!evtForm.event_type || !evtForm.description) return;
    const r = await fetch(`${BASE}/sec/events`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(evtForm),
    }).then(d => d.json()) as { event_id?: string };
    setEvtResult(`Event: ${r.event_id}`);
    await load();
  }

  async function correlate() {
    if (!corrForm.rule_id) return;
    const ids = corrForm.event_ids.split(",").map(s => s.trim()).filter(Boolean);
    const r = await fetch(`${BASE}/sec/correlate`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rule_id: corrForm.rule_id, event_ids: ids, entity: corrForm.entity || undefined }),
    }).then(d => d.json());
    setCorResult(r as { alert_id?: string; rule_name?: string; severity?: string; deduplicated?: boolean });
    await load();
  }

  async function createCase() {
    if (!caseForm.title) return;
    const alertIds = caseForm.alert_ids.split(",").map(s => s.trim()).filter(Boolean);
    const r = await fetch(`${BASE}/sec/cases`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...caseForm, alert_ids: alertIds }),
    }).then(d => d.json()) as { case_id?: string };
    setCaseResult(`Case: ${r.case_id}`);
    await load();
  }

  async function lookupTi() {
    if (!tiForm.feed_id || !tiForm.indicator) return;
    const r = await fetch(`${BASE}/sec/ti`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tiForm),
    }).then(d => d.json());
    setTiResult(r as { lookup_id?: string; match_result?: string });
    await load();
  }

  async function advanceCase(caseId: string, next: string) {
    await fetch(`${BASE}/sec/cases/${caseId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    await load();
  }

  const TABS = ["events","alerts","cases","rules","ti"] as const;
  const SEVERITIES = ["low","medium","high","critical"] as const;
  const MATCH_RESULTS = ["clean","suspicious","malicious"] as const;
  const IND_TYPES = ["ip","domain","hash","url","email"] as const;

  return (
    <>
      <SiteMeta title="Security Event Correlation · GP" description="FAM-SEC — SIEM-grade event correlation: 15 rules, alert dedup, incident case manager, escalation, 6 TI feeds, MITRE ATT&CK chain. NIST AU-6/SI-4/IR-4, CMMC AU.2.042." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-SEC · GP-#2685–#2694 · GP-NP-175</p>
          <h1 className="text-2xl font-bold">Security Event Correlation</h1>
          <p className="text-white/40 text-sm mt-1">SIEM-grade · 15 correlation rules · Event ingestion · Alert dedup · Incident case manager · Escalation workflow · 6 TI feeds · MITRE ATT&CK chain · Evidence artifact vault · NIST SP 800-53 AU-6/SI-4/IR-4 · CMMC AU.2.042 · CIS Controls v8 #8 #17</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-purple-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading security correlation engine…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "Total Events",    value: stats.total_events,          color: "text-white/40" },
                  { label: "High Sev Events", value: stats.high_severity_events,  color: stats.high_severity_events > 0 ? "text-orange-400" : "text-white/20" },
                  { label: "Open Alerts",     value: stats.open_alerts,           color: stats.open_alerts > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Critical Alerts", value: stats.critical_alerts,       color: stats.critical_alerts > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Open Cases",      value: stats.open_cases,            color: stats.open_cases > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Corr. Rules",     value: stats.correlation_rules,     color: "text-purple-400" },
                  { label: "TI Feeds",        value: stats.ti_feeds,              color: "text-white/30" },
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
                    tab === t ? "border-purple-400 text-purple-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t === "ti" ? "Threat Intel" : t}</button>
              ))}
            </div>

            {/* Events */}
            {tab === "events" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SECA · Event Ingestion Pipeline — {events.length} events</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Ingest Event (SECA)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={evtForm.source_type} onChange={e => setEvtForm(p => ({ ...p, source_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-400">
                      {SOURCE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={evtForm.event_type} onChange={e => setEvtForm(p => ({ ...p, event_type: e.target.value }))}
                      placeholder="Event type (auth.failed, file.delete…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                    <select value={evtForm.severity} onChange={e => setEvtForm(p => ({ ...p, severity: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SEVERITIES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={evtForm.source_host} onChange={e => setEvtForm(p => ({ ...p, source_host: e.target.value }))}
                      placeholder="Source host" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={evtForm.user_name} onChange={e => setEvtForm(p => ({ ...p, user_name: e.target.value }))}
                      placeholder="User name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={evtForm.src_ip} onChange={e => setEvtForm(p => ({ ...p, src_ip: e.target.value }))}
                      placeholder="Source IP" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={evtForm.description} onChange={e => setEvtForm(p => ({ ...p, description: e.target.value }))} rows={2}
                      placeholder="Event description" className="col-span-3 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={ingestEvent} disabled={!evtForm.event_type || !evtForm.description}
                      className="py-2 px-5 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                      Ingest (SECA) — NIST AU-6
                    </button>
                    {evtResult && <p className="text-xs text-emerald-400 font-mono">{evtResult}</p>}
                  </div>
                  {/* Correlation trigger */}
                  <div className="border-t border-white/5 pt-3 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Trigger Correlation (SECB)</p>
                    <div className="grid sm:grid-cols-3 gap-2">
                      <select value={corrForm.rule_id} onChange={e => setCorrForm(p => ({ ...p, rule_id: e.target.value }))}
                        className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        <option value="">Select rule…</option>
                        {rules.map(r => <option key={r.id} value={r.id}>{r.id} — {r.name}</option>)}
                      </select>
                      <input type="text" value={corrForm.entity} onChange={e => setCorrForm(p => ({ ...p, entity: e.target.value }))}
                        placeholder="Entity (user, IP, host…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                      <input type="text" value={corrForm.event_ids} onChange={e => setCorrForm(p => ({ ...p, event_ids: e.target.value }))}
                        placeholder="Event IDs (comma-separated)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                    <button onClick={correlate} disabled={!corrForm.rule_id}
                      className="py-2 px-5 bg-red-500/10 border border-red-500/20 text-red-400/80 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all disabled:opacity-50">
                      Correlate → Alert (SECB/SECC) — NIST SI-4
                    </button>
                    {corrResult?.rule_name && (
                      <div className={`border rounded-lg p-2 flex items-center gap-3 ${SEV_STYLE[corrResult.severity ?? ""] ?? "border-white/8"}`}>
                        <span className={`text-[9px] font-mono font-bold ${SEV_STYLE[corrResult.severity ?? ""]?.split(" ")[0] ?? ""}`}>{corrResult.severity?.toUpperCase()}</span>
                        <span className="text-[9px] font-mono text-white/40">{corrResult.rule_name}</span>
                        {corrResult.deduplicated && <span className="text-[9px] font-mono text-white/20 ml-auto">DEDUPLICATED</span>}
                        {!corrResult.deduplicated && <span className="text-[9px] font-mono text-emerald-400/60 ml-auto">→ {corrResult.alert_id}</span>}
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  {events.map(e => (
                    <div key={e.event_id} className={`border rounded-xl p-3 flex items-start gap-3 ${e.correlated ? "border-purple-500/15" : "border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono font-bold ${SOURCE_COLOR[e.source_type] ?? "text-white/20"}`}>{e.source_type}</span>
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[e.severity] ?? "border-white/8"}`}>{e.severity}</span>
                          {e.correlated && <span className="text-[9px] font-mono text-purple-400/60">CORRELATED</span>}
                          {e.user_name && <span className="text-[9px] text-white/20 font-mono">{e.user_name}</span>}
                          <span className="text-[9px] text-white/10 ml-auto font-mono">{fmt(e.occurred_at)}</span>
                        </div>
                        <p className="text-[10px] text-white/50">{e.description}</p>
                        {e.src_ip && <p className="text-[8px] text-white/15 font-mono mt-0.5">{e.event_type} · {e.src_ip}</p>}
                      </div>
                    </div>
                  ))}
                  {events.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No events ingested yet. Send your first security event above.</div>}
                </div>
              </div>
            )}

            {/* Alerts */}
            {tab === "alerts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SECC · Alert Dedup & Suppression — {alerts.length} open alerts</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Promote Alert → Case (SECD)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={caseForm.title} onChange={e => setCaseForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Incident title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                    <select value={caseForm.severity} onChange={e => setCaseForm(p => ({ ...p, severity: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SEVERITIES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={caseForm.alert_ids} onChange={e => setCaseForm(p => ({ ...p, alert_ids: e.target.value }))}
                      placeholder="Alert IDs (comma-separated)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={caseForm.assigned_to} onChange={e => setCaseForm(p => ({ ...p, assigned_to: e.target.value }))}
                      placeholder="Assigned to (SOC-analyst-1…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={createCase} disabled={!caseForm.title}
                    className="py-2 px-5 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                    Create Case (SECD) — NIST IR-4 + SP 800-61 Rev 2
                  </button>
                  {caseResult && <p className="text-xs text-emerald-400 font-mono">{caseResult}</p>}
                </div>
                <div className="space-y-2">
                  {alerts.map(a => (
                    <div key={a.alert_id} className={`border rounded-xl p-4 ${a.severity === "critical" ? "border-red-500/25" : a.severity === "high" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[a.severity] ?? "border-white/8"}`}>{a.severity}</span>
                        <span className="text-[9px] font-mono text-white/20">{a.tactic}</span>
                        {a.entity && <span className="text-[9px] text-white/15 font-mono">{a.entity}</span>}
                        <span className="text-[9px] text-white/10 ml-auto font-mono">{fmt(a.fired_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{a.rule_name}</p>
                      <p className="text-[9px] text-white/15 font-mono">{a.alert_id}</p>
                    </div>
                  ))}
                  {alerts.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No open alerts. Correlate events above to generate alerts.</div>}
                </div>
              </div>
            )}

            {/* Cases */}
            {tab === "cases" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SECD · Incident Case Manager — {cases.length} cases</p>
                <div className="space-y-3">
                  {cases.map(c => (
                    <div key={c.case_id} className={`border rounded-xl p-4 ${c.sla_at_risk ? "border-red-500/25" : c.status === "open" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-start gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CASE_STATUS_STYLE[c.status] ?? "border-white/8"}`}>{c.status}</span>
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[c.severity] ?? "border-white/8"}`}>{c.severity}</span>
                            <span className="text-[9px] font-mono text-white/20">T{c.tier}</span>
                            {c.sla_at_risk && <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1 py-0.5 rounded">SLA AT RISK</span>}
                            {c.assigned_to && <span className="text-[9px] text-white/15 font-mono">{c.assigned_to}</span>}
                            <span className="text-[9px] text-white/10 ml-auto font-mono">{fmt(c.opened_at)}</span>
                          </div>
                          <p className="text-xs font-semibold text-white/60 mb-2">{c.title}</p>
                          <p className="text-[9px] font-mono text-white/15">{c.case_id}</p>
                        </div>
                        {c.status !== "closed" && (
                          <div className="flex gap-1 flex-wrap shrink-0">
                            {CASE_STATUSES.filter(s => s !== c.status && s !== "open").slice(0, 3).map(next => (
                              <button key={next} onClick={() => advanceCase(c.case_id, next)}
                                className="text-[8px] font-mono border border-white/8 text-white/20 px-1.5 py-1 rounded hover:text-white/40 hover:border-white/15 transition-all">
                                →{next}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {cases.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No incident cases. Create one from the Alerts tab.</div>}
                </div>
              </div>
            )}

            {/* Rules */}
            {tab === "rules" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SECB · Correlation Rule Catalog — {rules.length} seeded rules</p>
                <div className="space-y-2">
                  {rules.map(r => (
                    <div key={r.id} className={`border rounded-xl p-4 ${r.severity === "Critical" ? "border-red-500/20" : r.severity === "High" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1 py-0.5 rounded">{r.id}</span>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[r.severity] ?? ""}`}>{r.severity}</span>
                        <span className="text-[9px] font-mono text-purple-400/40">{r.tactic}</span>
                        <span className="text-xs font-semibold text-white/50 ml-2">{r.name}</span>
                      </div>
                      <p className="text-[9px] text-white/25 mb-1">{r.description}</p>
                      <code className="text-[8px] text-white/15 font-mono bg-white/3 px-2 py-1 rounded block">{r.logic}</code>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TI */}
            {tab === "ti" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SECF · Threat Intelligence Enrichment — {tiFeeds.length} feeds</p>
                <div className="grid sm:grid-cols-3 gap-2 mb-5">
                  {tiFeeds.map(f => (
                    <div key={f.id} className="border border-white/8 rounded-xl p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1 py-0.5 rounded">{f.id}</span>
                        <span className={`text-[9px] font-mono ${f.confidence === "High" ? "text-emerald-400" : "text-amber-400"}`}>{f.confidence}</span>
                        <span className="text-[9px] text-white/15 font-mono ml-auto">{f.type}</span>
                      </div>
                      <p className="text-[10px] font-semibold text-white/50">{f.name}</p>
                    </div>
                  ))}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">TI Lookup (SECF)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={tiForm.feed_id} onChange={e => setTiForm(p => ({ ...p, feed_id: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select TI feed…</option>
                      {tiFeeds.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                    <select value={tiForm.indicator_type} onChange={e => setTiForm(p => ({ ...p, indicator_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {IND_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={tiForm.indicator} onChange={e => setTiForm(p => ({ ...p, indicator: e.target.value }))}
                      placeholder="Indicator value (IP, domain, hash…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                    <select value={tiForm.match_result} onChange={e => setTiForm(p => ({ ...p, match_result: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {MATCH_RESULTS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <button onClick={lookupTi} disabled={!tiForm.feed_id || !tiForm.indicator}
                    className="py-2 px-5 bg-purple-500/10 border border-purple-500/20 text-purple-400/80 text-xs font-mono rounded-lg hover:bg-purple-500/15 transition-all disabled:opacity-50">
                    Lookup (SECF) — Threat Intelligence Enrichment
                  </button>
                  {tiResult?.lookup_id && (
                    <div className={`border rounded-lg p-2 flex items-center gap-2 ${tiResult.match_result === "malicious" ? "border-red-500/25 text-red-400" : tiResult.match_result === "suspicious" ? "border-amber-500/20 text-amber-400" : "border-emerald-500/15 text-emerald-400"}`}>
                      <span className="text-[9px] font-mono font-bold">{tiResult.match_result?.toUpperCase()}</span>
                      <span className="text-[9px] font-mono text-white/20 ml-auto">{tiResult.lookup_id}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-SEC Invention Manifest · GP-NP-175</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["SECA","GP-#2685","Event Ingestion Pipeline — 8 source types, normalized schema NIST AU-6"],
                  ["SECB","GP-#2686","Correlation Rule Engine — 15 seeded DSL rules + custom tactic/severity filters"],
                  ["SECC","GP-#2687","Alert Dedup & Suppression — hash-based dedup + 15-min suppress window"],
                  ["SECD","GP-#2688","Incident Case Manager — 6-phase lifecycle open→triage→contain→eradicate→recover→close"],
                  ["SECE","GP-#2689","Escalation Workflow — tier-1/2/3 assignment + SLA clock + breach detection"],
                  ["SECF","GP-#2690","Threat Intelligence Enrichment — 6 seeded TI feed integrations + indicator lookup"],
                  ["SECG","GP-#2691","MITRE ATT&CK Correlation Chain — tactic→technique→sub-technique per case"],
                  ["SECH","GP-#2692","Evidence Artifact Vault — case-scoped artifact store (pcap/log/hash/timeline)"],
                  ["SECI","GP-#2693","Security Event Analytics — time-series + by-source/severity top-N aggregations"],
                  ["SECJ","GP-#2694","Security Event Evidence Bundle — CRTA-sealed full SIEM compliance pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-purple-400/60 w-10 shrink-0">{id}</span>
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
