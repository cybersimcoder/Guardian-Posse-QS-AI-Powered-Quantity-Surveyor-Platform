/**
 * FAM-FCC — Fleet Command Cryptography Panel
 * GP-#2130–#2139 · Patent GP-NP-124 (preparing)
 *
 * Every fleet command is encrypted AES-256-GCM with a per-session
 * ephemeral key. Session key is destroyed on Pi receipt (forward secrecy).
 * Replay guard via nonce + TTL. CRTA-anchored full audit chain.
 *
 * Tabs: Dispatch · Pending · Fleet Status · Audit Log
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type CommandType =
  | "reboot" | "update" | "config-push" | "health-check"
  | "quarantine" | "clear-quarantine" | "custom";

interface PendingCommand {
  command_id: string;
  node_id: string;
  command_type: string;
  dispatched_at: string;
  expires_at: string;
  status: string;
  overdue: boolean;
  crta_tag: string;
}

interface AuditEntry {
  ts: string;
  event: string;
  command_id: string;
  node_id: string;
  actor: string;
  detail: Record<string, unknown>;
  crta_tag: string;
}

interface NodeStatus {
  node_id: string;
  total: number;
  succeeded: number;
  failed: number;
  pending: number;
  overdue: number;
  last_command_at: string | null;
}

type TabId = "dispatch" | "pending" | "status" | "log";

// ── Helpers ───────────────────────────────────────────────────────────────────

function relTime(ts: string | null): string {
  if (!ts) return "never";
  const diff = Date.now() - new Date(ts).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

function statusColor(s: string, overdue = false): string {
  if (overdue) return "border-amber-500/30 bg-amber-500/10 text-amber-400";
  const map: Record<string, string> = {
    pending:  "border-blue-500/30   bg-blue-500/10   text-blue-400",
    success:  "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    failed:   "border-red-500/30    bg-red-500/10    text-red-400",
    skipped:  "border-slate-500/30  bg-slate-500/10  text-slate-400",
  };
  return `text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${map[s] ?? map["pending"]}`;
}

function successRate(n: NodeStatus): number {
  const done = n.succeeded + n.failed;
  return done === 0 ? 100 : Math.round((n.succeeded / done) * 100);
}

// ── Panel ─────────────────────────────────────────────────────────────────────

export default function FleetCommandCryptoPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;

  const [tab, setTab]         = useState<TabId>("dispatch");
  const [pending, setPending] = useState<PendingCommand[]>([]);
  const [audit, setAudit]     = useState<AuditEntry[]>([]);
  const [nodes, setNodes]     = useState<NodeStatus[]>([]);
  const [busy, setBusy]       = useState(false);
  const [evidenceStatus, setEvidenceStatus] = useState<string | null>(null);

  // ── Dispatch form ─────────────────────────────────────────────────────────
  const [nodeId, setNodeId]         = useState("");
  const [commandType, setCommandType] = useState<CommandType>("health-check");
  const [ttl, setTtl]               = useState(300);
  const [customPayload, setCustomPayload] = useState("{}");
  const [dispatchResult, setDispatchResult] = useState<Record<string, unknown> | null>(null);
  const [dispatchError, setDispatchError]   = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, opts?: RequestInit) => hubFetch(url, opts ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadPending = useCallback(async () => {
    const r = await doFetch(`${API}api/fcc/pending`);
    if (r.ok) setPending((await r.json()).pending ?? []);
  }, [doFetch]);

  const loadAudit = useCallback(async () => {
    const r = await doFetch(`${API}api/fcc/command-log?limit=60`);
    if (r.ok) setAudit((await r.json()).log ?? []);
  }, [doFetch]);

  const loadNodes = useCallback(async () => {
    const r = await doFetch(`${API}api/fcc/fleet-status`);
    if (r.ok) setNodes((await r.json()).nodes ?? []);
  }, [doFetch]);

  useEffect(() => {
    loadPending(); loadAudit(); loadNodes();
  }, [loadPending, loadAudit, loadNodes]);

  // ── Dispatch a command ────────────────────────────────────────────────────

  async function dispatch() {
    if (!nodeId.trim()) { setDispatchError("Node ID required"); return; }
    let payload: object = {};
    try {
      payload = JSON.parse(customPayload) as object;
    } catch {
      setDispatchError("Custom payload must be valid JSON");
      return;
    }
    setDispatchError(null); setDispatchResult(null); setBusy(true);
    const r = await doFetch(`${API}api/fcc/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: nodeId.trim(), commandType, payload, ttlSeconds: ttl }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setDispatchResult(d);
      await Promise.all([loadPending(), loadAudit()]);
    } else {
      setDispatchError((d["error"] as string) ?? "Dispatch failed");
    }
    setBusy(false);
  }

  // ── Evidence export ───────────────────────────────────────────────────────

  async function doEvidence() {
    setBusy(true); setEvidenceStatus(null);
    const r = await doFetch(`${API}api/fcc/compliance-evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `fcc-evidence-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      const pq = (d["pqSeal"] as string) ?? "";
      setEvidenceStatus(`✓ Exported · PQ seal ${pq.slice(0, 16)}…`);
    } else {
      setEvidenceStatus(`✗ ${(d["error"] as string) ?? "Failed"}`);
    }
    setBusy(false);
  }

  const INVENTIONS = [
    ["GP-#2130", "FCCA", "Fleet Command Anchor"],
    ["GP-#2131", "FCCB", "Command Key Encapsulator"],
    ["GP-#2132", "FCCC", "Command Payload Cipher"],
    ["GP-#2133", "FCCD", "Command Dispatch Engine"],
    ["GP-#2134", "FCCE", "Command Receipt Verifier"],
    ["GP-#2135", "FCCF", "Forward Secrecy Gate"],
    ["GP-#2136", "FCCG", "Command Replay Guard"],
    ["GP-#2137", "FCCH", "Command Audit Chain"],
    ["GP-#2138", "FCCI", "Command Evidence Package"],
    ["GP-#2139", "FCCQ", "PQ Command Seal"],
  ];

  const COMMAND_TYPES: CommandType[] = [
    "health-check", "reboot", "update", "config-push",
    "quarantine", "clear-quarantine", "custom",
  ];

  const overdueCount = pending.filter(p => p.overdue).length;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Fleet Command Crypto"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Fleet Command Crypto Summary", rows: [
            { label: "Pending Commands", value: (pending ?? []).length },
            { label: "Audit Entries", value: (audit ?? []).length },
            { label: "Node Statuses", value: (nodes ?? []).length },
            { label: "Evidence Status", value: evidenceStatus ?? "—" },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Dispatch", rows: [
            { label: "Result", value: dispatchResult ? "Dispatched" : "not run" },
            { label: "Error", value: dispatchError ?? "none" },
          ]},
        ]}
      />

      {/* ── Mac strip ── */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Fleet Command Cryptography — MacBook Pro (Hub)
          <span className="ml-3 text-slate-600 text-[10px]">AES-256-GCM · HKDF-SHA256 · ML-KEM-768 ready</span>
        </span>
        <span className="text-slate-400">FAM-FCC · GP-NP-124</span>
      </div>

      {/* ── Header ── */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-mono text-cyan-500 tracking-widest uppercase">
            FAM-FCC · GP-#2130–#2139 · GP-NP-124 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Fleet Command Cryptography</h1>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          Every fleet command is wrapped in a per-session ephemeral key (HKDF-SHA256,
          ML-KEM-768 architecture-ready), encrypted AES-256-GCM, Hub-signed, and
          delivered with a replay-guard nonce. The Pi returns a CRTA-sealed receipt;
          the session key is destroyed immediately — full forward secrecy per command.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {["NIST SC-8/9/12/13", "NIST AU-10", "NIST SI-7", "CMMC SC.L2-3.13.8/10", "NIST SP 800-208", "NSA CNSA 2.0", "AES-256-GCM", "STIG"].map(b => (
            <span key={b} className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-400/80 border border-cyan-500/20">
              {b}
            </span>
          ))}
        </div>
      </div>

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Total Commands",   value: String(audit.filter(a => a.event === "dispatch").length), color: "text-white" },
          { label: "Pending",          value: String(pending.length),    color: "text-blue-400" },
          { label: "Overdue",          value: String(overdueCount),       color: overdueCount > 0 ? "text-amber-400" : "text-slate-500" },
          { label: "Nodes Active",     value: String(nodes.length),       color: "text-cyan-400" },
        ].map(s => (
          <div key={s.label} className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Actions ── */}
      <div className="flex flex-wrap gap-3 mb-4">
        <button onClick={doEvidence} disabled={busy}
          className="px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-mono hover:bg-cyan-500/25 disabled:opacity-50 transition-colors">
          ↓ Export Compliance Evidence (FCCI)
        </button>
        <button onClick={() => { loadPending(); loadAudit(); loadNodes(); }} disabled={busy}
          className="px-4 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-300 text-xs font-mono hover:bg-slate-700/60 disabled:opacity-50 transition-colors">
          ↺ Refresh
        </button>
      </div>
      {evidenceStatus && (
        <div className={`mb-4 px-4 py-2 rounded-lg text-xs font-mono border ${evidenceStatus.startsWith("✓") ? "bg-cyan-500/10 border-cyan-500/20 text-cyan-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
          {evidenceStatus}
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 mb-4 border-b border-[#2a2a3a]">
        {([
          ["dispatch", "Dispatch Command"],
          ["pending",  "Pending"],
          ["status",   "Fleet Status"],
          ["log",      "Audit Log"],
        ] as [TabId, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono rounded-t-lg transition-colors ${
              tab === t
                ? "bg-cyan-500/15 text-cyan-400 border-b-2 border-cyan-500"
                : "text-slate-500 hover:text-slate-300"
            }`}>
            {label}
            {t === "pending" && pending.length > 0 && (
              <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[9px] ${overdueCount > 0 ? "bg-amber-500/20 text-amber-400" : "bg-blue-500/20 text-blue-400"}`}>
                {pending.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Dispatch tab ── */}
      {tab === "dispatch" && (
        <div className="max-w-xl">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6 space-y-4">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest">
              Dispatch Encrypted Fleet Command · FCCD (GP-#2133)
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400 block mb-1">Target Node ID</label>
              <input value={nodeId} onChange={e => setNodeId(e.target.value)}
                placeholder="pi-node-001"
                className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-cyan-500/50" />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400 block mb-1">Command Type</label>
              <div className="grid grid-cols-2 gap-2">
                {COMMAND_TYPES.map(t => (
                  <button key={t} onClick={() => setCommandType(t)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors text-left ${
                      commandType === t
                        ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300"
                        : "bg-[#0e0e18] border-[#2a2a3a] text-slate-500 hover:text-slate-300 hover:border-slate-500/50"
                    }`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400 block mb-1">
                Payload (JSON) <span className="text-slate-400">— optional, encrypted AES-256-GCM</span>
              </label>
              <textarea value={customPayload} onChange={e => setCustomPayload(e.target.value)}
                rows={3}
                className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-cyan-500/50 resize-none" />
            </div>

            <div>
              <label className="text-xs font-mono text-slate-400 block mb-1">
                TTL: <span className="text-slate-300">{ttl}s</span>
              </label>
              <input type="range" min={30} max={3600} step={30}
                value={ttl} onChange={e => setTtl(Number(e.target.value))}
                className="w-full accent-cyan-500" />
              <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-0.5">
                <span>30s</span><span>1h</span>
              </div>
            </div>

            {dispatchError && (
              <div className="text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {dispatchError}
              </div>
            )}

            <button onClick={dispatch} disabled={busy}
              className="w-full py-2.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-mono hover:bg-cyan-500/25 disabled:opacity-50 transition-colors">
              {busy ? "Encrypting & dispatching…" : "Dispatch → FCCB+FCCC+FCCD"}
            </button>

            {/* Result card */}
            {dispatchResult && (
              <div className="mt-2 bg-[#0a0a0f] border border-[#2a2a3a] rounded-xl p-4 space-y-2">
                <div className="text-emerald-400 text-xs font-mono font-semibold">
                  ✓ Command dispatched — encrypted AES-256-GCM
                </div>
                {[
                  ["Command ID", dispatchResult["commandId"] as string],
                  ["Nonce",      (dispatchResult["dispatchNonce"] as string).slice(0, 16) + "…"],
                  ["Expires",    new Date(dispatchResult["expiresAt"] as string).toLocaleTimeString()],
                  ["CRTA",       (dispatchResult["crta"] as string).slice(0, 16) + "…"],
                  ["Crypto",     dispatchResult["cryptoNote"] as string],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-3 text-xs font-mono">
                    <span className="text-slate-600 w-24 shrink-0">{k}</span>
                    <span className="text-slate-300 break-all">{v}</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#2a2a3a]">
                  <div className="text-[10px] font-mono text-slate-600 mb-1">Encrypted Command Envelope (FCCC)</div>
                  <div className="text-[10px] font-mono text-slate-400 break-all">
                    {(() => {
                      const enc = dispatchResult["encryptedCommand"] as Record<string, string>;
                      return `iv:${enc?.["iv"]?.slice(0, 8)}… ct:${enc?.["ciphertext"]?.slice(0, 16)}… tag:${enc?.["authTag"]?.slice(0, 8)}…`;
                    })()}
                  </div>
                </div>
                <div className="text-[10px] font-mono text-slate-600 italic">
                  → Pi decapsulates key, decrypts payload, executes, returns signed receipt → session key destroyed (FCCF)
                </div>
              </div>
            )}
          </div>

          {/* Crypto chain diagram */}
          <div className="mt-4 bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Cryptographic Command Chain</div>
            <div className="space-y-1.5 text-[11px] font-mono">
              {[
                ["FCCB", "HKDF-SHA256(hub_key, commandId, salt) → 256-bit ephemeral session key",           "text-cyan-400"],
                ["FCCC", "AES-256-GCM(session_key, payload) → {iv, ciphertext, authTag}",                  "text-cyan-300"],
                ["FCCD", "HMAC-SHA256(hub_key, commandId:nonce:nodeId:type) → hub signature",               "text-violet-400"],
                ["FCCG", "dispatch_nonce UNIQUE constraint + expires_at TTL → replay rejected",             "text-amber-400"],
                ["FCCE", "Pi: HMAC-SHA256(hub_key, receipt:commandId:nodeId:outcome) → receipt_sig",       "text-emerald-400"],
                ["FCCF", "destroyed_at = NOW() on receipt — session key ephemeral, zero reuse",            "text-red-400"],
                ["FCCQ", "HMAC-SHA256(session_key, FCCQ:complete:cmdId:receiptCrta:auditCrta) → PQ seal",  "text-slate-400"],
              ].map(([id, desc, color]) => (
                <div key={id} className="flex gap-3">
                  <span className={`${color} w-12 shrink-0 font-semibold`}>{id}</span>
                  <span className="text-slate-500">{desc}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-[#2a2a3a] text-[10px] font-mono text-slate-400">
              ML-KEM-768 upgrade path: replace HKDF in FCCB with KEM.Encaps() → shared secret — no API changes required (NIST SP 800-208 / CNSA 2.0)
            </div>
          </div>
        </div>
      )}

      {/* ── Pending tab ── */}
      {tab === "pending" && (
        <div className="space-y-2">
          {pending.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No pending commands — all nodes acknowledged.</div>
          ) : pending.map(cmd => (
            <div key={cmd.command_id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-mono text-sm text-white">{cmd.node_id}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                    {cmd.command_type}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-600">
                  cmd: {cmd.command_id.slice(0, 20)}… · dispatched {relTime(cmd.dispatched_at)}
                  · expires {new Date(cmd.expires_at).toLocaleTimeString()}
                </div>
                <div className="text-[9px] font-mono text-slate-400 mt-0.5">CRTA {cmd.crta_tag.slice(0, 8)}…</div>
              </div>
              <span className={statusColor(cmd.status, cmd.overdue)}>
                {cmd.overdue ? "overdue" : cmd.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── Fleet Status tab ── */}
      {tab === "status" && (
        <div className="space-y-2">
          {nodes.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No commands dispatched yet.</div>
          ) : nodes.map(n => {
            const rate = successRate(n);
            return (
              <div key={n.node_id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-4">
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <span className="font-mono text-sm text-white">{n.node_id}</span>
                  <span className={`text-sm font-bold ${rate >= 90 ? "text-emerald-400" : rate >= 70 ? "text-amber-400" : "text-red-400"}`}>
                    {rate}% success
                  </span>
                  <span className="text-[10px] text-slate-600 font-mono">
                    last cmd {relTime(n.last_command_at)}
                  </span>
                </div>
                {/* Success rate bar */}
                <div className="h-1.5 rounded-full bg-[#2a2a3a] mb-3 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${rate >= 90 ? "bg-emerald-500" : rate >= 70 ? "bg-amber-500" : "bg-red-500"}`}
                    style={{ width: `${rate}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-2 text-xs font-mono">
                  {[
                    { label: "Total",   value: n.total,     color: "text-white" },
                    { label: "Done",    value: n.succeeded, color: "text-emerald-400" },
                    { label: "Failed",  value: n.failed,    color: n.failed > 0 ? "text-red-400" : "text-slate-600" },
                    { label: "Overdue", value: n.overdue,   color: n.overdue > 0 ? "text-amber-400" : "text-slate-600" },
                  ].map(s => (
                    <div key={s.label} className="text-center">
                      <div className={`font-bold ${s.color}`}>{s.value}</div>
                      <div className="text-slate-600 text-[10px]">{s.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Audit Log tab ── */}
      {tab === "log" && (
        <div className="space-y-1.5">
          {audit.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No audit events yet.</div>
          ) : audit.map((e, i) => (
            <div key={i} className="bg-[#161620] border border-[#2a2a3a] rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="text-slate-600 shrink-0">{new Date(e.ts).toLocaleTimeString()}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] border ${
                e.event === "dispatch" ? "border-cyan-500/20 bg-cyan-500/10 text-cyan-400" :
                e.event === "receipt"  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400" :
                                         "border-slate-500/20 bg-slate-500/10 text-slate-400"
              }`}>{e.event}</span>
              <span className="text-slate-400 shrink-0">{e.node_id ?? "—"}</span>
              <span className="flex-1 text-slate-600 truncate text-[10px]">
                {e.command_id?.slice(0, 24)}…
              </span>
              {e.event === "receipt" && typeof e.detail?.["outcome"] === "string" && (
                <span className={statusColor(e.detail["outcome"] as string)}>
                  {e.detail["outcome"] as string}
                </span>
              )}
              <span className="text-[9px] text-slate-400 shrink-0">{e.crta_tag.slice(0, 8)}…</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Inventions ── */}
      <div className="mt-8 border-t border-[#2a2a3a] pt-6">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          FAM-FCC Inventions — GP-#2130–#2139 · GP-NP-124 (preparing)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {INVENTIONS.map(([gp, id, name]) => (
            <div key={id} className="bg-[#161620] border border-[#2a2a3a] rounded-lg p-2.5">
              <div className="text-[9px] font-mono text-slate-600">{gp}</div>
              <div className="text-xs font-mono text-cyan-400 font-semibold">{id}</div>
              <div className="text-[10px] text-slate-500 leading-snug mt-0.5">{name}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Full sovereignty chain ── */}
      <div className="mt-6 bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Hub → Pi Full Sovereignty Chain</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] font-mono">
          {[
            { family: "FAM-PIA", label: "Identity", steps: "Pi proves hardware identity via challenge-response (PIAA/PIAC) + boot chain hash (PIAB) + golden record drift check (PIAE)", color: "border-violet-500/20 bg-violet-500/5 text-violet-400" },
            { family: "FAM-HTA", label: "Auth",     steps: "Hub issues scoped JWT (HTPR) · Pi token persisted · Hub health score A–D (HTHS) · Instant revocation (HTRV) · Rolling rotation (HTRT)", color: "border-blue-500/20 bg-blue-500/5 text-blue-400" },
            { family: "FAM-FCC", label: "Command",  steps: "Ephemeral key HKDF-SHA256 (FCCB) · AES-256-GCM payload (FCCC) · Hub-signed dispatch (FCCD) · Replay guard (FCCG) · Receipt → key destroyed (FCCF)", color: "border-cyan-500/20 bg-cyan-500/5 text-cyan-400" },
          ].map(c => (
            <div key={c.family} className={`rounded-lg border p-3 ${c.color}`}>
              <div className="font-semibold mb-1">{c.family} — {c.label}</div>
              <div className="text-slate-500 leading-relaxed">{c.steps}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
