/**
 * RegUpdateFeed.tsx — Weekly Regulation Update Tracker dashboard.
 *
 * Shows live status of all tracked frameworks (NIST / ISO / FedRAMP / CMMC /
 * IEC / NERC), the event history (changes detected), and lets admins trigger
 * a manual check run.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Framework {
  id: string;
  name: string;
  category: string;
  url: string;
  lastVersion: string | null;
  lastCheckedAt: string | null;
  tracked: boolean;
}

interface RegEvent {
  id: number;
  framework_id: string;
  framework_name: string;
  change_type: "new_version" | "content_update" | "new_publication" | "baseline_set";
  previous_value: string | null;
  current_value: string;
  summary: string;
  url: string;
  detected_at: string;
  notified_at: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const CATEGORY_COLOR: Record<string, string> = {
  NIST:    "text-blue-400 border-blue-500/30 bg-blue-500/08",
  ISO:     "text-purple-400 border-purple-500/30 bg-purple-500/08",
  FedRAMP: "text-emerald-400 border-emerald-500/30 bg-emerald-500/08",
  CMMC:    "text-amber-400 border-amber-500/30 bg-amber-500/08",
  IEC:     "text-sky-400 border-sky-500/30 bg-sky-500/08",
  NERC:    "text-rose-400 border-rose-500/30 bg-rose-500/08",
};

const CHANGE_META: Record<string, { label: string; color: string }> = {
  new_version:     { label: "NEW VERSION",     color: "text-amber-300 border-amber-500/40 bg-amber-500/10" },
  content_update:  { label: "CONTENT UPDATE",  color: "text-blue-300 border-blue-500/40 bg-blue-500/10" },
  new_publication: { label: "NEW PUBLICATION", color: "text-purple-300 border-purple-500/40 bg-purple-500/10" },
  baseline_set:    { label: "BASELINE",        color: "text-slate-400 border-slate-500/30 bg-slate-500/08" },
};

function timeAgo(iso: string): string {
  const delta = (Date.now() - new Date(iso).getTime()) / 1000;
  if (delta < 3600)   return `${Math.round(delta / 60)}m ago`;
  if (delta < 86400)  return `${Math.round(delta / 3600)}h ago`;
  if (delta < 604800) return `${Math.round(delta / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

// ── Main component ────────────────────────────────────────────────────────────

export default function RegUpdateFeed() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<"frameworks" | "events">("frameworks");
  const [adminKey, setAdminKey] = useState("");
  const [runMsg, setRunMsg] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  const base = getApiBase();

  // ── Queries ───────────────────────────────────────────────────────────────

  const { data: fwData, isLoading: fwLoading } = useQuery<{ frameworks: Framework[] }>({
    queryKey: ["reg-tracker-frameworks"],
    queryFn: async () => {
      const r = await fetch(`${base}/api/reg-tracker/frameworks`, { headers: apiHeaders() });
      return r.json();
    },
    refetchInterval: 60_000,
  });

  const { data: evData, isLoading: evLoading } = useQuery<{ events: RegEvent[]; total: number }>({
    queryKey: ["reg-tracker-events"],
    queryFn: async () => {
      const r = await fetch(`${base}/api/reg-tracker/events?limit=80`, { headers: apiHeaders() });
      return r.json();
    },
    refetchInterval: 60_000,
  });

  const { data: statusData } = useQuery<{
    summary: {
      trackedFrameworks: number;
      baselineEstablished: number;
      pendingAlerts: number;
      lastRun: { ran_at: string; frameworks_checked: number; changes_found: number; email_sent: boolean } | null;
    };
  }>({
    queryKey: ["reg-tracker-status"],
    queryFn: async () => {
      const r = await fetch(`${base}/api/reg-tracker/status`, { headers: apiHeaders() });
      return r.json();
    },
    refetchInterval: 60_000,
  });

  // ── Manual run mutation ───────────────────────────────────────────────────

  const runMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${base}/api/reg-tracker/run`, {
        method: "POST",
        headers: { ...apiHeaders(), "x-admin-key": adminKey },
      });
      return r.json();
    },
    onSuccess: (data) => {
      if (!data.ok) { setRunMsg(`Error: ${data.error}`); return; }
      const s = data.summary;
      setRunMsg(
        `✅ Check complete — ${s.checked} frameworks, ${s.updated} updated, ${s.errors} errors. Email ${s.emailSent ? "sent" : "skipped"}.`,
      );
      qc.invalidateQueries({ queryKey: ["reg-tracker-frameworks"] });
      qc.invalidateQueries({ queryKey: ["reg-tracker-events"] });
      qc.invalidateQueries({ queryKey: ["reg-tracker-status"] });
    },
    onError: (err) => setRunMsg(`Request failed: ${(err as Error).message}`),
  });

  // ── Derived data ──────────────────────────────────────────────────────────

  const frameworks = fwData?.frameworks ?? [];
  const events     = evData?.events ?? [];
  const status     = statusData?.summary;

  const categories = ["ALL", ...Array.from(new Set(frameworks.map((f) => f.category))).sort()];
  const filteredFw = selectedCategory === "ALL"
    ? frameworks
    : frameworks.filter((f) => f.category === selectedCategory);

  const changeEvents   = events.filter((e) => e.change_type !== "baseline_set");
  const baselineEvents = events.filter((e) => e.change_type === "baseline_set");

  const tabs: Array<{ id: typeof activeTab; label: string; count?: number }> = [
    { id: "frameworks", label: "Tracked Frameworks", count: frameworks.length },
    { id: "events",     label: "Change History",     count: changeEvents.length },
  ];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#06192D] text-white">
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <div className="border-b border-white/08 bg-[#0A1E35]">
        <div className="max-w-6xl mx-auto px-6 py-10">
          <div className="flex items-start justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center">
                  <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                  </svg>
                </div>
                <span className="text-xs font-bold tracking-widest text-emerald-400 font-mono uppercase">
                  Guardian Posse™ · Regulation Update Tracker
                </span>
              </div>
              <h1 className="text-3xl font-bold text-white mb-2">Regulatory Change Intelligence</h1>
              <p className="text-white/50 text-sm max-w-xl">
                Automated weekly monitoring of NIST, ISO/IEC, FedRAMP, CMMC, IEC 62443, and NERC CIP.
                Detects version changes, publishes event history, and sends email digests every Monday.
              </p>
            </div>

            {/* Status KPIs */}
            <div className="hidden md:flex gap-3 flex-shrink-0">
              {[
                { label: "Frameworks",  value: status?.trackedFrameworks ?? "—",  color: "text-emerald-400" },
                { label: "Baselined",   value: status?.baselineEstablished ?? "—", color: "text-blue-400" },
                { label: "Pending Alerts", value: status?.pendingAlerts ?? 0, color: status?.pendingAlerts ? "text-amber-400" : "text-white/40" },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-white/04 border border-white/08 rounded-lg px-5 py-4 text-center min-w-[90px]">
                  <div className={`text-2xl font-bold font-mono ${color}`}>{String(value)}</div>
                  <div className="text-white/40 text-xs mt-1">{label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Last run info */}
          {status?.lastRun && (
            <div className="mt-5 flex items-center gap-3 text-xs text-white/40 font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
              Last check: {timeAgo(status.lastRun.ran_at)} ·{" "}
              {status.lastRun.frameworks_checked} frameworks ·{" "}
              {status.lastRun.changes_found} change(s) detected ·{" "}
              Email {status.lastRun.email_sent ? "sent ✓" : "skipped"}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* ── Tabs ──────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1 mb-6 border-b border-white/08">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                activeTab === t.id
                  ? "border-emerald-400 text-emerald-300"
                  : "border-transparent text-white/40 hover:text-white/70"
              }`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className="ml-2 text-xs font-mono opacity-60">{t.count}</span>
              )}
            </button>
          ))}

          {/* Category filter */}
          {activeTab === "frameworks" && (
            <div className="ml-auto flex gap-1.5 pb-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors ${
                    selectedCategory === cat
                      ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-300"
                      : "border-white/10 text-white/40 hover:text-white/70"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Frameworks tab ────────────────────────────────────────────── */}
        {activeTab === "frameworks" && (
          <div>
            {fwLoading ? (
              <div className="text-white/40 text-sm py-12 text-center">Loading frameworks…</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredFw.map((fw) => {
                  const catStyle = CATEGORY_COLOR[fw.category] ?? "text-white/60 border-white/10 bg-white/04";
                  const hasBaseline = fw.tracked && !!fw.lastVersion;
                  return (
                    <div
                      key={fw.id}
                      className="bg-white/03 border border-white/08 rounded-xl p-5 hover:border-white/14 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border ${catStyle}`}>
                              {fw.category}
                            </span>
                            {hasBaseline ? (
                              <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                                Monitoring active
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono text-amber-400/70">Awaiting baseline</span>
                            )}
                          </div>
                          <div className="font-semibold text-white/90 text-sm leading-snug">{fw.name}</div>
                          {fw.lastVersion && (
                            <div className="text-white/40 text-xs font-mono mt-1.5 truncate" title={fw.lastVersion}>
                              {fw.lastVersion.length > 70 ? fw.lastVersion.slice(0, 68) + "…" : fw.lastVersion}
                            </div>
                          )}
                        </div>
                        <a
                          href={fw.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-shrink-0 text-white/20 hover:text-emerald-400 transition-colors"
                          title="View standard"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
                          </svg>
                        </a>
                      </div>
                      {fw.lastCheckedAt && (
                        <div className="mt-3 pt-3 border-t border-white/06 text-[11px] text-white/30 font-mono">
                          Last checked {timeAgo(fw.lastCheckedAt)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Events tab ────────────────────────────────────────────────── */}
        {activeTab === "events" && (
          <div>
            {evLoading ? (
              <div className="text-white/40 text-sm py-12 text-center">Loading events…</div>
            ) : changeEvents.length === 0 ? (
              <div className="text-center py-16">
                <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-6 h-6 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                  </svg>
                </div>
                <div className="text-white/70 font-medium">No changes detected yet</div>
                <div className="text-white/30 text-sm mt-1">
                  {baselineEvents.length > 0
                    ? `${baselineEvents.length} framework(s) baselined — changes will appear here after the next weekly check.`
                    : "Run a manual check below to establish baselines."}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {changeEvents.map((ev) => {
                  const meta = CHANGE_META[ev.change_type] ?? CHANGE_META.content_update;
                  return (
                    <div key={ev.id} className="bg-white/03 border border-amber-500/15 rounded-xl p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border ${meta.color}`}>
                              {meta.label}
                            </span>
                            <span className="text-white/70 font-semibold text-sm">{ev.framework_name}</span>
                          </div>
                          <p className="text-white/60 text-sm">{ev.summary}</p>
                          {ev.previous_value && (
                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono">
                              <div className="bg-white/04 rounded px-3 py-2">
                                <div className="text-white/30 mb-1">Was</div>
                                <div className="text-white/60 truncate">{ev.previous_value}</div>
                              </div>
                              <div className="bg-emerald-500/06 border border-emerald-500/15 rounded px-3 py-2">
                                <div className="text-emerald-400/60 mb-1">Now</div>
                                <div className="text-emerald-300/80 truncate">{ev.current_value}</div>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0 text-xs text-white/30 font-mono">
                          <div>{timeAgo(ev.detected_at)}</div>
                          {ev.notified_at && (
                            <div className="text-emerald-400/50 mt-1">✓ Notified</div>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/06">
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-emerald-400/60 hover:text-emerald-400 font-mono transition-colors"
                        >
                          {ev.url}
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Admin panel — Manual Run ──────────────────────────────────── */}
        <div className="mt-10 pt-8 border-t border-white/08">
          <div className="bg-white/02 border border-white/08 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <svg className="w-4 h-4 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
              <span className="text-sm font-semibold text-white/70">Manual Check — Admin</span>
            </div>
            <p className="text-white/40 text-xs mb-4">
              Trigger an immediate check of all {(fwData?.frameworks ?? []).length} frameworks. Results are stored in the DB and an email digest is sent. Normally runs automatically every Monday 08:00 UTC.
            </p>
            <div className="flex gap-3">
              <input
                type="password"
                placeholder="Admin key"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                className="flex-1 bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/20 font-mono focus:outline-none focus:border-emerald-500/50"
              />
              <button
                onClick={() => { setRunMsg(null); runMutation.mutate(); }}
                disabled={!adminKey || runMutation.isPending}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {runMutation.isPending ? "Checking…" : "Run Now"}
              </button>
            </div>
            {runMsg && (
              <div className={`mt-3 text-xs font-mono px-3 py-2 rounded-lg border ${
                runMsg.startsWith("✅")
                  ? "text-emerald-300 border-emerald-500/30 bg-emerald-500/08"
                  : "text-red-300 border-red-500/30 bg-red-500/08"
              }`}>
                {runMsg}
              </div>
            )}
          </div>

          {/* Schedule info */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono text-white/30">
            <div className="border border-white/06 rounded-lg px-4 py-3">
              <div className="text-white/50 mb-1 font-sans font-medium text-[11px]">Schedule</div>
              Every Monday · 08:00 UTC
            </div>
            <div className="border border-white/06 rounded-lg px-4 py-3">
              <div className="text-white/50 mb-1 font-sans font-medium text-[11px]">Email digest to</div>
              REG_TRACKER_NOTIFY_EMAIL or GMAIL_EMAIL
            </div>
            <div className="border border-white/06 rounded-lg px-4 py-3">
              <div className="text-white/50 mb-1 font-sans font-medium text-[11px]">Sources</div>
              NIST CPRT API · ISO page · FedRAMP · DoD · IEC · NERC
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
