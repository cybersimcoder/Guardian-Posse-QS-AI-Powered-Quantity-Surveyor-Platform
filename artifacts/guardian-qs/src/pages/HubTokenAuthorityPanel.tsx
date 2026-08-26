/**
 * FAM-HTA — Hub Token Authority Panel
 * GP-#2110–#2119 · Patent GP-NP-122 (preparing)
 *
 * The Hub (MacBook Pro) is the local root of trust for the Pi fleet.
 * This panel manages Pi registration, revocation, key rotation, health
 * scoring, and evidence bundle export — all CRTA-anchored.
 *
 * Security mapping:
 *   NIST SP 800-53: IA-2, IA-5, IA-9, SC-12, SC-13, AU-2, AU-3, AU-10, AU-12
 *   CMMC L2: IA.L2-3.5.3, IA.L2-3.5.4, AC.L2-3.1.2
 *   FIPS 140-3 (local HMAC-SHA-256 key custody)
 *   EO 14028 §4 zero-trust device identity
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface PiNode {
  nodeId: string;
  tier: string;
  issuedAt: string;
  expiresAt: string;
  revoked: boolean;
  lastSeen: string | null;
  status: "live" | "silent" | "registered" | "revoked";
}

interface AuditEntry {
  ts: string;
  event: string;
  node_id: string;
  actor: string;
  detail: Record<string, unknown>;
  crta_tag: string;
}

interface HealthScore {
  score: number;
  grade: "A" | "B" | "C" | "D";
  components: {
    livenessScore: number;
    expiryScore: number;
    revocationScore: number;
    auditScore: number;
  };
  fleet: { total: number; live: number; revoked: number; expiring: number };
}

type TabId = "fleet" | "audit" | "health" | "register";

// ── Helpers ───────────────────────────────────────────────────────────────────

function statusColor(s: PiNode["status"]) {
  return {
    live: "text-emerald-400",
    silent: "text-amber-400",
    registered: "text-cyan-400",
    revoked: "text-red-500",
  }[s];
}

function statusDot(s: PiNode["status"]) {
  return {
    live: "bg-emerald-400 animate-pulse",
    silent: "bg-amber-400",
    registered: "bg-cyan-400",
    revoked: "bg-red-500",
  }[s];
}

function gradeColor(g: string) {
  return { A: "text-emerald-400", B: "text-cyan-400", C: "text-amber-400", D: "text-red-500" }[g] ?? "text-slate-400";
}

function scoreBar(value: number, max = 25) {
  const pct = Math.round((value / max) * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-[#1e2030]">
        <div
          className={`h-1.5 rounded-full transition-all ${pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-cyan-500" : "bg-amber-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] font-mono text-slate-400 w-8 text-right">{value}/{max}</span>
    </div>
  );
}

function relTime(ts: string | null): string {
  if (!ts) return "never";
  const diff = Date.now() - new Date(ts).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

const EVENT_COLORS: Record<string, string> = {
  "pi-register": "text-emerald-400",
  "pi-verify":   "text-cyan-400",
  "pi-revoke":   "text-red-400",
  "key-rotate":  "text-amber-400",
  "evidence-bundle": "text-violet-400",
};

// ── Panel ─────────────────────────────────────────────────────────────────────

export default function HubTokenAuthorityPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;

  const [tab, setTab] = useState<TabId>("fleet");
  const [fleet, setFleet] = useState<PiNode[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [health, setHealth] = useState<HealthScore | null>(null);
  const [busy, setBusy] = useState(false);
  const [rotateStatus, setRotateStatus] = useState<string | null>(null);
  const [bundleStatus, setBundleStatus] = useState<string | null>(null);

  // Register form
  const [regNodeId, setRegNodeId]   = useState("");
  const [regTier, setRegTier]       = useState("standard");
  const [regChallenge, setRegChallenge] = useState(() => Math.random().toString(36).slice(2, 14));
  const [regResult, setRegResult]   = useState<{ jwt: string; crta: string; expiresAt: string } | null>(null);
  const [regError, setRegError]     = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, opts?: RequestInit) => hubFetch(url, opts ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadFleet = useCallback(async () => {
    const r = await doFetch(`${API}api/hub-ta/fleet-liveness`);
    if (r.ok) setFleet((await r.json()).fleet);
  }, [doFetch]);

  const loadAudit = useCallback(async () => {
    const r = await doFetch(`${API}api/hub-ta/audit-log?limit=50`);
    if (r.ok) setAuditLog((await r.json()).log);
  }, [doFetch]);

  const loadHealth = useCallback(async () => {
    const r = await doFetch(`${API}api/hub-ta/health-score`);
    if (r.ok) setHealth(await r.json());
  }, [doFetch]);

  useEffect(() => {
    loadFleet(); loadAudit(); loadHealth();
  }, [loadFleet, loadAudit, loadHealth]);

  async function doRevoke(nodeId: string) {
    if (!confirm(`Revoke token for ${nodeId}? This cannot be undone without re-registration.`)) return;
    setBusy(true);
    await doFetch(`${API}api/hub-ta/pi-revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId, reason: "manual-admin-revocation" }),
    });
    await Promise.all([loadFleet(), loadAudit(), loadHealth()]);
    setBusy(false);
  }

  async function doRotate() {
    if (!confirm("Rotate all active Pi tokens? A short overlap window keeps the fleet online.")) return;
    setBusy(true);
    setRotateStatus(null);
    const r = await doFetch(`${API}api/hub-ta/key-rotate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const d = await r.json();
    setRotateStatus(r.ok ? `✓ Rotated ${d.rotated} token(s) · CRTA ${d.crta}` : `✗ ${d.error}`);
    await Promise.all([loadFleet(), loadAudit(), loadHealth()]);
    setBusy(false);
  }

  async function doBundle() {
    setBusy(true);
    setBundleStatus(null);
    const r = await doFetch(`${API}api/hub-ta/evidence-bundle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const d = await r.json();
    if (r.ok) {
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `hub-ta-evidence-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setBundleStatus(`✓ Evidence bundle exported · CRTA seal: ${(d.quantumSeal as string).slice(0, 16)}…`);
    } else {
      setBundleStatus(`✗ ${d.error}`);
    }
    setBusy(false);
  }

  async function doRegister() {
    if (!regNodeId.trim()) { setRegError("Node ID is required"); return; }
    setRegError(null); setRegResult(null); setBusy(true);
    const r = await doFetch(`${API}api/hub-ta/pi-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: regNodeId.trim(), tier: regTier, challenge: regChallenge }),
    });
    const d = await r.json();
    if (r.ok) {
      setRegResult({ jwt: d.jwt, crta: d.crta, expiresAt: d.expiresAt });
      await Promise.all([loadFleet(), loadAudit(), loadHealth()]);
    } else {
      setRegError(d.error ?? "Registration failed");
    }
    setBusy(false);
  }

  const INVENTIONS = [
    "HTKA Hub Token Key Authority",
    "HTPR Pi Token Provisioning",
    "HTRV Token Revocation",
    "HTRT Token Rotation",
    "HTAU Token Audit Log",
    "HTHS Hub Health Score",
    "HTFL Fleet Liveness Monitor",
    "HTAL Alert Dispatcher",
    "HTEB Evidence Bundle",
    "HTCR CRTA Quantum Seal",
  ];

  const live  = fleet.filter(n => n.status === "live").length;
  const total = fleet.length;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Hub Token Authority"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Hub Token Authority Summary", rows: [
            { label: "Fleet Nodes", value: (fleet ?? []).length },
            { label: "Audit Entries", value: (auditLog ?? []).length },
            { label: "Health Score", value: health ? `${health.score} — Grade ${health.grade}` : "—" },
            { label: "Key Rotation Status", value: rotateStatus ?? "—" },
            { label: "Bundle Status", value: bundleStatus ?? "—" },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Registration", rows: [
            { label: "Result", value: regResult ? `Token issued; expires ${regResult.expiresAt}` : "not run" },
            { label: "Error", value: regError ?? "none" },
          ]},
        ]}
      />

      {/* ── Mac strip ── */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Token Authority — MacBook Pro (Hub)
          <span className="ml-3 text-slate-600 text-[10px]">FIPS 140-3 · HMAC-SHA-256</span>
        </span>
        <span className="text-slate-400">FAM-HTA · GP-NP-122</span>
      </div>

      {/* ── Header ── */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-mono text-cyan-500 tracking-widest uppercase">
            FAM-HTA · GP-#2110–#2119 · GP-NP-122 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Hub Token Authority</h1>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          The Hub is the local root of trust for the Pi fleet. Every Pi must present a
          Hub-signed JWT before accepting fleet commands. Issuance, verification, revocation,
          and key rotation are all CRTA-anchored and exportable as compliance evidence.
        </p>
        {/* Regulatory badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          {["NIST IA-2/5/9", "NIST SC-12/13", "NIST AU-2/3/10/12", "CMMC IA.L2-3.5.3/4", "FIPS 140-3", "EO 14028 §4"].map(b => (
            <span key={b} className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-400/80 border border-cyan-500/20">
              {b}
            </span>
          ))}
        </div>
      </div>

      {/* ── Quick stats ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Registered Pis",  value: String(total),                     color: "text-white" },
          { label: "Live",            value: String(live),                       color: "text-emerald-400" },
          { label: "Silent",          value: String(fleet.filter(n=>n.status==="silent").length), color: "text-amber-400" },
          { label: "Revoked",         value: String(fleet.filter(n=>n.revoked).length), color: "text-red-400" },
        ].map(s => (
          <div key={s.label} className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Action bar ── */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button
          onClick={doRotate}
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono hover:bg-amber-500/25 disabled:opacity-50 transition-colors"
        >
          ⟳ Rotate All Tokens
        </button>
        <button
          onClick={doBundle}
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-mono hover:bg-violet-500/25 disabled:opacity-50 transition-colors"
        >
          ↓ Export Evidence Bundle
        </button>
        <button
          onClick={() => { loadFleet(); loadAudit(); loadHealth(); }}
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-300 text-xs font-mono hover:bg-slate-700/60 disabled:opacity-50 transition-colors"
        >
          ↺ Refresh
        </button>
      </div>
      {rotateStatus && (
        <div className={`mb-4 px-4 py-2 rounded-lg text-xs font-mono border ${rotateStatus.startsWith("✓") ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
          {rotateStatus}
        </div>
      )}
      {bundleStatus && (
        <div className={`mb-4 px-4 py-2 rounded-lg text-xs font-mono border ${bundleStatus.startsWith("✓") ? "bg-violet-500/10 border-violet-500/20 text-violet-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
          {bundleStatus}
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 mb-4 border-b border-[#2a2a3a]">
        {(["fleet", "audit", "health", "register"] as TabId[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono capitalize rounded-t-lg transition-colors ${
              tab === t
                ? "bg-cyan-500/15 text-cyan-400 border-b-2 border-cyan-500"
                : "text-slate-500 hover:text-slate-300"
            }`}
          >
            {t === "fleet" ? "Fleet Liveness" : t === "audit" ? "Audit Log" : t === "health" ? "Health Score" : "Register Pi"}
          </button>
        ))}
      </div>

      {/* ── Fleet Liveness tab ── */}
      {tab === "fleet" && (
        <div className="space-y-2">
          {fleet.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">
              No Pis registered — use the Register Pi tab to add nodes.
            </div>
          ) : fleet.map(n => (
            <div key={n.nodeId} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 flex flex-wrap items-center gap-4">
              <div className={`h-2 w-2 rounded-full shrink-0 ${statusDot(n.status)}`} />
              <div className="flex-1 min-w-0">
                <div className="font-mono text-sm text-white truncate">{n.nodeId}</div>
                <div className="text-[10px] text-slate-500 font-mono">
                  tier={n.tier} · issued {relTime(n.issuedAt)} · expires {relTime(n.expiresAt)} · seen {relTime(n.lastSeen)}
                </div>
              </div>
              <span className={`text-xs font-mono uppercase px-2 py-0.5 rounded border ${
                n.status === "live"       ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" :
                n.status === "silent"     ? "border-amber-500/30  bg-amber-500/10  text-amber-400"  :
                n.status === "registered" ? "border-cyan-500/30   bg-cyan-500/10   text-cyan-400"   :
                                            "border-red-500/30    bg-red-500/10    text-red-400"
              }`}>{n.status}</span>
              {!n.revoked && (
                <button
                  onClick={() => doRevoke(n.nodeId)}
                  disabled={busy}
                  className="text-xs font-mono text-red-400/70 hover:text-red-400 border border-red-500/20 hover:border-red-500/40 px-2 py-0.5 rounded transition-colors disabled:opacity-50"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Audit Log tab ── */}
      {tab === "audit" && (
        <div className="space-y-1.5">
          {auditLog.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No audit events yet.</div>
          ) : auditLog.map((e, i) => (
            <div key={i} className="bg-[#161620] border border-[#2a2a3a] rounded-lg px-4 py-2.5 flex flex-wrap items-start gap-3 text-xs font-mono">
              <span className="text-slate-600 shrink-0">{new Date(e.ts).toLocaleTimeString()}</span>
              <span className={`shrink-0 font-semibold ${EVENT_COLORS[e.event] ?? "text-slate-400"}`}>
                {e.event}
              </span>
              <span className="text-slate-400 shrink-0">{e.node_id}</span>
              <span className="text-slate-600 shrink-0">by {e.actor}</span>
              <span className="flex-1 text-slate-600 truncate">{JSON.stringify(e.detail)}</span>
              <span className="text-[9px] text-slate-400 shrink-0" title="CRTA tag">
                {e.crta_tag.slice(0, 8)}…
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── Health Score tab ── */}
      {tab === "health" && health && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Overall score */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">Overall Score · HTHS</div>
            <div className="flex items-end gap-4 mb-4">
              <div className={`text-7xl font-bold tabular-nums ${gradeColor(health.grade)}`}>
                {health.grade}
              </div>
              <div>
                <div className="text-3xl font-bold text-white">{health.score}<span className="text-slate-500 text-lg">/100</span></div>
                <div className="text-[10px] font-mono text-slate-500 mt-1">Hub Token Authority Health</div>
              </div>
            </div>
            <div className="h-2 rounded-full bg-[#1e2030] overflow-hidden">
              <div
                className={`h-2 rounded-full transition-all ${health.score >= 90 ? "bg-emerald-500" : health.score >= 75 ? "bg-cyan-500" : health.score >= 50 ? "bg-amber-500" : "bg-red-500"}`}
                style={{ width: `${health.score}%` }}
              />
            </div>
          </div>

          {/* Components */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">Score Components</div>
            <div className="space-y-3">
              {[
                { label: "Fleet Liveness", value: health.components.livenessScore },
                { label: "Token Expiry",   value: health.components.expiryScore },
                { label: "No Revocations", value: health.components.revocationScore },
                { label: "Audit Health",   value: health.components.auditScore },
              ].map(c => (
                <div key={c.label}>
                  <div className="flex justify-between text-[10px] font-mono text-slate-500 mb-1">
                    <span>{c.label}</span>
                  </div>
                  {scoreBar(c.value)}
                </div>
              ))}
            </div>
          </div>

          {/* Fleet breakdown */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">Fleet Breakdown · HTFL</div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Total",    v: health.fleet.total,    c: "text-white" },
                { label: "Live",     v: health.fleet.live,     c: "text-emerald-400" },
                { label: "Revoked",  v: health.fleet.revoked,  c: "text-red-400" },
                { label: "Expiring", v: health.fleet.expiring, c: "text-amber-400" },
              ].map(s => (
                <div key={s.label}>
                  <div className={`text-2xl font-bold ${s.c}`}>{s.v}</div>
                  <div className="text-[10px] text-slate-500 font-mono">{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Regulatory */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">Regulatory Posture</div>
            <div className="space-y-2 text-[11px] font-mono">
              {[
                ["IA-5", "Hub-issued scoped Pi tokens, 24h TTL"],
                ["AU-10", "CRTA tag on every issuance/revocation"],
                ["SC-12", "HMAC-SHA-256 local key (FIPS 140-3)"],
                ["IA.L2-3.5.3", "Challenge + JWT device identity"],
                ["EO14028 §4", "Zero-trust before fleet command"],
              ].map(([ctrl, desc]) => (
                <div key={ctrl} className="flex gap-2">
                  <span className="text-cyan-400/80 shrink-0 w-24">{ctrl}</span>
                  <span className="text-slate-500">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Register Pi tab ── */}
      {tab === "register" && (
        <div className="max-w-xl">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Register Pi Node · HTPR
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Node ID</label>
                <input
                  value={regNodeId}
                  onChange={e => setRegNodeId(e.target.value)}
                  placeholder="pi-node-001"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-cyan-500/50"
                />
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Tier</label>
                <select
                  value={regTier}
                  onChange={e => setRegTier(e.target.value)}
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-500/50"
                >
                  <option value="standard">standard</option>
                  <option value="arcs-certifier">arcs-certifier</option>
                  <option value="pq-sentinel">pq-sentinel</option>
                  <option value="c2-edge">c2-edge</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Challenge</label>
                <div className="flex gap-2">
                  <input
                    value={regChallenge}
                    onChange={e => setRegChallenge(e.target.value)}
                    className="flex-1 bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-500/50"
                  />
                  <button
                    onClick={() => setRegChallenge(Math.random().toString(36).slice(2, 14))}
                    className="px-3 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-400 text-xs font-mono hover:bg-slate-700/60 transition-colors"
                  >
                    ↺
                  </button>
                </div>
              </div>
              {regError && (
                <div className="text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  {regError}
                </div>
              )}
              <button
                onClick={doRegister}
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-mono hover:bg-cyan-500/25 disabled:opacity-50 transition-colors"
              >
                {busy ? "Registering…" : "Register & Issue Token → HTPR"}
              </button>
              {regResult && (
                <div className="mt-2 space-y-2">
                  <div className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                    ✓ Token issued · expires {relTime(regResult.expiresAt)} · CRTA {regResult.crta}
                  </div>
                  <div className="bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2">
                    <div className="text-[9px] font-mono text-slate-600 mb-1 uppercase tracking-widest">Hub JWT (copy to Pi)</div>
                    <div className="text-[10px] font-mono text-slate-400 break-all select-all">
                      {regResult.jwt}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Inventions ── */}
      <div className="mt-8 border-t border-[#2a2a3a] pt-6">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          FAM-HTA Inventions — GP-#2110–#2119 · GP-NP-122 (preparing)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {INVENTIONS.map((inv, i) => {
            const [id, ...rest] = inv.split(" ");
            return (
              <div key={id} className="bg-[#161620] border border-[#2a2a3a] rounded-lg p-2.5">
                <div className="text-[9px] font-mono text-slate-600">GP-#{2110 + i}</div>
                <div className="text-xs font-mono text-cyan-400 font-semibold">{id}</div>
                <div className="text-[10px] text-slate-500 leading-snug mt-0.5">{rest.join(" ")}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
