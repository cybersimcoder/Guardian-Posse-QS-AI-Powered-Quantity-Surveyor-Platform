/**
 * GP Relay Live — gpcybersecurity.com endpoint dashboard
 *
 * Five live endpoints proxied through the api-server:
 *   manifest        9-endpoint registry
 *   ot-intelligence Purdue topology, IEC 62443, RTOS devices
 *   governance      govround_chain, pcm_rtos, compliance_posture, ai_containment,
 *                   incident_phase, pqc_readiness
 *   pcm-telemetry   Full Nucleus snapshot (pcm, rtos, governor, pulse, codec…)
 *   portfolio       Portfolio data
 *
 * Auth is HMAC-SHA256 (KOJIE_API_KEY) — handled server-side in relay.ts.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio, Cpu, Shield, Activity, Briefcase,
  RefreshCw, AlertCircle, CheckCircle, Clock, Wifi,
} from "lucide-react";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────
type TabId = "manifest" | "ot-intelligence" | "governance" | "pcm-telemetry" | "portfolio";

interface Tab {
  id:       TabId;
  label:    string;
  icon:     React.ReactNode;
  color:    string;
  endpoint: string;
  desc:     string;
}

const TABS: Tab[] = [
  {
    id: "manifest", label: "Manifest", icon: <Radio className="w-4 h-4" />,
    color: "#00E5FF", endpoint: "manifest",
    desc: "9-endpoint registry — all live relay capabilities exposed by gpcybersecurity.com",
  },
  {
    id: "ot-intelligence", label: "OT Intelligence", icon: <Cpu className="w-4 h-4" />,
    color: "#34D399", endpoint: "ot-intelligence",
    desc: "Purdue topology snapshot · IEC 62443 zone mapping · RTOS device inventory",
  },
  {
    id: "governance", label: "Governance", icon: <Shield className="w-4 h-4" />,
    color: "#A78BFA", endpoint: "governance",
    desc: "govround_chain · pcm_rtos · compliance_posture · ai_containment · incident_phase · pqc_readiness",
  },
  {
    id: "pcm-telemetry", label: "PCM Telemetry", icon: <Activity className="w-4 h-4" />,
    color: "#F59E0B", endpoint: "pcm-telemetry",
    desc: "Full Nucleus snapshot — pcm, rtos, governor, pulse, codec, field-server metrics",
  },
  {
    id: "portfolio", label: "Portfolio", icon: <Briefcase className="w-4 h-4" />,
    color: "#FB7185", endpoint: "portfolio",
    desc: "GP portfolio data — products, deployments, partner integrations",
  },
];

// ── Per-endpoint fetch state ───────────────────────────────────────────────────
interface EndpointState {
  data:      unknown;
  loading:   boolean;
  error:     string | null;
  fetchedAt: Date | null;
  status:    number | null;
}

const INIT: EndpointState = { data: null, loading: false, error: null, fetchedAt: null, status: null };

function useGpEndpoint(endpoint: string, active: boolean) {
  const [state, setState] = useState<EndpointState>(INIT);

  const fetch_ = useCallback(async () => {
    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const r = await fetch(`${API_BASE}relay/gp/${endpoint}`, { credentials: "include" });
      const data = await r.json();
      setState({ data, loading: false, error: r.ok ? null : `HTTP ${r.status}`, fetchedAt: new Date(), status: r.status });
    } catch (e: any) {
      setState(s => ({ ...s, loading: false, error: e?.message ?? "fetch failed", fetchedAt: new Date(), status: null }));
    }
  }, [endpoint]);

  // Fetch on mount and every 30s when tab is active
  useEffect(() => {
    if (!active) return;
    fetch_();
    const t = setInterval(fetch_, 30_000);
    return () => clearInterval(t);
  }, [active, fetch_]);

  return { ...state, refetch: fetch_ };
}

// ── JSON renderer ─────────────────────────────────────────────────────────────
function JsonBlock({ data, color }: { data: unknown; color: string }) {
  const raw = JSON.stringify(data, null, 2);
  const lines = raw.split("\n");
  return (
    <pre className="text-[11px] font-mono leading-relaxed overflow-auto max-h-[560px] p-4 rounded-xl border border-white/8"
      style={{ background: "#030d1c" }}>
      {lines.map((line, i) => {
        // Colour keys vs values lightly
        const keyMatch = line.match(/^(\s*)("[\w_-]+")(: )(.*)/);
        if (keyMatch) {
          return (
            <div key={i}>
              <span className="text-white/25">{keyMatch[1]}</span>
              <span style={{ color }}>{keyMatch[2]}</span>
              <span className="text-white/30">{keyMatch[3]}</span>
              <span className="text-white/70">{keyMatch[4]}</span>
            </div>
          );
        }
        return <div key={i} className="text-white/40">{line}</div>;
      })}
    </pre>
  );
}

// ── Governance summary cards ───────────────────────────────────────────────────
function GovernanceSummary({ data }: { data: unknown }) {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const fields = [
    { key: "govround_chain",      label: "Gov Round Chain",      color: "#A78BFA" },
    { key: "pcm_rtos",            label: "PCM^RTOS",             color: "#00E5FF" },
    { key: "compliance_posture",  label: "Compliance Posture",   color: "#34D399" },
    { key: "ai_containment",      label: "AI Containment",       color: "#F59E0B" },
    { key: "incident_phase",      label: "Incident Phase",       color: "#FB7185" },
    { key: "pqc_readiness",       label: "PQC Readiness",        color: "#6EE7B7" },
  ];
  const available = fields.filter(f => f.key in d);
  if (!available.length) return null;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
      {available.map(f => {
        const val = d[f.key];
        const display = typeof val === "object" ? JSON.stringify(val) : String(val ?? "—");
        return (
          <div key={f.key} className="rounded-xl border p-3"
            style={{ borderColor: f.color + "25", background: f.color + "08" }}>
            <div className="text-[9px] font-mono uppercase tracking-widest mb-1" style={{ color: f.color + "99" }}>
              {f.label}
            </div>
            <div className="text-[12px] font-mono font-bold truncate" style={{ color: f.color }}>
              {display.length > 28 ? display.slice(0, 28) + "…" : display}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── PCM Telemetry summary ─────────────────────────────────────────────────────
function PcmSummary({ data }: { data: unknown }) {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const sections = ["pcm", "rtos", "governor", "pulse", "codec"].filter(k => k in d);
  if (!sections.length) return null;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
      {sections.map(k => {
        const v = d[k];
        const isObj = v && typeof v === "object";
        return (
          <div key={k} className="rounded-xl border border-amber-500/20 bg-amber-500/6 p-3">
            <div className="text-[9px] font-mono uppercase tracking-widest text-amber-400/60 mb-1">{k}</div>
            <div className="text-[11px] font-mono text-amber-300/80">
              {isObj ? `{${Object.keys(v as object).length} keys}` : String(v ?? "—")}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Single endpoint panel ─────────────────────────────────────────────────────
function EndpointPanel({ tab }: { tab: Tab }) {
  const { data, loading, error, fetchedAt, status, refetch } = useGpEndpoint(tab.endpoint, true);

  return (
    <div>
      {/* status bar */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-white/30" />
          ) : error ? (
            <AlertCircle className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span className="text-[11px] font-mono text-white/40">
            {loading ? "fetching…" : error ? String(error) : `HTTP ${status ?? "—"}`}
          </span>
          {fetchedAt && (
            <span className="text-[10px] font-mono text-white/20 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {fetchedAt.toLocaleTimeString()}
            </span>
          )}
        </div>
        <button
          onClick={refetch}
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1 rounded-lg border border-white/10 hover:border-white/25 transition-colors"
          style={{ color: tab.color }}>
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* summary cards for structured endpoints */}
      {!loading && !error && !!data && tab.id === "governance" && <GovernanceSummary data={data} />}
      {!loading && !error && !!data && tab.id === "pcm-telemetry" && <PcmSummary data={data} />}

      {/* raw JSON */}
      {loading && !data && (
        <div className="flex items-center justify-center h-40 text-white/20 font-mono text-sm gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" /> Loading from gpcybersecurity.com…
        </div>
      )}
      {!loading && error && !data && (
        <div className="flex items-center justify-center h-40 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 font-mono text-sm gap-2">
          <AlertCircle className="w-4 h-4" /> {String(error)}
        </div>
      )}
      {!!data && <JsonBlock data={data} color={tab.color} />}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function GpRelayLive() {
  const [activeTab, setActiveTab] = useState<TabId>("governance");
  const tab = TABS.find(t => t.id === activeTab)!;

  useEffect(() => {
    document.title = "GP Relay Live — gpcybersecurity.com · Guardian Posse";
  }, []);

  return (
    <div className="min-h-screen" style={{ background: "#030d1c", color: "#fff" }}>

      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <div className="border-b border-white/8 px-6 py-8"
        style={{ background: "linear-gradient(135deg,rgba(0,229,255,0.06) 0%,rgba(124,58,237,0.04) 50%,transparent 100%)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest rounded-full border border-cyan-500/30 bg-cyan-500/8 px-3 py-1 text-cyan-400">
              <Wifi className="w-3 h-3 animate-pulse" />
              Live · gpcybersecurity.com
            </span>
            <span className="text-[9px] font-mono border border-white/10 px-2 py-0.5 rounded text-white/30">
              ZeroClaw HMAC-SHA256
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2">
            <span style={{ color: "#00E5FF" }}>GP Relay</span>
            <span className="text-white/80"> Live</span>
          </h1>
          <p className="text-sm text-white/40 max-w-2xl leading-relaxed">
            Five live endpoints exposed by gpcybersecurity.com — PCM^RTOS telemetry,
            OT intelligence, governance chain state, and portfolio data. Proxied
            through the api-server with HMAC authentication. Auto-refreshes every 30s.
          </p>
        </div>
      </div>

      {/* ── Tab bar ────────────────────────────────────────────────────── */}
      <div className="border-b border-white/8 px-6">
        <div className="max-w-5xl mx-auto flex gap-0.5 overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className="flex items-center gap-2 px-4 py-3.5 text-[11px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all border-b-2"
              style={{
                color:       activeTab === t.id ? t.color : "rgba(255,255,255,0.3)",
                borderColor: activeTab === t.id ? t.color : "transparent",
              }}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ────────────────────────────────────────────────────── */}
      <div className="max-w-5xl mx-auto px-6 py-6">
        {/* desc */}
        <p className="text-[11px] font-mono text-white/30 mb-5 border-l-2 pl-3" style={{ borderColor: tab.color + "50" }}>
          {tab.desc}
        </p>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}>
            <EndpointPanel tab={tab} />
          </motion.div>
        </AnimatePresence>
      </div>

    </div>
  );
}
