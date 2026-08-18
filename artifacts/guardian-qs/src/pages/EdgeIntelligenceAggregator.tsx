/**
 * FAM-EIA — Edge Intelligence Aggregator Dashboard
 * GP-#2415–#2424 · GP-NP-148
 *
 * Daily sovereign intelligence digest: 7-day posture trend, risk trajectory,
 * priority actions, AI executive brief, scheduled email delivery, digest archive.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface TrendResult {
  direction: "improving" | "degrading" | "stable";
  delta: number;
  avg: number;
}

interface DailySeries {
  dates: string[];
  compositeScores: number[];
  threatCounts: number[];
  hnlHighEvents: number[];
  bbwLoot: number[];
}

interface TrendData {
  series: DailySeries;
  trends: { posture: TrendResult; threats: TrendResult; hnl: TrendResult; bbw: TrendResult };
  projections: { posture24h: number; threats24h: number; hnl24h: number };
}

interface Action {
  rank: number;
  action: string;
  urgency: number;
  source: string;
}

interface Digest {
  id: number;
  digest_id: string;
  composite_avg: string;
  threat_trend: string;
  risk_24h: number;
  top_source: string;
  brief: string | null;
  created_at: string;
}

interface Schedule {
  id: number;
  hour_utc: number;
  recipients: string[];
  enabled: boolean;
  last_run_at: string | null;
}

interface RegAlert {
  id: number;
  framework: string;
  title: string;
  severity: string;
  created_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

function trendColor(d: TrendResult["direction"]) {
  return d === "improving" ? "text-emerald-400" : d === "degrading" ? "text-red-400" : "text-amber-400";
}

function trendIcon(d: TrendResult["direction"]) {
  return d === "improving" ? "↑" : d === "degrading" ? "↓" : "→";
}

function riskColor(r: number) {
  return r >= 70 ? "text-red-400" : r >= 40 ? "text-amber-400" : "text-emerald-400";
}

const SRC_COLOR: Record<string, string> = {
  OTW: "text-orange-400", HNL: "text-purple-400", BBW: "text-sky-400",
  CSC: "text-emerald-400", EIA: "text-white/40",
};

// ── Mini bar chart ─────────────────────────────────────────────────────────────
function MiniBar({ values, color, label, dates }: {
  values: number[]; color: string; label: string; dates: string[];
}) {
  const max = Math.max(...values, 1);
  return (
    <div>
      <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1.5">{label}</p>
      <div className="flex items-end gap-1 h-16">
        {values.map((v, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-0.5" title={`${dates[i]?.slice(5)}: ${v}`}>
            <div
              className="w-full rounded-sm transition-all"
              style={{ height: `${Math.max(2, (v / max) * 56)}px`, background: color, opacity: v === 0 ? 0.2 : 0.85 }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-1">
        <span className="text-[9px] text-white/20 font-mono">{dates[0]?.slice(5)}</span>
        <span className="text-[9px] text-white/20 font-mono">{dates[dates.length - 1]?.slice(5)}</span>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function EdgeIntelligenceAggregator() {
  const [trendData, setTrendData] = useState<TrendData | null>(null);
  const [actions, setActions] = useState<Action[]>([]);
  const [digests, setDigests] = useState<Digest[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [regAlerts, setRegAlerts] = useState<RegAlert[]>([]);
  const [brief, setBrief] = useState<string | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [lastDelivery, setLastDelivery] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "actions" | "archive" | "schedule" | "alerts">("overview");
  const [scheduleEdit, setScheduleEdit] = useState<{ hour_utc: number; recipients: string } | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const load = useCallback(async () => {
    try {
      const [td, ad, dd, sd, rd] = await Promise.all([
        fetch(`${BASE}/eia/trends`).then(r => r.json()),
        fetch(`${BASE}/eia/actions`).then(r => r.json()),
        fetch(`${BASE}/eia/digests?limit=10`).then(r => r.json()),
        fetch(`${BASE}/eia/schedule`).then(r => r.json()),
        fetch(`${BASE}/eia/reg-alerts`).then(r => r.json()),
      ]);
      setTrendData(td as TrendData);
      setActions((ad.actions ?? []) as Action[]);
      setDigests((dd.digests ?? []) as Digest[]);
      setSchedule(sd as Schedule | null);
      setRegAlerts((rd.alerts ?? []) as RegAlert[]);
      if (sd) setScheduleEdit({ hour_utc: sd.hour_utc, recipients: (sd.recipients ?? []).join(", ") });
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function getBrief() {
    setBriefing(true);
    setBrief(null);
    try {
      const r = await fetch(`${BASE}/eia/brief`, { method: "POST" }).then(d => d.json()) as { brief?: string };
      setBrief(r.brief ?? "Brief unavailable.");
    } finally { setBriefing(false); }
  }

  async function deliver() {
    setDelivering(true);
    try {
      const r = await fetch(`${BASE}/eia/deliver`, { method: "POST" }).then(d => d.json()) as { digest?: { digest_id: string } };
      setLastDelivery(r.digest?.digest_id ?? "sent");
      await load();
    } finally { setDelivering(false); }
  }

  async function saveSchedule() {
    if (!scheduleEdit) return;
    setSavingSchedule(true);
    try {
      const recipients = scheduleEdit.recipients
        .split(/[,\s]+/)
        .map(s => s.trim())
        .filter(Boolean);
      await fetch(`${BASE}/eia/schedule`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hour_utc: scheduleEdit.hour_utc, recipients }),
      });
      await load();
    } finally { setSavingSchedule(false); }
  }

  const td = trendData;
  const riskNow = td
    ? Math.min(100, Math.round((100 - (td.series.compositeScores[6] ?? 50)) * 0.5 + Math.min(50, (td.series.threatCounts[6] ?? 0) * 5)))
    : 0;

  const TABS = ["overview", "actions", "archive", "schedule", "alerts"] as const;

  return (
    <>
      <SiteMeta title="Edge Intelligence Aggregator · GP" description="FAM-EIA — Daily sovereign cyber intelligence digest with trend analysis and AI executive brief." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-EIA · GP-#2415–#2424 · GP-NP-148</p>
            <h1 className="text-2xl font-bold">Edge Intelligence Aggregator</h1>
            <p className="text-white/40 text-sm mt-1">7-day trend analysis · risk projection · AI executive brief · scheduled email digest</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={getBrief}
              disabled={briefing}
              className="flex items-center gap-2 px-4 py-2 bg-purple-500/15 border border-purple-500/30 text-purple-300 text-sm rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50"
            >
              {briefing ? "…" : "✦"} {briefing ? "Generating…" : "AI Brief"}
            </button>
            <button
              onClick={deliver}
              disabled={delivering}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50"
            >
              {delivering ? "…" : "✉"} {delivering ? "Sending…" : "Deliver Now"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-purple-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Aggregating edge intelligence…</p>
          </div>
        ) : (
          <>
            {/* Delivery success */}
            {lastDelivery && (
              <div className="border border-emerald-500/20 bg-emerald-500/5 rounded-xl px-4 py-2.5 mb-5 text-xs text-emerald-400 font-mono">
                ✓ Digest delivered: {lastDelivery} · recipients notified
              </div>
            )}

            {/* AI Brief */}
            {brief && (
              <div className="border border-purple-500/30 bg-purple-500/8 rounded-xl p-5 mb-6">
                <p className="text-[10px] font-mono text-purple-400 uppercase tracking-widest mb-2">EIAD · AI Executive Brief</p>
                <p className="text-sm text-purple-100 leading-relaxed">{brief}</p>
              </div>
            )}

            {/* Stats row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              {[
                { label: "Risk Score", value: riskNow, suffix: "/100", color: riskColor(riskNow) },
                { label: "Posture Trend", value: td ? trendIcon(td.trends.posture.direction) + " " + td.trends.posture.direction.toUpperCase() : "—", suffix: "", color: td ? trendColor(td.trends.posture.direction) : "text-white/30" },
                { label: "24h Risk Proj.", value: td?.projections.posture24h ?? 0, suffix: "", color: "text-sky-400" },
                { label: "Priority Actions", value: actions.length, suffix: "", color: actions.length > 0 ? "text-orange-400" : "text-emerald-400" },
              ].map(stat => (
                <div key={stat.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                  <div className={`text-xl font-bold font-mono mb-0.5 ${stat.color}`}>{stat.value}{stat.suffix}</div>
                  <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{stat.label}</div>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t
                      ? "border-purple-400 text-purple-400"
                      : "border-transparent text-white/40 hover:text-white/60"
                  }`}
                >
                  {t}{t === "alerts" && regAlerts.length > 0 ? ` (${regAlerts.length})` : ""}
                  {t === "archive" && digests.length > 0 ? ` (${digests.length})` : ""}
                </button>
              ))}
            </div>

            {/* Overview tab */}
            {tab === "overview" && td && (
              <div className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-5">
                  {/* Trend charts */}
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-5">
                    <MiniBar values={td.series.compositeScores} color="#34d399" label="Posture Score (7d)" dates={td.series.dates} />
                    <MiniBar values={td.series.threatCounts}    color="#f97316" label="Active Threats (7d)" dates={td.series.dates} />
                    <MiniBar values={td.series.hnlHighEvents}   color="#a78bfa" label="HNL High Events (7d)" dates={td.series.dates} />
                    <MiniBar values={td.series.bbwLoot}         color="#38bdf8" label="BBW Loot Added (7d)" dates={td.series.dates} />
                  </div>

                  {/* Trend analysis */}
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-4">EIAB · Trend Analysis</p>
                    <div className="space-y-4">
                      {[
                        { label: "Posture (higher = better)", t: td.trends.posture, good: true },
                        { label: "Active Threats (lower = better)", t: td.trends.threats, good: false },
                        { label: "HNL High Events (lower = better)", t: td.trends.hnl, good: false },
                        { label: "BBW Loot (lower = better)", t: td.trends.bbw, good: false },
                      ].map(({ label, t }) => (
                        <div key={label}>
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-xs text-white/50">{label}</span>
                            <div className="flex items-center gap-2">
                              <span className={`text-xs font-bold font-mono ${trendColor(t.direction)}`}>
                                {trendIcon(t.direction)} {t.direction.toUpperCase()}
                              </span>
                              <span className="text-[10px] text-white/30 font-mono">avg {t.avg}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/8">
                      <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">EIAC · 24h Risk Projection</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: "Posture", value: td.projections.posture24h, suffix: "" },
                          { label: "Threats", value: td.projections.threats24h, suffix: "" },
                          { label: "HNL Events", value: td.projections.hnl24h,   suffix: "" },
                        ].map(p => (
                          <div key={p.label} className="text-center border border-white/8 rounded-lg p-2">
                            <div className="text-base font-bold font-mono text-sky-400">{p.value}{p.suffix}</div>
                            <div className="text-[9px] text-white/25 uppercase">{p.label}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-white/8 text-[10px] text-white/20 font-mono">
                      Schedule: daily {schedule?.hour_utc ?? 7}:00 UTC · {schedule?.enabled ? "enabled" : "paused"}
                      {schedule?.last_run_at && <span className="ml-2">· last: {fmt(schedule.last_run_at)}</span>}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Actions tab */}
            {tab === "actions" && (
              <div>
                {actions.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl">
                    <p className="text-2xl mb-2">✓</p>
                    <p className="text-white/40 text-sm">No priority actions — posture is clear.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {actions.map((a, i) => (
                      <div key={i} className="border border-white/8 bg-white/2 rounded-xl p-4 flex gap-4 items-start">
                        <div className="text-2xl font-bold font-mono text-white/20 w-8 shrink-0 text-center mt-0.5">{a.rank}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white leading-relaxed">{a.action}</p>
                          <div className="flex items-center gap-3 mt-2">
                            <span className={`text-[10px] font-mono ${SRC_COLOR[a.source] ?? "text-white/30"}`}>{a.source}</span>
                            <div className="flex items-center gap-1">
                              <div className="h-1 bg-white/8 rounded-full w-24 overflow-hidden">
                                <div className="h-full rounded-full bg-orange-400" style={{ width: `${a.urgency}%` }} />
                              </div>
                              <span className={`text-[10px] font-mono font-bold ${a.urgency >= 80 ? "text-red-400" : a.urgency >= 50 ? "text-amber-400" : "text-emerald-400"}`}>
                                {a.urgency}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Archive tab */}
            {tab === "archive" && (
              <div>
                {digests.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl">
                    <p className="text-white/30 text-sm">No digests yet — click "Deliver Now" to generate the first one.</p>
                  </div>
                ) : (
                  <div className="border border-white/8 rounded-xl overflow-hidden">
                    <div className="grid grid-cols-[1fr_80px_80px_80px_120px] gap-3 px-4 py-2.5 bg-white/3 border-b border-white/8 text-[10px] font-mono text-white/30 uppercase tracking-widest">
                      <span>Digest ID</span><span>Risk</span><span>Trend</span><span>Source</span><span>Created</span>
                    </div>
                    {digests.map(d => (
                      <div key={d.digest_id} className="grid grid-cols-[1fr_80px_80px_80px_120px] gap-3 px-4 py-3 border-b border-white/5 last:border-0 items-center text-sm">
                        <span className="font-mono text-xs text-white/50 truncate">{d.digest_id}</span>
                        <span className={`font-mono text-xs font-bold ${riskColor(d.risk_24h)}`}>{d.risk_24h}/100</span>
                        <span className={`text-[10px] font-mono font-bold ${
                          d.threat_trend === "IMPROVING" ? "text-emerald-400" :
                          d.threat_trend === "DEGRADING" ? "text-red-400" : "text-amber-400"
                        }`}>{d.threat_trend}</span>
                        <span className={`text-[10px] font-mono ${SRC_COLOR[d.top_source] ?? "text-white/30"}`}>{d.top_source}</span>
                        <span className="text-[10px] text-white/30 font-mono">{fmt(d.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Schedule tab */}
            {tab === "schedule" && scheduleEdit && (
              <div className="border border-white/8 bg-white/2 rounded-xl p-5 max-w-lg">
                <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-5">EIAE · Digest Schedule Configuration</p>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-white/50 mb-1.5">Delivery hour (UTC)</label>
                    <input
                      type="number"
                      min={0} max={23}
                      value={scheduleEdit.hour_utc}
                      onChange={e => setScheduleEdit(prev => prev ? { ...prev, hour_utc: Number(e.target.value) } : prev)}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-purple-400"
                    />
                    <p className="text-[10px] text-white/25 mt-1">Digest runs once daily at this UTC hour. 7 = 07:00 UTC.</p>
                  </div>
                  <div>
                    <label className="block text-xs text-white/50 mb-1.5">Recipients (comma-separated emails)</label>
                    <input
                      type="text"
                      value={scheduleEdit.recipients}
                      onChange={e => setScheduleEdit(prev => prev ? { ...prev, recipients: e.target.value } : prev)}
                      placeholder="kojie@guardianposse.com, team@example.com"
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-purple-400"
                    />
                    <p className="text-[10px] text-white/25 mt-1">Your GMAIL_EMAIL is always included as the default sender/recipient.</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={saveSchedule}
                      disabled={savingSchedule}
                      className="px-5 py-2 bg-purple-500/20 border border-purple-500/40 text-purple-300 text-sm rounded-lg hover:bg-purple-500/30 transition-all disabled:opacity-50"
                    >
                      {savingSchedule ? "Saving…" : "Save Schedule"}
                    </button>
                    {schedule?.last_run_at && (
                      <span className="text-xs text-white/30 font-mono">Last run: {fmt(schedule.last_run_at)}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Regulatory Alerts tab */}
            {tab === "alerts" && (
              <div className="space-y-3">
                {regAlerts.map(a => (
                  <div key={a.id} className={`border rounded-xl p-4 ${
                    a.severity === "high" ? "border-red-500/30 bg-red-500/5" :
                    a.severity === "medium" ? "border-amber-500/30 bg-amber-500/5" :
                    "border-white/8 bg-white/2"
                  }`}>
                    <div className="flex items-start gap-3">
                      <span className={`text-[10px] font-mono font-bold border px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${
                        a.severity === "high" ? "border-red-500/40 text-red-400" :
                        a.severity === "medium" ? "border-amber-500/40 text-amber-400" :
                        "border-white/10 text-white/30"
                      }`}>{a.framework}</span>
                      <p className="text-sm text-white/80">{a.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-EIA Invention Manifest · GP-NP-148</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["EIAA", "GP-#2415", "Intelligence Aggregator — 7-day multi-source data pull"],
                  ["EIAB", "GP-#2416", "Trend Analyzer — moving-window direction + delta"],
                  ["EIAC", "GP-#2417", "Risk Predictor — linear projection for next 24h"],
                  ["EIAD", "GP-#2418", "Executive Brief Generator — GPT-4o-mini C-suite summary"],
                  ["EIAE", "GP-#2419", "Digest Scheduler — daily UTC-hour delivery"],
                  ["EIAF", "GP-#2420", "Evidence Bundle Linker — digest ↔ CSC snapshot CRTA"],
                  ["EIAG", "GP-#2421", "Priority Action List — top-5 by urgency score"],
                  ["EIAB", "GP-#2422", "Regulatory Alert Scanner — NIST/CMMC change feed"],
                  ["EIAI", "GP-#2423", "Digest Archive — searchable historical digest store"],
                  ["EIAJ", "GP-#2424", "Digest Export — JSON + styled HTML email delivery"],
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
