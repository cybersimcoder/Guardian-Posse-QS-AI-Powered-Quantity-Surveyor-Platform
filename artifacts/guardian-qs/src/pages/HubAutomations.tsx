/**
 * Hub Automations — Zapier webhook configuration and trigger history.
 * FAM-HAZ (GP-#2955–#2964)
 *
 * Operators set up named webhook URLs (user_action or pi_offline),
 * fire them manually, and review the outbound trigger log.
 */

import React, { useEffect, useState, useCallback } from "react";
import {
  Zap, Plus, Trash2, Play, RefreshCw, CheckCircle,
  XCircle, Clock, Wifi, WifiOff, AlertTriangle, Info, FileText,
} from "lucide-react";
import { hubAutomationFetch as apiFetch } from "@/lib/hubAutomationsApi";
import TimesheetVisionSection from "@/components/TimesheetVisionSection";

// ─── types ────────────────────────────────────────────────────────────────────

type EventType = "user_action" | "pi_offline" | "timesheet_upload";

interface Hook {
  id:          number;
  name:        string;
  event_type:  EventType;
  webhook_url: string;
  description: string;
  active:      boolean;
  created_at:  string;
}

interface LogEntry {
  id:              number;
  hook_id:         number | null;
  hook_name:       string;
  event_type:      string;
  status:          "success" | "error";
  response_status: number | null;
  response_body:   string;
  fired_at:        string;
}

// ─── sub-components ───────────────────────────────────────────────────────────

function EventBadge({ type }: { type: string }) {
  if (type === "pi_offline") return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-900/40 text-orange-300 border border-orange-700/40">
      <WifiOff className="w-3 h-3" /> Pi Offline
    </span>
  );
  if (type === "timesheet_upload") return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-violet-900/40 text-violet-300 border border-violet-700/40">
      <FileText className="w-3 h-3" /> Timesheet
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-900/40 text-blue-300 border border-blue-700/40">
      <Zap className="w-3 h-3" /> Manual
    </span>
  );
}

function StatusIcon({ status }: { status: "success" | "error" }) {
  return status === "success"
    ? <CheckCircle className="w-4 h-4 text-emerald-400" />
    : <XCircle    className="w-4 h-4 text-red-400" />;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return `${Math.round(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

// ─── add-hook form ─────────────────────────────────────────────────────────────

interface AddFormProps { onAdded: (h: Hook) => void; }
function AddHookForm({ onAdded }: AddFormProps) {
  const [open,  setOpen]  = useState(false);
  const [busy,  setBusy]  = useState(false);
  const [err,   setErr]   = useState("");
  const [form,  setForm]  = useState({
    name: "", event_type: "user_action" as EventType,
    webhook_url: "", description: "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const data = await apiFetch("/hooks", { method: "POST", body: JSON.stringify(form) });
      if (!data.ok) { setErr(data.error ?? "Failed"); return; }
      onAdded(data.hook);
      setOpen(false);
      setForm({ name: "", event_type: "user_action", webhook_url: "", description: "" });
    } finally { setBusy(false); }
  }

  if (!open) return (
    <button
      onClick={() => setOpen(true)}
      className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition-colors"
    >
      <Plus className="w-4 h-4" /> Add Webhook
    </button>
  );

  return (
    <form onSubmit={submit} className="bg-gray-800/60 border border-gray-700 rounded-xl p-5 space-y-4">
      <h3 className="text-sm font-bold text-white">New Zapier Webhook</h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs text-gray-400 mb-1 block">Name *</label>
          <input
            value={form.name} onChange={set("name")} required
            placeholder="e.g. Slack Pi Alert"
            className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="text-xs text-gray-400 mb-1 block">Trigger Event *</label>
          <select
            value={form.event_type} onChange={set("event_type")}
            className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="user_action">Manual (operator fires it)</option>
            <option value="pi_offline">Pi Node Goes Offline</option>
            <option value="timesheet_upload">Timesheet Upload (Vision extraction)</option>
          </select>
        </div>
      </div>

      <div>
        <label className="text-xs text-gray-400 mb-1 block">Zapier Webhook URL *</label>
        <input
          value={form.webhook_url} onChange={set("webhook_url")} required
          placeholder="https://hooks.zapier.com/hooks/catch/…"
          className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div>
        <label className="text-xs text-gray-400 mb-1 block">Description</label>
        <textarea
          value={form.description} onChange={set("description")} rows={2}
          placeholder="What this Zap does…"
          className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 resize-none"
        />
      </div>

      {err && <p className="text-red-400 text-xs">{err}</p>}

      <div className="flex gap-3">
        <button
          type="submit" disabled={busy}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
        >
          {busy ? "Saving…" : "Save Webhook"}
        </button>
        <button
          type="button" onClick={() => setOpen(false)}
          className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded-lg transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// ─── main page ────────────────────────────────────────────────────────────────

export default function HubAutomations() {
  const [hooks,     setHooks]     = useState<Hook[]>([]);
  const [log,       setLog]       = useState<LogEntry[]>([]);
  const [logTotal,  setLogTotal]  = useState(0);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState("");
  const [firing,    setFiring]    = useState<Record<number, boolean>>({});
  const [toggling,  setToggling]  = useState<Record<number, boolean>>({});
  const [deleting,  setDeleting]  = useState<Record<number, boolean>>({});
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const toast = (msg: string) => { setStatusMsg(msg); setTimeout(() => setStatusMsg(""), 4000); };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [hData, lData] = await Promise.all([
        apiFetch("/hooks"),
        apiFetch("/log?limit=50"),
      ]);
      if (hData.ok) setHooks(hData.hooks);
      if (lData.ok) { setLog(lData.log); setLogTotal(lData.total); }
      if (!hData.ok || !lData.ok) setLoadError(hData.error ?? lData.error ?? "Could not load BFS Automations.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  async function fireOne(hook: Hook) {
    setFiring(f => ({ ...f, [hook.id]: true }));
    try {
      const data = await apiFetch(`/hooks/${hook.id}/fire`, { method: "POST" });
      if (data.ok) { toast(`✓ Fired "${hook.name}"`); }
      else         { toast(`✗ ${data.error}`); }
      const lData = await apiFetch("/log?limit=50");
      if (lData.ok) { setLog(lData.log); setLogTotal(lData.total); }
    } finally { setFiring(f => ({ ...f, [hook.id]: false })); }
  }

  async function toggleOne(hook: Hook) {
    setToggling(t => ({ ...t, [hook.id]: true }));
    try {
      const data = await apiFetch(`/hooks/${hook.id}/toggle`, { method: "PATCH" });
      if (data.ok) setHooks(hs => hs.map(h => h.id === hook.id ? data.hook : h));
      else toast(`✗ ${data.error}`);
    } finally { setToggling(t => ({ ...t, [hook.id]: false })); }
  }

  async function deleteOne(hook: Hook) {
    if (!confirm(`Delete "${hook.name}"?`)) return;
    setDeleting(d => ({ ...d, [hook.id]: true }));
    try {
      const data = await apiFetch(`/hooks/${hook.id}`, { method: "DELETE" });
      if (!data.ok) { toast(`✗ ${data.error}`); return; }
      setHooks(hs => hs.filter(h => h.id !== hook.id));
      toast("Webhook deleted");
    } finally { setDeleting(d => ({ ...d, [hook.id]: false })); }
  }

  async function broadcastManual() {
    setBroadcastBusy(true);
    try {
      const data = await apiFetch("/fire-event", { method: "POST", body: JSON.stringify({ event_type: "user_action" }) });
      toast(data.ok ? `✓ Broadcast to ${data.hooks_fired} webhook(s)` : `✗ ${data.error}`);
      const lData = await apiFetch("/log?limit=50");
      if (lData.ok) { setLog(lData.log); setLogTotal(lData.total); }
    } finally { setBroadcastBusy(false); }
  }

  async function clearLog() {
    if (!confirm("Clear trigger history?")) return;
    const data = await apiFetch("/log", { method: "DELETE" });
    if (!data.ok) { toast(`✗ ${data.error}`); return; }
    setLog([]); setLogTotal(0);
    toast("Log cleared");
  }

  const userActionHooks = hooks.filter(h => h.event_type === "user_action");
  const piOfflineHooks  = hooks.filter(h => h.event_type === "pi_offline");

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">

        {/* Header */}
        {loadError && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-2 text-sm text-red-300">{loadError}</p>}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="p-2 bg-emerald-600/20 rounded-lg border border-emerald-700/30">
                <Zap className="w-5 h-5 text-emerald-400" />
              </div>
              <h1 className="text-2xl font-bold text-white">BFS Automations</h1>
            </div>
            <p className="text-gray-400 text-sm">
              Outbound Zapier triggers fired by Hub events — route to Slack, Teams, email, Google Sheets, or any app.
            </p>
          </div>
          <button
            onClick={loadAll}
            className="flex items-center gap-2 px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>

        {/* Status toast */}
        {statusMsg && (
          <div className="bg-emerald-900/40 border border-emerald-700/40 text-emerald-300 text-sm px-4 py-3 rounded-lg">
            {statusMsg}
          </div>
        )}

        {/* How it works */}
        <div className="bg-blue-950/30 border border-blue-800/30 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Info className="w-4 h-4 text-blue-400" />
            <span className="text-sm font-semibold text-blue-300">Setup Guide</span>
          </div>
          <ol className="text-sm text-gray-300 space-y-1 list-decimal list-inside">
            <li>In Zapier, create a new Zap → trigger: <strong className="text-white">Webhooks by Zapier → Catch Hook</strong></li>
            <li>Copy the <strong className="text-white">Zapier Webhook URL</strong> (e.g. <code className="text-emerald-400 text-xs bg-gray-900 px-1 rounded">https://hooks.zapier.com/hooks/catch/…</code>)</li>
            <li>Paste it below as a new webhook, pick the trigger event</li>
            <li>Use <strong className="text-white">Fire</strong> to send a test payload — Zapier will capture the shape</li>
            <li>Finish the Zap: route to Slack, Gmail, Sheets, Teams, PagerDuty — anything</li>
          </ol>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="text-center py-12 text-gray-500">Loading automations…</div>
        )}

        {!loading && (
          <>
            {/* ── Manual (user_action) webhooks ─────────────────────────────── */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <Zap className="w-5 h-5 text-blue-400" />
                  <h2 className="text-lg font-bold text-white">Manual Triggers</h2>
                  <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
                    {userActionHooks.length} configured
                  </span>
                </div>
                {userActionHooks.length > 1 && (
                  <button
                    onClick={broadcastManual} disabled={broadcastBusy}
                    className="flex items-center gap-2 px-3 py-1.5 bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {broadcastBusy ? "Firing…" : "Fire All Manual"}
                  </button>
                )}
              </div>

              <p className="text-xs text-gray-500">
                Press <strong className="text-gray-400">Fire</strong> to send a test or real event to Zapier right now. Good for alerting your team, logging a Hub action, or kicking off a workflow on demand.
              </p>

              <AddHookForm
                onAdded={h => {
                  if (h.event_type === "user_action") setHooks(hs => [h, ...hs]);
                  else setHooks(hs => [...hs, h]);
                }}
              />

              {userActionHooks.length === 0 ? (
                <div className="text-center py-8 text-gray-600 text-sm border border-dashed border-gray-800 rounded-xl">
                  No manual webhooks yet — add one above
                </div>
              ) : (
                <div className="space-y-3">
                  {userActionHooks.map(hook => (
                    <HookCard
                      key={hook.id} hook={hook}
                      firing={!!firing[hook.id]}
                      toggling={!!toggling[hook.id]}
                      deleting={!!deleting[hook.id]}
                      onFire={() => fireOne(hook)}
                      onToggle={() => toggleOne(hook)}
                      onDelete={() => deleteOne(hook)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* ── Pi Offline webhooks ──────────────────────────────────────── */}
            <section className="space-y-4">
              <div className="flex items-center gap-3">
                <WifiOff className="w-5 h-5 text-orange-400" />
                <h2 className="text-lg font-bold text-white">Pi Offline Alerts</h2>
                <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
                  {piOfflineHooks.length} configured
                </span>
              </div>

              <div className="bg-orange-950/20 border border-orange-800/30 rounded-lg px-4 py-3 text-xs text-orange-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  The Hub checks Pi health every 2 minutes. When a node hasn't checked in for more than 5 minutes,
                  all active Pi Offline hooks are fired <strong>once per offline transition</strong>. 
                  They reset automatically when the node recovers.
                </span>
              </div>

              <p className="text-xs text-gray-500">
                Add Pi Offline webhooks the same way — use the <strong className="text-gray-400">Add Webhook</strong> form above and choose "Pi Node Goes Offline" as the trigger.
              </p>

              {piOfflineHooks.length === 0 ? (
                <div className="text-center py-8 text-gray-600 text-sm border border-dashed border-gray-800 rounded-xl">
                  No Pi offline webhooks yet — add one with trigger "Pi Node Goes Offline"
                </div>
              ) : (
                <div className="space-y-3">
                  {piOfflineHooks.map(hook => (
                    <HookCard
                      key={hook.id} hook={hook}
                      firing={!!firing[hook.id]}
                      toggling={!!toggling[hook.id]}
                      deleting={!!deleting[hook.id]}
                      onFire={() => fireOne(hook)}
                      onToggle={() => toggleOne(hook)}
                      onDelete={() => deleteOne(hook)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* ── Timesheet Vision ─────────────────────────────────────────── */}
            <TimesheetVisionSection />

            {/* ── Trigger History ──────────────────────────────────────────── */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-gray-400" />
                  <h2 className="text-lg font-bold text-white">Trigger History</h2>
                  <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
                    {logTotal} total
                  </span>
                </div>
                {log.length > 0 && (
                  <button
                    onClick={clearLog}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-red-900/40 text-gray-400 hover:text-red-400 text-xs rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear Log
                  </button>
                )}
              </div>

              {log.length === 0 ? (
                <div className="text-center py-8 text-gray-600 text-sm border border-dashed border-gray-800 rounded-xl">
                  No triggers fired yet
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-gray-800">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-800 text-xs text-gray-500 uppercase tracking-wide">
                        <th className="px-4 py-3 text-left">Status</th>
                        <th className="px-4 py-3 text-left">Webhook</th>
                        <th className="px-4 py-3 text-left">Event</th>
                        <th className="px-4 py-3 text-left">HTTP</th>
                        <th className="px-4 py-3 text-left">Fired</th>
                        <th className="px-4 py-3 text-left">Response</th>
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((entry, i) => (
                        <tr
                          key={entry.id}
                          className={`border-b border-gray-800/50 ${i % 2 === 0 ? "bg-gray-900/20" : ""}`}
                        >
                          <td className="px-4 py-3">
                            <StatusIcon status={entry.status} />
                          </td>
                          <td className="px-4 py-3 text-white font-medium max-w-[140px] truncate">
                            {entry.hook_name}
                          </td>
                          <td className="px-4 py-3">
                            <EventBadge type={entry.event_type} />
                          </td>
                          <td className="px-4 py-3">
                            {entry.response_status != null ? (
                              <span className={`text-xs font-mono font-bold ${
                                entry.response_status >= 200 && entry.response_status < 300
                                  ? "text-emerald-400"
                                  : "text-red-400"
                              }`}>
                                {entry.response_status}
                              </span>
                            ) : (
                              <span className="text-gray-600 text-xs">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                            {timeAgo(entry.fired_at)}
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs max-w-[180px] truncate font-mono">
                            {entry.response_body || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* ── Invention register ───────────────────────────────────────── */}
            <section className="bg-gray-900/40 border border-gray-800 rounded-xl p-5">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">
                FAM-HAZ — Hub Automation Zapier Bridge
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-400">
                {[
                  ["GP-#2955", "HAZA", "Outbound webhook registry with HMAC-SHA256 signing"],
                  ["GP-#2956", "HAZB", "Manual operator trigger with custom payload injection"],
                  ["GP-#2957", "HAZC", "Pi offline transition watcher (5-min threshold, once-per-transition)"],
                  ["GP-#2958", "HAZD", "Offline-node recovery reset — clears fired set on check-in"],
                  ["GP-#2959", "HAZE", "Per-fire audit log with HTTP status and response capture"],
                  ["GP-#2960", "HAZF", "Multi-hook broadcast endpoint for event-type mass fire"],
                  ["GP-#2961", "HAZG", "Webhook toggle (enable/disable without deletion)"],
                  ["GP-#2962", "HAZH", "Zapier setup guide embedded in Hub UI"],
                  ["GP-#2963", "HAZI", "Log clear + pagination API"],
                  ["GP-#2964", "HAZJ", "BFS Automations page with manual fire and history table"],
                ].map(([gp, code, desc]) => (
                  <div key={gp} className="flex items-start gap-2">
                    <span className="font-mono text-emerald-600 shrink-0">{code}</span>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

// ─── HookCard ─────────────────────────────────────────────────────────────────

interface HookCardProps {
  hook:     Hook;
  firing:   boolean;
  toggling: boolean;
  deleting: boolean;
  onFire:   () => void;
  onToggle: () => void;
  onDelete: () => void;
}

function HookCard({ hook, firing, toggling, deleting, onFire, onToggle, onDelete }: HookCardProps) {
  return (
    <div className={`bg-gray-900/50 border rounded-xl p-4 transition-colors ${
      hook.active ? "border-gray-700" : "border-gray-800 opacity-60"
    }`}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="font-semibold text-white text-sm">{hook.name}</span>
            <EventBadge type={hook.event_type} />
            {!hook.active && (
              <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">Disabled</span>
            )}
          </div>
          {hook.description && (
            <p className="text-xs text-gray-400 mb-1">{hook.description}</p>
          )}
          <p className="text-xs font-mono text-gray-600 truncate max-w-[320px]">
            {hook.webhook_url}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Fire */}
          <button
            onClick={onFire} disabled={firing || !hook.active}
            title="Fire now"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {firing ? "Firing…" : "Fire"}
          </button>

          {/* Toggle */}
          <button
            onClick={onToggle} disabled={toggling}
            title={hook.active ? "Disable" : "Enable"}
            className={`p-1.5 rounded-lg transition-colors ${
              hook.active
                ? "bg-gray-700 hover:bg-gray-600 text-emerald-400"
                : "bg-gray-800 hover:bg-gray-700 text-gray-500"
            }`}
          >
            {hook.active
              ? <Wifi   className="w-4 h-4" />
              : <WifiOff className="w-4 h-4" />}
          </button>

          {/* Delete */}
          <button
            onClick={onDelete} disabled={deleting}
            title="Delete"
            className="p-1.5 bg-gray-800 hover:bg-red-900/40 text-gray-500 hover:text-red-400 rounded-lg transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
