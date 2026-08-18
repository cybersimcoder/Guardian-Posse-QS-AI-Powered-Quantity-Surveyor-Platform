/**
 * FAM-ZTN — Zero Trust Network Dashboard
 * GP-#2435–#2444 · GP-NP-150
 *
 * Identity-first access policy evaluation, CISA ZT maturity scoring,
 * PDP decision log, session monitoring, micro-segmentation, DoD ZT evidence.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────
interface PdpDecision {
  decision_id: string;
  user_id: string;
  source_ip: string;
  target_segment: string;
  decision: string;
  trust_score: number;
  session_risk: string;
  reasons: string[];
  conditions: string[];
  receipt_crta: string;
  created_at: string;
}

interface ZtPillar { id: string; name: string; score: number; maturity: string; description: string; }
interface MaturityGap { pillar: string; currentMaturity: string; targetMaturity: string; gap: number; recommendation: string; }
interface MaturityResult {
  snapshot_id: string; composite: number; maturity: string;
  pillars: ZtPillar[]; gaps: MaturityGap[]; receipt_crta: string;
}
interface Segment { id: string; name: string; sensitivity: string; allowedRoles: string[]; mfaRequired: boolean; maxTrustAge: number; }
interface Stats {
  total_decisions: number;
  by_decision: Record<string, number>;
  active_sessions: number;
  latest_maturity: { composite: number; maturity_level: string } | null;
}
interface EvalResult {
  decision_id: string; decision: string; trustScore: number; session_risk: string;
  reasons: string[]; conditions: string[]; receipt_crta: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const DECISION_STYLE: Record<string, string> = {
  ALLOW:   "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  DENY:    "bg-red-500/15 text-red-400 border-red-500/30",
  STEP_UP: "bg-amber-500/15 text-amber-400 border-amber-500/30",
};
const MATURITY_COLOR: Record<string, string> = {
  Optimal: "text-emerald-400", Advanced: "text-sky-400",
  Initial: "text-amber-400", Traditional: "text-red-400",
};
const SENS_COLOR: Record<string, string> = {
  critical: "text-red-400 border-red-500/30", high: "text-orange-400 border-orange-500/30",
  medium: "text-amber-400 border-amber-500/30", low: "text-white/30 border-white/10",
};

// Radar / Spider for ZT pillars
function PillarBar({ pillar, max = 100 }: { pillar: ZtPillar; max?: number }) {
  const pct = (pillar.score / max) * 100;
  const color = pillar.score >= 85 ? "#34d399" : pillar.score >= 65 ? "#38bdf8" : pillar.score >= 40 ? "#f59e0b" : "#ef4444";
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-white/60">{pillar.name}</span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono" style={{ color }}>{pillar.maturity}</span>
          <span className="text-xs font-bold font-mono" style={{ color }}>{pillar.score}</span>
        </div>
      </div>
      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      <p className="text-[9px] text-white/20 mt-0.5">{pillar.description}</p>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ZeroTrustNetwork() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [decisions, setDecisions] = useState<PdpDecision[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [maturity, setMaturity] = useState<MaturityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "evaluate" | "maturity" | "pdp" | "segments">("overview");

  // Evaluate form
  const [evalForm, setEvalForm] = useState({
    userId: "user@example.com", sourceIp: "192.168.1.50",
    targetResource: "/api/compliance", targetSegment: "API Services",
    mfaVerified: true, devicePostureScore: 75, riskContextScore: 0, sessionAge: 0,
  });
  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<EvalResult | null>(null);

  // Maturity form
  const [maturityForm, setMaturityForm] = useState({ identity: 55, device: 45, network: 50, application: 60, data: 40 });
  const [scoringMaturity, setScoringMaturity] = useState(false);

  const load = useCallback(async () => {
    try {
      const [sd, pd, sg] = await Promise.all([
        fetch(`${BASE}/ztn/stats`).then(r => r.json()),
        fetch(`${BASE}/ztn/pdp-log?limit=15`).then(r => r.json()),
        fetch(`${BASE}/ztn/segments`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setDecisions((pd.decisions ?? []) as PdpDecision[]);
      setSegments((sg.segments ?? []) as Segment[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function evaluate() {
    setEvaluating(true);
    setEvalResult(null);
    try {
      const r = await fetch(`${BASE}/ztn/evaluate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(evalForm),
      }).then(d => d.json()) as EvalResult;
      setEvalResult(r);
      await load();
    } finally { setEvaluating(false); }
  }

  async function scoreMaturity() {
    setScoringMaturity(true);
    try {
      const r = await fetch(`${BASE}/ztn/maturity`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(maturityForm),
      }).then(d => d.json()) as MaturityResult;
      setMaturity(r);
    } finally { setScoringMaturity(false); }
  }

  const TABS = ["overview", "evaluate", "maturity", "pdp", "segments"] as const;

  return (
    <>
      <SiteMeta title="Zero Trust Network · GP" description="FAM-ZTN — NIST SP 800-207 zero trust architecture, CISA ZTM scoring, and DoD ZT Strategy evidence." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-6xl mx-auto">

        {/* Header */}
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-ZTN · GP-#2435–#2444 · GP-NP-150</p>
          <h1 className="text-2xl font-bold">Zero Trust Network</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-207 · CISA ZTM v2.0 · DoD ZT Strategy 2022 · Micro-Segmentation · PDP Audit Log</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-sky-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading zero trust posture…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                  { label: "PDP Decisions", value: stats.total_decisions, color: "text-sky-400" },
                  { label: "Denied", value: stats.by_decision?.DENY ?? 0, color: "text-red-400" },
                  { label: "Step-Up", value: stats.by_decision?.STEP_UP ?? 0, color: "text-amber-400" },
                  { label: "ZT Maturity", value: stats.latest_maturity ? `${stats.latest_maturity.maturity_level}` : "Unscored",
                    color: stats.latest_maturity ? MATURITY_COLOR[stats.latest_maturity.maturity_level] ?? "text-white/50" : "text-white/30" },
                ].map(stat => (
                  <div key={stat.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${stat.color}`}>{stat.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{stat.label}</div>
                  </div>
                ))}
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

            {/* Overview */}
            {tab === "overview" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-4">ZTNB · Micro-Segment Overview</p>
                  <div className="space-y-2">
                    {segments.map(seg => (
                      <div key={seg.id} className="flex items-center justify-between border border-white/5 rounded-lg px-3 py-2">
                        <span className="text-xs text-white/70">{seg.name}</span>
                        <div className="flex items-center gap-2">
                          {seg.mfaRequired && <span className="text-[9px] font-mono text-sky-400 border border-sky-500/30 px-1 py-0.5 rounded">MFA</span>}
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SENS_COLOR[seg.sensitivity] ?? "text-white/20 border-white/8"}`}>
                            {seg.sensitivity}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-4">ZT Principles (NIST SP 800-207)</p>
                  <div className="space-y-3">
                    {[
                      { icon: "⊖", label: "Never trust, always verify", desc: "Every access request authenticated + authorized" },
                      { icon: "⊗", label: "Assume breach", desc: "Contain lateral movement through micro-segmentation" },
                      { icon: "⊙", label: "Least privilege", desc: "Minimum access needed for the task" },
                      { icon: "⊕", label: "Continuous verification", desc: "Trust re-evaluated every session via ZTNC" },
                      { icon: "⊛", label: "Inspect and log everything", desc: "All decisions CRTA-sealed in PDP log" },
                    ].map(p => (
                      <div key={p.label} className="flex gap-3">
                        <span className="text-sky-400/50 w-5 shrink-0 text-sm">{p.icon}</span>
                        <div>
                          <p className="text-xs font-semibold text-white/70">{p.label}</p>
                          <p className="text-[10px] text-white/30">{p.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Evaluate */}
            {tab === "evaluate" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">ZTNA · Access Policy Evaluation</p>
                  {[
                    { label: "User ID", key: "userId", type: "text" },
                    { label: "Source IP", key: "sourceIp", type: "text" },
                    { label: "Target Resource", key: "targetResource", type: "text" },
                    { label: "Target Segment", key: "targetSegment", type: "text" },
                  ].map(f => (
                    <div key={f.key}>
                      <label className="block text-xs text-white/50 mb-1">{f.label}</label>
                      <input
                        type={f.type} value={(evalForm as Record<string, string>)[f.key]}
                        onChange={e => setEvalForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-3">
                    {([
                      { label: "Device Posture", key: "devicePostureScore", min: 0, max: 100 },
                      { label: "Risk Context", key: "riskContextScore", min: 0, max: 100 },
                      { label: "Session Age (s)", key: "sessionAge", min: 0, max: 86400 },
                    ] as const).map(f => (
                      <div key={f.key}>
                        <label className="block text-xs text-white/50 mb-1">{f.label} ({(evalForm as Record<string, number>)[f.key]})</label>
                        <input
                          type="range" min={f.min} max={f.max}
                          value={(evalForm as Record<string, number>)[f.key]}
                          onChange={e => setEvalForm(prev => ({ ...prev, [f.key]: Number(e.target.value) }))}
                          className="w-full accent-sky-500"
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-2 mt-1">
                      <input type="checkbox" id="mfa" checked={evalForm.mfaVerified}
                        onChange={e => setEvalForm(prev => ({ ...prev, mfaVerified: e.target.checked }))}
                        className="accent-sky-400" />
                      <label htmlFor="mfa" className="text-xs text-white/40 cursor-pointer">MFA Verified</label>
                    </div>
                  </div>
                  <button onClick={evaluate} disabled={evaluating}
                    className="w-full py-2.5 bg-sky-500/20 border border-sky-500/30 text-sky-400 text-sm font-mono rounded-lg hover:bg-sky-500/30 transition-all disabled:opacity-50">
                    {evaluating ? "Evaluating…" : "Evaluate Access (ZTNA)"}
                  </button>
                </div>

                <div>
                  {evalResult ? (
                    <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-4">
                      <div className={`inline-block border text-sm font-mono font-bold px-4 py-2 rounded-lg ${DECISION_STYLE[evalResult.decision] ?? "text-white/30 border-white/10"}`}>
                        {evalResult.decision}
                      </div>
                      <div>
                        <p className="text-[10px] font-mono text-white/25 mb-1">Trust Score</p>
                        <div className="flex items-center gap-3">
                          <div className="text-2xl font-bold font-mono"
                            style={{ color: evalResult.trustScore >= 70 ? "#34d399" : evalResult.trustScore >= 45 ? "#f59e0b" : "#ef4444" }}>
                            {evalResult.trustScore}/100
                          </div>
                          <span className={`text-xs font-mono border px-2 py-0.5 rounded ${
                            evalResult.session_risk === "HIGH" ? "text-red-400 border-red-500/30" :
                            evalResult.session_risk === "MEDIUM" ? "text-amber-400 border-amber-500/30" :
                            "text-emerald-400 border-emerald-500/30"
                          }`}>{evalResult.session_risk} risk</span>
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-mono text-white/25 mb-1.5">Scoring Breakdown</p>
                        <div className="space-y-1">
                          {evalResult.reasons.map((r, i) => (
                            <p key={i} className={`text-xs font-mono ${r.includes("(−") ? "text-red-400/70" : r.includes("(+") ? "text-emerald-400/70" : "text-white/40"}`}>{r}</p>
                          ))}
                        </div>
                      </div>
                      {evalResult.conditions && evalResult.conditions.length > 0 && (
                        <div>
                          <p className="text-[10px] font-mono text-white/25 mb-1.5">Conditions</p>
                          {evalResult.conditions.map((c, i) => (
                            <p key={i} className="text-xs text-amber-400/70">• {c}</p>
                          ))}
                        </div>
                      )}
                      <div className="text-[9px] text-white/20 font-mono border-t border-white/8 pt-2">{evalResult.receipt_crta}</div>
                    </div>
                  ) : (
                    <div className="border border-white/8 rounded-xl p-5 flex flex-col items-center justify-center h-full min-h-64 text-white/20">
                      <p className="text-3xl mb-2">⊖</p>
                      <p className="text-sm">Fill the access request form and evaluate</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Maturity */}
            {tab === "maturity" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-4">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">ZTNH · CISA ZTM v2.0 Self-Assessment</p>
                  {(["identity","device","network","application","data"] as const).map(key => (
                    <div key={key}>
                      <label className="block text-xs text-white/50 mb-1 capitalize">{key} ({maturityForm[key]})</label>
                      <input type="range" min={0} max={100} value={maturityForm[key]}
                        onChange={e => setMaturityForm(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                        className="w-full accent-sky-500" />
                      <div className="flex justify-between text-[8px] text-white/15 font-mono mt-0.5">
                        <span>Traditional</span><span>Initial</span><span>Advanced</span><span>Optimal</span>
                      </div>
                    </div>
                  ))}
                  <button onClick={scoreMaturity} disabled={scoringMaturity}
                    className="w-full py-2.5 bg-sky-500/20 border border-sky-500/30 text-sky-400 text-sm font-mono rounded-lg hover:bg-sky-500/30 transition-all disabled:opacity-50">
                    {scoringMaturity ? "Scoring…" : "Generate Maturity Score (ZTNH)"}
                  </button>
                </div>

                <div>
                  {maturity ? (
                    <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-mono text-white/25">CISA ZTM v2.0</p>
                          <p className={`text-2xl font-bold ${MATURITY_COLOR[maturity.maturity] ?? "text-white"}`}>{maturity.maturity}</p>
                        </div>
                        <div className={`text-4xl font-bold font-mono ${
                          maturity.composite >= 85 ? "text-emerald-400" : maturity.composite >= 65 ? "text-sky-400" :
                          maturity.composite >= 40 ? "text-amber-400" : "text-red-400"
                        }`}>{maturity.composite}</div>
                      </div>
                      <div className="space-y-3">
                        {maturity.pillars.map(p => <PillarBar key={p.id} pillar={p} />)}
                      </div>
                      {maturity.gaps.length > 0 && (
                        <div>
                          <p className="text-[10px] font-mono text-white/25 mb-2">Priority Gaps</p>
                          <div className="space-y-2">
                            {maturity.gaps.map(g => (
                              <div key={g.pillar} className="border border-amber-500/20 bg-amber-500/5 rounded-lg p-3">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-xs font-semibold text-amber-400">{g.pillar}</span>
                                  <span className="text-[9px] font-mono text-amber-400/60">{g.currentMaturity} → {g.targetMaturity}</span>
                                </div>
                                <p className="text-[10px] text-white/50">{g.recommendation}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <a href={`${BASE}/ztn/evidence/${maturity.snapshot_id}`}
                          target="_blank" rel="noreferrer"
                          className="text-xs font-mono text-sky-400/60 hover:text-sky-400 transition-colors">
                          ↓ Evidence Bundle (ZTNJ)
                        </a>
                      </div>
                      <div className="text-[9px] text-white/20 font-mono border-t border-white/8 pt-2">{maturity.receipt_crta}</div>
                    </div>
                  ) : (
                    <div className="border border-white/8 rounded-xl p-5 flex flex-col items-center justify-center h-full min-h-64 text-white/20">
                      <p className="text-3xl mb-2">⊚</p>
                      <p className="text-sm">Set pillar scores and generate maturity assessment</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* PDP Log */}
            {tab === "pdp" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ZTNF · Policy Decision Point (PDP) Log — CRTA-sealed access decisions</p>
                {decisions.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No decisions yet — evaluate an access request.</div>
                ) : (
                  <div className="space-y-2">
                    {decisions.map(d => (
                      <div key={d.decision_id} className="border border-white/8 bg-white/2 rounded-xl p-4">
                        <div className="flex flex-wrap items-center gap-3 mb-2">
                          <span className={`text-[10px] font-mono font-bold border px-2 py-0.5 rounded ${DECISION_STYLE[d.decision] ?? "text-white/30 border-white/10"}`}>{d.decision}</span>
                          <span className="text-xs font-mono text-white/50">{d.user_id}</span>
                          <span className="text-xs font-mono text-white/30">{d.source_ip} → {d.target_segment}</span>
                          <span className={`text-[9px] font-mono ml-auto ${d.trust_score >= 70 ? "text-emerald-400" : d.trust_score >= 45 ? "text-amber-400" : "text-red-400"}`}>
                            trust {d.trust_score}/100
                          </span>
                          <span className="text-[9px] text-white/20 font-mono">{fmt(d.created_at)}</span>
                        </div>
                        <div className="text-[9px] font-mono text-white/15 truncate">{d.receipt_crta}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Segments */}
            {tab === "segments" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ZTNB · Micro-Segmentation Policy</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {segments.map(seg => (
                    <div key={seg.id} className="border border-white/8 bg-white/2 rounded-xl p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="text-sm font-semibold mb-0.5">{seg.name}</p>
                          <p className="text-[10px] font-mono text-white/30">{seg.id}</p>
                        </div>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SENS_COLOR[seg.sensitivity] ?? "text-white/20 border-white/8"}`}>{seg.sensitivity}</span>
                      </div>
                      <div className="space-y-1 text-[10px]">
                        <div className="flex justify-between"><span className="text-white/30">MFA required</span><span className={seg.mfaRequired ? "text-sky-400" : "text-white/20"}>{seg.mfaRequired ? "Yes" : "No"}</span></div>
                        <div className="flex justify-between"><span className="text-white/30">Max trust age</span><span className="text-white/50 font-mono">{seg.maxTrustAge}s</span></div>
                        <div className="flex justify-between"><span className="text-white/30">Allowed roles</span><span className="text-white/50 font-mono">{seg.allowedRoles.join(", ")}</span></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-ZTN Invention Manifest · GP-NP-150</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["ZTNA","GP-#2435","Identity-First Access Policy Engine — id+device+context trust score"],
                  ["ZTNB","GP-#2436","Micro-Segmentation Controller — 8 network segment policy rules"],
                  ["ZTNC","GP-#2437","Continuous Trust Evaluator — 5-min session risk re-evaluation"],
                  ["ZTND","GP-#2438","Device Posture Verifier — health signals from LNA+BBW+OTW"],
                  ["ZTNE","GP-#2439","Session Risk Monitor — per-session anomaly tracking"],
                  ["ZTNF","GP-#2440","Policy Decision Point (PDP) — CRTA-sealed allow/deny log"],
                  ["ZTNG","GP-#2441","Policy Enforcement Audit — searchable PDP decision archive"],
                  ["ZTNH","GP-#2442","Zero Trust Maturity Score — CISA ZTM v2.0 five-pillar model"],
                  ["ZTNI","GP-#2443","Network Access Blueprint — per-segment ZT policies + DoD ZT map"],
                  ["ZTNJ","GP-#2444","ZT Evidence Bundle — CRTA-sealed DoD ZT Strategy compliance"],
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
