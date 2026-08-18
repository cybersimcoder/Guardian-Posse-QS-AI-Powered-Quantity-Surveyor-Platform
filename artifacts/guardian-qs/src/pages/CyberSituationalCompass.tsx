/**
 * FAM-CSC — Cyber Situational Compass Dashboard
 * GP-#2405–#2414 · GP-NP-147
 *
 * Unified sovereign situational awareness: NIST CSF five-function scoring,
 * CMMC L2 practice coverage, incident timeline, gap analysis, AI posture plan.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface Compass {
  identify: number; protect: number; detect: number; respond: number; recover: number;
  composite: number; threat_count: number; acked_count: number;
  lna_devices: number; hnl_events: number; bbw_loot: number; computed_at: string;
}

interface Gap {
  id?: number; csf_function: string; practice_id: string; gap_desc: string;
  severity: number; remediation: string;
}

interface TimelineEvent {
  source: string; title: string; severity: string; created_at: string;
  resolved: boolean; ref_id: string;
}

interface CmmcDomain {
  domain: string; name: string; practices: number; score: number;
  l2: number; met: number; not_met: number; status: "MET" | "PARTIAL" | "NOT_MET";
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const CSF = [
  { key: "identify", label: "IDENTIFY", abbr: "ID", color: "#60a5fa",  desc: "Asset inventory & risk understanding" },
  { key: "protect",  label: "PROTECT",  abbr: "PR", color: "#34d399",  desc: "Safeguards for critical services" },
  { key: "detect",   label: "DETECT",   abbr: "DE", color: "#a78bfa",  desc: "Anomaly & event detection" },
  { key: "respond",  label: "RESPOND",  abbr: "RS", color: "#fb923c",  desc: "Response to detected events" },
  { key: "recover",  label: "RECOVER",  abbr: "RC", color: "#f472b6",  desc: "Restoration of capabilities" },
] as const;

type CsfKey = typeof CSF[number]["key"];

function scoreLevel(s: number) {
  if (s >= 80) return { label: "STRONG",     color: "text-emerald-400" };
  if (s >= 60) return { label: "ADEQUATE",   color: "text-blue-400" };
  if (s >= 40) return { label: "DEVELOPING", color: "text-amber-400" };
  return              { label: "DEFICIENT",  color: "text-red-400" };
}

function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const SEV_NUM = (s: string | number) => {
  const n = typeof s === "number" ? s : (parseInt(s) || 50);
  return n >= 80 ? "text-red-400" : n >= 60 ? "text-orange-400" : n >= 40 ? "text-amber-400" : "text-emerald-400";
};

const SRC_LABEL: Record<string, string> = { otw: "OTW", hnl: "HNL Net", bbw: "BBW USB" };

// ── CSF Pentagon (SVG spider chart) ───────────────────────────────────────────
function Pentagon({ compass }: { compass: Compass | null }) {
  const cx = 110, cy = 110, maxR = 80;
  const angles = [-90, -18, 54, 126, 198].map(a => (a * Math.PI) / 180);
  const keys: CsfKey[] = ["identify", "protect", "detect", "respond", "recover"];

  const toXY = (angle: number, r: number) => ({
    x: cx + Math.cos(angle) * r,
    y: cy + Math.sin(angle) * r,
  });

  const gridLevels = [20, 40, 60, 80, 100];

  const actualPath = compass
    ? keys.map((k, i) => {
        const r = (compass[k] / 100) * maxR;
        const p = toXY(angles[i], r);
        return `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(" ") + " Z"
    : "";

  return (
    <svg viewBox="0 0 220 220" className="w-full max-w-[220px] mx-auto">
      {/* Grid rings */}
      {gridLevels.map(pct => {
        const pts = angles.map(a => toXY(a, (pct / 100) * maxR));
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ") + " Z";
        return <path key={pct} d={d} fill="none" stroke="#1e293b" strokeWidth="1" />;
      })}
      {/* Axis lines */}
      {angles.map((a, i) => {
        const p = toXY(a, maxR);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#1e293b" strokeWidth="1" />;
      })}
      {/* Actual posture */}
      {actualPath && (
        <path d={actualPath} fill="rgba(52,211,153,0.12)" stroke="#34d399" strokeWidth="2" />
      )}
      {/* Labels */}
      {CSF.map(({ abbr, color }, i) => {
        const p = toXY(angles[i], maxR + 18);
        return (
          <text key={abbr} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle"
            style={{ fill: color, fontSize: 11, fontFamily: "monospace", fontWeight: 700 }}>
            {abbr}
            {compass && (
              <tspan style={{ fontSize: 9, fill: "#64748b" }}> {compass[keys[i]]}</tspan>
            )}
          </text>
        );
      })}
      {/* Centre score */}
      {compass && (
        <>
          <text x={cx} y={cy - 7} textAnchor="middle" style={{ fill: "white", fontSize: 20, fontWeight: 700, fontFamily: "monospace" }}>
            {compass.composite}
          </text>
          <text x={cx} y={cy + 10} textAnchor="middle" style={{ fill: "#64748b", fontSize: 9, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: 2 }}>
            COMPOSITE
          </text>
        </>
      )}
    </svg>
  );
}

// ── Gauge bar ─────────────────────────────────────────────────────────────────
function GaugeBar({ label, abbr, score, color, desc }: {
  label: string; abbr: string; score: number; color: string; desc: string;
}) {
  const { label: lvl, color: lvlColor } = scoreLevel(score);
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold" style={{ color }}>{abbr}</span>
          <span className="text-xs text-white/40">{label}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-mono font-bold ${lvlColor}`}>{lvl}</span>
          <span className="text-sm font-bold font-mono" style={{ color }}>{score}</span>
        </div>
      </div>
      <div className="h-1.5 bg-white/8 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${score}%`, background: color }}
        />
      </div>
      <p className="text-[10px] text-white/25 mt-0.5">{desc}</p>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CyberSituationalCompass() {
  const [compass, setCompass] = useState<Compass | null>(null);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [cmmc, setCmmc] = useState<CmmcDomain[]>([]);
  const [cmmcMeta, setCmmcMeta] = useState({ met: 0, total: 0, pct: 0 });
  const [plan, setPlan] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);
  const [lastSnap, setLastSnap] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "gaps" | "timeline" | "cmmc" | "crosswalk">("overview");
  const [crosswalk, setCrosswalk] = useState<object[]>([]);
  const planRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [cData, gData, tData, mData] = await Promise.all([
        fetch(`${BASE}/csc/compass`).then(r => r.json()),
        fetch(`${BASE}/csc/gaps`).then(r => r.json()),
        fetch(`${BASE}/csc/timeline`).then(r => r.json()),
        fetch(`${BASE}/csc/cmmc`).then(r => r.json()),
      ]);
      setCompass(cData as Compass);
      setGaps((gData.gaps ?? []) as Gap[]);
      setTimeline((tData.events ?? []) as TimelineEvent[]);
      setCmmc((mData.domains ?? []) as CmmcDomain[]);
      setCmmcMeta({ met: mData.met ?? 0, total: mData.total_l2 ?? 0, pct: mData.coverage_pct ?? 0 });
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  const loadCrosswalk = useCallback(async () => {
    const r = await fetch(`${BASE}/csc/crosswalk`).then(d => d.json());
    setCrosswalk((r.crosswalk ?? []) as object[]);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === "crosswalk") loadCrosswalk(); }, [tab, loadCrosswalk]);

  // SSE live feed
  useEffect(() => {
    const es = new EventSource(`${BASE}/csc/feed`);
    es.addEventListener("snapshot_created", () => load());
    return () => es.close();
  }, [load]);

  async function takeSnapshot() {
    setSnapshotting(true);
    try {
      const r = await fetch(`${BASE}/csc/snapshot`, { method: "POST" }).then(d => d.json()) as { snapshotId?: string };
      setLastSnap(r.snapshotId ?? null);
      await load();
    } finally { setSnapshotting(false); }
  }

  async function getAIPlan() {
    setPlanning(true);
    setPlan(null);
    try {
      const r = await fetch(`${BASE}/csc/plan`, { method: "POST" }).then(d => d.json()) as { plan?: string };
      setPlan(r.plan ?? "Plan unavailable.");
      setTimeout(() => planRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } finally { setPlanning(false); }
  }

  const { label: compLevel, color: compColor } = compass ? scoreLevel(compass.composite) : { label: "—", color: "text-white/40" };
  const TABS = ["overview", "gaps", "timeline", "cmmc", "crosswalk"] as const;

  return (
    <>
      <SiteMeta title="Cyber Situational Compass · GP" description="FAM-CSC — NIST CSF posture scoring, CMMC L2 coverage, gap analysis, AI remediation plan." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CSC · GP-#2405–#2414 · GP-NP-147</p>
            <h1 className="text-2xl font-bold">Cyber Situational Compass</h1>
            <p className="text-white/40 text-sm mt-1">NIST CSF 2.0 situational scoring from OTW + HNL + LNA + BBW telemetry</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={takeSnapshot}
              disabled={snapshotting}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50"
            >
              {snapshotting ? "…" : "📸"} {snapshotting ? "Sealing…" : "Snapshot"}
            </button>
            <button
              onClick={getAIPlan}
              disabled={planning}
              className="flex items-center gap-2 px-4 py-2 bg-purple-500/15 border border-purple-500/30 text-purple-300 text-sm rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50"
            >
              {planning ? "…" : "✦"} {planning ? "Planning…" : "AI Plan"}
            </button>
            <a
              href={`${BASE}/csc/report`}
              onClick={e => { e.preventDefault(); fetch(`${BASE}/csc/report`, { method: "POST" }).then(r => r.blob()).then(b => { const u = URL.createObjectURL(b); const a = document.createElement("a"); a.href = u; a.download = "csc-report.json"; a.click(); }); }}
              className="px-3 py-2 border border-white/10 text-white/40 text-sm rounded-lg hover:text-white hover:border-white/20 transition-all cursor-pointer"
            >
              ↓ Report
            </a>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-emerald-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Computing posture…</p>
          </div>
        ) : (
          <>
            {/* Top stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              <div className="col-span-2 sm:col-span-2 border border-white/8 bg-white/2 rounded-xl p-5">
                <div className="flex gap-5 items-center">
                  <Pentagon compass={compass} />
                  <div className="space-y-2.5 flex-1 min-w-0">
                    {CSF.map(f => (
                      <GaugeBar
                        key={f.key}
                        label={f.label}
                        abbr={f.abbr}
                        score={compass ? compass[f.key] : 0}
                        color={f.color}
                        desc={f.desc}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Right stats */}
              <div className="col-span-2 sm:col-span-2 grid grid-cols-2 gap-3">
                {[
                  { label: "Composite Score", value: compass?.composite ?? 0, suffix: "/100", color: compColor },
                  { label: "Posture Level", value: compLevel, suffix: "", color: compColor },
                  { label: "Active Threats", value: compass?.threat_count ?? 0, suffix: "", color: (compass?.threat_count ?? 0) > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "CMMC Coverage", value: cmmcMeta.pct, suffix: "%", color: cmmcMeta.pct >= 80 ? "text-emerald-400" : cmmcMeta.pct >= 60 ? "text-amber-400" : "text-red-400" },
                  { label: "LNA Devices", value: compass?.lna_devices ?? 0, suffix: "", color: "text-sky-400" },
                  { label: "Open Gaps", value: gaps.length, suffix: "", color: gaps.length > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "HNL Events (24h)", value: compass?.hnl_events ?? 0, suffix: "", color: "text-purple-400" },
                  { label: "BBW Loot", value: compass?.bbw_loot ?? 0, suffix: "", color: (compass?.bbw_loot ?? 0) > 0 ? "text-amber-400" : "text-white/30" },
                ].map(stat => (
                  <div key={stat.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${stat.color}`}>{stat.value}{stat.suffix}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono leading-tight">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Last snapshot notice */}
            {lastSnap && (
              <div className="border border-emerald-500/20 bg-emerald-500/5 rounded-xl px-4 py-2.5 mb-5 text-xs text-emerald-400 font-mono">
                ✓ Snapshot sealed: {lastSnap} · CRTA receipt stored
              </div>
            )}

            {/* AI Plan */}
            {plan && (
              <div ref={planRef} className="border border-purple-500/30 bg-purple-500/8 rounded-xl p-5 mb-6">
                <p className="text-[10px] font-mono text-purple-400 uppercase tracking-widest mb-3">CSCG · AI Posture Improvement Plan</p>
                <pre className="text-sm text-purple-100 leading-relaxed whitespace-pre-wrap font-sans">{plan}</pre>
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8">
              {TABS.map(t => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize transition-colors border-b-2 -mb-px ${
                    tab === t
                      ? "border-emerald-400 text-emerald-400"
                      : "border-transparent text-white/40 hover:text-white/60"
                  }`}
                >
                  {t}{t === "gaps" && gaps.length > 0 ? ` (${gaps.length})` : ""}
                  {t === "timeline" ? ` (${timeline.length})` : ""}
                </button>
              ))}
            </div>

            {/* Overview tab */}
            {tab === "overview" && (
              <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-4">CSF Function Summary</p>
                <div className="space-y-4">
                  {CSF.map(f => {
                    const score = compass ? compass[f.key] : 0;
                    const { label: lvl } = scoreLevel(score);
                    return (
                      <div key={f.key} className="grid grid-cols-[100px_1fr_60px_80px] gap-3 items-center">
                        <div className="text-xs font-mono" style={{ color: f.color }}>{f.abbr} {f.label}</div>
                        <div className="h-2 bg-white/8 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${score}%`, background: f.color }} />
                        </div>
                        <div className="text-sm font-bold font-mono text-right" style={{ color: f.color }}>{score}</div>
                        <div className={`text-[10px] font-mono text-right ${scoreLevel(score).color}`}>{lvl}</div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-5 pt-4 border-t border-white/8 text-xs text-white/30 font-mono">
                  Regulatory: NIST CSF 2.0 · CMMC L2 · IEC 62443-2-1 · EO 14028 §3/4/7
                  {compass && <span className="ml-4 text-white/20">Last computed: {fmt(compass.computed_at)}</span>}
                </div>
              </div>
            )}

            {/* Gaps tab */}
            {tab === "gaps" && (
              <div>
                {gaps.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl">
                    <p className="text-3xl mb-3">🛡️</p>
                    <p className="text-white/40 text-sm">No gaps detected — posture looks strong.</p>
                  </div>
                ) : (
                  <div className="border border-white/8 rounded-xl overflow-hidden">
                    {gaps.sort((a, b) => b.severity - a.severity).map((g, i) => (
                      <div key={i} className="border-b border-white/5 last:border-0 p-4">
                        <div className="flex items-start gap-3">
                          <div className={`text-xs font-mono font-bold mt-0.5 w-14 shrink-0 ${SEV_NUM(g.severity)}`}>
                            {g.severity}/100
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[10px] font-mono text-white/30 border border-white/10 px-1.5 py-0.5 rounded">{g.csf_function}</span>
                              <span className="text-[10px] font-mono text-blue-400">{g.practice_id}</span>
                            </div>
                            <p className="text-sm text-white mb-1">{g.gap_desc}</p>
                            <p className="text-xs text-white/40 leading-relaxed">→ {g.remediation}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Timeline tab */}
            {tab === "timeline" && (
              <div>
                {timeline.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl">
                    <p className="text-white/30 text-sm">No events in the last 48 hours.</p>
                  </div>
                ) : (
                  <div className="border border-white/8 rounded-xl overflow-hidden">
                    <div className="grid grid-cols-[auto_auto_1fr_auto] gap-3 px-4 py-2.5 bg-white/3 border-b border-white/8 text-[10px] font-mono text-white/30 uppercase tracking-widest">
                      <span>Src</span><span>Sev</span><span>Event</span><span>Time</span>
                    </div>
                    {timeline.map((ev, i) => (
                      <div key={i} className={`grid grid-cols-[auto_auto_1fr_auto] gap-3 px-4 py-2.5 border-b border-white/5 last:border-0 items-center text-sm ${ev.resolved ? "opacity-50" : ""}`}>
                        <span className={`text-[10px] font-mono ${ev.source === "bbw" ? "text-sky-400" : ev.source === "hnl" ? "text-purple-400" : "text-orange-400"}`}>
                          {SRC_LABEL[ev.source] ?? ev.source}
                        </span>
                        <span className={`text-xs font-mono font-bold ${SEV_NUM(ev.severity)}`}>
                          {typeof ev.severity === "number" ? ev.severity : ev.severity?.toString().slice(0, 8)}
                        </span>
                        <span className="truncate text-white/80">{ev.title}</span>
                        <span className="text-[10px] text-white/30 font-mono whitespace-nowrap">{fmt(ev.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* CMMC tab */}
            {tab === "cmmc" && (
              <div>
                <div className="flex items-center gap-4 mb-4">
                  <div className="text-2xl font-bold font-mono">{cmmcMeta.pct}%</div>
                  <div>
                    <p className="text-sm text-white/60">CMMC L2 Practice Coverage</p>
                    <p className="text-xs text-white/30 font-mono">{cmmcMeta.met}/{cmmcMeta.total} practices estimated met</p>
                  </div>
                </div>
                <div className="border border-white/8 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-[60px_1fr_1fr_60px_60px_80px] gap-2 px-4 py-2.5 bg-white/3 border-b border-white/8 text-[10px] font-mono text-white/30 uppercase tracking-widest">
                    <span>Domain</span><span>Name</span><span>Coverage</span><span>Met</span><span>L2</span><span>Status</span>
                  </div>
                  {cmmc.map(d => (
                    <div key={d.domain} className="grid grid-cols-[60px_1fr_1fr_60px_60px_80px] gap-2 px-4 py-2.5 border-b border-white/5 last:border-0 items-center">
                      <span className="text-xs font-mono font-bold text-sky-400">{d.domain}</span>
                      <span className="text-xs text-white/60">{d.name}</span>
                      <div className="h-1.5 bg-white/8 rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${d.score}%` }} />
                      </div>
                      <span className="text-xs font-mono text-white/60 text-center">{d.met}</span>
                      <span className="text-xs font-mono text-white/30 text-center">{d.l2}</span>
                      <span className={`text-[10px] font-mono font-bold ${
                        d.status === "MET" ? "text-emerald-400" :
                        d.status === "PARTIAL" ? "text-amber-400" : "text-red-400"
                      }`}>{d.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Crosswalk tab */}
            {tab === "crosswalk" && (
              <div className="border border-white/8 rounded-xl overflow-hidden">
                <div className="grid grid-cols-[80px_120px_150px_150px_150px] gap-2 px-4 py-2.5 bg-white/3 border-b border-white/8 text-[10px] font-mono text-white/30 uppercase tracking-widest">
                  <span>CSF</span><span>NIST 800-53</span><span>CMMC L2</span><span>IEC 62443</span><span>EO 14028</span>
                </div>
                {(crosswalk as Array<{ csf: string; nist: string; cmmc: string; iec: string; eo14028: string }>).map(row => (
                  <div key={row.csf} className="grid grid-cols-[80px_120px_150px_150px_150px] gap-2 px-4 py-3 border-b border-white/5 last:border-0 text-xs">
                    <span className="font-mono font-bold text-emerald-400">{row.csf}</span>
                    <span className="text-white/50 font-mono">{row.nist}</span>
                    <span className="text-blue-400/70 font-mono">{row.cmmc}</span>
                    <span className="text-purple-400/70 font-mono">{row.iec}</span>
                    <span className="text-amber-400/70 font-mono">{row.eo14028}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-CSC Invention Manifest · GP-NP-147</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["CSCA", "GP-#2405", "CSF Function Mapper — telemetry → ID/PR/DE/RS/RC"],
                  ["CSCB", "GP-#2406", "Situational Score Engine — 0-100 per function + composite"],
                  ["CSCC", "GP-#2407", "Live Threat Horizon — SSE composite telemetry stream"],
                  ["CSCD", "GP-#2408", "CMMC Practice Coverage Map — L2 live coverage table"],
                  ["CSCE", "GP-#2409", "Incident Timeline Reconstructor — 48h chronological chain"],
                  ["CSCF", "GP-#2410", "Gap Analysis Generator — missing controls + remediation"],
                  ["CSCG", "GP-#2411", "Posture Improvement Plan — AI-generated 5-step roadmap"],
                  ["CSCH", "GP-#2412", "Evidence Bundle Assembler — CRTA-sealed snapshot"],
                  ["CSCI", "GP-#2413", "Compass Report Generator — JSON posture report"],
                  ["CSCJ", "GP-#2414", "Regulatory Crosswalk — NIST↔CMMC↔IEC 62443↔EO 14028"],
                ].map(([id, gp, desc]) => (
                  <div key={id} className="flex gap-2 text-xs">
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
