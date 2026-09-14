/**
 * FAM-SGG — Sovereign Governance Gateway
 * GP-#2300–#2309 · GP-NP-139 · "End-to-End Sovereign Governance Integrity System"
 *
 * The single pane of truth across LNA + LAG + SXC + LCH.
 * One governance score. One unified timeline. One sealed report.
 */
import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

// ─── types ────────────────────────────────────────────────────────────────────
interface LayerStatus {
  ok: boolean;
  detail: string;
  score: number;
  data: Record<string, unknown>;
}

interface Posture {
  governanceScore: number;
  grade: "A" | "B" | "C" | "D" | "F";
  layers: { lna: LayerStatus; lag: LayerStatus; sxc: LayerStatus; lch: LayerStatus; ats: LayerStatus };
  alerts: string[];
  crtaTag: string;
  generatedAt: string;
}

interface GovEvent {
  family: "LNA" | "LAG" | "SXC" | "LCH";
  event_type: string;
  summary: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  crta_tag: string | null;
  source_id: number;
  occurred_at: string;
}

// ─── helpers ─────────────────────────────────────────────────────────────────
function scoreColor(s: number) {
  if (s >= 95) return "text-emerald-400";
  if (s >= 85) return "text-blue-400";
  if (s >= 70) return "text-amber-400";
  return "text-red-400";
}
function scoreRingColor(s: number) {
  if (s >= 95) return "stroke-emerald-500";
  if (s >= 85) return "stroke-blue-500";
  if (s >= 70) return "stroke-amber-500";
  return "stroke-red-500";
}
function gradeColor(g: string) {
  if (g === "A") return "text-emerald-400";
  if (g === "B") return "text-blue-400";
  if (g === "C") return "text-amber-400";
  return "text-red-400";
}
function severityColor(s: string) {
  if (s === "CRITICAL" || s === "HIGH") return "text-red-400 bg-red-500/10 border-red-500/25";
  if (s === "MEDIUM") return "text-amber-400 bg-amber-500/10 border-amber-500/25";
  return "text-emerald-400/70 bg-emerald-500/8 border-emerald-500/15";
}
function familyColor(f: string) {
  const m: Record<string, string> = {
    LNA: "bg-teal-500/10 border-teal-500/25 text-teal-400",
    LAG: "bg-amber-500/10 border-amber-500/25 text-amber-400",
    SXC: "bg-violet-500/10 border-violet-500/25 text-violet-400",
    LCH: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
  };
  return m[f] ?? "bg-slate-800 border-slate-700 text-slate-400";
}
function familyPath(f: string) {
  const m: Record<string, string> = {
    LNA: "/lan-network-analyst",
    LAG: "/local-action-guard",
    SXC: "/sovereign-exchange",
    LCH: "/local-channel-hub",
  };
  return m[f] ?? "/";
}
function timeAgo(iso: string) {
  const d = Date.now() - new Date(iso).getTime();
  if (d < 5_000)     return "just now";
  if (d < 60_000)    return `${Math.floor(d / 1_000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

// ─── ScoreRing ────────────────────────────────────────────────────────────────
function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const r = 54;
  const circumference = 2 * Math.PI * r;
  const dash = (score / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: 140, height: 140 }}>
      <svg width={140} height={140} className="-rotate-90">
        <circle cx={70} cy={70} r={r} fill="none" stroke="#1a1a24" strokeWidth={10} />
        <circle
          cx={70} cy={70} r={r}
          fill="none"
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          className={`transition-all duration-1000 ${scoreRingColor(score)}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className={`text-4xl font-mono font-bold leading-none ${scoreColor(score)}`}>{score}</div>
        <div className={`text-lg font-mono font-bold ${gradeColor(grade)}`}>{grade}</div>
      </div>
    </div>
  );
}

// ─── LayerCard ────────────────────────────────────────────────────────────────
function LayerCard({ label, path, layer, familyKey }: {
  label: string; path: string; layer: LayerStatus; familyKey: string;
}) {
  const scoreWidth = `${layer.score}%`;
  const barColor = layer.score >= 85 ? "bg-emerald-500" : layer.score >= 60 ? "bg-amber-500" : "bg-red-500";
  return (
    <Link href={path}>
      <div className={`bg-[#0f1316] border rounded-xl p-4 cursor-pointer hover:border-slate-600 transition-colors ${
        layer.ok ? "border-[#2a2a3a]" : "border-red-500/25"
      }`}>
        <div className="flex items-center gap-2 mb-2">
          <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${familyColor(familyKey)}`}>
            {familyKey}
          </span>
          <span className="text-xs font-mono font-medium text-slate-300">{label}</span>
          <div className={`ml-auto h-2 w-2 rounded-full ${layer.ok ? "bg-emerald-400" : "bg-red-400 animate-pulse"}`} />
        </div>
        <div className="h-1 bg-[#161620] rounded-full overflow-hidden mb-2">
          <div className={`h-full rounded-full transition-all duration-700 ${barColor}`} style={{ width: scoreWidth }} />
        </div>
        <div className="text-[10px] text-slate-500 font-mono leading-snug">{layer.detail}</div>
        <div className="mt-1 text-[9px] font-mono text-slate-700">score {layer.score}/100 → open</div>
      </div>
    </Link>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function SovereignGovernance() {
  const [posture, setPosture]   = useState<Posture | null>(null);
  const [log, setLog]           = useState<GovEvent[]>([]);
  const [filterFamily, setFilterFamily] = useState<string>("ALL");
  const [filterSeverity, setFilterSeverity] = useState<string>("ALL");
  const [tab, setTab]           = useState<"timeline" | "layers" | "report">("timeline");
  const [exporting, setExporting] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const base = getApiBase();

  const load = useCallback(async () => {
    try {
      const [pRes, lRes] = await Promise.all([
        fetch(`${base}sgg/posture`),
        fetch(`${base}sgg/log?limit=150`),
      ]);
      if (pRes.ok) setPosture(await pRes.json());
      if (lRes.ok) { const d = await lRes.json(); setLog(d.log ?? []); }
      setLastRefresh(new Date());
    } catch { /* nothing */ }
  }, [base]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 5_000);
    return () => clearInterval(interval);
  }, [load]);

  async function exportReport() {
    setExporting(true);
    try {
      const r = await fetch(`${base}sgg/report`);
      if (!r.ok) throw new Error();
      const report = await r.json();
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `sgg-governance-report-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* ignore */ }
    finally { setExporting(false); }
  }

  const filteredLog = log.filter(e =>
    (filterFamily === "ALL" || e.family === filterFamily) &&
    (filterSeverity === "ALL" || e.severity === filterSeverity),
  );

  const highCount = log.filter(e => e.severity === "HIGH" || e.severity === "CRITICAL").length;

  return (
    <div className="command-readable min-h-screen bg-[#080b0d] text-slate-200 p-4 md:p-6">
      <SiteMeta title="Sovereign Governance Gateway — Guardian Posse" description="Manage sovereign governance controls and decisions." />

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start gap-4 mb-6">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[9px] font-mono tracking-widest uppercase text-emerald-500/70 border border-emerald-500/20 px-2 py-0.5 rounded">
              FAM-SGG · GP-#2300–#2309
            </span>
            <span className="text-[9px] font-mono tracking-widest uppercase text-amber-500/60 border border-amber-500/15 px-2 py-0.5 rounded">
              GP-NP-139 · Patent Pending
            </span>
            {highCount > 0 && (
              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded border bg-red-500/15 border-red-500/30 text-red-400 animate-pulse">
                {highCount} HIGH-SEVERITY EVENT{highCount !== 1 ? "S" : ""}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-slate-100 mb-1">Sovereign Governance Gateway</h1>
          <p className="text-sm text-slate-500 max-w-2xl">
            End-to-end governance across LNA · LAG · SXC · LCH · ATS — one score, one timeline, one sealed report.
          </p>
          {lastRefresh && (
            <div className="text-[9px] font-mono text-slate-700 mt-1">
              Live · refreshing every 5s · last at {lastRefresh.toLocaleTimeString()}
            </div>
          )}
        </div>

        {/* Score ring */}
        {posture ? (
          <div className="flex flex-col items-center gap-1">
            <ScoreRing score={posture.governanceScore} grade={posture.grade} />
            <div className="text-[9px] font-mono text-slate-700 text-center">Governance Score</div>
          </div>
        ) : (
          <div className="h-[140px] w-[140px] bg-[#0f1316] border border-[#2a2a3a] rounded-full animate-pulse" />
        )}
      </div>

      {/* ── Alerts ──────────────────────────────────────────────────────────── */}
      {posture && posture.alerts.length > 0 && (
        <div className="mb-4 space-y-1.5">
          {posture.alerts.map((alert, i) => (
            <div key={i} className="flex items-center gap-2 bg-red-500/8 border border-red-500/20 rounded-xl px-4 py-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse flex-shrink-0" />
              <span className="text-xs font-mono text-red-400">{alert}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Layer cards ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {posture ? (
          <>
            <LayerCard label="LAN Network Analyst"   path="/lan-network-analyst"   layer={posture.layers.lna} familyKey="LNA" />
            <LayerCard label="Local Action Guard"     path="/local-action-guard"    layer={posture.layers.lag} familyKey="LAG" />
            <LayerCard label="Sovereign Exchange"     path="/sovereign-exchange"    layer={posture.layers.sxc} familyKey="SXC" />
            <LayerCard label="Local Channel Hub"      path="/local-channel-hub"     layer={posture.layers.lch} familyKey="LCH" />
          </>
        ) : (
          [1, 2, 3, 4].map(i => (
            <div key={i} className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4 h-24 animate-pulse" />
          ))
        )}
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-0 mb-5 border-b border-[#2a2a3a]">
        {([
          ["timeline", `Unified Timeline (${filteredLog.length})`],
          ["layers",   "Layer Details"],
          ["report",   "Evidence Report"],
        ] as const).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-[10px] font-mono font-bold tracking-widest uppercase border-b-2 -mb-px transition-colors ${
              tab === t ? "border-emerald-500 text-emerald-400" : "border-transparent text-slate-600 hover:text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          onClick={exportReport}
          disabled={exporting || !posture}
          className={`ml-auto text-[9px] font-mono font-bold px-3 py-1.5 rounded-lg border transition-all ${
            exporting || !posture
              ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500/30 cursor-not-allowed"
              : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
          }`}
        >
          {exporting ? "Sealing…" : "⬇ Export Report"}
        </button>
      </div>

      {/* ── Timeline tab ────────────────────────────────────────────────────── */}
      {tab === "timeline" && (
        <div>
          {/* Filters */}
          <div className="flex flex-wrap gap-2 mb-4">
            <div className="flex gap-1">
              {["ALL", "LNA", "LAG", "SXC", "LCH"].map(f => (
                <button key={f} onClick={() => setFilterFamily(f)}
                  className={`px-2.5 py-1 rounded-md text-[9px] font-mono font-bold transition-colors ${
                    filterFamily === f
                      ? f === "ALL" ? "bg-slate-700 border border-slate-600 text-slate-300" : familyColor(f)
                      : "text-slate-700 hover:text-slate-500"
                  }`}
                >{f}</button>
              ))}
            </div>
            <div className="flex gap-1">
              {["ALL", "HIGH", "MEDIUM", "LOW"].map(s => (
                <button key={s} onClick={() => setFilterSeverity(s)}
                  className={`px-2.5 py-1 rounded-md text-[9px] font-mono font-bold transition-colors ${
                    filterSeverity === s
                      ? s === "ALL" ? "bg-slate-700 border border-slate-600 text-slate-300" : `border ${severityColor(s)}`
                      : "text-slate-700 hover:text-slate-500"
                  }`}
                >{s}</button>
              ))}
            </div>
          </div>

          {filteredLog.length === 0 ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-10 text-center">
              <div className="text-2xl mb-3 opacity-20">📋</div>
              <div className="text-sm font-mono text-slate-500">
                {log.length === 0
                  ? "No governance events yet — send a message, approve an action, or run a LAN scan"
                  : "No events match the current filter"}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredLog.map((event, i) => (
                <div key={`${event.family}-${event.source_id}-${i}`}
                  className="flex items-start gap-3 bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3 hover:border-[#3a3a4a] transition-colors">
                  <Link href={familyPath(event.family)} className="flex-shrink-0 mt-0.5">
                    <span className={`inline-flex text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${familyColor(event.family)}`}>
                      {event.family}
                    </span>
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <span className="text-[9px] font-mono text-slate-600">{event.event_type}</span>
                      <span className={`text-[8px] font-mono font-bold px-1 py-0.5 rounded border ${severityColor(event.severity)}`}>
                        {event.severity}
                      </span>
                      <span className="text-[9px] font-mono text-slate-700 ml-auto">{timeAgo(event.occurred_at)}</span>
                    </div>
                    <div className="text-xs text-slate-400 truncate">{event.summary}</div>
                    {event.crta_tag && (
                      <div className="mt-0.5 text-[8px] font-mono text-slate-700">
                        CRTA {event.crta_tag.slice(0, 16)}…
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Layer Details tab ────────────────────────────────────────────────── */}
      {tab === "layers" && posture && (
        <div className="space-y-4">
          {([
            ["LNA", "LAN Network Analyst", posture.layers.lna, "/lan-network-analyst",
             ["NIST AC-17", "NIST SC-7", "IEC 62443 SR5.1", "CMMC SC.L2-3.13.1"]],
            ["LAG", "Local Action Guard", posture.layers.lag, "/local-action-guard",
             ["NIST AU-2", "NIST CM-3", "CMMC AU.L2-3.3.1", "EO 14028 §4"]],
            ["SXC", "Sovereign Exchange Channel", posture.layers.sxc, "/sovereign-exchange",
             ["NIST SC-8", "NIST SC-28", "CMMC SC.L2-3.13.8", "FIPS 197"]],
            ["LCH", "Local Channel Hub", posture.layers.lch, "/local-channel-hub",
             ["NIST AU-3", "NIST SI-7", "CMMC AU.L2-3.3.2", "NIST SP 800-92"]],
            ["ATS", "AI Task Scheduler", posture.layers.ats, "/ai-task-scheduler",
             ["NIST AU-2", "NIST SI-7", "NIST CM-7", "CMMC AU.L2-3.3.1"]],
          ] as const).map(([key, name, layer, path, controls]) => (
            <div key={key} className={`bg-[#0f1316] border rounded-xl p-5 ${layer.ok ? "border-[#2a2a3a]" : "border-red-500/25"}`}>
              <div className="flex items-center gap-3 mb-3">
                <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${familyColor(key)}`}>{key}</span>
                <span className="text-sm font-mono font-bold text-slate-200">{name}</span>
                <div className="ml-auto flex items-center gap-2">
                  <span className={`text-lg font-mono font-bold ${scoreColor(layer.score)}`}>{layer.score}</span>
                  <span className="text-[9px] text-slate-600 font-mono">/100</span>
                  <Link href={path} className="text-[9px] font-mono text-emerald-500 hover:text-emerald-400 ml-2">open →</Link>
                </div>
              </div>
              <div className="h-1.5 bg-[#161620] rounded-full overflow-hidden mb-3">
                <div className={`h-full rounded-full transition-all duration-700 ${layer.score >= 85 ? "bg-emerald-500" : layer.score >= 60 ? "bg-amber-500" : "bg-red-500"}`}
                  style={{ width: `${layer.score}%` }} />
              </div>
              <div className="text-xs text-slate-500 mb-3 font-mono">{layer.detail}</div>
              <div className="flex flex-wrap gap-1.5">
                {controls.map(c => (
                  <span key={c} className="text-[8px] font-mono px-1.5 py-0.5 rounded border bg-slate-800/50 border-slate-700 text-slate-500">{c}</span>
                ))}
              </div>
              {Object.keys(layer.data).length > 0 && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(layer.data).slice(0, 4).map(([k, v]) => {
                    if (!v) return null;
                    return (
                      <div key={k} className="bg-[#0a0d10] rounded-lg px-2 py-1.5">
                        <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">{k.replace(/([A-Z])/g, " $1").trim()}</div>
                        <div className="text-[11px] font-mono text-slate-300 truncate">{String(v).slice(0, 20)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Evidence Report tab ──────────────────────────────────────────────── */}
      {tab === "report" && (
        <div className="max-w-2xl space-y-4">
          <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-3">SGGQ · Governance Evidence Package</div>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              Clicking Export Report generates a fully sealed JSON evidence package containing your governance posture,
              per-layer scores, cross-family event log, NIST/CMMC control mapping, and a CRTA seal. This can be handed
              directly to an auditor or uploaded to a compliance platform.
            </p>
            <div className="grid grid-cols-2 gap-2 mb-4">
              {[
                { label: "Events captured", value: log.length },
                { label: "High severity",   value: log.filter(e => e.severity === "HIGH" || e.severity === "CRITICAL").length },
                { label: "Governance score", value: posture ? `${posture.governanceScore} (${posture.grade})` : "—" },
                { label: "Controls mapped", value: "16 (NIST + CMMC)" },
              ].map(s => (
                <div key={s.label} className="bg-[#0a0d10] rounded-lg px-3 py-2">
                  <div className="text-xs font-mono text-slate-300">{String(s.value)}</div>
                  <div className="text-[9px] font-mono text-slate-700">{s.label}</div>
                </div>
              ))}
            </div>
            <button
              onClick={exportReport}
              disabled={exporting || !posture}
              className={`w-full py-3 rounded-xl border text-xs font-mono font-bold tracking-wider transition-all ${
                exporting || !posture
                  ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500/30 cursor-not-allowed"
                  : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
              }`}
            >
              {exporting ? "Generating sealed report…" : "⬇ Export Sealed Evidence Package (SGGF)"}
            </button>
          </div>

          {posture && (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-700 mb-2">Current CRTA Seal</div>
              <div className="font-mono text-[10px] text-emerald-500/40 break-all">{posture.crtaTag}</div>
              <div className="text-[9px] font-mono text-slate-700 mt-1">Generated {timeAgo(posture.generatedAt)}</div>
            </div>
          )}
        </div>
      )}

      {/* ── Invention footer ──────────────────────────────────────────────────── */}
      <div className="mt-10 pt-5 border-t border-[#1a1a24]">
        <div className="text-[8px] font-mono text-slate-800 tracking-widest mb-2">FAM-SGG Invention Registry · GP-#2300–#2309 · GP-NP-139</div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
          {[
            ["SGGA", "GP-#2300", "State Persistence"],
            ["SGGB", "GP-#2301", "Audit Aggregator"],
            ["SGGC", "GP-#2302", "Real-Time Feed"],
            ["SGGD", "GP-#2303", "Health Score"],
            ["SGGE", "GP-#2304", "Reboot Recovery"],
            ["SGGF", "GP-#2305", "Evidence Package"],
            ["SGGG", "GP-#2306", "Executive Dashboard"],
            ["SGGH", "GP-#2307", "Alert Engine"],
            ["SGGI", "GP-#2308", "Compliance Mapping"],
            ["SGGQ", "GP-#2309", "Report Generator"],
          ].map(([code, gp, name]) => (
            <div key={code} className="flex gap-1.5">
              <span className="text-[8px] font-mono text-emerald-500/40 w-9">{code}</span>
              <span className="text-[8px] font-mono text-slate-700 flex-1">{name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
