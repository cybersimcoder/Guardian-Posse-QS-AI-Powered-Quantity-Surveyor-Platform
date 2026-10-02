// AgentCommsSlack.tsx — GP Slack Agent Bridge
// GP-#1754 SABR-CR · GP-#1755 AOSS-CR
// Slack channel registry + offline sync panel + agent event feed

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getGpSessionToken } from "@/lib/gp-auth";
import { useGpToken } from "@/hooks/useGpToken";
import {
  MessageSquare, Radio, Wifi, WifiOff, RefreshCw, Plus, Trash2,
  CheckCircle2, AlertCircle, Clock, Send, Hash, Activity,
  ChevronDown, ChevronUp, Terminal, Zap, Shield, GitMerge,
} from "lucide-react";
function getApiBase() {
  // The API server is mounted at root /api/... in the Replit proxy,
  // NOT under the /guardian-crm/ artifact path — return empty string
  // so all fetch calls resolve as /api/... rather than /guardian-crm/api/...
  return "";
}

// ── Auth headers ──────────────────────────────────────────────────────────────
function apiHeaders(extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const token = getGpSessionToken();
    if (token) h["Authorization"] = `Bearer ${token}`;
  } catch { /* localStorage unavailable (SSR / private browsing) */ }
  return { ...h, ...(extra ?? {}) };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function fmtDt(iso: string) { return `${fmtDate(iso)} ${fmtTime(iso)}`; }

// ── Types ─────────────────────────────────────────────────────────────────────
interface Channel {
  id: string; channel_name: string; description: string;
  active: boolean; configured: boolean;
  last_posted: string | null; post_count: number; created_at: string;
}
interface Message {
  id: string; channel_name: string; message_type: string; text: string;
  status: string; sabr_receipt: string; aoss_receipt: string | null;
  source: string; created_at: string;
}
interface SyncRecord {
  id: string; agent_node: string; tasks_included: number;
  channels_sent: string[]; aoss_receipt: string; synced_at: string;
}

// ── GP invention badges ───────────────────────────────────────────────────────
const GP_INVENTIONS = [
  {
    id: "GP-#1754", code: "SABR-CR",
    title: "Slack Agent Bridge Receipt",
    desc: "Routes GP agent events to purpose-built Slack channels with per-message CRTA-style receipts. Each post is HMAC-bound to its channel + timestamp so auditors can confirm delivery without reading channel content.",
    color: "text-emerald-400", border: "border-emerald-400/40", bg: "bg-emerald-400/5",
  },
  {
    id: "GP-#1755", code: "AOSS-CR",
    title: "Agent Offline Sync Summary Receipt",
    desc: "When a Pi or field agent restores connectivity it publishes a structured summary of all offline activity to #gp-agents, mirrors critical events to domain channels, and seals an AOSS-CR audit receipt.",
    color: "text-cyan-400", border: "border-cyan-400/40", bg: "bg-cyan-400/5",
  },
];

// ── Channel config ────────────────────────────────────────────────────────────
const CHANNEL_META: Record<string, { icon: typeof Hash; color: string; label: string }> = {
  "gp-agents":     { icon: Radio,         color: "text-cyan-400",    label: "Agent Activity + Offline Sync" },
  "gp-compliance": { icon: Shield,        color: "text-emerald-400", label: "SpiderClaw Drift + CMMC Alerts" },
  "gp-pentest":    { icon: Terminal,      color: "text-red-400",     label: "PTFN-CR Findings + Pentest Jobs" },
  "gp-patches":    { icon: GitMerge,      color: "text-amber-400",   label: "WLPM-CR Fleet Patch Receipts" },
  "gp-governance": { icon: Zap,           color: "text-violet-400",  label: "Governance Chain + Zapier Events" },
  "gp-crm":        { icon: MessageSquare, color: "text-blue-400",    label: "CRM Deal & Contact Updates" },
};

const MSG_TYPE_BADGE: Record<string, string> = {
  offline_sync: "bg-cyan-400/10 text-cyan-400 border-cyan-400/30",
  agent_event:  "bg-emerald-400/10 text-emerald-400 border-emerald-400/30",
  zapier:       "bg-amber-400/10 text-amber-400 border-amber-400/30",
  crm:          "bg-blue-400/10 text-blue-400 border-blue-400/30",
  pentest:      "bg-red-400/10 text-red-400 border-red-400/30",
  patch:        "bg-violet-400/10 text-violet-400 border-violet-400/30",
};

function statusIcon(status: string) {
  if (status === "delivered")      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
  if (status === "undelivered")    return <AlertCircle  className="w-3.5 h-3.5 text-red-400" />;
  if (status === "queued_offline") return <Clock        className="w-3.5 h-3.5 text-amber-400" />;
  return null;
}

export default function AgentCommsSlack() {
  const base = getApiBase();

  const [channels,   setChannels]   = useState<Channel[]>([]);
  const [messages,   setMessages]   = useState<Message[]>([]);
  const [syncLog,    setSyncLog]    = useState<SyncRecord[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [syncing,    setSyncing]    = useState(false);
  const [syncResult, setSyncResult] = useState<{ ok: boolean; tasksIncluded: number; channelsSent: string[]; aossReceipt: string } | null>(null);
  const [testing,    setTesting]    = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, boolean>>({});
  const [showAdd,    setShowAdd]    = useState(false);
  const [addForm,    setAddForm]    = useState({ channel_name: "gp-agents", webhook_url: "", description: "" });
  const [addSaving,  setAddSaving]  = useState(false);
  const [expandedMsg, setExpandedMsg] = useState<string | null>(null);
  const [filterCh,   setFilterCh]   = useState<string>("all");
  const sessionToken = useGpToken();

  const load = useCallback(async () => {
    if (!sessionToken) {
      setChannels([]);
      setMessages([]);
      setSyncLog([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [chR, msgR, syncR] = await Promise.all([
        fetch(`${base}/api/slack/channels`,       { headers: { ...apiHeaders(), Authorization: `Bearer ${sessionToken}` } }),
        fetch(`${base}/api/slack/feed?limit=30`,  { headers: { ...apiHeaders(), Authorization: `Bearer ${sessionToken}` } }),
        fetch(`${base}/api/slack/sync-log`,        { headers: { ...apiHeaders(), Authorization: `Bearer ${sessionToken}` } }),
      ]);
      if (chR.ok)   { const d = await chR.json();   setChannels(d.channels ?? []); }
      if (msgR.ok)  { const d = await msgR.json();  setMessages(d.messages ?? []); }
      if (syncR.ok) { const d = await syncR.json(); setSyncLog(d.syncs ?? []); }
    } finally { setLoading(false); }
  }, [base, sessionToken]);

  useEffect(() => { load(); }, [load]);

  async function handleSync() {
    setSyncing(true); setSyncResult(null);
    try {
      const r = await fetch(`${base}/api/slack/sync-offline`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({ agentNode: "gp-crm" }),
      });
      const d = await r.json();
      setSyncResult({ ok: d.ok, tasksIncluded: d.tasksIncluded, channelsSent: d.channelsSent ?? [], aossReceipt: d.aossReceipt });
      await load();
    } finally { setSyncing(false); }
  }

  async function handleTest(channelName: string) {
    setTesting(channelName);
    try {
      const r = await fetch(`${base}/api/slack/test/${channelName}`, { method: "POST", headers: apiHeaders() });
      const d = await r.json();
      setTestResult(p => ({ ...p, [channelName]: d.ok }));
      await load();
    } finally { setTesting(null); }
  }

  async function handleAddChannel(e: React.FormEvent) {
    e.preventDefault(); setAddSaving(true);
    try {
      await fetch(`${base}/api/slack/channels`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify(addForm),
      });
      setShowAdd(false); setAddForm({ channel_name: "gp-agents", webhook_url: "", description: "" });
      await load();
    } finally { setAddSaving(false); }
  }

  async function handleRemoveChannel(name: string) {
    await fetch(`${base}/api/slack/channels/${name}`, { method: "DELETE", headers: apiHeaders() });
    await load();
  }

  const filteredMessages = filterCh === "all" ? messages : messages.filter(m => m.channel_name === filterCh);
  const configuredCount  = channels.filter(c => c.configured).length;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">

      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare className="w-5 h-5 text-emerald-400" />
            <h1 className="text-xl font-bold text-white">Agent Comms</h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest font-mono bg-emerald-400/10 text-emerald-400 border border-emerald-400/30">
              SLACK BRIDGE
            </span>
          </div>
          <p className="text-sm text-white/55">
            Slack channel registry + offline sync · SABR-CR GP-#1754 · AOSS-CR GP-#1755
          </p>
        </div>
        <button onClick={load} className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* ── Invention badges ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {GP_INVENTIONS.map(inv => (
          <div key={inv.id} className={`p-3 rounded-xl border ${inv.border} ${inv.bg}`}>
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-xs font-bold font-mono tracking-widest ${inv.color}`}>{inv.id} · {inv.code}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold tracking-widest font-mono bg-white/5 text-white/40 border border-white/10">FILED</span>
            </div>
            <p className="text-xs text-white/60 leading-relaxed">{inv.desc}</p>
          </div>
        ))}
      </div>

      {/* ── Status bar ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Channels", value: channels.length.toString(), icon: Hash, color: "text-cyan-400" },
          { label: "Connected", value: configuredCount.toString(), icon: Wifi, color: configuredCount > 0 ? "text-emerald-400" : "text-white/30" },
          { label: "Messages Sent", value: messages.filter(m => m.status === "delivered").length.toString(), icon: Send, color: "text-violet-400" },
          { label: "Syncs", value: syncLog.length.toString(), icon: Activity, color: "text-amber-400" },
        ].map(s => (
          <div key={s.label} className="p-3 rounded-xl bg-white/3 border border-white/8">
            <div className="flex items-center gap-2 mb-1">
              <s.icon className={`w-3.5 h-3.5 ${s.color}`} />
              <span className="text-[10px] text-white/40 font-mono tracking-widest uppercase">{s.label}</span>
            </div>
            <div className={`text-xl font-bold font-mono ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* ── Offline Sync (AOSS-CR) ──────────────────────────────────── */}
      <div className="p-4 rounded-xl border border-cyan-400/20 bg-cyan-400/3">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-bold text-white">Offline Activity Sync</span>
            <span className="text-[10px] font-mono text-cyan-400/70 bg-cyan-400/10 px-1.5 py-0.5 rounded border border-cyan-400/20">AOSS-CR · GP-#1755</span>
          </div>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-400 text-black text-xs font-bold font-mono tracking-widest hover:bg-cyan-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {syncing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Radio className="w-3 h-3" />}
            {syncing ? "Syncing…" : "Sync Now →"}
          </button>
        </div>
        <p className="text-xs text-white/55 mb-3 leading-relaxed">
          Reads all offline agent tasks since the last sync and posts a structured summary to <code className="font-mono bg-white/8 px-1 rounded">#gp-agents</code>. Critical network findings mirror to <code className="font-mono bg-white/8 px-1 rounded">#gp-compliance</code>. Queued Zapier triggers mirror to <code className="font-mono bg-white/8 px-1 rounded">#gp-governance</code>. A sealed AOSS-CR receipt is issued for every sync.
        </p>

        <AnimatePresence>
          {syncResult && (
            <motion.div initial={{ opacity:0, y:-4 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
              className={`p-3 rounded-lg border ${syncResult.ok ? "border-emerald-400/30 bg-emerald-400/5" : "border-amber-400/30 bg-amber-400/5"}`}>
              <div className="flex items-center gap-2 mb-1">
                {syncResult.ok
                  ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  : <AlertCircle  className="w-4 h-4 text-amber-400" />}
                <span className={`text-xs font-bold font-mono ${syncResult.ok ? "text-emerald-400" : "text-amber-400"}`}>
                  {syncResult.ok ? "Sync delivered" : "Sync stored — no webhook configured"}
                </span>
              </div>
              <div className="text-xs text-white/60 space-y-0.5">
                <div>Tasks included: <span className="text-white font-mono">{syncResult.tasksIncluded}</span></div>
                {syncResult.channelsSent.length > 0 && (
                  <div>Posted to: {syncResult.channelsSent.map(c => (
                    <code key={c} className="font-mono bg-white/8 px-1 rounded mx-0.5">#{c}</code>
                  ))}</div>
                )}
                <div>AOSS-CR: <code className="font-mono bg-white/8 px-1 rounded text-cyan-400">{syncResult.aossReceipt}</code></div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {syncLog.length > 0 && (
          <div className="mt-3 space-y-1">
            <div className="text-[10px] font-mono text-white/30 tracking-widest uppercase mb-1">Recent Syncs</div>
            {syncLog.slice(0, 3).map(s => (
              <div key={s.id} className="flex items-center gap-3 text-xs text-white/55 font-mono">
                <span className="text-cyan-400/70">{fmtDt(s.synced_at)}</span>
                <span>{s.tasks_included} tasks</span>
                <span className="text-white/30">→</span>
                <span>{s.channels_sent.map(c => `#${c}`).join(", ") || "stored"}</span>
                <span className="text-white/30">AOSS: {s.aoss_receipt.slice(0, 8)}…</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Channel Registry ────────────────────────────────────────── */}
      <div className="rounded-xl border border-white/8 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-white/3 border-b border-white/8">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-violet-400" />
            <span className="text-sm font-bold text-white">Channel Registry</span>
            <span className="text-[10px] font-mono text-violet-400/70 bg-violet-400/10 px-1.5 py-0.5 rounded border border-violet-400/20">SABR-CR · GP-#1754</span>
          </div>
          <button onClick={() => setShowAdd(v => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-xs font-mono transition-colors">
            <Plus className="w-3 h-3" /> Add Webhook
          </button>
        </div>

        <AnimatePresence>
          {showAdd && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <form onSubmit={handleAddChannel} className="p-4 bg-violet-400/3 border-b border-white/8 space-y-3">
                <div className="text-xs font-bold text-white/70 mb-2">Register Slack Incoming Webhook</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono text-white/40 uppercase tracking-widest mb-1">Channel</label>
                    <select value={addForm.channel_name}
                      onChange={e => setAddForm(f => ({ ...f, channel_name: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-violet-400/50">
                      {["gp-agents","gp-compliance","gp-pentest","gp-patches","gp-governance","gp-crm"].map(c => (
                        <option key={c} value={c}>#{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-mono text-white/40 uppercase tracking-widest mb-1">Webhook URL</label>
                    <input value={addForm.webhook_url} required
                      onChange={e => setAddForm(f => ({ ...f, webhook_url: e.target.value }))}
                      placeholder="https://hooks.slack.com/services/T…/B…/…"
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-white font-mono placeholder-white/25 focus:outline-none focus:border-violet-400/50" />
                  </div>
                </div>
                <div className="text-[10px] text-white/40 leading-relaxed">
                  In Slack: Apps → Incoming Webhooks → Add New Webhook → copy URL. Each channel needs its own webhook.
                </div>
                <div className="flex gap-2">
                  <button type="submit" disabled={addSaving}
                    className="px-4 py-1.5 rounded-lg bg-violet-400 text-black text-xs font-bold font-mono tracking-widest hover:bg-violet-300 disabled:opacity-50 transition-colors">
                    {addSaving ? "Saving…" : "Save Webhook"}
                  </button>
                  <button type="button" onClick={() => setShowAdd(false)}
                    className="px-4 py-1.5 rounded-lg border border-white/15 text-white/60 text-xs font-mono hover:text-white transition-colors">
                    Cancel
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="divide-y divide-white/5">
          {channels.map(ch => {
            const meta = CHANNEL_META[ch.channel_name];
            const Icon = meta?.icon ?? Hash;
            const color = meta?.color ?? "text-white/60";
            const tested = testResult[ch.channel_name];
            return (
              <div key={ch.id} className="flex items-center gap-4 px-4 py-3 hover:bg-white/2 transition-colors">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 border border-white/10`}>
                  <Icon className={`w-4 h-4 ${color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <code className={`text-sm font-bold font-mono ${color}`}>#{ch.channel_name}</code>
                    {ch.configured
                      ? <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                          <Wifi className="w-3 h-3" /> CONNECTED
                        </span>
                      : <span className="flex items-center gap-1 text-[10px] font-mono text-white/30">
                          <WifiOff className="w-3 h-3" /> NO WEBHOOK
                        </span>
                    }
                    {tested === true  && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    {tested === false && <AlertCircle  className="w-3.5 h-3.5 text-red-400" />}
                  </div>
                  <div className="text-xs text-white/40">{meta?.label ?? ch.description}</div>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono text-white/30 mr-2">
                  {ch.post_count > 0 && <span>{ch.post_count} posts</span>}
                  {ch.last_posted && <span>{fmtDate(ch.last_posted)}</span>}
                </div>
                <div className="flex items-center gap-2">
                  {ch.configured && (
                    <button onClick={() => handleTest(ch.channel_name)} disabled={testing === ch.channel_name}
                      className="px-2.5 py-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[10px] font-mono text-white/60 hover:text-white transition-colors disabled:opacity-50">
                      {testing === ch.channel_name ? "…" : "Test"}
                    </button>
                  )}
                  <button onClick={() => handleRemoveChannel(ch.channel_name)}
                    className="p-1.5 rounded-lg border border-white/10 hover:border-red-400/40 text-white/30 hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Zapier → Slack Channel Routing Map ──────────────────────── */}
      <div className="p-4 rounded-xl border border-amber-400/20 bg-amber-400/3">
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-bold text-white">Zapier → Slack Routing</span>
          <span className="text-[10px] font-mono text-amber-400/70 bg-amber-400/10 px-1.5 py-0.5 rounded border border-amber-400/20">ZCOA-CR · GP-#1752</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { trigger: "pentest-critical",  channel: "gp-pentest",    label: "Pentest Critical Finding",        icon: "🚨" },
            { trigger: "patch-deployed",    channel: "gp-patches",    label: "Patch Deployed",                  icon: "📦" },
            { trigger: "compliance-report", channel: "gp-compliance", label: "Compliance Report Ready",         icon: "📋" },
            { trigger: "governance-drift",  channel: "gp-governance", label: "Governance Baseline Drift",       icon: "⚡" },
            { trigger: "high-finding",      channel: "gp-pentest",    label: "High Severity Finding",           icon: "🔴" },
            { trigger: "ato-expiry-60d",    channel: "gp-governance", label: "ATO Expiry 60-Day Warning",       icon: "⏰" },
          ].map(row => {
            const meta = CHANNEL_META[row.channel];
            const Icon = meta?.icon ?? Hash;
            const ch   = channels.find(c => c.channel_name === row.channel);
            return (
              <div key={row.trigger} className="flex items-center gap-3 p-2.5 rounded-lg bg-white/3 border border-white/8">
                <span className="text-sm">{row.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-mono text-white/80">{row.label}</div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Zap className="w-2.5 h-2.5 text-amber-400/50" />
                    <span className="text-[10px] text-white/30 font-mono">→</span>
                    <Icon className={`w-2.5 h-2.5 ${meta?.color ?? "text-white/30"}`} />
                    <code className={`text-[10px] font-mono ${meta?.color ?? "text-white/30"}`}>#{row.channel}</code>
                  </div>
                </div>
                <div className={`w-2 h-2 rounded-full ${ch?.configured ? "bg-emerald-400" : "bg-white/15"}`} />
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-white/35 leading-relaxed">
          Each Zapier trigger fires <code className="font-mono bg-white/8 px-1 rounded">/api/offline-ops/zapier/trigger</code> → forwards to Slack via SABR-CR bridge. Configure the matching channel webhook above to activate delivery.
        </p>
      </div>

      {/* ── Agent Message Feed ───────────────────────────────────────── */}
      <div className="rounded-xl border border-white/8 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-white/3 border-b border-white/8">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" />
            <span className="text-sm font-bold text-white">Agent Message Feed</span>
            <span className="text-[10px] font-mono text-blue-400/70 bg-blue-400/10 px-1.5 py-0.5 rounded border border-blue-400/20">{filteredMessages.length} MESSAGES</span>
          </div>
          <select value={filterCh} onChange={e => setFilterCh(e.target.value)}
            className="bg-white/5 border border-white/15 rounded-lg px-2 py-1 text-xs text-white/70 font-mono focus:outline-none focus:border-blue-400/50">
            <option value="all">All channels</option>
            {channels.map(c => <option key={c.channel_name} value={c.channel_name}>#{c.channel_name}</option>)}
          </select>
        </div>

        {filteredMessages.length === 0 ? (
          <div className="p-8 text-center">
            <MessageSquare className="w-8 h-8 text-white/15 mx-auto mb-2" />
            <p className="text-sm text-white/30">No messages yet.</p>
            <p className="text-xs text-white/20 mt-1">Add a Slack webhook and run "Sync Now" to populate this feed.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5 max-h-[480px] overflow-y-auto">
            {filteredMessages.map(msg => {
              const meta = CHANNEL_META[msg.channel_name];
              const Icon = meta?.icon ?? Hash;
              const expanded = expandedMsg === msg.id;
              return (
                <div key={msg.id} className="px-4 py-3 hover:bg-white/2 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 border border-white/10 shrink-0 mt-0.5`}>
                      <Icon className={`w-3.5 h-3.5 ${meta?.color ?? "text-white/40"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <code className={`text-[11px] font-mono font-bold ${meta?.color ?? "text-white/40"}`}>#{msg.channel_name}</code>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${MSG_TYPE_BADGE[msg.message_type] ?? "bg-white/5 text-white/30 border-white/10"}`}>
                          {msg.message_type.replace("_", " ")}
                        </span>
                        <span className="flex items-center gap-1">{statusIcon(msg.status)}</span>
                        <span className="text-[10px] text-white/25 font-mono ml-auto">{fmtTime(msg.created_at)}</span>
                      </div>
                      <div className={`text-xs text-white/65 leading-relaxed whitespace-pre-wrap font-mono ${expanded ? "" : "line-clamp-2"}`}>
                        {msg.text}
                      </div>
                      {msg.text.length > 160 && (
                        <button onClick={() => setExpandedMsg(expanded ? null : msg.id)}
                          className="flex items-center gap-1 text-[10px] text-white/35 hover:text-white/60 mt-1 transition-colors font-mono">
                          {expanded ? <><ChevronUp className="w-3 h-3" /> collapse</> : <><ChevronDown className="w-3 h-3" /> expand</>}
                        </button>
                      )}
                      <div className="flex items-center gap-3 mt-1.5">
                        {msg.sabr_receipt && (
                          <span className="text-[10px] font-mono text-white/20">SABR: <span className="text-violet-400/60">{msg.sabr_receipt}</span></span>
                        )}
                        {msg.aoss_receipt && (
                          <span className="text-[10px] font-mono text-white/20">AOSS: <span className="text-cyan-400/60">{msg.aoss_receipt}</span></span>
                        )}
                        <span className="text-[10px] font-mono text-white/20">{msg.source}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Setup guide ──────────────────────────────────────────────── */}
      <div className="p-4 rounded-xl border border-white/8 bg-white/2">
        <div className="text-xs font-bold text-white/50 uppercase tracking-widest font-mono mb-3">Quick Setup</div>
        <ol className="space-y-2 text-xs text-white/55 leading-relaxed list-decimal list-inside">
          <li>In Slack: go to <strong className="text-white/70">Apps → Incoming Webhooks → Add New Webhook to Workspace</strong></li>
          <li>Select the target channel (e.g. <code className="font-mono bg-white/8 px-1 rounded">#gp-agents</code>) → copy the webhook URL</li>
          <li>Click <strong className="text-white/70">Add Webhook</strong> above → paste the URL → Save</li>
          <li>Click <strong className="text-white/70">Test</strong> next to the channel — a GP ping message should appear in Slack</li>
          <li>Click <strong className="text-white/70">Sync Now</strong> to publish all offline agent activity to <code className="font-mono bg-white/8 px-1 rounded">#gp-agents</code></li>
          <li>Wire the Zapier triggers in any <a href="/guardian-crm/projects" className="text-emerald-400 hover:underline">Project → Governance tab</a> to activate domain-channel delivery</li>
        </ol>
        <div className="mt-3 p-2.5 rounded-lg bg-white/3 border border-white/8 text-[11px] text-white/40 font-mono">
          Each message is sealed with a SABR-CR receipt (HMAC SHA-256 keyed to channel + payload + timestamp). Offline syncs get an additional AOSS-CR receipt covering the full task batch. Both receipts are stored in the message log regardless of Slack delivery status — so you have an immutable record even without a webhook configured.
        </div>
      </div>

    </div>
  );
}
