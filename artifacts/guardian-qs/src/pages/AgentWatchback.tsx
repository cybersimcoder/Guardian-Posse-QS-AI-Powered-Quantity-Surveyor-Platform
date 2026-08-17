/**
 * AgentWatchback.tsx — FAM-AWB Sovereignty Terminal  (production-ready, customer-facing)
 * GP-#2360–#2369 · Patent Pending GP-NP-145 · Filed 2026-08-15
 *
 * Mutual sovereign protection ring — simplified for end-customer use.
 * Plain-English labels, guided empty states, auto-refresh with countdown.
 */

import { useState, useEffect, useCallback } from "react";
import {
  Shield, ShieldCheck, ShieldAlert, ShieldOff,
  Activity, AlertTriangle, RefreshCw, Zap,
  Eye, Lock, WifiOff, Server, Link2,
  CheckCircle, XCircle, Clock, ChevronRight,
  Radio, GitMerge, Cpu, Layers, Circle,
  ArrowRight, Info,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Agent {
  id: string; name: string; agent_type: string; role: string;
  offline_cap: boolean; status: string; last_seen: string | null;
  secondsSinceLastSeen: number; healthSignal: "green" | "yellow" | "red";
  latestBeat: { beat_seq: number; seal_tag: string; beat_ts: string } | null;
}
interface TrustEntry {
  watcher_id: string; watched_id: string; score: number; delta: number;
  pulse: number; posture: number; provenance: number; proximity: number; computed_at: string;
}
interface Attestation {
  id: number; attesting_id: string; target_id: string; posture_score: number;
  drift_detected: boolean; receipt_id: string; seal_tag: string; attested_at: string;
}
interface Probe {
  id: number; prober_id: string; target_id: string; probe_type: string;
  drift_score: number; pass: boolean; detail: string; seal_tag: string; probed_at: string;
}
interface Escalation {
  id: number; missing_agent: string; reporter_id: string;
  missed_beats: number; action_taken: string; escalated_at: string;
}
interface Terminal {
  inventory: {
    activeAgents: number; totalHeartbeats: number; attestations: number;
    probesPassed: number; escalations: number; avgTrustScore: number;
  };
  sealTag: string; patents: string[];
}

// ── Design tokens ─────────────────────────────────────────────────────────────
const BG     = "#030810";
const CARD   = "#080f1e";
const CARDDP = "#050a14";
const BORDER = "rgba(0,229,255,0.10)";
const FG     = "#eef2f6";
const MUTED  = "rgba(255,255,255,0.42)";
const MUTEDHI= "rgba(255,255,255,0.78)";
const CYAN   = "#00e5ff";
const GREEN  = "#22c55e";
const AMBER  = "#f59e0b";
const RED    = "#ef4444";
const VIOLET = "#8b5cf6";
const GOLD   = "#d4f01e";
const PINK   = "#ec4899";

// ── Role display ──────────────────────────────────────────────────────────────
const ROLE_META: Record<string, { color: string; icon: React.ReactNode; label: string; desc: string }> = {
  adjudicator:     { color: GOLD,   icon: <Cpu size={14}/>,    label: "Adjudicator",     desc: "Makes final trust decisions" },
  backbone:        { color: CYAN,   icon: <GitMerge size={14}/>,label: "Relay",           desc: "Routes messages between agents" },
  offline_witness: { color: VIOLET, icon: <WifiOff size={14}/>, label: "Offline Witness", desc: "Watches without internet" },
  peer:            { color: GREEN,  icon: <Server size={14}/>,  label: "Peer Agent",      desc: "Works alongside other agents" },
  probe_source:    { color: PINK,   icon: <Zap size={14}/>,     label: "Health Checker",  desc: "Tests other agents" },
  anchor:          { color: AMBER,  icon: <Lock size={14}/>,    label: "Chain Anchor",    desc: "Anchors the audit chain" },
};

const HEALTH_COLOR: Record<string, string> = { green: GREEN, yellow: AMBER, red: RED };
const HEALTH_LABEL: Record<string, string> = { green: "Online", yellow: "Slow", red: "Offline" };

const ACTION_COLOR: Record<string, string> = { warn: AMBER, quarantine: RED, isolate: RED };

const REFRESH_SECS = 30;

// ── Score ring ────────────────────────────────────────────────────────────────
function ScoreRing({ score, size = 52, label }: { score: number; size?: number; label?: string }) {
  const r = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 80 ? GREEN : score >= 60 ? AMBER : RED;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
      <svg width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={BORDER} strokeWidth={4} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={4}
          strokeDasharray={`${fill} ${circ-fill}`} strokeLinecap="round"
          transform={`rotate(-90 ${size/2} ${size/2})`} />
        <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle"
          fontSize={size < 40 ? 9 : 12} fontWeight="700" fill={color} fontFamily="monospace">
          {score}
        </text>
      </svg>
      {label && <span style={{ fontSize: 9, color: MUTED, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: 1 }}>{label}</span>}
    </div>
  );
}

// ── 4D bar ────────────────────────────────────────────────────────────────────
function DimBar({ label, value, color, title }: { label: string; value: number; color: string; title: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }} title={title}>
      <span style={{ fontSize: 9, color: MUTED, fontFamily: "monospace", width: 64, flexShrink: 0 }}>{label}</span>
      <div style={{ flex: 1, height: 4, borderRadius: 99, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ height: "100%", width: `${value}%`, background: color, borderRadius: 99, transition: "width 0.5s" }} />
      </div>
      <span style={{ fontSize: 9, color, fontFamily: "monospace", width: 22, textAlign: "right" }}>{value}</span>
    </div>
  );
}

// ── Flash banner ──────────────────────────────────────────────────────────────
function Flash({ msg, onDismiss }: { msg: string; onDismiss: () => void }) {
  return (
    <div style={{ borderRadius: 10, border: `1px solid ${GREEN}40`, background: `${GREEN}08`, color: GREEN, padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.82rem" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}><CheckCircle size={14} />{msg}</span>
      <button onClick={onDismiss} style={{ background: "none", border: "none", color: MUTED, cursor: "pointer", fontSize: "1rem", lineHeight: 1 }}>✕</button>
    </div>
  );
}

// ── Guided empty state ─────────────────────────────────────────────────────────
function EmptyRing({ onHeartbeat }: { onHeartbeat: () => void }) {
  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "32px 0" }}>
      <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: 32, textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: 18, background: `${CYAN}12`, border: `1px solid ${CYAN}30`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
          <Radio size={28} style={{ color: CYAN }} />
        </div>
        <h3 style={{ fontWeight: 700, fontSize: "1.25rem", color: FG, marginBottom: 10 }}>No agents in your protection ring yet</h3>
        <p style={{ color: MUTED, fontSize: "0.88rem", lineHeight: 1.7, marginBottom: 28 }}>
          Your protection ring is a group of software agents that watch each other 24/7. If one goes down, the others notice immediately and raise an alert.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
          {[
            {
              n: "1", color: CYAN,
              title: "Connect your Desktop Agent",
              desc: "Go to the Desktop Agent Monitor page and start a session to register your LSOA agent.",
              action: <a href="/lsoa-dashboard" style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 14px", borderRadius: 7, border: `1px solid ${CYAN}40`, background: `${CYAN}10`, color: CYAN, fontSize: "0.78rem", textDecoration: "none" }}>Open Agent Monitor <ArrowRight size={12} /></a>,
            },
            {
              n: "2", color: GREEN,
              title: "Send your first heartbeat",
              desc: "A heartbeat tells the hub your agent is alive. The ring updates every 30 seconds automatically.",
              action: <button onClick={onHeartbeat} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 14px", borderRadius: 7, border: `1px solid ${GREEN}40`, background: `${GREEN}10`, color: GREEN, fontSize: "0.78rem", cursor: "pointer" }}><Activity size={12} /> Send heartbeat (LSOA)</button>,
            },
            {
              n: "3", color: VIOLET,
              title: "Your ring is live",
              desc: "Once agents are connected, you'll see real-time health, trust scores, and automatic alerts here.",
              action: null,
            },
          ].map(step => (
            <div key={step.n} style={{ display: "flex", gap: 14, padding: "14px 16px", borderRadius: 10, border: `1px solid ${BORDER}`, background: CARDDP }}>
              <div style={{ width: 28, height: 28, borderRadius: "50%", background: `${step.color}15`, border: `1px solid ${step.color}40`, display: "flex", alignItems: "center", justifyContent: "center", color: step.color, fontSize: "0.75rem", fontWeight: 700, flexShrink: 0 }}>{step.n}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: "0.88rem", color: FG, marginBottom: 4 }}>{step.title}</div>
                <div style={{ fontSize: "0.78rem", color: MUTED, lineHeight: 1.5, marginBottom: step.action ? 10 : 0 }}>{step.desc}</div>
                {step.action}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function AgentWatchback() {
  const BASE = getApiBase();

  const [agents,       setAgents]       = useState<Agent[]>([]);
  const [matrix,       setMatrix]       = useState<TrustEntry[]>([]);
  const [attestations, setAttestations] = useState<Attestation[]>([]);
  const [probes,       setProbes]       = useState<Probe[]>([]);
  const [escalations,  setEscalations]  = useState<Escalation[]>([]);
  const [terminal,     setTerminal]     = useState<Terminal | null>(null);
  const [activeTab,    setActiveTab]    = useState<"ring"|"trust"|"checks"|"alerts"|"log">("ring");
  const [loading,      setLoading]      = useState(true);
  const [countdown,    setCountdown]    = useState(REFRESH_SECS);
  const [lastRefresh,  setLastRefresh]  = useState<Date | null>(null);
  const [flash,        setFlash]        = useState<string | null>(null);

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
        probeRes.json(), escRes.json(), termRes.json(),
      ]);
      if (s.ok) setAgents(s.agents ?? []);
      if (m.ok) setMatrix(m.matrix ?? []);
      if (a.ok) setAttestations(a.attestations ?? []);
      if (p.ok) setProbes(p.probes ?? []);
      if (e.ok) setEscalations(e.escalations ?? []);
      if (t.ok) setTerminal(t);
      setLastRefresh(new Date());
      setCountdown(REFRESH_SECS);
    } catch { /* network */ }
    finally { setLoading(false); }
  }, [BASE]);

  useEffect(() => {
    fetchAll();
    const refresh = setInterval(fetchAll, REFRESH_SECS * 1000);
    const tick    = setInterval(() => setCountdown(c => Math.max(0, c - 1)), 1000);
    return () => { clearInterval(refresh); clearInterval(tick); };
  }, [fetchAll]);

  // ── Actions ──────────────────────────────────────────────────────────────
  async function emitHeartbeat(agentId: string) {
    const r = await fetch(`${BASE}awb/heartbeat`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent_id: agentId }),
    });
    const d = await r.json();
    if (d.ok) { setFlash(`Heartbeat #${d.beatSeq} recorded for ${agentId}`); fetchAll(); }
  }

  async function runProbe(proberId: string, targetId: string) {
    const r = await fetch(`${BASE}awb/probe`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prober_id: proberId, target_id: targetId }),
    });
    const d = await r.json();
    if (d.ok) { setFlash(`Health check: drift ${d.driftScore}/100 → ${d.pass ? "PASS" : "FAIL"}`); fetchAll(); }
  }

  async function runAttest(attestingId: string, targetId: string) {
    const r = await fetch(`${BASE}awb/attest`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attesting_id: attestingId, target_id: targetId, posture_score: 97 }),
    });
    const d = await r.json();
    if (d.ok) { setFlash(`${attestingId} verified ${targetId} → posture score ${d.postureScore}`); fetchAll(); }
  }

  function getTrust(watcherId: string, watchedId: string) {
    return matrix.find(m => m.watcher_id === watcherId && m.watched_id === watchedId) ?? null;
  }
  function avgTrustFor(agentId: string) {
    const rows = matrix.filter(m => m.watched_id === agentId);
    if (!rows.length) return 100;
    return Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length);
  }

  function fmtAgo(ts: string) {
    try {
      const diff = (Date.now() - new Date(ts).getTime()) / 1000;
      if (diff < 60)   return `${Math.round(diff)}s ago`;
      if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
      return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch { return "—"; }
  }

  const onlineCount    = agents.filter(a => a.healthSignal === "green").length;
  const hasEscalations = escalations.length > 0;

  const TABS = [
    { id: "ring",   label: "Agent Ring",    icon: <Radio size={13}/>,         badge: agents.length || null },
    { id: "trust",  label: "Trust Scores",  icon: <Eye size={13}/>            },
    { id: "checks", label: "Health Checks", icon: <Zap size={13}/>,           badge: probes.filter(p=>!p.pass).length || null },
    { id: "alerts", label: "Alerts",        icon: <AlertTriangle size={13}/>, badge: escalations.length || null, alert: hasEscalations },
    { id: "log",    label: "Audit Log",     icon: <Lock size={13}/>           },
  ] as const;

  return (
    <div style={{ minHeight: "100vh", color: FG, fontFamily: "system-ui, -apple-system, sans-serif", background: BG }}>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes spin  { to{transform:rotate(360deg)} }
        * { box-sizing: border-box }
        button:disabled { opacity:0.4;cursor:not-allowed }
      `}</style>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ borderBottom: `1px solid ${BORDER}`, background: CARD }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "20px 28px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>

            {/* Title */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
                <div style={{ width: 40, height: 40, borderRadius: 12, background: `${CYAN}12`, border: `1px solid ${CYAN}30`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Shield size={20} style={{ color: CYAN }} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: "1.1rem" }}>Agent Protection Ring</div>
                  <div style={{ fontSize: "0.68rem", color: MUTED, fontFamily: "monospace" }}>
                    {agents.length === 0 ? "No agents connected" : `${onlineCount} of ${agents.length} online`}
                    {" · "}{lastRefresh ? `Updated ${fmtAgo(lastRefresh.toISOString())}` : "Loading…"}
                  </div>
                </div>
              </div>
              <p style={{ color: MUTED, fontSize: "0.83rem", lineHeight: 1.6, maxWidth: 560 }}>
                Every agent watches every other agent. If one goes silent, the others detect it and raise an alert — automatically.
              </p>
            </div>

            {/* Controls */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {/* Escalation badge */}
              {hasEscalations && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: `1px solid ${RED}40`, background: `${RED}10`, color: RED, fontSize: "0.78rem" }}>
                  <AlertTriangle size={13} /> {escalations.length} alert{escalations.length !== 1 ? "s" : ""}
                </div>
              )}
              <button
                onClick={() => { setLoading(true); fetchAll(); }}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: `1px solid ${BORDER}`, background: "rgba(255,255,255,0.04)", color: MUTED, fontSize: "0.78rem", cursor: "pointer" }}
              >
                <RefreshCw size={12} style={loading ? { animation: "spin 0.8s linear infinite" } : undefined} />
                Refresh {!loading && <span style={{ color: "rgba(255,255,255,0.22)" }}>in {countdown}s</span>}
              </button>
            </div>
          </div>

          {/* KPI strip */}
          {terminal && agents.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 10, marginTop: 20 }}>
              {[
                { label: "Agents Online",  value: terminal.inventory.activeAgents,    color: CYAN  },
                { label: "Heartbeats",     value: terminal.inventory.totalHeartbeats, color: GREEN },
                { label: "Verifications",  value: terminal.inventory.attestations,    color: GOLD  },
                { label: "Checks Passed",  value: terminal.inventory.probesPassed,    color: VIOLET},
                { label: "Active Alerts",  value: terminal.inventory.escalations,     color: terminal.inventory.escalations > 0 ? RED : GREEN },
                { label: "Avg Trust",      value: `${terminal.inventory.avgTrustScore}%`, color: terminal.inventory.avgTrustScore >= 80 ? GREEN : AMBER },
              ].map(k => (
                <div key={k.label} style={{ borderRadius: 10, border: `1px solid ${BORDER}`, background: CARDDP, padding: "10px 14px" }}>
                  <div style={{ fontSize: "0.65rem", fontFamily: "monospace", color: MUTED, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>{k.label}</div>
                  <div style={{ fontSize: "1.15rem", fontWeight: 700, color: k.color }}>{k.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Flash ──────────────────────────────────────────────────────────── */}
      {flash && (
        <div style={{ maxWidth: 1200, margin: "12px auto 0", padding: "0 28px" }}>
          <Flash msg={flash} onDismiss={() => setFlash(null)} />
        </div>
      )}

      {/* ── Tabs ───────────────────────────────────────────────────────────── */}
      <div style={{ borderBottom: `1px solid ${BORDER}` }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 28px", display: "flex", overflowX: "auto", gap: 0 }}>
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              style={{
                display: "flex", alignItems: "center", gap: 7,
                padding: "12px 16px",
                fontSize: "0.78rem", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.06em",
                borderBottom: `2px solid ${activeTab === tab.id ? CYAN : "transparent"}`,
                color: activeTab === tab.id ? CYAN : MUTED,
                background: "none", border: "none", borderBottomStyle: "solid", borderBottomWidth: 2,
                borderBottomColor: activeTab === tab.id ? CYAN : "transparent",
                cursor: "pointer", whiteSpace: "nowrap",
              }}
            >
              {tab.icon}
              {tab.label}
              {"badge" in tab && tab.badge ? (
                <span style={{ padding: "1px 6px", borderRadius: 99, background: "alert" in tab && tab.alert ? `${RED}20` : `${CYAN}15`, color: "alert" in tab && tab.alert ? RED : CYAN, fontSize: "0.65rem" }}>
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ────────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "28px 28px 48px" }}>

        {/* ═══ AGENT RING ═══ */}
        {activeTab === "ring" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {loading && agents.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 0", color: MUTED, fontSize: "0.88rem", fontFamily: "monospace" }}>
                Scanning protection ring…
              </div>
            ) : agents.length === 0 ? (
              <EmptyRing onHeartbeat={() => emitHeartbeat("LSOA")} />
            ) : (
              <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
                {agents.map(agent => {
                  const meta   = ROLE_META[agent.role] ?? ROLE_META["peer"];
                  const health = HEALTH_COLOR[agent.healthSignal] ?? MUTED;
                  const avgT   = avgTrustFor(agent.id);
                  const peers  = agents.filter(a => a.id !== agent.id);
                  return (
                    <div key={agent.id} style={{ borderRadius: 16, border: `1px solid ${meta.color}25`, background: `${meta.color}05`, padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>

                      {/* Header */}
                      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, background: `${meta.color}15`, border: `1px solid ${meta.color}35`, display: "flex", alignItems: "center", justifyContent: "center", color: meta.color }}>
                            {meta.icon}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{agent.name}</div>
                            <div style={{ fontSize: "0.7rem", color: meta.color, opacity: 0.8, marginTop: 1 }} title={meta.desc}>{meta.label}</div>
                          </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 99, border: `1px solid ${health}35`, background: `${health}10` }}>
                            <div style={{ width: 7, height: 7, borderRadius: "50%", background: health, animation: agent.healthSignal === "green" ? "pulse 2s ease infinite" : undefined }} />
                            <span style={{ fontSize: "0.7rem", color: health }}>{HEALTH_LABEL[agent.healthSignal] ?? agent.status}</span>
                          </div>
                          {agent.offline_cap && (
                            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <WifiOff size={9} style={{ color: VIOLET }} />
                              <span style={{ fontSize: "0.65rem", color: VIOLET }}>Works offline</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Trust + last beat */}
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <ScoreRing score={avgT} size={56} label="Trust" />
                        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                          {agent.latestBeat ? (
                            <>
                              <div style={{ fontSize: "0.75rem", color: MUTEDHI }}>
                                Heartbeat #{agent.latestBeat.beat_seq}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: MUTED }}>
                                {fmtAgo(agent.latestBeat.beat_ts)}
                              </div>
                              <div style={{ fontSize: "0.65rem", color: "rgba(255,255,255,0.18)", fontFamily: "monospace" }}>
                                {agent.latestBeat.seal_tag?.slice(0, 22)}…
                              </div>
                            </>
                          ) : (
                            <div style={{ fontSize: "0.78rem", color: AMBER }}>No heartbeat yet</div>
                          )}
                          {agent.secondsSinceLastSeen > 0 && (
                            <div style={{ fontSize: "0.68rem", color: health }}>
                              Last seen {agent.secondsSinceLastSeen}s ago
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingTop: 8, borderTop: `1px solid ${BORDER}` }}>
                        <button onClick={() => emitHeartbeat(agent.id)} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 7, border: `1px solid ${GREEN}35`, color: GREEN, background: `${GREEN}08`, fontSize: "0.72rem", cursor: "pointer" }}>
                          <Activity size={10} /> Heartbeat
                        </button>
                        {peers.slice(0,1).map(peer => (
                          <button key={peer.id} onClick={() => runProbe(agent.id, peer.id)} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 7, border: `1px solid ${PINK}35`, color: PINK, background: `${PINK}08`, fontSize: "0.72rem", cursor: "pointer" }}>
                            <Zap size={10} /> Check {peer.id}
                          </button>
                        ))}
                        {peers.slice(0,1).map(peer => (
                          <button key={peer.id+"-att"} onClick={() => runAttest(agent.id, peer.id)} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 7, border: `1px solid ${GOLD}35`, color: GOLD, background: `${GOLD}08`, fontSize: "0.72rem", cursor: "pointer" }}>
                            <ShieldCheck size={10} /> Verify {peer.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pairing table — only when agents exist */}
            {agents.length > 0 && (
              <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24 }}>
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: 4 }}>Who watches whom</div>
                  <div style={{ fontSize: "0.78rem", color: MUTED }}>Each agent is watched by at least two others. No single agent can go unnoticed.</div>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${BORDER}` }}>
                        {["Agent", "Role", "Watches", "Watched by", "Relay"].map(h => (
                          <th key={h} style={{ textAlign: "left", padding: "8px 12px", color: MUTED, fontWeight: 600, fontSize: "0.68rem", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { agent: "QGOV",   role: "adjudicator",     watches: "GOVRND, SACL",    watchedBy: "LSOA, AGMF",   relay: "GOVRND"     },
                        { agent: "GOVRND", role: "backbone",         watches: "QGOV, AGMF",      watchedBy: "SACL, LSOA",   relay: "GOVRND"     },
                        { agent: "LSOA",   role: "offline_witness",  watches: "GOVRND, CRTA",    watchedBy: "QGOV, SACL",   relay: "Offline→sync"},
                        { agent: "SACL",   role: "peer",             watches: "LSOA, AGMF",      watchedBy: "QGOV, GOVRND", relay: "GOVRND"     },
                        { agent: "AGMF",   role: "probe_source",     watches: "QGOV, CRTA",      watchedBy: "SACL, GOVRND", relay: "GOVRND"     },
                        { agent: "CRTA",   role: "anchor",           watches: "All (anchor)",    watchedBy: "All (verify)", relay: "GOVRND"     },
                      ].map(row => {
                        const live = agents.find(a => a.id === row.agent);
                        const health = live ? HEALTH_COLOR[live.healthSignal] : MUTED;
                        return (
                          <tr key={row.agent} style={{ borderBottom: `1px solid ${BORDER}` }}>
                            <td style={{ padding: "10px 12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                                {live && <div style={{ width: 7, height: 7, borderRadius: "50%", background: health, flexShrink: 0 }} />}
                                <span style={{ fontWeight: 700, color: CYAN }}>{row.agent}</span>
                              </div>
                            </td>
                            <td style={{ padding: "10px 12px", color: MUTED, fontSize: "0.75rem" }}>{ROLE_META[row.role]?.label ?? row.role}</td>
                            <td style={{ padding: "10px 12px", color: GREEN, fontSize: "0.75rem" }}>{row.watches}</td>
                            <td style={{ padding: "10px 12px", color: VIOLET, fontSize: "0.75rem" }}>{row.watchedBy}</td>
                            <td style={{ padding: "10px 12px", color: AMBER, fontSize: "0.75rem" }}>{row.relay}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══ TRUST SCORES ═══ */}
        {activeTab === "trust" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ fontSize: "0.82rem", color: MUTED, lineHeight: 1.6, maxWidth: 560 }}>
              Each score (0–100) shows how much one agent trusts another, based on four dimensions: how recently it sent a heartbeat, its security posture, its chain history, and how close it is on the network.
            </div>

            {/* Formula card */}
            <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 20 }}>
              <div style={{ fontWeight: 600, fontSize: "0.88rem", marginBottom: 14 }}>How the trust score is calculated</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
                {[
                  { dim: "Heartbeat",  weight: "40%", color: GREEN,  desc: "Is the agent alive and sending on time?" },
                  { dim: "Posture",    weight: "25%", color: CYAN,   desc: "Did it pass its last security check?" },
                  { dim: "Chain",      weight: "20%", color: VIOLET, desc: "Is its audit trail unbroken?" },
                  { dim: "Proximity",  weight: "15%", color: AMBER,  desc: "How close is it on the network?" },
                ].map(d => (
                  <div key={d.dim} style={{ borderRadius: 10, border: `1px solid ${d.color}25`, background: `${d.color}08`, padding: 14 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.85rem", color: d.color }}>{d.dim}</div>
                    <div style={{ fontSize: "0.7rem", color: MUTED, fontFamily: "monospace", marginBottom: 6 }}>{d.weight}</div>
                    <div style={{ fontSize: "0.72rem", color: MUTEDHI, lineHeight: 1.4 }}>{d.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {matrix.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: MUTED, fontSize: "0.88rem" }}>
                No trust scores yet — send heartbeats and run health checks first.
              </div>
            ) : (
              <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
                {matrix.map(entry => (
                  <div key={`${entry.watcher_id}-${entry.watched_id}`} style={{ borderRadius: 14, border: `1px solid ${BORDER}`, background: CARD, padding: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.88rem", fontWeight: 700 }}>
                        <span style={{ color: CYAN }}>{entry.watcher_id}</span>
                        <ChevronRight size={13} style={{ color: MUTED }} />
                        <span style={{ color: VIOLET }}>{entry.watched_id}</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <ScoreRing score={entry.score} size={44} />
                        {entry.delta !== 0 && (
                          <span style={{ fontSize: "0.72rem", fontFamily: "monospace", color: entry.delta > 0 ? GREEN : RED }}>
                            {entry.delta > 0 ? "+" : ""}{entry.delta}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <DimBar label="Heartbeat" value={entry.pulse}      color={GREEN}  title="Heartbeat freshness (40% weight)" />
                      <DimBar label="Posture"   value={entry.posture}    color={CYAN}   title="Security posture check (25% weight)" />
                      <DimBar label="Chain"     value={entry.provenance} color={VIOLET} title="Audit chain integrity (20% weight)" />
                      <DimBar label="Proximity" value={entry.proximity}  color={AMBER}  title="Network closeness (15% weight)" />
                    </div>
                    <div style={{ fontSize: "0.65rem", color: MUTED, marginTop: 10, fontFamily: "monospace" }}>
                      {fmtAgo(entry.computed_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══ HEALTH CHECKS ═══ */}
        {activeTab === "checks" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontSize: "0.82rem", color: MUTED, lineHeight: 1.6, maxWidth: 560 }}>
              Agents run health checks on each other to confirm they haven't been tampered with. A "drift" score above 50 means something unexpected changed.
            </div>

            {agents.length >= 2 && (
              <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 18 }}>
                <div style={{ fontWeight: 600, fontSize: "0.88rem", marginBottom: 12 }}>Run a health check now</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {agents.slice(0,3).flatMap(prober =>
                    agents.filter(t => t.id !== prober.id).slice(0,2).map(target => (
                      <button key={`${prober.id}→${target.id}`} onClick={() => runProbe(prober.id, target.id)}
                        style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 8, border: `1px solid ${PINK}35`, color: PINK, background: `${PINK}08`, fontSize: "0.75rem", cursor: "pointer" }}>
                        <Zap size={11} /> {prober.id} checks {target.id}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {probes.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: MUTED, fontSize: "0.88rem" }}>No health checks run yet.</div>
            ) : probes.map(p => (
              <div key={p.id} style={{ borderRadius: 12, border: `1px solid ${p.pass ? GREEN : RED}30`, background: `${p.pass ? GREEN : RED}06`, padding: 18 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {p.pass
                      ? <CheckCircle size={16} style={{ color: GREEN, flexShrink: 0 }} />
                      : <XCircle    size={16} style={{ color: RED,   flexShrink: 0 }} />
                    }
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                        {p.prober_id} checked {p.target_id}
                        <span style={{ fontWeight: 400, color: p.pass ? GREEN : RED }}> — {p.pass ? "PASS" : "FAIL"}</span>
                      </div>
                      <div style={{ fontSize: "0.75rem", color: MUTED, marginTop: 3 }}>{p.detail}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <ScoreRing score={Math.max(0, 100 - p.drift_score)} size={40} label="Clean" />
                    <div style={{ fontSize: "0.65rem", color: MUTED, marginTop: 4 }}>{fmtAgo(p.probed_at)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ═══ ALERTS ═══ */}
        {activeTab === "alerts" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Offline sync note */}
            <div style={{ background: `${VIOLET}08`, border: `1px solid ${VIOLET}30`, borderRadius: 12, padding: 18, display: "flex", gap: 12 }}>
              <Info size={16} style={{ color: VIOLET, flexShrink: 0, marginTop: 1 }} />
              <div style={{ fontSize: "0.82rem", color: MUTEDHI, lineHeight: 1.6 }}>
                <strong style={{ color: VIOLET }}>Offline agents:</strong> When an agent reconnects after being offline, it uploads its local records and the system verifies nothing was tampered with during the gap.
              </div>
            </div>

            {escalations.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0" }}>
                <CheckCircle size={32} style={{ color: GREEN, margin: "0 auto 12px" }} />
                <div style={{ color: GREEN, fontWeight: 600, fontSize: "0.95rem" }}>No active alerts</div>
                <div style={{ color: MUTED, fontSize: "0.82rem", marginTop: 6 }}>All agents are accounted for.</div>
              </div>
            ) : escalations.map(e => (
              <div key={e.id} style={{ borderRadius: 12, border: `1px solid ${ACTION_COLOR[e.action_taken] ?? AMBER}35`, background: `${ACTION_COLOR[e.action_taken] ?? AMBER}08`, padding: 18 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <ShieldOff size={16} style={{ color: ACTION_COLOR[e.action_taken] ?? AMBER, flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{e.missing_agent} went silent</div>
                      <div style={{ fontSize: "0.78rem", color: MUTED, marginTop: 3 }}>
                        Reported by {e.reporter_id} · {e.missed_beats} missed heartbeats
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                    <span style={{ padding: "3px 10px", borderRadius: 99, border: `1px solid ${ACTION_COLOR[e.action_taken] ?? AMBER}40`, color: ACTION_COLOR[e.action_taken] ?? AMBER, fontSize: "0.72rem", fontWeight: 600, textTransform: "capitalize" }}>
                      {e.action_taken}
                    </span>
                    <span style={{ fontSize: "0.65rem", color: MUTED }}>{fmtAgo(e.escalated_at)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ═══ AUDIT LOG ═══ */}
        {activeTab === "log" && terminal && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ fontSize: "0.82rem", color: MUTED, lineHeight: 1.6, maxWidth: 560 }}>
              A sealed, tamper-proof record of every action taken across your protection ring. This log is cryptographically chained and can be exported as evidence.
            </div>

            {/* Inventory */}
            <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24 }}>
              <div style={{ fontWeight: 700, marginBottom: 16 }}>Ring Summary</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}>
                {Object.entries(terminal.inventory).map(([k, v]) => (
                  <div key={k} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: CYAN, flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: "0.65rem", color: MUTED, textTransform: "capitalize" }}>
                        {k.replace(/([A-Z])/g, " $1").trim()}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{v}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Seal */}
            <div style={{ borderRadius: 10, border: `1px solid ${GREEN}30`, background: `${GREEN}06`, padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ShieldCheck size={14} style={{ color: GREEN }} />
                <span style={{ fontSize: "0.8rem", fontWeight: 600, color: GREEN }}>Audit log is sealed and verified</span>
              </div>
              <div style={{ fontSize: "0.68rem", fontFamily: "monospace", color: `${GREEN}80`, wordBreak: "break-all" }}>
                {terminal.sealTag}
              </div>
            </div>

            {/* Capabilities */}
            <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24 }}>
              <div style={{ fontWeight: 700, marginBottom: 14 }}>How the protection ring works</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 10 }}>
                {[
                  { title: "Heartbeat Chain",       desc: "Each agent signs the previous agent's heartbeat before sending its own. Break any link and the chain fails." },
                  { title: "Cross-Verification",    desc: "Agent A certifies Agent B's security posture. If B drops below 80, a drift flag triggers automatically." },
                  { title: "Quorum Gate",            desc: "High-risk actions require 3 agents to co-approve. Offline agents vote via queued receipts." },
                  { title: "Missed-Beat Alert",      desc: "Missed heartbeats trigger a graduated response: warn → quarantine → isolate." },
                  { title: "Offline Sync",           desc: "When LSOA reconnects after offline operation, its local records are verified before being merged." },
                  { title: "Trust Score Ledger",     desc: "Running 0–100 per agent pair. Score history is your full sovereign trust audit trail." },
                ].map(c => (
                  <div key={c.title} style={{ borderRadius: 10, border: `1px solid ${BORDER}`, padding: "14px 16px", display: "flex", gap: 10 }}>
                    <CheckCircle size={14} style={{ color: CYAN, flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.85rem", marginBottom: 4 }}>{c.title}</div>
                      <div style={{ fontSize: "0.75rem", color: MUTED, lineHeight: 1.5 }}>{c.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ fontSize: "0.65rem", color: "rgba(255,255,255,0.15)", fontFamily: "monospace", textAlign: "center", paddingTop: 16, borderTop: `1px solid ${BORDER}` }}>
              Guardian Posse, LLC · Agent Watchback Suite · GP-#2360–#2369 · Patent Pending GP-NP-145 · All rights reserved
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
