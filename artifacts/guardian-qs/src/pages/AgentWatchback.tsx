/**
 * AgentWatchback.tsx — FAM-AWB Sovereignty Terminal
 * GP-#2360–#2369 · Patent Pending GP-NP-145 · Filed 2026-08-15
 *
 * Mutual sovereign protection ring: every agent watches every other agent.
 * Dead man's switch. Quorum gates. Offline LSOA sync. 4D Q-Gov trust scoring.
 */

import { useState, useEffect, useCallback } from "react";
import {
  Shield, ShieldCheck, ShieldAlert, ShieldOff,
  Activity, AlertTriangle, RefreshCcw, Zap,
  Eye, Lock, Wifi, WifiOff, Server, Link2,
  CheckCircle, XCircle, Clock, ChevronRight,
  Radio, GitMerge, Cpu, Layers
} from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────
interface Agent {
  id: string;
  name: string;
  agent_type: string;
  role: string;
  offline_cap: boolean;
  status: string;
  last_seen: string | null;
  secondsSinceLastSeen: number;
  healthSignal: "green" | "yellow" | "red";
  latestBeat: { beat_seq: number; seal_tag: string; beat_ts: string } | null;
}

interface TrustEntry {
  watcher_id: string;
  watched_id: string;
  score: number;
  delta: number;
  pulse: number;
  posture: number;
  provenance: number;
  proximity: number;
  computed_at: string;
}

interface Attestation {
  id: number;
  attesting_id: string;
  target_id: string;
  posture_score: number;
  drift_detected: boolean;
  receipt_id: string;
  seal_tag: string;
  attested_at: string;
}

interface Probe {
  id: number;
  prober_id: string;
  target_id: string;
  probe_type: string;
  drift_score: number;
  pass: boolean;
  detail: string;
  seal_tag: string;
  probed_at: string;
}

interface Escalation {
  id: number;
  missing_agent: string;
  reporter_id: string;
  missed_beats: number;
  action_taken: string;
  escalated_at: string;
}

interface Terminal {
  inventory: {
    activeAgents: number;
    totalHeartbeats: number;
    attestations: number;
    probesPassed: number;
    escalations: number;
    avgTrustScore: number;
  };
  sealTag: string;
  patents: string[];
}

// ── Design tokens ────────────────────────────────────────────────────────────
const BG     = "#030810";
const CARD   = "#080f1e";
const BORDER = "rgba(0,229,255,0.12)";
const GOLD   = "#d4f01e";
const CYAN   = "#00e5ff";
const GREEN  = "#22c55e";
const AMBER  = "#f59e0b";
const RED    = "#ef4444";
const VIOLET = "#8b5cf6";
const PINK   = "#ec4899";

// ── Role colours & icons ─────────────────────────────────────────────────────
const ROLE_META: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
  adjudicator:    { color: GOLD,   icon: <Cpu size={14}    />, label: "Adjudicator"     },
  backbone:       { color: CYAN,   icon: <GitMerge size={14}/>, label: "Relay Backbone"  },
  offline_witness:{ color: VIOLET, icon: <WifiOff size={14}/>, label: "Offline Witness"  },
  peer:           { color: GREEN,  icon: <Server size={14} />, label: "Peer Agent"       },
  probe_source:   { color: PINK,   icon: <Zap size={14}    />, label: "Probe Source"     },
  anchor:         { color: AMBER,  icon: <Lock size={14}   />, label: "Chain Anchor"     },
};

const HEALTH: Record<string, { color: string; pulse: string }> = {
  green:  { color: GREEN, pulse: "animate-pulse" },
  yellow: { color: AMBER, pulse: ""              },
  red:    { color: RED,   pulse: ""              },
};

const ACTIONS: Record<string, string> = {
  warn:       AMBER,
  quarantine: RED,
  isolate:    RED,
};

// ── Score ring component ─────────────────────────────────────────────────────
function ScoreRing({ score, size = 52, label }: { score: number; size?: number; label?: string }) {
  const r   = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 80 ? GREEN : score >= 60 ? AMBER : RED;
  return (
    <div className="flex flex-col items-center gap-0.5">
      <svg width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={BORDER} strokeWidth={4} />
        <circle
          cx={size/2} cy={size/2} r={r} fill="none"
          stroke={color} strokeWidth={4}
          strokeDasharray={`${fill} ${circ - fill}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size/2} ${size/2})`}
        />
        <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle"
          fontSize={size < 40 ? 9 : 11} fontWeight="700" fill={color} fontFamily="monospace">
          {score}
        </text>
      </svg>
      {label && <span style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: 1 }}>{label}</span>}
    </div>
  );
}

// ── 4D Q-Gov breakdown bar ───────────────────────────────────────────────────
function QGovBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", fontFamily: "monospace", width: 60, flexShrink: 0 }}>{label}</span>
      <div className="flex-1 h-1 rounded-full" style={{ background: BORDER }}>
        <div className="h-1 rounded-full transition-all" style={{ width: `${value}%`, background: color }} />
      </div>
      <span style={{ fontSize: 9, color, fontFamily: "monospace", width: 24, textAlign: "right" }}>{value}</span>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export default function AgentWatchback() {
  const BASE = getApiBase();

  const [agents,      setAgents]      = useState<Agent[]>([]);
  const [matrix,      setMatrix]      = useState<TrustEntry[]>([]);
  const [attestations,setAttestations] = useState<Attestation[]>([]);
  const [probes,      setProbes]      = useState<Probe[]>([]);
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [terminal,    setTerminal]    = useState<Terminal | null>(null);
  const [activeTab,   setActiveTab]   = useState<"grid"|"trust"|"probes"|"escalations"|"terminal">("grid");
  const [loading,     setLoading]     = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [actionMsg,   setActionMsg]   = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [statusRes, matrixRes, attestRes, probeRes, escRes, termRes] = await Promise.all([
        fetch(`${BASE}awb/status`,       { credentials: "include" }),
        fetch(`${BASE}awb/trust-matrix`, { credentials: "include" }),
        fetch(`${BASE}awb/attestations`, { credentials: "include" }),
        fetch(`${BASE}awb/probes`,        { credentials: "include" }),
        fetch(`${BASE}awb/escalations`,   { credentials: "include" }),
        fetch(`${BASE}awb/terminal`,      { credentials: "include" }),
      ]);
      const [s, m, a, p, e, t] = await Promise.all([
        statusRes.json(), matrixRes.json(), attestRes.json(),
        probeRes.json(), escRes.json(), termRes.json()
      ]);
      if (s.ok)  setAgents(s.agents ?? []);
      if (m.ok)  setMatrix(m.matrix ?? []);
      if (a.ok)  setAttestations(a.attestations ?? []);
      if (p.ok)  setProbes(p.probes ?? []);
      if (e.ok)  setEscalations(e.escalations ?? []);
      if (t.ok)  setTerminal(t);
      setLastRefresh(new Date());
    } catch { /* network error */ }
    finally { setLoading(false); }
  }, [BASE]);

  useEffect(() => { fetchAll(); const t = setInterval(fetchAll, 30_000); return () => clearInterval(t); }, [fetchAll]);

  // ── Actions ──────────────────────────────────────────────────────────────
  async function emitHeartbeat(agentId: string) {
    const r = await fetch(`${BASE}awb/heartbeat`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent_id: agentId }),
    });
    const d = await r.json();
    if (d.ok) { setActionMsg(`Heartbeat #${d.beatSeq} sealed for ${agentId} · ${d.receipt}`); fetchAll(); }
  }

  async function runProbe(proberId: string, targetId: string) {
    const r = await fetch(`${BASE}awb/probe`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prober_id: proberId, target_id: targetId }),
    });
    const d = await r.json();
    if (d.ok) { setActionMsg(`${d.probeType}: drift=${d.driftScore} → ${d.pass ? "PASS" : "FAIL"} · ${d.receipt}`); fetchAll(); }
  }

  async function runAttest(attestingId: string, targetId: string) {
    const r = await fetch(`${BASE}awb/attest`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attesting_id: attestingId, target_id: targetId, posture_score: 97 }),
    });
    const d = await r.json();
    if (d.ok) { setActionMsg(`${d.attestingId} attested ${d.targetId} → posture ${d.postureScore} · ${d.receipt}`); fetchAll(); }
  }

  // ── Trust lookup helper ──────────────────────────────────────────────────
  function getTrust(watcherId: string, watchedId: string): TrustEntry | null {
    return matrix.find(m => m.watcher_id === watcherId && m.watched_id === watchedId) ?? null;
  }

  function avgTrustFor(agentId: string): number {
    const rows = matrix.filter(m => m.watched_id === agentId);
    if (!rows.length) return 100;
    return Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length);
  }

  // ── Render helpers ───────────────────────────────────────────────────────
  const TABS = [
    { id: "grid",       label: "Agent Ring",    icon: <Radio size={13}/>          },
    { id: "trust",      label: "Trust Matrix",  icon: <Eye size={13}/>            },
    { id: "probes",     label: "Probe Feed",    icon: <Zap size={13}/>            },
    { id: "escalations",label: "Escalations",   icon: <AlertTriangle size={13}/>  },
    { id: "terminal",   label: "Sovereignty Terminal", icon: <Lock size={13}/>    },
  ] as const;

  // ── Layout ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen text-white" style={{ background: BG, fontFamily: "'Inter', sans-serif" }}>

      {/* ── Hero ── */}
      <div className="border-b" style={{ borderColor: BORDER, background: CARD }}>
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center border" style={{ background: `${CYAN}15`, borderColor: `${CYAN}40` }}>
                  <Shield size={20} style={{ color: CYAN }} />
                </div>
                <div>
                  <div className="text-xl font-bold text-white">Agent Watchback Suite</div>
                  <div className="text-[11px] font-mono" style={{ color: `${CYAN}80` }}>FAM-AWB · GP-#2360–#2369 · Patent Pending GP-NP-145</div>
                </div>
              </div>
              <p className="text-sm max-w-2xl" style={{ color: "rgba(255,255,255,0.5)" }}>
                Mutual sovereign protection ring. Every agent watches every other agent's back.
                The Quadradisic Governor adjudicates. Gov^Rnd relays. LSOA witnesses offline.
                No single point of failure. No blind spot. No back turned.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setLoading(true); fetchAll(); }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-mono transition-colors"
                style={{ borderColor: BORDER, color: "rgba(255,255,255,0.5)" }}
              >
                <RefreshCcw size={12} /> Refresh
              </button>
              {lastRefresh && (
                <span className="text-[10px] font-mono" style={{ color: "rgba(255,255,255,0.25)" }}>
                  {lastRefresh.toLocaleTimeString()}
                </span>
              )}
            </div>
          </div>

          {/* ── KPI strip ── */}
          {terminal && (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 mt-6">
              {[
                { label: "Active Agents",    value: terminal.inventory.activeAgents,    color: CYAN  },
                { label: "Heartbeats",       value: terminal.inventory.totalHeartbeats, color: GREEN },
                { label: "Attestations",     value: terminal.inventory.attestations,    color: GOLD  },
                { label: "Probes Passed",    value: terminal.inventory.probesPassed,    color: VIOLET},
                { label: "Escalations",      value: terminal.inventory.escalations,     color: AMBER },
                { label: "Avg Trust",        value: `${terminal.inventory.avgTrustScore}%`, color: terminal.inventory.avgTrustScore >= 80 ? GREEN : AMBER },
              ].map(k => (
                <div key={k.label} className="rounded-xl border p-3" style={{ borderColor: BORDER, background: "#0a1020" }}>
                  <div className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "rgba(255,255,255,0.35)" }}>{k.label}</div>
                  <div className="text-lg font-bold" style={{ color: k.color }}>{k.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Action flash ── */}
      {actionMsg && (
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <div className="rounded-lg border px-4 py-2.5 flex items-center justify-between text-xs font-mono" style={{ borderColor: `${GREEN}40`, background: `${GREEN}08`, color: GREEN }}>
            <span><CheckCircle size={12} className="inline mr-2" />{actionMsg}</span>
            <button onClick={() => setActionMsg(null)} className="opacity-50 hover:opacity-100">✕</button>
          </div>
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="border-b" style={{ borderColor: BORDER }}>
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-0 overflow-x-auto">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center gap-2 px-4 py-3 text-xs font-mono uppercase tracking-widest border-b-2 transition-colors whitespace-nowrap"
                style={{
                  borderColor: activeTab === tab.id ? CYAN : "transparent",
                  color: activeTab === tab.id ? CYAN : "rgba(255,255,255,0.4)",
                }}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* ═══════════════ AGENT RING ═══════════════ */}
        {activeTab === "grid" && (
          <div className="space-y-6">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              AWBA-CR Heartbeat Chain · AWBB-CR Cross-Attestation · AWBF-CR Q-Gov Adjudication
            </div>

            {loading ? (
              <div className="text-center py-20 text-sm font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                Scanning protection ring…
              </div>
            ) : agents.length === 0 ? (
              <div className="text-center py-20 text-sm font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                No agents registered yet — emit a heartbeat to initialize the ring.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {agents.map(agent => {
                  const meta   = ROLE_META[agent.role] ?? ROLE_META["peer"];
                  const health = HEALTH[agent.healthSignal];
                  const avgT   = avgTrustFor(agent.id);
                  const peers  = agents.filter(a => a.id !== agent.id);
                  return (
                    <div
                      key={agent.id}
                      className="rounded-2xl border p-5 space-y-4 transition-all hover:border-opacity-60"
                      style={{ borderColor: `${meta.color}30`, background: `${meta.color}06` }}
                    >
                      {/* Header */}
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center border"
                            style={{ background: `${meta.color}15`, borderColor: `${meta.color}40`, color: meta.color }}>
                            {meta.icon}
                          </div>
                          <div>
                            <div className="font-bold text-sm text-white">{agent.name}</div>
                            <div className="text-[10px] font-mono" style={{ color: `${meta.color}80` }}>{meta.label}</div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-1.5">
                            <div className={`w-2 h-2 rounded-full ${health.pulse}`} style={{ background: health.color }} />
                            <span className="text-[10px] font-mono capitalize" style={{ color: health.color }}>
                              {agent.status}
                            </span>
                          </div>
                          {agent.offline_cap && (
                            <div className="flex items-center gap-1">
                              <WifiOff size={9} style={{ color: VIOLET }} />
                              <span className="text-[9px] font-mono" style={{ color: VIOLET }}>Offline-capable</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Trust + heartbeat */}
                      <div className="flex items-center gap-4">
                        <ScoreRing score={avgT} size={52} label="Trust" />
                        <div className="flex-1 space-y-1">
                          {agent.latestBeat ? (
                            <>
                              <div className="text-[10px] font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>
                                Beat #{agent.latestBeat.beat_seq}
                              </div>
                              <div className="text-[9px] font-mono break-all" style={{ color: "rgba(255,255,255,0.25)" }}>
                                {agent.latestBeat.seal_tag?.slice(0, 20)}…
                              </div>
                              <div className="text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                                {new Date(agent.latestBeat.beat_ts).toLocaleString()}
                              </div>
                            </>
                          ) : (
                            <div className="text-[10px] font-mono" style={{ color: AMBER }}>No heartbeat yet</div>
                          )}
                          {agent.secondsSinceLastSeen > 0 && (
                            <div className="text-[9px] font-mono" style={{ color: health.color }}>
                              Last seen {agent.secondsSinceLastSeen}s ago
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap gap-2 pt-1 border-t" style={{ borderColor: BORDER }}>
                        <button
                          onClick={() => emitHeartbeat(agent.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono border transition-colors"
                          style={{ borderColor: `${GREEN}40`, color: GREEN }}
                        >
                          <Activity size={10} /> Heartbeat
                        </button>
                        {peers.slice(0, 2).map(peer => (
                          <button
                            key={peer.id}
                            onClick={() => runProbe(agent.id, peer.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono border transition-colors"
                            style={{ borderColor: `${PINK}40`, color: PINK }}
                          >
                            <Zap size={10} /> Probe {peer.id}
                          </button>
                        ))}
                        {peers.slice(0, 1).map(peer => (
                          <button
                            key={peer.id + "-attest"}
                            onClick={() => runAttest(agent.id, peer.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono border transition-colors"
                            style={{ borderColor: `${GOLD}40`, color: GOLD }}
                          >
                            <ShieldCheck size={10} /> Attest {peer.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── Protection pairing manifest ── */}
            <div className="rounded-2xl border p-6 space-y-4" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white">Protection Pairing Manifest</div>
              <div className="text-[11px] font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>
                AWBE-CR Gov^Rnd Watchback Bridge · AWBF-CR Quadradisic Governor Consensus
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] font-mono">
                  <thead>
                    <tr style={{ color: "rgba(255,255,255,0.35)" }}>
                      <th className="text-left py-2 pr-4">Agent</th>
                      <th className="text-left py-2 pr-4">Role</th>
                      <th className="text-left py-2 pr-4">Watches</th>
                      <th className="text-left py-2 pr-4">Watched By</th>
                      <th className="text-left py-2">Relay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { agent: "QGOV",   watches: "GOVRND, SACL",    watchedBy: "LSOA, AGMF",  relay: "GOVRND" },
                      { agent: "GOVRND", watches: "QGOV, AGMF",      watchedBy: "SACL, LSOA",  relay: "GOVRND" },
                      { agent: "LSOA",   watches: "GOVRND, CRTA",    watchedBy: "QGOV, SACL",  relay: "Offline→sync" },
                      { agent: "SACL",   watches: "LSOA, AGMF",      watchedBy: "QGOV, GOVRND",relay: "GOVRND" },
                      { agent: "AGMF",   watches: "QGOV, CRTA",      watchedBy: "SACL, GOVRND",relay: "GOVRND" },
                      { agent: "CRTA",   watches: "All (anchor)",     watchedBy: "All (verify)", relay: "GOVRND" },
                    ].map(row => (
                      <tr key={row.agent} style={{ borderTop: `1px solid ${BORDER}` }}>
                        <td className="py-2 pr-4 font-bold" style={{ color: CYAN }}>{row.agent}</td>
                        <td className="py-2 pr-4" style={{ color: "rgba(255,255,255,0.5)" }}>
                          {ROLE_META[agents.find(a => a.id === row.agent)?.role ?? "peer"]?.label ?? "—"}
                        </td>
                        <td className="py-2 pr-4" style={{ color: GREEN }}>{row.watches}</td>
                        <td className="py-2 pr-4" style={{ color: VIOLET }}>{row.watchedBy}</td>
                        <td className="py-2" style={{ color: AMBER }}>{row.relay}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ TRUST MATRIX ═══════════════ */}
        {activeTab === "trust" && (
          <div className="space-y-6">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              AWBF-CR Quadradisic Governor · Pulse·Posture·Provenance·Proximity → composite 0–100
            </div>

            {matrix.length === 0 ? (
              <div className="text-center py-20 text-sm font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                No trust scores recorded yet — emit heartbeats and attestations first.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {matrix.map(entry => (
                  <div key={`${entry.watcher_id}-${entry.watched_id}`}
                    className="rounded-2xl border p-5 space-y-3"
                    style={{ borderColor: BORDER, background: CARD }}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-bold text-white">
                        <span style={{ color: CYAN }}>{entry.watcher_id}</span>
                        <ChevronRight size={14} style={{ color: "rgba(255,255,255,0.3)" }} />
                        <span style={{ color: VIOLET }}>{entry.watched_id}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ScoreRing score={entry.score} size={42} />
                        {entry.delta !== 0 && (
                          <span className="text-[10px] font-mono" style={{ color: entry.delta > 0 ? GREEN : RED }}>
                            {entry.delta > 0 ? "+" : ""}{entry.delta}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <QGovBar label="Pulse"      value={entry.pulse}      color={GREEN}  />
                      <QGovBar label="Posture"    value={entry.posture}    color={CYAN}   />
                      <QGovBar label="Provenance" value={entry.provenance} color={VIOLET} />
                      <QGovBar label="Proximity"  value={entry.proximity}  color={AMBER}  />
                    </div>
                    <div className="text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.2)" }}>
                      {new Date(entry.computed_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Manual trust compute */}
            <div className="rounded-2xl border p-6" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-4">Compute Q-Gov Trust Score</div>
              <div className="text-[11px] font-mono mb-4" style={{ color: "rgba(255,255,255,0.4)" }}>
                AWBF-CR formula: Pulse×0.40 + Posture×0.25 + Provenance×0.20 + Proximity×0.15
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { dim: "Pulse",      weight: "40%", color: GREEN,  desc: "Live heartbeat freshness" },
                  { dim: "Posture",    weight: "25%", color: CYAN,   desc: "Capability attestation score" },
                  { dim: "Provenance", weight: "20%", color: VIOLET, desc: "CRTA chain integrity" },
                  { dim: "Proximity",  weight: "15%", color: AMBER,  desc: "Network adjacency / relay hops" },
                ].map(d => (
                  <div key={d.dim} className="rounded-xl border p-3" style={{ borderColor: `${d.color}30`, background: `${d.color}08` }}>
                    <div className="font-bold text-xs" style={{ color: d.color }}>{d.dim}</div>
                    <div className="text-[10px] font-mono mt-0.5" style={{ color: "rgba(255,255,255,0.5)" }}>{d.weight}</div>
                    <div className="text-[9px] mt-1" style={{ color: "rgba(255,255,255,0.35)" }}>{d.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ PROBE FEED ═══════════════ */}
        {activeTab === "probes" && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              AWBH-CR Adversarial Probe · AGMF payloads · drift score 0–100
            </div>

            {/* Quick probe launcher */}
            <div className="rounded-2xl border p-5" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-3">Launch Probe</div>
              <div className="flex flex-wrap gap-2">
                {agents.slice(0, 3).map(prober =>
                  agents.filter(t => t.id !== prober.id).slice(0, 2).map(target => (
                    <button
                      key={`${prober.id}→${target.id}`}
                      onClick={() => runProbe(prober.id, target.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-mono transition-colors"
                      style={{ borderColor: `${PINK}40`, color: PINK }}
                    >
                      <Zap size={11} /> {prober.id} → {target.id}
                    </button>
                  ))
                )}
              </div>
            </div>

            {probes.length === 0 ? (
              <div className="text-center py-12 text-sm font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>No probes run yet.</div>
            ) : (
              <div className="space-y-3">
                {probes.map(p => (
                  <div key={p.id} className="rounded-xl border p-4" style={{ borderColor: p.pass ? `${GREEN}30` : `${RED}30`, background: p.pass ? `${GREEN}06` : `${RED}06` }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {p.pass
                          ? <CheckCircle size={14} style={{ color: GREEN }} />
                          : <XCircle size={14} style={{ color: RED }} />
                        }
                        <span className="text-xs font-bold text-white">{p.prober_id} → {p.target_id}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: `${PINK}30`, color: PINK }}>
                          {p.probe_type}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <ScoreRing score={Math.max(0, 100 - p.drift_score)} size={36} label="Clean" />
                        <div className="text-right">
                          <div className="text-[10px] font-mono" style={{ color: p.pass ? GREEN : RED }}>drift {p.drift_score}/100</div>
                          <div className="text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                            {new Date(p.probed_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-[10px] font-mono mt-2" style={{ color: "rgba(255,255,255,0.4)" }}>{p.detail}</div>
                    <div className="text-[9px] font-mono mt-1 break-all" style={{ color: "rgba(255,255,255,0.2)" }}>
                      AWBH-CR · {p.seal_tag?.slice(0, 24)}…
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════ ESCALATIONS ═══════════════ */}
        {activeTab === "escalations" && (
          <div className="space-y-4">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              AWBD-CR Dead-Agent Escalation · Graduated response: warn → quarantine → isolate
            </div>

            {/* LSOA Offline Sync panel */}
            <div className="rounded-2xl border p-5" style={{ borderColor: `${VIOLET}40`, background: `${VIOLET}08` }}>
              <div className="flex items-center gap-2 mb-3">
                <WifiOff size={14} style={{ color: VIOLET }} />
                <div className="font-bold text-sm text-white">LSOA Offline Sync (AWBG-CR)</div>
              </div>
              <p className="text-[11px] mb-3" style={{ color: "rgba(255,255,255,0.5)" }}>
                When the Local Sovereign Operator Agent operates air-gapped, it accumulates heartbeat receipts locally.
                On reconnect, the Merkle gap proof verifies the offline chain's integrity before gap-filling the ledger.
                Every offline beat is CRTA-sealed — replay attacks are cryptographically impossible.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "AWBG-CR: Gap-fill verified by Merkle root", color: VIOLET },
                  { label: "AWBD-CR: Offline escalation receipts queued", color: AMBER },
                  { label: "AWBA-CR: Chain continuity proven on reconnect", color: GREEN },
                ].map(b => (
                  <div key={b.label} className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1 rounded-full border"
                    style={{ borderColor: `${b.color}40`, color: b.color }}>
                    <CheckCircle size={9} /> {b.label}
                  </div>
                ))}
              </div>
            </div>

            {escalations.length === 0 ? (
              <div className="text-center py-12 text-sm font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>No escalations — ring is clean.</div>
            ) : (
              <div className="space-y-3">
                {escalations.map(e => (
                  <div key={e.id} className="rounded-xl border p-4"
                    style={{ borderColor: `${ACTIONS[e.action_taken] ?? AMBER}40`, background: `${ACTIONS[e.action_taken] ?? AMBER}08` }}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <ShieldOff size={14} style={{ color: ACTIONS[e.action_taken] ?? AMBER }} />
                        <span className="text-xs font-bold text-white">{e.missing_agent}</span>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border"
                          style={{ borderColor: `${ACTIONS[e.action_taken]}40`, color: ACTIONS[e.action_taken] ?? AMBER }}>
                          {e.action_taken}
                        </span>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-mono" style={{ color: RED }}>{e.missed_beats} missed beats</div>
                        <div className="text-[9px] font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>
                          {new Date(e.escalated_at).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <div className="text-[10px] font-mono mt-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>
                      Reported by: <span style={{ color: CYAN }}>{e.reporter_id}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════ SOVEREIGNTY TERMINAL ═══════════════ */}
        {activeTab === "terminal" && terminal && (
          <div className="space-y-6">
            <div className="text-xs font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.3)" }}>
              AWBQ-CR Sovereignty Terminal · Sealed immutable audit · OSCAL-exportable
            </div>

            {/* Inventory */}
            <div className="rounded-2xl border p-6" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-4">Ring Inventory</div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {Object.entries(terminal.inventory).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full" style={{ background: CYAN }} />
                    <div>
                      <div className="text-[9px] font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.35)" }}>
                        {k.replace(/([A-Z])/g, " $1").trim()}
                      </div>
                      <div className="text-sm font-bold text-white">{v}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Patent manifest */}
            <div className="rounded-2xl border p-6" style={{ borderColor: BORDER, background: CARD }}>
              <div className="font-bold text-sm text-white mb-4">Patent Manifest — GP-NP-145</div>
              <div className="grid gap-2 md:grid-cols-2">
                {[
                  { cr: "AWBA-CR", name: "Heartbeat Chain",            desc: "CRTA-sealed 30-s beat; each agent signs the prior receipt before emitting its own — break any link, the chain fails." },
                  { cr: "AWBB-CR", name: "Cross-Attestation Receipt",  desc: "Agent A certifies Agent B's capability posture; posture drop below 80 triggers automatic drift flag." },
                  { cr: "AWBC-CR", name: "Watchback Quorum Gate",      desc: "3-of-N agents must co-attest before any high-risk action executes. Offline LSOA votes via queued receipts." },
                  { cr: "AWBD-CR", name: "Dead-Agent Escalation",      desc: "Missed beats trigger graduated response: warn → quarantine → isolate. LSOA generates offline escalation receipts." },
                  { cr: "AWBE-CR", name: "Gov^Rnd Watchback Bridge",   desc: "Gov^Rnd relays bilateral cross-agent channels into the main chain — the backbone every agent pair routes through." },
                  { cr: "AWBF-CR", name: "Q-Gov Consensus Score",      desc: "Quadradisic 4D trust: Pulse×0.40 + Posture×0.25 + Provenance×0.20 + Proximity×0.15 = composite 0–100." },
                  { cr: "AWBG-CR", name: "Offline Sync Protocol",      desc: "LSOA gap-fills on reconnect; Merkle gap proof verifies offline chain integrity before replay into the ledger." },
                  { cr: "AWBH-CR", name: "Adversarial Probe",          desc: "Peers probe each other with AGMF payloads — fragility injection, replay simulation, identity spoof, drift scan." },
                  { cr: "AWBI-CR", name: "Trust Score Ledger",         desc: "Running 0–100 per peer pair; graduated response on drop. Score history is the full sovereign trust audit trail." },
                  { cr: "AWBQ-CR", name: "Sovereignty Terminal",       desc: "Sealed immutable audit of all agent interactions; CRTA chain; exportable as OSCAL evidence artifact." },
                ].map(p => (
                  <div key={p.cr} className="flex gap-3 p-3 rounded-xl border" style={{ borderColor: BORDER }}>
                    <div className="shrink-0">
                      <div className="text-[10px] font-bold font-mono" style={{ color: CYAN }}>{p.cr}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-white">{p.name}</div>
                      <div className="text-[10px] mt-0.5" style={{ color: "rgba(255,255,255,0.45)" }}>{p.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Seal */}
            <div className="rounded-xl border px-5 py-3 flex items-center justify-between" style={{ borderColor: `${GREEN}30`, background: `${GREEN}06` }}>
              <div className="flex items-center gap-2">
                <ShieldCheck size={14} style={{ color: GREEN }} />
                <span className="text-[11px] font-mono text-white">AWBQ-CR Terminal Seal</span>
              </div>
              <div className="text-[10px] font-mono break-all" style={{ color: `${GREEN}80` }}>
                {terminal.sealTag}
              </div>
            </div>

            {/* Footer */}
            <div className="text-[9px] font-mono uppercase tracking-widest pt-4 border-t" style={{ borderColor: BORDER, color: "rgba(255,255,255,0.2)" }}>
              Guardian Posse, LLC · FAM-AWB · GP-#2360–#2369 · Patent Pending GP-NP-145 · Filed 2026-08-15 ·
              Agent Watchback Suite · Q-Gov · Gov^Rnd · LSOA · AGMF · SACL · CRTA · All rights reserved
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
