/**
 * FAM-ZEB — Zapier Evidence Inbox
 * /zapier-evidence
 *
 * Auto-collected evidence from any Zapier-connected app, mapped to
 * CMMC L2 · NIST SP 800-53 · NIST AI RMF · NERC CIP · NRC / 10 CFR
 * and linked into the Gov^rnd compliance chain.
 */
import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import {
  Zap, ShieldCheck, CheckCircle2, Clock, AlertTriangle,
  RefreshCw, ChevronDown, ChevronRight, ExternalLink,
  ArrowRight, BarChart2, Filter, Search, Network,
  FileCheck2, Brain, Activity,
} from "lucide-react";
import { getApiBase } from "@/lib/api";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ControlRef {
  framework: string;
  controlId: string;
  title: string;
  confidence: "high" | "medium" | "low";
}

interface EvidenceRecord {
  id: number;
  source: string;
  event_type: string;
  description: string;
  controls_mapped: ControlRef[];
  primary_framework: string;
  primary_control: string;
  mapping_method: string;
  crta_tag: string;
  promoted: boolean;
  status: "pending" | "promoted" | "rejected";
  created_at: string;
}

interface PostureData {
  total_events: number;
  window_days: number;
  by_framework: { framework: string; events: string; promoted_events: string }[];
  by_status: { status: string; count: string }[];
  recent_5: EvidenceRecord[];
}

interface BridgeStatus {
  bridges: Record<string, { status: string; count: number }>;
}

// ── Palette ───────────────────────────────────────────────────────────────────
const ZAP   = "#f97316"; // orange — Zapier brand signal
const PASS  = "#22c55e";
const WARN  = "#f59e0b";
const MUTED = "#64748b";

const FRAMEWORK_COLORS: Record<string, string> = {
  "CMMC":        "#6366f1",
  "NIST-800-53": "#0ea5e9",
  "NIST-AI-RMF": "#a855f7",
  "NERC-CIP":    "#f59e0b",
  "NRC":         "#ef4444",
};

const CONFIDENCE_BADGE: Record<string, string> = {
  high:   "bg-green-900/40 text-green-300 border-green-500/30",
  medium: "bg-yellow-900/40 text-yellow-300 border-yellow-500/30",
  low:    "bg-slate-800/60 text-slate-400 border-slate-600/30",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function pill(fw: string) {
  const c = FRAMEWORK_COLORS[fw] ?? "#64748b";
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold"
      style={{ background: `${c}20`, color: c, border: `1px solid ${c}40` }}
    >
      {fw}
    </span>
  );
}

function statusBadge(s: string) {
  if (s === "promoted") return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-900/40 text-green-300 border border-green-500/30">
      <CheckCircle2 className="w-2.5 h-2.5" />promoted
    </span>
  );
  if (s === "rejected") return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-900/40 text-red-300 border border-red-500/30">
      <AlertTriangle className="w-2.5 h-2.5" />rejected
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-900/40 text-orange-300 border border-orange-500/30">
      <Clock className="w-2.5 h-2.5" />pending
    </span>
  );
}

function relTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const TABS = ["Inbox", "Posture", "Bridge", "Ingest"] as const;
type Tab = typeof TABS[number];

// ── Component ─────────────────────────────────────────────────────────────────

export default function ZapierEvidenceInbox() {
  const base = getApiBase();
  const [tab, setTab]           = useState<Tab>("Inbox");
  const [records, setRecords]   = useState<EvidenceRecord[]>([]);
  const [posture, setPosture]   = useState<PostureData | null>(null);
  const [bridge, setBridge]     = useState<BridgeStatus | null>(null);
  const [loading, setLoading]   = useState(false);
  const [search, setSearch]     = useState("");
  const [filterFw, setFilterFw] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [total, setTotal]       = useState(0);
  const [promoting, setPromoting] = useState<number | null>(null);

  // Ingest form
  const [form, setForm] = useState({ source: "", event_type: "", description: "" });
  const [ingestResult, setIngestResult] = useState<null | { crta_tag: string; controls_mapped: ControlRef[]; primary_control: string }>(null);
  const [ingestLoading, setIngestLoading] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterFw) params.set("framework", filterFw);
      const r = await fetch(`${base}/zapier/evidence?${params}&limit=50`);
      const d = await r.json() as { records: EvidenceRecord[]; total: number };
      setRecords(d.records ?? []);
      setTotal(d.total ?? 0);
    } catch { /* network */ }
    setLoading(false);
  }, [base, filterFw]);

  const loadPosture = useCallback(async () => {
    try {
      const r = await fetch(`${base}/zapier/posture?days=30`);
      const d = await r.json() as PostureData;
      setPosture(d);
    } catch { /* network */ }
  }, [base]);

  const loadBridge = useCallback(async () => {
    try {
      const r = await fetch(`${base}/zapier/bridge-status`);
      const d = await r.json() as BridgeStatus;
      setBridge(d);
    } catch { /* network */ }
  }, [base]);

  useEffect(() => { void loadRecords(); void loadPosture(); void loadBridge(); }, [loadRecords, loadPosture, loadBridge]);

  const promote = async (id: number) => {
    setPromoting(id);
    await fetch(`${base}/zapier/evidence/${id}/promote`, { method: "POST" });
    setPromoting(null);
    void loadRecords();
  };

  const submitIngest = async () => {
    if (!form.source || !form.event_type) return;
    setIngestLoading(true);
    setIngestResult(null);
    try {
      const r = await fetch(`${base}/zapier/evidence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await r.json() as typeof ingestResult;
      setIngestResult(d);
      setForm({ source: "", event_type: "", description: "" });
      void loadRecords();
      void loadPosture();
    } catch { /* network */ }
    setIngestLoading(false);
  };

  const filtered = records.filter((r) =>
    search ? r.source.toLowerCase().includes(search.toLowerCase()) ||
             r.event_type.toLowerCase().includes(search.toLowerCase()) ||
             r.description.toLowerCase().includes(search.toLowerCase())
           : true
  );

  // ── Posture mini-bar ───────────────────────────────────────────────────────
  const maxEvents = posture
    ? Math.max(...posture.by_framework.map((f) => parseInt(f.events, 10)), 1)
    : 1;

  return (
    <div className="min-h-screen bg-[#0a0f1a] text-white px-4 py-8">
      <ClusterAdminReport
        pageTitle="Zapier Evidence Inbox"
        getData={() => [
          { title: "Zapier Evidence Inbox Summary", rows: [
            { label: "Evidence Records", value: (records ?? []).length },
            { label: "Total Records", value: total ?? 0 },
            { label: "Active Tab", value: tab },
            { label: "Search Filter", value: search || "none" },
            { label: "Framework Filter", value: filterFw || "all" },
            { label: "Last Ingest Result", value: ingestResult ? ingestResult.primary_control : "—" },
          ]},
        ]}
      />
      <div className="max-w-6xl mx-auto space-y-6">

        {/* ── Header ── */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="h-2 w-2 rounded-full animate-pulse" style={{ background: ZAP }} />
            <span className="text-[10px] font-mono tracking-widest uppercase" style={{ color: ZAP }}>
              FAM-ZEB · GP-#2200–#2209 · GP-NP-131
            </span>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2.5 mb-2">
                <Zap className="w-7 h-7" style={{ color: ZAP }} />
                <h1 className="text-3xl font-bold tracking-tight text-white">Zapier Evidence Inbox</h1>
              </div>
              <p className="text-base text-slate-200 font-medium max-w-xl mb-2">
                Turn every business tool event into a compliance evidence record — automatically.
              </p>
              <p className="text-sm text-slate-400 max-w-xl mb-4 leading-relaxed">
                Manual evidence collection is slow, inconsistent, and always incomplete when auditors arrive.
                This inbox connects to any Zapier-integrated tool (GitHub, Linear, Google Sheets, Jira, Slack…)
                and auto-maps every event to the right CMMC, NIST 800-53, AI RMF, NERC CIP, or NRC control —
                then CRTA-seals it. One webhook, complete audit trail.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "CMMC CA.L2-3.12.3", color: "#6366f1" },
                  { label: "NIST CA-7",          color: "#0ea5e9" },
                  { label: "NIST AI RMF GOVERN 1.1", color: "#a855f7" },
                  { label: "NERC CIP-007-R4",    color: "#f59e0b" },
                  { label: "NRC 10 CFR 73.54",   color: "#ef4444" },
                ].map(r => (
                  <span key={r.label} className="text-[10px] font-mono px-2 py-0.5 rounded border"
                    style={{ background: `${r.color}15`, color: r.color, borderColor: `${r.color}40` }}>
                    {r.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-slate-400">{total} records</span>
              <button
                onClick={() => { void loadRecords(); void loadPosture(); void loadBridge(); }}
                className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors"
              >
                <RefreshCw className={`w-4 h-4 text-slate-300 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </div>

        {/* ── KPI strip ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total Events",   sub: "auto-collected",          value: total,                                icon: <Zap className="w-4 h-4" style={{ color: ZAP }} /> },
            { label: "In CEA Vault",   sub: "promoted to compliance",  value: posture?.by_status.find((s) => s.status === "promoted")?.count ?? 0, icon: <CheckCircle2 className="w-4 h-4 text-green-400" /> },
            { label: "Pending Review", sub: "awaiting promotion",      value: posture?.by_status.find((s) => s.status === "pending")?.count ?? 0,  icon: <Clock className="w-4 h-4 text-orange-400" /> },
            { label: "Frameworks Hit", sub: "regulatory coverage",     value: posture?.by_framework.length ?? 0,   icon: <ShieldCheck className="w-4 h-4 text-indigo-400" /> },
          ].map(({ label, sub, value, icon }) => (
            <div key={label} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 flex items-center gap-3 hover:border-white/20 transition-colors">
              {icon}
              <div>
                <div className="text-xl font-bold text-white">{value}</div>
                <div className="text-xs text-slate-200 font-medium">{label}</div>
                <div className="text-[10px] text-slate-500">{sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Tabs ── */}
        <div className="flex gap-1 border-b border-white/10">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium transition-colors rounded-t-lg flex items-center gap-1.5
                ${tab === t
                  ? "border border-b-0 border-white/20 bg-white/8 text-white"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"}`}
            >
              {t === "Inbox" && <Zap className="w-3.5 h-3.5" style={{ color: ZAP }} />}
              {t === "Posture" && <BarChart2 className="w-3.5 h-3.5 text-indigo-400" />}
              {t === "Bridge" && <Network className="w-3.5 h-3.5 text-sky-400" />}
              {t === "Ingest" && <Activity className="w-3.5 h-3.5 text-orange-400" />}
              {t}
            </button>
          ))}
        </div>

        {/* ════════ INBOX TAB ════════ */}
        {tab === "Inbox" && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by source, event, description…"
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-card/30 border border-border/40 text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/40"
                />
              </div>
              <select
                value={filterFw}
                onChange={(e) => { setFilterFw(e.target.value); void loadRecords(); }}
                className="px-3 py-2 rounded-lg bg-card/30 border border-border/40 text-sm text-slate-300 focus:outline-none"
              >
                <option value="">All frameworks</option>
                {Object.keys(FRAMEWORK_COLORS).map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <div className="flex items-center gap-1 text-xs text-slate-500">
                <Filter className="w-3 h-3" />
                {filtered.length} shown
              </div>
            </div>

            {/* Evidence table */}
            {filtered.length === 0 && !loading ? (
              <div className="text-center py-16 text-slate-500">
                <Zap className="w-8 h-8 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No evidence collected yet.</p>
                <p className="text-xs mt-1">POST to <code className="text-orange-400">/api/zapier/evidence</code> from any Zapier zap, or use the Ingest tab to test.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map((rec) => (
                  <div key={rec.id} className="rounded-xl border border-border/30 bg-card/15 overflow-hidden">
                    {/* Row */}
                    <div
                      className="flex flex-wrap items-center gap-3 px-4 py-3 cursor-pointer hover:bg-card/25 transition-colors"
                      onClick={() => setExpanded(expanded === rec.id ? null : rec.id)}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {expanded === rec.id
                          ? <ChevronDown className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                          : <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm">{rec.source}</span>
                            <span className="text-slate-500 text-xs font-mono">{rec.event_type}</span>
                          </div>
                          {rec.description && (
                            <p className="text-xs text-slate-500 truncate max-w-sm">{rec.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {pill(rec.primary_framework)}
                        <span className="font-mono text-xs text-slate-400">{rec.primary_control}</span>
                        {statusBadge(rec.status)}
                        <span className="text-[10px] text-slate-600">{relTime(rec.created_at)}</span>
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {expanded === rec.id && (
                      <div className="border-t border-border/20 px-4 py-4 space-y-4 bg-card/10">
                        {/* Controls mapped */}
                        <div>
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                            Controls Auto-Mapped ({rec.controls_mapped?.length ?? 0})
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {(rec.controls_mapped ?? []).map((c, i) => (
                              <div
                                key={i}
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] ${CONFIDENCE_BADGE[c.confidence] ?? CONFIDENCE_BADGE.low}`}
                              >
                                {pill(c.framework)}
                                <span className="font-mono font-bold">{c.controlId}</span>
                                <span className="text-slate-400">{c.title}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* CRTA seal */}
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-green-400" />
                          <span className="text-[10px] text-slate-500">CRTA seal:</span>
                          <code className="text-[10px] font-mono text-green-300/70">{rec.crta_tag}</code>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {rec.status !== "promoted" && (
                            <button
                              onClick={() => promote(rec.id)}
                              disabled={promoting === rec.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold
                                bg-indigo-500/20 text-indigo-300 border border-indigo-500/30
                                hover:bg-indigo-500/30 transition-colors disabled:opacity-50"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              {promoting === rec.id ? "Promoting…" : "Promote to CEA Vault"}
                            </button>
                          )}
                          <Link href="/compliance-evidence">
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold
                              bg-card/30 text-slate-400 border border-border/30 hover:bg-card/50 transition-colors cursor-pointer">
                              <ExternalLink className="w-3 h-3" />CEA Vault
                            </span>
                          </Link>
                          <Link href="/govrnd-council">
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold
                              bg-card/30 text-slate-400 border border-border/30 hover:bg-card/50 transition-colors cursor-pointer">
                              <Brain className="w-3 h-3" />Gov^rnd Council
                            </span>
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ════════ POSTURE TAB ════════ */}
        {tab === "Posture" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Framework coverage bars */}
              <div className="rounded-xl border border-border/40 bg-card/20 p-5">
                <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-indigo-400" />
                  Evidence by Framework — last 30 days
                </h3>
                {!posture || posture.by_framework.length === 0 ? (
                  <p className="text-xs text-slate-500">No evidence collected yet.</p>
                ) : (
                  <div className="space-y-3">
                    {posture.by_framework.map((f) => {
                      const pct = (parseInt(f.events, 10) / maxEvents) * 100;
                      const c = FRAMEWORK_COLORS[f.framework] ?? MUTED;
                      return (
                        <div key={f.framework}>
                          <div className="flex justify-between text-xs mb-1">
                            <span style={{ color: c }} className="font-mono font-semibold">{f.framework}</span>
                            <span className="text-slate-500">{f.events} events · {f.promoted_events} promoted</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800">
                            <div
                              className="h-2 rounded-full transition-all"
                              style={{ width: `${pct}%`, background: c }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Status breakdown */}
              <div className="rounded-xl border border-border/40 bg-card/20 p-5">
                <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  Evidence Status Breakdown
                </h3>
                {!posture || posture.by_status.length === 0 ? (
                  <p className="text-xs text-slate-500">No data yet.</p>
                ) : (
                  <div className="space-y-2">
                    {posture.by_status.map((s) => (
                      <div key={s.status} className="flex items-center justify-between py-1.5 border-b border-border/20">
                        {statusBadge(s.status)}
                        <span className="font-bold text-sm">{s.count}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 pt-4 border-t border-border/20 space-y-1">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider">Regulation coverage</p>
                  <p className="text-[10px] text-slate-600 font-mono">CMMC CA.L2-3.12.3 · NIST AU-2 · NIST AI RMF GOVERN 1.1 · NERC CIP-007-R4 · 10 CFR 73.54</p>
                </div>
              </div>
            </div>

            {/* Recent 5 */}
            {posture?.recent_5 && posture.recent_5.length > 0 && (
              <div className="rounded-xl border border-border/40 bg-card/20 p-5">
                <h3 className="text-sm font-semibold mb-3">Most Recent Evidence</h3>
                <div className="space-y-2">
                  {posture.recent_5.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center gap-3 text-xs py-1.5 border-b border-border/15">
                      <span className="font-semibold text-slate-300 w-28 truncate">{r.source}</span>
                      <span className="text-slate-500 flex-1 truncate">{r.event_type}</span>
                      {pill(r.primary_framework)}
                      <span className="font-mono text-slate-400">{r.primary_control}</span>
                      <span className="text-slate-600">{relTime(r.created_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ════════ BRIDGE TAB ════════ */}
        {tab === "Bridge" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/40 bg-card/20 p-5">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <Network className="w-4 h-4 text-sky-400" />
                Compliance Store Bridge Status
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {bridge ? Object.entries(bridge.bridges).map(([name, b]) => (
                  <div key={name} className={`rounded-lg border p-3 ${b.status === "connected"
                    ? "border-green-500/20 bg-green-500/5"
                    : "border-red-500/20 bg-red-500/5"}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div className={`w-1.5 h-1.5 rounded-full ${b.status === "connected" ? "bg-green-400" : "bg-red-400"}`} />
                      <span className="font-mono text-xs font-semibold uppercase">{name}</span>
                    </div>
                    <div className="text-lg font-bold">{b.count}</div>
                    <div className="text-[10px] text-slate-500">records · {b.status}</div>
                  </div>
                )) : (
                  <p className="text-xs text-slate-500 col-span-3">Loading bridge status…</p>
                )}
              </div>
            </div>

            {/* Connected families quick-nav */}
            <div className="rounded-xl border border-border/40 bg-card/20 p-5">
              <h3 className="text-sm font-semibold mb-3">Connected Governance Chain</h3>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Gov^rnd Council",      path: "/govrnd-council",           color: "#a855f7" },
                  { label: "Threat Analytics",      path: "/sovereign-threat",         color: "#ef4444" },
                  { label: "Vulnerability Chain",   path: "/sovereign-vulnerability",  color: "#f59e0b" },
                  { label: "Config Management",     path: "/sovereign-config",         color: "#22c55e" },
                  { label: "CEA Evidence Vault",    path: "/compliance-evidence",      color: "#0ea5e9" },
                  { label: "CMMC Evidence Hub",     path: "/cmmc-evidence",            color: "#6366f1" },
                ].map(({ label, path, color }) => (
                  <Link key={path} href={path}>
                    <div
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
                      style={{ background: `${color}18`, color, border: `1px solid ${color}35` }}
                    >
                      {label}<ArrowRight className="w-3 h-3" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Webhook info */}
            <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-5">
              <h3 className="text-sm font-semibold text-orange-300 mb-2 flex items-center gap-2">
                <Zap className="w-4 h-4" />Zapier Inbound Webhook
              </h3>
              <p className="text-xs text-slate-400 mb-3">
                In any Zapier zap, use a Webhook action → POST to this endpoint. No API key required — just match the JSON shape.
              </p>
              <div className="rounded-lg bg-slate-900/60 border border-border/30 p-3 font-mono text-xs text-slate-300 space-y-1">
                <div><span className="text-orange-400">POST</span> /api/zapier/evidence</div>
                <div className="text-slate-600">{"{"}</div>
                <div className="pl-4 text-slate-400">  "source":     "GitHub",            <span className="text-slate-600">// Zapier app name</span></div>
                <div className="pl-4 text-slate-400">  "event_type": "push",              <span className="text-slate-600">// Zapier trigger type</span></div>
                <div className="pl-4 text-slate-400">  "description":"CVE patch merged",  <span className="text-slate-600">// free text → AI maps to controls</span></div>
                <div className="pl-4 text-slate-400">  "raw_payload": {"{}"}             <span className="text-slate-600">// full Zapier payload (stored)</span></div>
                <div className="text-slate-600">{"}"}</div>
              </div>
            </div>
          </div>
        )}

        {/* ════════ INGEST TAB ════════ */}
        {tab === "Ingest" && (
          <div className="max-w-lg space-y-4">
            <div className="rounded-xl border border-orange-500/20 bg-card/20 p-6">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-orange-400" />
                Manual Evidence Ingest
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Source (app / system)</label>
                  <input
                    value={form.source}
                    onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                    placeholder="GitHub, Linear, Jira, Google Sheets…"
                    className="w-full px-3 py-2 rounded-lg bg-card/40 border border-border/40 text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/50"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Event type</label>
                  <input
                    value={form.event_type}
                    onChange={(e) => setForm((f) => ({ ...f, event_type: e.target.value }))}
                    placeholder="push, issue.closed, config.updated, audit.log…"
                    className="w-full px-3 py-2 rounded-lg bg-card/40 border border-border/40 text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/50"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Description (AI uses this to classify controls)</label>
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    rows={3}
                    placeholder="Patched CVE-2024-1234 on production Pi fleet…"
                    className="w-full px-3 py-2 rounded-lg bg-card/40 border border-border/40 text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/50 resize-none"
                  />
                </div>
                <button
                  onClick={submitIngest}
                  disabled={ingestLoading || !form.source || !form.event_type}
                  className="w-full py-2.5 rounded-lg font-semibold text-sm transition-all
                    bg-orange-500/80 hover:bg-orange-500 text-white disabled:opacity-40"
                >
                  {ingestLoading ? "Mapping controls…" : "Ingest & Seal"}
                </button>
              </div>
            </div>

            {ingestResult && (
              <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-5 space-y-3">
                <div className="flex items-center gap-2 text-green-400 font-semibold text-sm">
                  <CheckCircle2 className="w-4 h-4" />Evidence sealed
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-green-400" />
                  <code className="text-[11px] font-mono text-green-300/70">{ingestResult.crta_tag}</code>
                </div>
                <div className="text-xs text-slate-400 font-semibold">Primary control: <span className="text-white">{ingestResult.primary_control}</span></div>
                <div className="flex flex-wrap gap-1.5">
                  {(ingestResult.controls_mapped ?? []).map((c, i) => (
                    <span key={i}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border ${CONFIDENCE_BADGE[c.confidence] ?? CONFIDENCE_BADGE.low}`}>
                      {c.controlId}
                    </span>
                  ))}
                </div>
                <button
                  onClick={() => setTab("Inbox")}
                  className="text-xs text-orange-400 hover:text-orange-300 flex items-center gap-1"
                >
                  View in Inbox <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Receipt strip ── */}
        <div className="rounded-xl border border-border/30 bg-card/10 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="font-mono text-[10px] text-slate-600">
            FAM-ZEB · GP-#2200–#2209 · GP-NP-131 (preparing) · TOTAL_INVENTIONS=1,209
          </div>
          <div className="flex gap-3">
            <Link href="/govrnd-council">
              <span className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 cursor-pointer">
                Gov^rnd Council <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
            <Link href="/sovereign-threat">
              <span className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 cursor-pointer">
                Threat Analytics <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}
