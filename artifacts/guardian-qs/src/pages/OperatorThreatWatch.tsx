/**
 * FAM-OTW — Operator Threat Watch Dashboard
 * GP-#2395–#2404 · GP-NP-146
 *
 * Unified threat watch surface: aggregates BBW USB red-team findings,
 * HNL network log threats, and manual entries into a single live dashboard
 * with severity scoring, operator ACK/escalate/dismiss actions, and AI brief.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Threat {
  id: number;
  threat_id: string;
  source: "bbw" | "hnl" | "manual";
  category: string;
  severity: number;
  title: string;
  detail: string | null;
  device_ip: string | null;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  escalated: boolean;
  dismissed: boolean;
  receipt_crta: string | null;
  created_at: string;
}

interface SweepRun {
  run_id: string;
  threats_found: number;
  threats_new: number;
  duration_ms: number;
  created_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const BASE = getApiBase();

const SEV_COLOR = (s: number) =>
  s >= 80 ? "text-red-400" : s >= 60 ? "text-orange-400" : s >= 40 ? "text-amber-400" : "text-emerald-400";

const SEV_BG = (s: number) =>
  s >= 80 ? "bg-red-500/15 border-red-500/30" : s >= 60 ? "bg-orange-500/15 border-orange-500/30"
  : s >= 40 ? "bg-amber-500/15 border-amber-500/30" : "bg-emerald-500/15 border-emerald-500/30";

const SOURCE_LABEL: Record<string, string> = { bbw: "BBW USB", hnl: "HNL Net", manual: "Manual" };
const SOURCE_COLOR: Record<string, string> = {
  bbw: "text-sky-400", hnl: "text-purple-400", manual: "text-white/50",
};

function scoreColor(s: number) {
  if (s >= 80) return "text-red-400";
  if (s >= 60) return "text-orange-400";
  if (s >= 40) return "text-amber-400";
  if (s >= 20) return "text-emerald-400";
  return "text-white/40";
}

function scoreLabel(s: number) {
  if (s >= 80) return "CRITICAL";
  if (s >= 60) return "HIGH";
  if (s >= 40) return "MEDIUM";
  if (s >= 20) return "LOW";
  return "CLEAR";
}

function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

// ── Threat Score Gauge ────────────────────────────────────────────────────────

function ScoreGauge({ score, level, activeThreats }: { score: number; level: string; activeThreats: number }) {
  const radius = 54;
  const circ = 2 * Math.PI * radius;
  const arc = circ * 0.75; // 270° sweep
  const offset = arc - (score / 100) * arc;

  return (
    <div className="relative flex flex-col items-center">
      <svg width="140" height="105" viewBox="0 0 140 105">
        <path
          d="M 14 98 A 56 56 0 1 1 126 98"
          fill="none" stroke="#1e293b" strokeWidth="10" strokeLinecap="round"
        />
        <path
          d="M 14 98 A 56 56 0 1 1 126 98"
          fill="none"
          stroke={score >= 80 ? "#ef4444" : score >= 60 ? "#f97316" : score >= 40 ? "#f59e0b" : "#10b981"}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={arc}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
        <text x="70" y="80" textAnchor="middle" className="font-mono" style={{ fill: "white", fontSize: 26, fontWeight: 700 }}>
          {score}
        </text>
      </svg>
      <div className={`text-xs font-mono font-bold tracking-widest -mt-1 ${scoreColor(score)}`}>{level}</div>
      <div className="text-[10px] text-white/30 mt-0.5">{activeThreats} active threat{activeThreats !== 1 ? "s" : ""}</div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function OperatorThreatWatch() {
  const [threats, setThreats] = useState<Threat[]>([]);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState("CLEAR");
  const [activeThreats, setActiveThreats] = useState(0);
  const [lastSweep, setLastSweep] = useState<SweepRun | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const [brief, setBrief] = useState<string | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [actioning, setActioning] = useState<string | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);
  const [minSev, setMinSev] = useState(0);
  const [filterSource, setFilterSource] = useState("all");
  const [liveEvents, setLiveEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const briefRef = useRef<HTMLDivElement>(null);

  const loadThreats = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        limit: "200",
        dismissed: showDismissed ? "true" : "false",
        min_severity: String(minSev),
      });
      if (filterSource !== "all") params.set("source", filterSource);
      const [tr, sr] = await Promise.all([
        fetch(`${BASE}/otw/threats?${params}`).then(r => r.json()),
        fetch(`${BASE}/otw/sweep/last`).then(r => r.json()),
      ]);
      setThreats((tr.threats ?? []) as Threat[]);
      setScore(tr.watch_score ?? 0);
      setLevel(scoreLabel(tr.watch_score ?? 0));
      setActiveThreats(tr.total ?? 0);
      setLastSweep(sr as SweepRun | null);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, [showDismissed, minSev, filterSource]);

  useEffect(() => { loadThreats(); }, [loadThreats]);

  // SSE live feed (OTWD)
  useEffect(() => {
    const es = new EventSource(`${BASE}/otw/feed`);
    es.addEventListener("threats_updated", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { inserted: number };
      setLiveEvents(prev => [`+${d.inserted} new threat(s) swept`, ...prev.slice(0, 9)]);
      loadThreats();
    });
    es.addEventListener("threat_acked", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { threatId: string };
      setLiveEvents(prev => [`ACK: ${d.threatId.slice(0, 20)}…`, ...prev.slice(0, 9)]);
      loadThreats();
    });
    es.addEventListener("threat_escalated", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { threatId: string };
      setLiveEvents(prev => [`⚠ ESCALATED: ${d.threatId.slice(0, 16)}…`, ...prev.slice(0, 9)]);
    });
    return () => es.close();
  }, [loadThreats]);

  async function sweep() {
    setSweeping(true);
    try {
      await fetch(`${BASE}/otw/sweep`, { method: "POST" });
      await loadThreats();
    } finally { setSweeping(false); }
  }

  async function requestBrief() {
    setBriefing(true);
    setBrief(null);
    try {
      const r = await fetch(`${BASE}/otw/brief`, { method: "POST" });
      const d = await r.json() as { brief: string };
      setBrief(d.brief ?? "No brief returned.");
      setTimeout(() => briefRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch { setBrief("Brief generation failed."); }
    finally { setBriefing(false); }
  }

  async function action(threatId: string, verb: "ack" | "escalate" | "dismiss") {
    setActioning(threatId + verb);
    try {
      await fetch(`${BASE}/otw/threats/${encodeURIComponent(threatId)}/${verb}`, { method: "POST" });
      await loadThreats();
    } finally { setActioning(null); }
  }

  const visibleThreats = threats.filter(t => showDismissed || !t.dismissed);
  const unacked = visibleThreats.filter(t => !t.acknowledged_at && !t.dismissed);
  const escalated = visibleThreats.filter(t => t.escalated && !t.dismissed);

  return (
    <>
      <SiteMeta title="Operator Threat Watch · GP" description="FAM-OTW — Unified sovereign threat aggregation and response surface." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-mono text-white/30 uppercase tracking-widest">FAM-OTW · GP-#2395–#2404 · GP-NP-146</span>
            </div>
            <h1 className="text-2xl font-bold">Operator Threat Watch</h1>
            <p className="text-white/40 text-sm mt-1">Aggregates BBW USB red-team + HNL network logs → CRTA-sealed threat stream</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={sweep}
              disabled={sweeping}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50"
            >
              <span className={sweeping ? "animate-spin inline-block" : ""}>⟳</span>
              {sweeping ? "Sweeping…" : "Run Sweep"}
            </button>
            <button
              onClick={requestBrief}
              disabled={briefing}
              className="flex items-center gap-2 px-4 py-2 bg-purple-500/15 border border-purple-500/30 text-purple-300 text-sm rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50"
            >
              {briefing ? "…" : "✦"} {briefing ? "Generating brief…" : "AI Brief"}
            </button>
            <a
              href={`${BASE}/otw/export?format=json`}
              download
              className="px-3 py-2 border border-white/10 text-white/40 text-sm rounded-lg hover:text-white hover:border-white/20 transition-all"
            >
              ↓ Export
            </a>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          <div className="col-span-2 sm:col-span-1 border border-white/10 bg-white/3 rounded-xl p-4 flex items-center justify-center">
            <ScoreGauge score={score} level={level} activeThreats={activeThreats} />
          </div>
          {[
            { label: "Unacknowledged", value: unacked.length, color: unacked.length > 0 ? "text-red-400" : "text-white/40" },
            { label: "Escalated", value: escalated.length, color: escalated.length > 0 ? "text-orange-400" : "text-white/40" },
            { label: "Total threats", value: threats.length, color: "text-white" },
          ].map(stat => (
            <div key={stat.label} className="border border-white/8 bg-white/3 rounded-xl p-4 text-center">
              <div className={`text-2xl font-bold font-mono mb-1 ${stat.color}`}>{stat.value}</div>
              <div className="text-[10px] text-white/30 uppercase tracking-wider font-mono">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* AI Brief */}
        {brief && (
          <div ref={briefRef} className="border border-purple-500/30 bg-purple-500/8 rounded-xl p-5 mb-6">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-[10px] font-mono text-purple-400 uppercase tracking-widest">OTWJ · AI Threat Intelligence Brief</span>
            </div>
            <p className="text-sm text-purple-100 leading-relaxed">{brief}</p>
          </div>
        )}

        {/* Live event log */}
        {liveEvents.length > 0 && (
          <div className="border border-emerald-500/20 bg-emerald-500/5 rounded-xl p-4 mb-6">
            <p className="text-[10px] font-mono text-emerald-400 uppercase tracking-widest mb-2">OTWD · Live Feed</p>
            {liveEvents.slice(0, 4).map((ev, i) => (
              <p key={i} className="text-xs text-emerald-300 font-mono">
                <span className="text-white/20">{">"}</span> {ev}
              </p>
            ))}
          </div>
        )}

        {/* Last sweep */}
        {lastSweep && (
          <div className="border border-white/8 bg-white/2 rounded-xl px-4 py-2.5 mb-6 flex flex-wrap gap-4 text-xs font-mono text-white/40">
            <span>Last sweep: <span className="text-white/60">{fmt(lastSweep.created_at)}</span></span>
            <span>Found: <span className="text-white/60">{lastSweep.threats_found}</span></span>
            <span>New: <span className="text-amber-400">{lastSweep.threats_new}</span></span>
            <span>Duration: <span className="text-white/60">{lastSweep.duration_ms}ms</span></span>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <p className="text-xs text-white/30 font-mono mr-1">Filter:</p>
          {(["all", "bbw", "hnl", "manual"] as const).map(s => (
            <button
              key={s}
              onClick={() => setFilterSource(s)}
              className={`px-2.5 py-1 text-xs rounded-lg border transition-all capitalize ${
                filterSource === s
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                  : "border-white/10 text-white/40 hover:text-white/60"
              }`}
            >
              {s === "all" ? "All sources" : SOURCE_LABEL[s]}
            </button>
          ))}
          <div className="flex items-center gap-2 ml-2">
            <span className="text-xs text-white/30 font-mono">Min severity:</span>
            <select
              value={minSev}
              onChange={e => setMinSev(Number(e.target.value))}
              className="bg-white/5 border border-white/10 rounded text-xs text-white/60 px-2 py-1"
            >
              {[0, 25, 50, 75, 80].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-white/40 ml-auto cursor-pointer">
            <input type="checkbox" checked={showDismissed} onChange={e => setShowDismissed(e.target.checked)}
              className="accent-emerald-500" />
            Show dismissed
          </label>
        </div>

        {/* Threat table */}
        {loading ? (
          <div className="text-center py-16 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-emerald-400 rounded-full animate-spin mx-auto mb-2" />
            <p className="text-sm">Loading threats…</p>
          </div>
        ) : visibleThreats.length === 0 ? (
          <div className="text-center py-16 border border-white/8 rounded-xl">
            <p className="text-4xl mb-3">🛡️</p>
            <p className="text-white/40 text-sm">No threats to display — watch is clear.</p>
            <button onClick={sweep} className="mt-4 text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-500/20 px-3 py-1.5 rounded-lg transition-colors">
              Run a sweep
            </button>
          </div>
        ) : (
          <div className="border border-white/8 rounded-xl overflow-hidden">
            <div className="grid grid-cols-[auto_auto_1fr_auto_auto] gap-3 px-4 py-2.5 bg-white/3 border-b border-white/8 text-[10px] font-mono text-white/30 uppercase tracking-widest">
              <span>Sev</span>
              <span>Source</span>
              <span>Title</span>
              <span>Time</span>
              <span>Actions</span>
            </div>
            {visibleThreats.map(t => {
              const isActioning = actioning?.startsWith(t.threat_id);
              return (
                <div
                  key={t.threat_id}
                  className={`grid grid-cols-[auto_auto_1fr_auto_auto] gap-3 px-4 py-3 border-b border-white/5 last:border-0 items-center transition-colors hover:bg-white/2 ${
                    t.dismissed ? "opacity-40" : t.escalated ? "bg-orange-500/4" : t.acknowledged_at ? "opacity-60" : ""
                  }`}
                >
                  {/* Severity badge */}
                  <div className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${SEV_BG(t.severity)}`}>
                    <span className={SEV_COLOR(t.severity)}>{t.severity}</span>
                  </div>

                  {/* Source */}
                  <div className={`text-[10px] font-mono whitespace-nowrap ${SOURCE_COLOR[t.source] ?? "text-white/40"}`}>
                    {SOURCE_LABEL[t.source] ?? t.source}
                  </div>

                  {/* Title + detail */}
                  <div className="min-w-0">
                    <p className={`text-sm truncate ${t.escalated ? "text-orange-300 font-semibold" : "text-white"}`}>
                      {t.escalated && <span className="mr-1">⚠</span>}
                      {t.title}
                    </p>
                    {t.device_ip && (
                      <p className="text-[11px] text-white/30 font-mono">{t.device_ip}</p>
                    )}
                    {t.acknowledged_at && (
                      <p className="text-[10px] text-emerald-400/60 font-mono">
                        ACK by {t.acknowledged_by ?? "operator"} · {fmt(t.acknowledged_at)}
                      </p>
                    )}
                  </div>

                  {/* Time */}
                  <div className="text-[10px] text-white/30 font-mono whitespace-nowrap text-right">
                    {fmt(t.created_at)}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5">
                    {!t.acknowledged_at && !t.dismissed && (
                      <button
                        onClick={() => action(t.threat_id, "ack")}
                        disabled={isActioning}
                        title="Acknowledge"
                        className="px-2 py-1 text-[10px] font-mono border border-emerald-500/30 text-emerald-400 rounded hover:bg-emerald-500/15 transition-all disabled:opacity-50"
                      >
                        {isActioning ? "…" : "ACK"}
                      </button>
                    )}
                    {!t.escalated && !t.dismissed && (
                      <button
                        onClick={() => action(t.threat_id, "escalate")}
                        disabled={isActioning}
                        title="Escalate"
                        className="px-2 py-1 text-[10px] font-mono border border-orange-500/30 text-orange-400 rounded hover:bg-orange-500/15 transition-all disabled:opacity-50"
                      >
                        {isActioning ? "…" : "ESC"}
                      </button>
                    )}
                    {!t.dismissed && (
                      <button
                        onClick={() => action(t.threat_id, "dismiss")}
                        disabled={isActioning}
                        title="Dismiss"
                        className="px-2 py-1 text-[10px] font-mono border border-white/10 text-white/30 rounded hover:text-white/60 hover:border-white/20 transition-all disabled:opacity-50"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Invention manifest */}
        <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
          <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-OTW Invention Manifest · GP-NP-146</p>
          <div className="grid sm:grid-cols-2 gap-1.5">
            {[
              ["OTWA", "GP-#2395", "Threat Aggregator — BBW + HNL multi-source pull + dedup"],
              ["OTWB", "GP-#2396", "Severity Scorer — 0-100 composite + recency decay"],
              ["OTWC", "GP-#2397", "Alert Dispatcher — email + SMS for severity ≥ 80"],
              ["OTWD", "GP-#2398", "Watch Dashboard Feed — SSE live threat stream"],
              ["OTWE", "GP-#2399", "Threat Receipt Chain — CRTA-sealed per threat record"],
              ["OTWF", "GP-#2400", "Evidence Export — JSON + CSV download"],
              ["OTWG", "GP-#2401", "Operator Acknowledgment — ack/escalate/dismiss + seal"],
              ["OTWH", "GP-#2402", "Scheduled Threat Sweep — 5-min background loop"],
              ["OTWI", "GP-#2403", "Threat Correlation Engine — group by IP/time window"],
              ["OTWJ", "GP-#2404", "Threat Intelligence Brief — AI daily operator summary"],
            ].map(([id, gp, desc]) => (
              <div key={id} className="flex gap-2 text-xs">
                <span className="font-mono text-emerald-400/60 w-10 shrink-0">{id}</span>
                <span className="text-white/20 font-mono w-16 shrink-0">{gp}</span>
                <span className="text-white/40">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
