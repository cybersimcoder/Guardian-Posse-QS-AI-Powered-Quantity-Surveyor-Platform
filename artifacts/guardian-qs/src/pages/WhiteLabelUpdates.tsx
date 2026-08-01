/**
 * /white-label-updates — FAM-WUP Fleet Update Hub
 * GP-#1683–#1692
 *
 * Hub operator dashboard for publishing and monitoring updates across the
 * white-label Pi fleet. End-user experience: zero — Pis apply silently.
 * Operator experience: one form → "Publish Update" → done.
 */

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  RefreshCw, CheckCircle2, AlertTriangle, Clock, Download,
  Upload, Server, Wifi, WifiOff, ShieldCheck, Package,
  ChevronDown, ChevronRight, Activity, Cpu, HardDrive,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

const reveal = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4 },
};

// ── Types ─────────────────────────────────────────────────────────────────────

interface Release {
  id: string;
  version: string;
  update_type: string;
  notes: string;
  bundle_hash: string;
  bundle_size_kb: number;
  operator: string;
  wl_id: string;
  published_at: string;
  wupsd_cr: string;
  acks: Record<string, number>;
}

interface NodeState {
  node_id: string;
  wl_id: string;
  current_version: string;
  target_version: string | null;
  last_check_at: string | null;
  last_ack_at: string | null;
  ack_status: "pending" | "applied" | "failed" | "rolled_back";
  last_release_id: string | null;
  ip_addr: string;
  hostname: string;
  wupsd_cr: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function reltime(iso: string | null): string {
  if (!iso) return "never";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
  return `${Math.round(diff / 86400)}d ago`;
}

function statusColor(s: string): string {
  return s === "applied" ? "text-emerald-400"
    : s === "failed" ? "text-red-400"
    : s === "rolled_back" ? "text-orange-400"
    : "text-slate-400";
}

function statusBadge(s: string) {
  const colors: Record<string, string> = {
    applied: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    failed: "bg-red-500/20 text-red-300 border-red-500/30",
    rolled_back: "bg-orange-500/20 text-orange-300 border-orange-500/30",
    pending: "bg-slate-500/20 text-slate-400 border-slate-500/30",
  };
  return colors[s] ?? colors.pending;
}

function typeColor(t: string): string {
  return t === "security" ? "text-red-400 border-red-500/40 bg-red-500/10"
    : t === "hotfix" ? "text-orange-400 border-orange-500/40 bg-orange-500/10"
    : t === "system" ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
    : "text-cyan-400 border-cyan-500/40 bg-cyan-500/10";
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function WhiteLabelUpdates() {
  const [releases, setReleases] = useState<Release[]>([]);
  const [nodes, setNodes] = useState<NodeState[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [expandedRelease, setExpandedRelease] = useState<string | null>(null);
  const [showPublish, setShowPublish] = useState(false);

  // Publish form state
  const [form, setForm] = useState({
    version: "",
    updateType: "security",
    notes: "",
    wlId: "all",
  });

  const API = getApiBase();

  async function load() {
    try {
      const [rRes, fRes] = await Promise.all([
        fetch(`${API}/wup/releases`, { credentials: "include" }),
        fetch(`${API}/wup/fleet`,    { credentials: "include" }),
      ]);
      if (rRes.ok) { const d = await rRes.json(); setReleases(d.releases ?? []); }
      if (fRes.ok) { const d = await fRes.json(); setNodes(d.nodes ?? []); }
    } catch { /* network error — show cached */ }
    setLoading(false);
  }

  useEffect(() => { load(); const id = setInterval(load, 15000); return () => clearInterval(id); }, []);

  async function publish() {
    if (!form.version.trim()) { setPublishResult({ ok: false, msg: "Version is required (e.g. 2.4.1)" }); return; }
    setPublishing(true);
    setPublishResult(null);
    try {
      const res = await fetch(`${API}/wup/release`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (res.ok) {
        setPublishResult({ ok: true, msg: `Release ${d.version} published (${d.bundleSizeKb} KB). All Pis will update within 15 min.` });
        setForm({ version: "", updateType: "security", notes: "", wlId: "all" });
        setShowPublish(false);
        await load();
      } else {
        setPublishResult({ ok: false, msg: d.error ?? "Publish failed" });
      }
    } catch (e: any) {
      setPublishResult({ ok: false, msg: e.message });
    }
    setPublishing(false);
  }

  // ── Aggregate stats ──────────────────────────────────────────────────────────

  const totalNodes = nodes.length;
  const upToDate = nodes.filter((n) => !n.target_version || n.ack_status === "applied").length;
  const pending  = nodes.filter((n) => n.target_version && n.ack_status === "pending").length;
  const failed   = nodes.filter((n) => n.ack_status === "failed" || n.ack_status === "rolled_back").length;
  const staleMs  = 20 * 60 * 1000; // 20 min = missed two polls
  const offlineNodes = nodes.filter((n) => !n.last_check_at || Date.now() - new Date(n.last_check_at).getTime() > staleMs);

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-8 py-10">
      {/* ── Header ── */}
      <motion.div {...reveal} className="max-w-5xl mx-auto mb-10">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <RefreshCw className="h-6 w-6 text-cyan-400" />
              <span className="text-xs font-mono text-cyan-400/60 uppercase tracking-widest">FAM-WUP · GP-#1683–#1692</span>
            </div>
            <h1 className="text-3xl font-bold text-slate-100">Fleet Update Hub</h1>
            <p className="text-slate-400 mt-1 text-sm max-w-xl">
              Publish a signed update once — every Pi in your white-label fleet downloads,
              verifies, applies, and reports back within 15 minutes. Fully automatic.
              No SSH. No manual steps.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={load}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono transition-colors"
            >
              <Activity className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              onClick={() => setShowPublish((v) => !v)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold transition-colors"
            >
              <Upload className="h-4 w-4" />
              Publish Update
            </button>
          </div>
        </div>
      </motion.div>

      {/* ── Publish form ── */}
      {showPublish && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-5xl mx-auto mb-8"
        >
          <div className="border border-cyan-500/30 rounded-xl bg-cyan-500/5 p-6">
            <h2 className="text-base font-bold text-cyan-300 mb-4 flex items-center gap-2">
              <Package className="h-4 w-4" /> Publish a New Update
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-mono">Version *</label>
                <input
                  value={form.version}
                  onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))}
                  placeholder="2.4.1"
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-sm font-mono focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-mono">Update type</label>
                <select
                  value={form.updateType}
                  onChange={(e) => setForm((f) => ({ ...f, updateType: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-sm focus:outline-none focus:border-cyan-500"
                >
                  <option value="security">Security patch (auto-applies regardless of AUTO_UPDATE)</option>
                  <option value="hotfix">Hotfix</option>
                  <option value="system">System update</option>
                  <option value="feature">Feature release</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-mono">Target deployment (wl_id)</label>
                <input
                  value={form.wlId}
                  onChange={(e) => setForm((f) => ({ ...f, wlId: e.target.value }))}
                  placeholder="all"
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-sm font-mono focus:outline-none focus:border-cyan-500"
                />
                <p className="text-[11px] text-slate-600 mt-1">Use "all" to push to every white-label fleet, or enter a specific wl_id.</p>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-mono">Release notes</label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="CVE-2026-XXXX patched; Nucleus encoder stabilized"
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-sm focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={publish}
                disabled={publishing}
                className="flex items-center gap-2 px-5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {publishing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {publishing ? "Publishing…" : "Publish & Push to Fleet"}
              </button>
              <button onClick={() => setShowPublish(false)} className="text-xs text-slate-500 hover:text-slate-300 transition-colors">Cancel</button>
            </div>
            {publishResult && (
              <div className={`mt-3 flex items-start gap-2 text-sm p-3 rounded-lg ${publishResult.ok ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300" : "bg-red-500/10 border border-red-500/30 text-red-300"}`}>
                {publishResult.ok ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" /> : <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />}
                {publishResult.msg}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ── Fleet stats ── */}
      <motion.div {...reveal} className="max-w-5xl mx-auto mb-8">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total Nodes", value: totalNodes, icon: Server, color: "text-slate-300" },
            { label: "Up to Date",  value: upToDate,  icon: CheckCircle2, color: "text-emerald-400" },
            { label: "Pending",     value: pending,   icon: Clock, color: "text-amber-400" },
            { label: "Failed / Rolled Back", value: failed, icon: AlertTriangle, color: "text-red-400" },
          ].map((s) => (
            <div key={s.label} className="border border-white/10 rounded-xl p-4 bg-slate-900/50">
              <div className={`flex items-center gap-2 mb-2 ${s.color}`}>
                <s.icon className="h-4 w-4" />
                <span className="text-xs font-mono text-slate-500">{s.label}</span>
              </div>
              <p className={`text-3xl font-bold ${s.color}`}>{loading ? "—" : s.value}</p>
            </div>
          ))}
        </div>

        {offlineNodes.length > 0 && (
          <div className="mt-3 flex items-center gap-2 text-xs text-orange-400 bg-orange-500/10 border border-orange-500/20 rounded-lg px-4 py-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            {offlineNodes.length} node{offlineNodes.length > 1 ? "s" : ""} haven't checked in within 20 min — may be offline or unreachable.
          </div>
        )}
      </motion.div>

      {/* ── How it works — KISS overview ── */}
      <motion.div {...reveal} className="max-w-5xl mx-auto mb-10">
        <div className="border border-white/8 rounded-xl p-5 bg-slate-900/40">
          <h3 className="text-xs font-mono uppercase tracking-widest text-slate-500 mb-4">How it works — KISS</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                step: "1",
                title: "Publish",
                color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
                body: "Hub operator clicks Publish Update. The current dist-bundle is sealed with a WUPSD-CR receipt chain (SHA-256 + HMAC). One action, no SSH.",
              },
              {
                step: "2",
                title: "Pi polls & applies",
                color: "text-violet-400 border-violet-500/30 bg-violet-500/5",
                body: "Every Pi runs update-checker.sh in the background. Every 15 min it hits /wup/check. If an update is available: download → verify SHA-256 → backup → extract → restart service.",
              },
              {
                step: "3",
                title: "Ack & verify",
                color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5",
                body: "Pi posts /wup/ack with applied / failed / rolled_back. If health check fails, Pi auto-rolls back and reports rolled_back. Hub dashboard updates in real time.",
              },
            ].map((s) => (
              <div key={s.step} className={`border rounded-xl p-4 ${s.color}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className={`text-xs font-mono font-bold`}>Step {s.step}</span>
                  <span className="font-semibold text-sm">{s.title}</span>
                </div>
                <p className="text-[12px] text-slate-400 leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 text-[11px] text-slate-600 font-mono flex flex-wrap gap-x-6 gap-y-1">
            <span>Security patches: always auto-apply</span>
            <span>System/feature: controlled by AUTO_UPDATE in .env.offline</span>
            <span>Rollback: automatic on health-check failure</span>
            <span>Disable: set DISABLE_AUTO_UPDATE=1 in start.sh env</span>
          </div>
        </div>
      </motion.div>

      {/* ── Releases ── */}
      <motion.div {...reveal} className="max-w-5xl mx-auto mb-10">
        <h2 className="text-sm font-mono uppercase tracking-widest text-slate-500 mb-4 flex items-center gap-2">
          <Package className="h-4 w-4" /> Published Releases
        </h2>
        {loading ? (
          <div className="text-slate-600 text-sm font-mono">Loading releases…</div>
        ) : releases.length === 0 ? (
          <div className="border border-dashed border-white/10 rounded-xl p-8 text-center text-slate-600 text-sm">
            No releases yet. Click <span className="text-cyan-400">Publish Update</span> to push your first build to the fleet.
          </div>
        ) : (
          <div className="space-y-3">
            {releases.map((r) => {
              const open = expandedRelease === r.id;
              const ackApplied = r.acks?.applied ?? 0;
              const ackFailed  = (r.acks?.failed ?? 0) + (r.acks?.rolled_back ?? 0);
              const ackPending = (r.acks?.pending ?? 0);
              return (
                <div key={r.id} className="border border-white/8 rounded-xl bg-slate-900/50 overflow-hidden">
                  <button
                    onClick={() => setExpandedRelease(open ? null : r.id)}
                    className="w-full flex items-center justify-between p-4 text-left hover:bg-white/3 transition-colors"
                  >
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-base font-bold text-slate-200 font-mono">v{r.version}</span>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${typeColor(r.update_type)}`}>
                        {r.update_type}
                      </span>
                      {r.wl_id !== "all" && (
                        <span className="text-[10px] font-mono text-slate-500 bg-slate-800 px-2 py-0.5 rounded">wl:{r.wl_id}</span>
                      )}
                      <span className="text-[11px] text-slate-500">{reltime(r.published_at)}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="hidden sm:flex items-center gap-3 text-xs font-mono">
                        <span className="text-emerald-400">{ackApplied} applied</span>
                        {ackPending > 0 && <span className="text-amber-400">{ackPending} pending</span>}
                        {ackFailed  > 0 && <span className="text-red-400">{ackFailed} failed</span>}
                      </div>
                      {open ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
                    </div>
                  </button>
                  {open && (
                    <div className="border-t border-white/8 px-4 pb-4 pt-3 space-y-3">
                      {r.notes && (
                        <p className="text-sm text-slate-300">{r.notes}</p>
                      )}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[11px] font-mono">
                        <div>
                          <p className="text-slate-600">Bundle SHA-256</p>
                          <p className="text-slate-400 break-all">{r.bundle_hash.slice(0, 16)}…</p>
                        </div>
                        <div>
                          <p className="text-slate-600">Size</p>
                          <p className="text-slate-400">{r.bundle_size_kb.toLocaleString()} KB</p>
                        </div>
                        <div>
                          <p className="text-slate-600">WUPSD-CR</p>
                          <p className="text-slate-400 break-all">{r.wupsd_cr.slice(0, 16)}…</p>
                        </div>
                        <div>
                          <p className="text-slate-600">Published by</p>
                          <p className="text-slate-400">{r.operator}</p>
                        </div>
                        <div>
                          <p className="text-slate-600">Release ID</p>
                          <p className="text-slate-400">{r.id}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-[11px] text-slate-500 font-mono">WUPRL-CR → WUPBM-CR → WUPDS-CR → WUPGF-CR → WUPSD-CR sealed</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* ── Node fleet table ── */}
      <motion.div {...reveal} className="max-w-5xl mx-auto mb-12">
        <h2 className="text-sm font-mono uppercase tracking-widest text-slate-500 mb-4 flex items-center gap-2">
          <Server className="h-4 w-4" /> Pi Fleet Status
        </h2>
        {loading ? (
          <div className="text-slate-600 text-sm font-mono">Loading nodes…</div>
        ) : nodes.length === 0 ? (
          <div className="border border-dashed border-white/10 rounded-xl p-8 text-center text-slate-600 text-sm">
            No Pis have checked in yet. Once update-checker.sh is running on a Pi, it will appear here within 15 min.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/8">
            <table className="w-full text-xs font-mono text-left">
              <thead>
                <tr className="border-b border-white/8 text-slate-500 text-[10px] uppercase tracking-wider">
                  <th className="px-4 py-3">Node</th>
                  <th className="px-4 py-3">Host / IP</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last check</th>
                  <th className="px-4 py-3">Last ack</th>
                  <th className="px-4 py-3">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map((n) => {
                  const stale = n.last_check_at && Date.now() - new Date(n.last_check_at).getTime() > staleMs;
                  return (
                    <tr key={n.node_id} className="border-b border-white/5 hover:bg-white/2 transition-colors">
                      <td className="px-4 py-3 text-slate-300 max-w-[180px] truncate" title={n.node_id}>
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-block h-2 w-2 rounded-full ${stale ? "bg-orange-500" : "bg-emerald-500"}`} />
                          {n.node_id.length > 20 ? `${n.node_id.slice(0, 20)}…` : n.node_id}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        <div>{n.hostname || "—"}</div>
                        <div className="text-slate-700">{n.ip_addr || "—"}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-cyan-300">{n.current_version}</span>
                        {n.target_version && n.target_version !== n.current_version && (
                          <div className="text-amber-400 text-[10px]">→ {n.target_version}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded border text-[10px] ${statusBadge(n.ack_status)}`}>
                          {n.ack_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{reltime(n.last_check_at)}</td>
                      <td className="px-4 py-3 text-slate-500">{reltime(n.last_ack_at)}</td>
                      <td className="px-4 py-3 text-slate-700" title={n.wupsd_cr ?? ""}>
                        {n.wupsd_cr ? `${n.wupsd_cr.slice(0, 8)}…` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* ── Receipt chain spec ── */}
      <motion.div {...reveal} className="max-w-5xl mx-auto mb-6">
        <div className="border border-white/6 rounded-xl p-5 bg-slate-950/40">
          <h3 className="text-xs font-mono uppercase tracking-widest text-slate-600 mb-4">
            FAM-WUP receipt chain · GP-#1683–#1692
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-500">
            {["WUPRL-CR","WUPBM-CR","WUPDS-CR","WUPNN-CR","WUPPI-CR","WUPVR-CR","WUPRD-CR","WUPAK-CR","WUPGF-CR","WUPSD-CR"].map((r, i, arr) => (
              <span key={r} className="flex items-center gap-1.5">
                <span className={r.endsWith("SD-CR") ? "text-cyan-400 font-bold" : ""}>{r}</span>
                {i < arr.length - 1 && <span className="text-slate-700">→</span>}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-slate-600 mt-2">
            WUPSD-CR = SHA-256(WUPGF-CR ∥ bundleHash ∥ releaseId ∥ nodeId) · Zero external dependency.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
