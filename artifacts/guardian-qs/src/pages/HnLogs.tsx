/**
 * HnLogs.tsx — Home Network Log Intelligence Dashboard
 * FAM-HNL GP-#2380–#2384
 *
 * Live log feed, threat digest, AI analysis, and Pi setup guide.
 * Connects to /hn-logs/* API routes for real-time home network intelligence.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import {
  Wifi, Shield, AlertTriangle, Zap, Terminal,
  RefreshCw, ChevronDown, ChevronUp, Activity,
  Server, Radio, Eye, Settings, Copy, CheckCircle2,
  TrendingUp, XCircle, Clock, Globe,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface LogEntry {
  id:           string;
  source_ip:    string | null;
  source_host:  string | null;
  facility:     string;
  severity:     string;
  process_name: string | null;
  message:      string;
  flags:        string[];
  threat_score: number;
  created_at:   string;
}

interface ThreatDigest {
  top_threat_sources: Array<{
    source_ip:  string | null;
    hit_count:  number;
    max_score:  number;
    flag_types: string[];
  }>;
  recent_high_score: LogEntry[];
  distribution_24h: {
    critical: string;
    high:     string;
    medium:   string;
    low:      string;
    total:    string;
  };
}

interface AnalysisResult {
  analysis:         string;
  entries_analyzed: number;
  window_minutes:   number;
  seal_tag:         string;
  generated_at:     string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const T = "#00c8a0";

function threatColor(score: number): string {
  if (score >= 80) return "text-red-400 bg-red-500/10 border-red-500/30";
  if (score >= 60) return "text-orange-400 bg-orange-500/10 border-orange-500/30";
  if (score >= 30) return "text-yellow-400 bg-yellow-500/10 border-yellow-500/30";
  return "text-slate-500 bg-slate-500/5 border-slate-500/20";
}

function severityColor(sev: string): string {
  switch (sev) {
    case "emerg": case "alert": case "crit": return "text-red-400";
    case "err":                              return "text-orange-400";
    case "warning":                          return "text-yellow-400";
    case "notice": case "info":              return "text-teal-400";
    default:                                 return "text-slate-500";
  }
}

function relativeTime(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60)   return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s/60)}m ago`;
  if (s < 86400) return `${Math.floor(s/3600)}h ago`;
  return `${Math.floor(s/86400)}d ago`;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="p-1 rounded hover:bg-white/10 transition-colors"
    >
      {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
    </button>
  );
}

function LogRow({ entry, expanded, onToggle }: { entry: LogEntry; expanded: boolean; onToggle: () => void }) {
  return (
    <div
      className={`border-b border-white/5 text-xs cursor-pointer hover:bg-white/[0.02] transition-colors ${entry.threat_score >= 60 ? "bg-red-500/[0.03]" : ""}`}
      onClick={onToggle}
    >
      <div className="flex items-center gap-3 px-3 py-2">
        <span className={`font-mono ${severityColor(entry.severity)} min-w-[60px]`}>{entry.severity}</span>
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${threatColor(entry.threat_score)}`}>
          {entry.threat_score}
        </span>
        <span className="text-slate-500 font-mono min-w-[100px]">{entry.source_ip ?? "local"}</span>
        <span className="text-slate-400 font-mono min-w-[80px] text-[10px]">{entry.process_name ?? entry.facility}</span>
        <span className="text-slate-300 truncate flex-1">{entry.message}</span>
        <span className="text-slate-600 font-mono text-[10px] shrink-0">{relativeTime(entry.created_at)}</span>
        {expanded ? <ChevronUp className="w-3 h-3 text-slate-600 shrink-0" /> : <ChevronDown className="w-3 h-3 text-slate-600 shrink-0" />}
      </div>
      {expanded && (
        <div className="px-3 pb-3 space-y-2 bg-white/[0.02] border-t border-white/5">
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-400 mt-2">
            <span><span className="text-slate-600">host:</span> {entry.source_host ?? "—"}</span>
            <span><span className="text-slate-600">facility:</span> {entry.facility}</span>
            <span><span className="text-slate-600">pid:</span> {(entry as unknown as Record<string,string>).pid ?? "—"}</span>
            <span><span className="text-slate-600">id:</span> {entry.id}</span>
          </div>
          {entry.flags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {entry.flags.map(f => (
                <span key={f} className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-300 border border-orange-500/20">{f}</span>
              ))}
            </div>
          )}
          <p className="text-[10px] text-slate-500 font-mono break-all leading-relaxed">{entry.message}</p>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

type Tab = "live" | "threats" | "analyze" | "setup";

export default function HnLogs() {
  const [activeTab, setActiveTab]       = useState<Tab>("live");
  const [entries, setEntries]           = useState<LogEntry[]>([]);
  const [expandedId, setExpandedId]     = useState<string | null>(null);
  const [paused, setPaused]             = useState(false);
  const [connState, setConnState]       = useState<"connecting" | "live" | "error">("connecting");
  const [sseCount, setSseCount]         = useState(0);
  const [digest, setDigest]             = useState<ThreatDigest | null>(null);
  const [digestLoading, setDigestLoading] = useState(false);
  const [analysis, setAnalysis]         = useState<AnalysisResult | null>(null);
  const [analyzing, setAnalyzing]       = useState(false);
  const [windowMin, setWindowMin]       = useState(60);
  const [minThreat, setMinThreat]       = useState(0);
  const [status, setStatus]             = useState<Record<string,unknown> | null>(null);
  const pausedRef = useRef(false);
  const esRef     = useRef<EventSource | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // SSE live feed
  useEffect(() => {
    const BASE = getApiBase();
    const es = new EventSource(`${BASE}/hn-logs/stream`, { withCredentials: true });
    esRef.current = es;

    es.onopen    = () => setConnState("live");
    es.onerror   = () => setConnState("error");
    es.onmessage = (ev) => {
      if (pausedRef.current) return;
      try {
        const entry: LogEntry = JSON.parse(ev.data as string);
        setEntries(prev => [entry, ...prev].slice(0, 500));
        setSseCount(c => c + 1);
      } catch { /* ignore malformed */ }
    };

    return () => { es.close(); };
  }, []);

  useEffect(() => { pausedRef.current = paused; }, [paused]);

  const loadDigest = useCallback(async () => {
    setDigestLoading(true);
    try {
      const r = await fetch(`${getApiBase()}/hn-logs/threats`, { credentials: "include" });
      if (r.ok) setDigest((await r.json() as { digest: ThreatDigest }).digest);
    } finally { setDigestLoading(false); }
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const r = await fetch(`${getApiBase()}/hn-logs/status`, { credentials: "include" });
      if (r.ok) setStatus(await r.json() as Record<string,unknown>);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    loadStatus();
    if (activeTab === "threats") loadDigest();
  }, [activeTab, loadDigest, loadStatus]);

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const r = await fetch(`${getApiBase()}/hn-logs/analyze`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ window_minutes: windowMin, min_threat: minThreat }),
      });
      if (r.ok) setAnalysis(await r.json() as AnalysisResult);
    } finally { setAnalyzing(false); }
  };

  const BASE = getApiBase();
  const ingestUrl = `${BASE.replace(/^\//, window.location.origin + "/")}/hn-logs/ingest`;

  const curlSnippet = `# Push syslog lines from your GHN Pi — add to /etc/cron.d/gp-hn-log
# Or use rsyslog omhttp module for real-time push

# One-shot test (copy a recent log line):
curl -s -X POST "${ingestUrl}" \\
  -H "Authorization: Bearer $KOJIE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '[{"message":"<35>Aug 15 10:22:01 gp-home kernel: DROP IN=eth0 SRC=192.168.1.200 DST=10.0.0.1","severity":"warning","process_name":"kernel"}]'

# rsyslog forward (append to /etc/rsyslog.conf on Pi):
# module(load="omhttp")
# action(type="omhttp" server="${BASE.replace(/^https?:\/\//, "").split("/")[0]}"
#        serverport="443" usehttps="on"
#        restpath="/hn-logs/ingest"
#        httpheaders=["Authorization: Bearer $KOJIE_API_KEY","Content-Type: text/plain"]
#        template="RSYSLOG_SyslogProtocol23Format")

# Pi-hole log push (cron, every 5 min):
tail -n 50 /var/log/pihole.log | \\
  jq -Rs '[split("\\n")[] | select(. != "") | {message: .}]' | \\
  curl -s -X POST "${ingestUrl}" \\
    -H "Authorization: Bearer $KOJIE_API_KEY" \\
    -H "Content-Type: application/json" -d @-`;

  const connBadge = connState === "live"
    ? <span className="flex items-center gap-1.5 text-[10px] font-mono text-teal-400"><span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />LIVE · {sseCount} events</span>
    : connState === "error"
    ? <span className="flex items-center gap-1.5 text-[10px] font-mono text-red-400"><span className="w-1.5 h-1.5 rounded-full bg-red-400" />ERROR</span>
    : <span className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-slate-500" />CONNECTING…</span>;

  return (
    <div className="min-h-screen bg-[#06182B] text-white">
      {/* Header */}
      <div className="border-b border-teal-500/20 bg-[#06182B]/80 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center border border-teal-500/30" style={{ background: `${T}18` }}>
              <Wifi className="w-5 h-5" style={{ color: T }} />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">Home Network Logs</h1>
              <p className="text-[10px] font-mono" style={{ color: T }}>FAM-HNL · GP-#2380–#2384 · LSOA Intelligence Layer</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {connBadge}
            {status && (
              <span className="text-[10px] font-mono text-slate-500">
                {String(status.total_entries)} entries · {String(status.unique_sources)} sources
              </span>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-6xl mx-auto px-6 pb-0 flex gap-1">
          {([
            { id: "live",     label: "Live Feed",     icon: Activity  },
            { id: "threats",  label: "Threats",        icon: AlertTriangle },
            { id: "analyze",  label: "AI Analysis",    icon: Zap       },
            { id: "setup",    label: "Pi Setup",       icon: Settings  },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                activeTab === id
                  ? "border-teal-400 text-teal-300"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6">

        {/* ── LIVE FEED ──────────────────────────────────────────────────── */}
        {activeTab === "live" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <p className="text-xs text-slate-400">{entries.length} entries buffered (latest 500)</p>
                <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={paused}
                    onChange={e => setPaused(e.target.checked)}
                    className="accent-teal-400"
                  />
                  Pause stream
                </label>
              </div>
              <button
                onClick={() => setEntries([])}
                className="text-[10px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
              >
                Clear buffer
              </button>
            </div>

            {entries.length === 0 ? (
              <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] p-16 flex flex-col items-center gap-4">
                <Radio className="w-8 h-8 text-slate-600" />
                <p className="text-sm text-slate-500 text-center">Waiting for log entries…</p>
                <p className="text-xs text-slate-600 text-center max-w-sm">
                  Push syslog entries from your GHN Pi using the <button onClick={() => setActiveTab("setup")} className="text-teal-400 underline">Setup tab</button>, or run the test curl command to send a sample event.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] overflow-hidden">
                <div className="grid grid-cols-[60px_44px_100px_80px_1fr_80px_16px] gap-3 px-3 py-2 text-[10px] font-mono text-slate-600 uppercase tracking-wider border-b border-white/5">
                  <span>Severity</span><span>Score</span><span>Source IP</span><span>Process</span><span>Message</span><span>Time</span><span />
                </div>
                <div className="max-h-[600px] overflow-y-auto" ref={bottomRef}>
                  {entries.map(e => (
                    <LogRow
                      key={e.id}
                      entry={e}
                      expanded={expandedId === e.id}
                      onToggle={() => setExpandedId(expandedId === e.id ? null : e.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── THREATS ──────────────────────────────────────────────────────── */}
        {activeTab === "threats" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">24-Hour Threat Digest</h2>
              <button
                onClick={loadDigest}
                disabled={digestLoading}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-teal-500/30 text-teal-400 hover:bg-teal-500/10 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${digestLoading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            {!digest ? (
              <div className="flex items-center justify-center h-40">
                <RefreshCw className="w-5 h-5 text-slate-600 animate-spin" />
              </div>
            ) : (
              <>
                {/* Score distribution */}
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: "Critical (≥80)", value: digest.distribution_24h.critical, color: "text-red-400 border-red-500/30 bg-red-500/5" },
                    { label: "High (60–79)",   value: digest.distribution_24h.high,     color: "text-orange-400 border-orange-500/30 bg-orange-500/5" },
                    { label: "Medium (30–59)", value: digest.distribution_24h.medium,   color: "text-yellow-400 border-yellow-500/30 bg-yellow-500/5" },
                    { label: "Low (<30)",      value: digest.distribution_24h.low,      color: "text-slate-400 border-slate-500/30 bg-slate-500/5" },
                  ].map(({ label, value, color }) => (
                    <div key={label} className={`rounded-xl border p-4 ${color}`}>
                      <p className="text-2xl font-bold font-mono">{value}</p>
                      <p className="text-[10px] text-slate-500 mt-1">{label}</p>
                    </div>
                  ))}
                </div>

                {/* Top threat sources */}
                {digest.top_threat_sources.length > 0 && (
                  <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/5">
                      <p className="text-xs font-bold text-white flex items-center gap-2"><Globe className="w-3.5 h-3.5 text-teal-400" />Top Threat Sources</p>
                    </div>
                    {digest.top_threat_sources.map((s, i) => (
                      <div key={i} className="flex items-center gap-4 px-4 py-2.5 border-b border-white/5 text-xs">
                        <span className="font-mono text-teal-400 min-w-[130px]">{s.source_ip ?? "local"}</span>
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${threatColor(s.max_score)}`}>{s.max_score}</span>
                        <span className="text-slate-500">{s.hit_count} events</span>
                        <div className="flex gap-1 flex-wrap">
                          {(s.flag_types ?? []).filter(Boolean).slice(0,4).map(f => (
                            <span key={f} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-300 border border-orange-500/20">{f}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Recent high-score entries */}
                {digest.recent_high_score.length > 0 && (
                  <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/5">
                      <p className="text-xs font-bold text-white flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5 text-orange-400" />Recent High-Severity Events</p>
                    </div>
                    {digest.recent_high_score.slice(0, 10).map(e => (
                      <div key={e.id} className="flex items-start gap-3 px-4 py-2.5 border-b border-white/5 text-xs">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${threatColor(e.threat_score)}`}>{e.threat_score}</span>
                        <span className="text-slate-500 font-mono shrink-0 min-w-[90px]">{e.source_ip ?? "local"}</span>
                        <span className="text-slate-300 truncate">{e.message}</span>
                        <span className="text-slate-600 shrink-0 font-mono text-[10px]">{relativeTime(e.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {digest.recent_high_score.length === 0 && digest.top_threat_sources.length === 0 && (
                  <div className="flex flex-col items-center gap-3 py-16 text-slate-600">
                    <Shield className="w-8 h-8" />
                    <p className="text-sm">No significant threats detected in the last 24 hours.</p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── AI ANALYSIS ───────────────────────────────────────────────────── */}
        {activeTab === "analyze" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] p-6 space-y-5">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Zap className="w-4 h-4" style={{ color: T }} />
                AI Threat Analysis
              </h2>
              <p className="text-xs text-slate-400">
                Pulls recent log entries from the selected time window, runs them through the FDA inference layer (Ollama local → OpenAI fallback), and returns a structured threat assessment.
              </p>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1.5">Analysis Window</label>
                  <select
                    value={windowMin}
                    onChange={e => setWindowMin(parseInt(e.target.value))}
                    className="w-full bg-[#06182B] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500/50"
                  >
                    <option value={15}>Last 15 minutes</option>
                    <option value={60}>Last 1 hour</option>
                    <option value={360}>Last 6 hours</option>
                    <option value={1440}>Last 24 hours</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-1.5">Min Threat Score</label>
                  <select
                    value={minThreat}
                    onChange={e => setMinThreat(parseInt(e.target.value))}
                    className="w-full bg-[#06182B] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500/50"
                  >
                    <option value={0}>All entries</option>
                    <option value={30}>Medium+ (≥30)</option>
                    <option value={60}>High+ (≥60)</option>
                    <option value={80}>Critical only (≥80)</option>
                  </select>
                </div>
              </div>

              <button
                onClick={runAnalysis}
                disabled={analyzing}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-colors disabled:opacity-50"
                style={{ background: T, color: "#06182B" }}
              >
                {analyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                {analyzing ? "Analyzing…" : "Run AI Analysis"}
              </button>
            </div>

            {analysis && (
              <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4" style={{ color: T }} />
                    <span className="text-sm font-bold text-white">Analysis Result</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-teal-400">{analysis.seal_tag}</span>
                    <span className="text-[10px] font-mono text-slate-500">{analysis.entries_analyzed} entries · {analysis.window_minutes}m window</span>
                  </div>
                </div>
                <div className="bg-[#06182B] rounded-xl p-4 border border-white/5">
                  <pre className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap font-sans">{analysis.analysis}</pre>
                </div>
                <p className="text-[10px] font-mono text-slate-600">
                  Generated {new Date(analysis.generated_at).toLocaleString()}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ── SETUP ─────────────────────────────────────────────────────────── */}
        {activeTab === "setup" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] p-6 space-y-4">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Server className="w-4 h-4" style={{ color: T }} />
                Connect Your GHN Pi
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Your GP Home Network Pi (FAM-GHN) runs firewall logs, DNS query logs, DHCP events, and VPN auth logs locally.
                Use the snippets below to push them to this dashboard. Use your <code className="text-teal-400 font-mono">KOJIE_API_KEY</code> as the bearer token.
              </p>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Ingest Endpoint</span>
                  <CopyButton text={ingestUrl} />
                </div>
                <div className="bg-[#06182B] rounded-lg p-3 border border-white/5 font-mono text-xs text-teal-300 break-all">{ingestUrl}</div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Curl / rsyslog / Pi-hole Setup</span>
                  <CopyButton text={curlSnippet} />
                </div>
                <div className="bg-[#06182B] rounded-xl p-4 border border-white/5 overflow-x-auto">
                  <pre className="text-[11px] text-slate-300 leading-relaxed">{curlSnippet}</pre>
                </div>
              </div>
            </div>

            {/* Formats accepted */}
            <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] p-6 space-y-4">
              <h3 className="text-xs font-bold text-white">Accepted Log Formats</h3>
              <div className="grid grid-cols-1 gap-3">
                {[
                  { format: "RFC 3164 (BSD Syslog)",  example: '<34>Aug 15 10:22:01 gp-home kernel: DROP IN=eth0 SRC=192.168.1.200',  badge: "text/plain or JSON .message" },
                  { format: "RFC 5424 (Structured)",   example: '<165>1 2026-08-15T10:22:01Z gp-home kernel - - - DROP IN=eth0',         badge: "text/plain or JSON .message" },
                  { format: "JSON array",              example: '[{"message":"...","severity":"warning","source_ip":"192.168.1.1"}]',       badge: "application/json" },
                  { format: "Pi-hole JSONL (via jq)", example: '[{"message":"query[A] malware.io from 192.168.1.50"}]',                   badge: "jq-piped JSON" },
                  { format: "OpenWRT JSON log",        example: '[{"msg":"firewall deny","src":"10.0.0.5","level":"warning"}]',             badge: "application/json" },
                ].map(({ format, example, badge }) => (
                  <div key={format} className="flex gap-3 bg-[#06182B] rounded-lg border border-white/5 p-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-white">{format}</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-400 border border-teal-500/20">{badge}</span>
                      </div>
                      <p className="text-[10px] font-mono text-slate-500 truncate">{example}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Threat flags reference */}
            <div className="rounded-2xl border border-teal-500/10 bg-[#0a1628] p-6 space-y-4">
              <h3 className="text-xs font-bold text-white flex items-center gap-2"><TrendingUp className="w-3.5 h-3.5 text-orange-400" />Threat Flag Reference</h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { flag: "MALWARE",      score: "88–100", trigger: "exploit, rootkit, ransomware, C2" },
                  { flag: "PORT_SCAN",    score: "78–85",  trigger: "port scan, nmap, masscan, zmap" },
                  { flag: "BRUTE_FORCE",  score: "75–82",  trigger: "brute force, credential stuffing" },
                  { flag: "AUTH_FAILURE", score: "60–75",  trigger: "authentication failure, failed password" },
                  { flag: "DOS",          score: "72–80",  trigger: "syn flood, dos, ddos, amplification" },
                  { flag: "DNS_REBIND",   score: "68–75",  trigger: "dns rebinding" },
                  { flag: "ARP_SPOOF",    score: "65–72",  trigger: "arp poison, gratuitous arp" },
                  { flag: "FIREWALL_DENY",score: "35–55",  trigger: "deny, reject, drop, block" },
                  { flag: "DHCP_ATTACK",  score: "58–65",  trigger: "dhcp starvation, discover flood" },
                  { flag: "VLAN_HOP",     score: "62–70",  trigger: "vlan hop, dot1q, double tag" },
                ].map(({ flag, score, trigger }) => (
                  <div key={flag} className="flex gap-2 items-start text-[10px] p-2 bg-[#06182B] rounded border border-white/5">
                    <span className="font-mono font-bold text-orange-300 min-w-[100px]">{flag}</span>
                    <span className="text-slate-600 font-mono">{score}</span>
                    <span className="text-slate-500">{trigger}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
