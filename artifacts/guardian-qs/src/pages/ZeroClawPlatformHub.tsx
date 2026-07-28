/**
 * SpiderClaw Platform Hub
 *
 * Shows all enrolled GP platforms. Each can be enrolled (gets a real
 * HMAC-keyed token), can fire a live test heartbeat to the backend,
 * and shows the receipt feed that comes back.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, Activity, Link2, X, CheckCircle2, Copy,
  Zap, Radio, Eye, RefreshCw, Terminal, GitMerge,
  PenLine, Lock, Users, TrendingUp, Sigma, Briefcase,
  AlertCircle, ChevronDown, ChevronUp,
} from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Platform {
  id:         string;
  name:       string;
  slug:       string;
  status:     "enrolled" | "active" | "idle";
  enrolledAt: string;
  lastSeen:   string | null;
  eventCount: number;
  chainHead:  string;
}

interface PlatformReceipt {
  platformId:  string;
  receiptId:   string;
  eventType:   string;
  payloadHash: string;
  chainHead:   string;
  ts:          string;
}

interface EnrollResult {
  ok:         boolean;
  platformId: string;
  name:       string;
  token:      string;
  enrolledAt: string;
  chainHead:  string;
  sdkExample: { curl: string; fetch: string };
}

// ─── Platform catalogue (matches backend seed) ────────────────────────────────

const PLATFORM_META: Record<string, {
  label: string; tagline: string; icon: React.ElementType;
  color: string; num: string; kind: "PLATFORM" | "ENGINE";
  verticals: string[];
}> = {
  "gpwriter": {
    label: "GPWriter", tagline: "AI writing assistant",
    icon: PenLine, color: "#8B5CF6", num: "01", kind: "PLATFORM",
    verticals: ["logistics", "legal"],
  },
  "authentiaad": {
    label: "AuthentiAAD", tagline: "Identity & access assurance",
    icon: Lock, color: "#00E5FF", num: "02", kind: "PLATFORM",
    verticals: ["defense", "grid"],
  },
  "talent-scout": {
    label: "Kojie Talent Scout", tagline: "AI sourcing for engineering recruiting",
    icon: Users, color: "#00C8A0", num: "03", kind: "PLATFORM",
    verticals: ["logistics"],
  },
  "discover-leads": {
    label: "Discover New Leads", tagline: "CRM & lead generation",
    icon: Briefcase, color: "#F59E0B", num: "04", kind: "PLATFORM",
    verticals: ["logistics"],
  },
  "velocity-capital": {
    label: "Velocity Capital Growth", tagline: "Stock & crypto trading tools",
    icon: TrendingUp, color: "#F59E0B", num: "05", kind: "PLATFORM",
    verticals: ["logistics", "defense"],
  },
  "sovereign144": {
    label: "Sovereign144", tagline: "The verification math engine",
    icon: Sigma, color: "#A78BFA", num: "06", kind: "ENGINE",
    verticals: ["defense", "legal", "space"],
  },
};

const EVENT_TYPES = [
  "api_call", "auth_decision", "document_processed",
  "search_query", "report_generated", "user_action",
  "compliance_check", "receipt_requested",
];

// ─── SDK Snippet Modal ─────────────────────────────────────────────────────────

function SdkModal({ result, onClose }: { result: EnrollResult; onClose: () => void }) {
  const [tab, setTab] = useState<"curl" | "fetch">("curl");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  function copySnippet() {
    const text = tab === "curl" ? result.sdkExample.curl : result.sdkExample.fetch;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.25 }}
        className="relative z-10 w-full max-w-2xl rounded-2xl border border-emerald-400/20 bg-[#03101e] shadow-[0_40px_120px_-20px_rgba(0,200,160,0.2)]"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-border/40">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-emerald-400">
                ENROLLED · TOKEN ISSUED · SpiderClaw Active
              </span>
            </div>
            <h2 className="text-lg font-bold text-foreground">{result.name} — SDK Integration</h2>
            <p className="text-xs text-foreground/50 mt-0.5 font-mono">
              Platform token: <span className="text-emerald-400">{result.token.slice(0, 8)}…{result.token.slice(-6)}</span>
              {" "}· Chain head: <span className="text-cyan-400">{result.chainHead}</span>
            </p>
          </div>
          <button onClick={onClose} className="shrink-0 rounded-lg border border-border/50 p-2 text-foreground/50 hover:text-foreground transition-all">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* How it works */}
          <div className="rounded-xl border border-border/30 bg-white/2 p-4 space-y-2 text-xs text-foreground/60 leading-relaxed">
            <div className="font-mono font-bold text-foreground/70 text-[10px] uppercase tracking-widest mb-2">How SpiderClaw Remote PCM Works</div>
            {[
              "Your platform POSTs any event to /zeroclaw/platforms/heartbeat with your token.",
              "SpiderClaw validates the token, hashes the payload, and mints a PCM receipt.",
              "The receipt is chained to your platform's head — tamper-evident, immutable.",
              "Every receipt appears in this hub and in the cross-platform compliance feed.",
            ].map((s, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="text-emerald-400 font-mono shrink-0">{i + 1}.</span>
                {s}
              </div>
            ))}
          </div>

          {/* Tab toggle */}
          <div className="flex gap-2">
            {(["curl", "fetch"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                  tab === t
                    ? "bg-emerald-400/15 text-emerald-400 border border-emerald-400/30"
                    : "text-foreground/40 border border-transparent hover:text-foreground/60"
                }`}
              >
                <Terminal className="h-3 w-3" />
                {t === "curl" ? "cURL" : "fetch()"}
              </button>
            ))}
          </div>

          {/* Snippet */}
          <div className="relative rounded-xl border border-border/40 bg-black/40 overflow-hidden">
            <pre className="px-4 py-4 text-[11px] font-mono text-emerald-300 overflow-x-auto leading-relaxed whitespace-pre-wrap">
              {tab === "curl" ? result.sdkExample.curl : result.sdkExample.fetch}
            </pre>
            <button
              onClick={copySnippet}
              className="absolute top-2 right-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/50 bg-background/60 text-[10px] font-mono text-foreground/60 hover:text-foreground transition-all"
            >
              {copied ? <CheckCircle2 className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          {/* SpiderClaw chains that activate */}
          <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/4 p-4">
            <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 mb-3">SpiderClaw Chains Now Watching {result.name}</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "C2P-CR", color: "#00E5FF", label: "Command provenance" },
                { id: "ZTA-SR", color: "#00C8A0", label: "Zero trust access" },
                { id: "GPC-CR", color: "#00C8A0", label: "GP compliance spine" },
              ].map(c => (
                <div key={c.id} className="flex items-center gap-2 text-xs">
                  <span className="h-1.5 w-1.5 rounded-full shrink-0 animate-pulse" style={{ background: c.color }} />
                  <span>
                    <span className="font-mono font-bold" style={{ color: c.color }}>{c.id}</span>
                    <span className="text-foreground/40 ml-1 text-[10px]">{c.label}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-[#07192c] transition-all hover:opacity-90"
            style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
          >
            <ShieldCheck className="h-4 w-4" />
            Done — SpiderClaw Is Watching
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Receipt Feed Panel ────────────────────────────────────────────────────────

function ReceiptFeed({ platformId, platformName, onClose }: { platformId: string; platformName: string; onClose: () => void }) {
  const [receipts, setReceipts] = useState<PlatformReceipt[]>([]);
  const [chainHead, setChainHead] = useState("");
  const [loading, setLoading] = useState(true);
  const [firing, setFiring] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<PlatformReceipt | null>(null);
  const API_BASE = getApiBase();

  const fetchReceipts = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/api/zeroclaw/platforms/${platformId}/receipts`, { headers: apiHeaders() });
      if (!r.ok) return;
      const d = await r.json();
      setReceipts(d.receipts ?? []);
      setChainHead(d.chainHead ?? "");
    } finally {
      setLoading(false);
    }
  }, [API_BASE, platformId]);

  useEffect(() => { fetchReceipts(); }, [fetchReceipts]);

  async function fireHeartbeat() {
    setFiring(true);
    try {
      // First enroll to get token (re-enroll is idempotent)
      const enrollRes = await fetch(`${API_BASE}/api/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformId, platformName }),
        credentials: "include",
      });
      const enrolled = await enrollRes.json();
      if (!enrolled.ok) return;

      const evType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
      const hbRes = await fetch(`${API_BASE}/api/zeroclaw/platforms/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformId,
          token: enrolled.token,
          eventType: evType,
          payload: { source: "hub-test", ts: Date.now() },
        }),
        credentials: "include",
      });
      const hb = await hbRes.json();
      if (hb.ok) {
        const newReceipt: PlatformReceipt = {
          platformId,
          receiptId: hb.receiptId,
          eventType: hb.eventType,
          payloadHash: hb.payloadHash,
          chainHead: hb.chainHead,
          ts: hb.ts,
        };
        setLastReceipt(newReceipt);
        setChainHead(hb.chainHead);
        setReceipts(prev => [newReceipt, ...prev.slice(0, 19)]);
      }
    } finally {
      setFiring(false);
    }
  }

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.25 }}
        className="relative z-10 w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-cyan-400/20 bg-[#03101e] shadow-[0_40px_120px_-20px_rgba(0,229,255,0.15)]"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-border/40 sticky top-0 bg-[#03101e] z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-cyan-400">
                PCM Receipt Feed · ZCP Chain
              </span>
            </div>
            <h2 className="text-lg font-bold text-foreground">{platformName}</h2>
            {chainHead && (
              <p className="text-[10px] font-mono text-foreground/40 mt-0.5">
                Chain head: <span className="text-cyan-400">{chainHead}</span>
              </p>
            )}
          </div>
          <button onClick={onClose} className="shrink-0 rounded-lg border border-border/50 p-2 text-foreground/50 hover:text-foreground transition-all">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* Test heartbeat */}
          <div className="flex items-center gap-3">
            <button
              onClick={fireHeartbeat}
              disabled={firing}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-400/30 bg-emerald-400/8 text-sm font-mono font-bold text-emerald-400 hover:bg-emerald-400/15 disabled:opacity-50 transition-all"
            >
              {firing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              {firing ? "Firing…" : "Fire Test Heartbeat"}
            </button>
            <span className="text-[10px] text-foreground/35 font-mono">
              POSTs a live event → backend mints receipt → appears below
            </span>
          </div>

          {/* Last receipt highlight */}
          <AnimatePresence>
            {lastReceipt && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-emerald-400/30 bg-emerald-400/8 p-4"
              >
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-mono font-bold text-emerald-400">Receipt Issued — Confirmed by Backend</span>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[10px] font-mono">
                  <span className="text-foreground/40">Receipt ID</span>
                  <span className="text-foreground/75">{lastReceipt.receiptId}</span>
                  <span className="text-foreground/40">Event Type</span>
                  <span className="text-emerald-400">{lastReceipt.eventType}</span>
                  <span className="text-foreground/40">Payload Hash</span>
                  <span className="text-foreground/60">{lastReceipt.payloadHash.slice(0, 16)}…</span>
                  <span className="text-foreground/40">Chain Head</span>
                  <span className="text-cyan-400">{lastReceipt.chainHead}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Receipt list */}
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-foreground/35 mb-2">Receipt History</div>
            <div className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
              {loading ? (
                <div className="px-4 py-8 text-center text-sm text-foreground/30 font-mono">Loading receipts…</div>
              ) : receipts.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <AlertCircle className="h-6 w-6 text-foreground/20 mx-auto mb-2" />
                  <p className="text-sm text-foreground/30">No receipts yet — fire a test heartbeat above.</p>
                </div>
              ) : (
                <div className="divide-y divide-border/25">
                  {receipts.map((r, i) => (
                    <motion.div
                      key={r.receiptId}
                      initial={i === 0 ? { opacity: 0, backgroundColor: "rgba(0,200,160,0.1)" } : false}
                      animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                      transition={{ duration: 0.5 }}
                      className="flex items-center gap-3 px-4 py-2.5"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/60 shrink-0" />
                      <code className="text-[9px] font-mono text-emerald-400/70 w-36 shrink-0 truncate">{r.receiptId}</code>
                      <span className="text-[10px] font-mono text-cyan-400/70 w-28 shrink-0">{r.eventType}</span>
                      <code className="text-[9px] font-mono text-foreground/30 flex-1 truncate">{r.chainHead}</code>
                      <span className="text-[9px] font-mono text-foreground/25 shrink-0">
                        {new Date(r.ts).toLocaleTimeString()}
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Chain integrity note */}
          <p className="text-[10px] text-foreground/35 font-mono leading-relaxed">
            Each receipt is HMAC-chained to the previous head — tampering with any receipt breaks the chain.
            The chain head is deterministic from the receipt sequence and verifiable offline.
          </p>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Platform Card ─────────────────────────────────────────────────────────────

function PlatformCard({
  platform,
  onEnroll,
  onViewReceipts,
  enrolling,
}: {
  platform: Platform;
  onEnroll: (id: string) => void;
  onViewReceipts: (id: string) => void;
  enrolling: boolean;
}) {
  const meta = PLATFORM_META[platform.id];
  if (!meta) return null;
  const Icon = meta.icon;

  const statusColor = {
    active:   "#00C8A0",
    enrolled: "#00E5FF",
    idle:     "#6B7280",
  }[platform.status];

  const statusLabel = {
    active:   "ACTIVE · Receipting",
    enrolled: "ENROLLED",
    idle:     "NOT ENROLLED",
  }[platform.status];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="relative rounded-2xl border border-border/40 bg-card/40 p-5 flex flex-col gap-4 hover:border-border/70 transition-colors"
    >
      {/* Number badge */}
      <div className="absolute top-4 right-4 text-[10px] font-mono text-foreground/15 font-bold tracking-widest">
        {meta.kind} {meta.num}
      </div>

      {/* Header */}
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: `${meta.color}18`, border: `1px solid ${meta.color}30` }}
        >
          <Icon className="w-5 h-5" style={{ color: meta.color }} />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-foreground leading-tight">{meta.label}</h3>
          <p className="text-xs mt-0.5" style={{ color: meta.color }}>{meta.tagline}</p>
        </div>
      </div>

      {/* Status */}
      <div className="flex items-center gap-2">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            background: statusColor,
            boxShadow: platform.status === "active" ? `0 0 6px ${statusColor}` : "none",
            animation: platform.status === "active" ? "pulse 2s infinite" : "none",
          }}
        />
        <span className="text-[10px] font-mono font-bold" style={{ color: statusColor }}>
          {statusLabel}
        </span>
        {platform.eventCount > 0 && (
          <span className="text-[10px] font-mono text-foreground/35 ml-auto">
            {platform.eventCount.toLocaleString()} receipts issued
          </span>
        )}
      </div>

      {/* Chain head */}
      {platform.status !== "idle" && (
        <div className="rounded-lg border border-border/30 bg-black/20 px-3 py-2 flex items-center gap-2">
          <GitMerge className="h-3 w-3 text-foreground/30 shrink-0" />
          <code className="text-[9px] font-mono text-foreground/35 truncate">
            head: {platform.chainHead}
          </code>
        </div>
      )}

      {/* Last seen */}
      {platform.lastSeen && (
        <p className="text-[10px] text-foreground/35 font-mono">
          Last heartbeat: {new Date(platform.lastSeen).toLocaleTimeString()}
        </p>
      )}

      {/* Actions */}
      <div className="flex gap-2 mt-auto pt-1">
        <button
          onClick={() => onEnroll(platform.id)}
          disabled={enrolling}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-bold transition-all"
          style={{
            background: platform.status === "idle" ? `${meta.color}18` : "transparent",
            border: `1px solid ${meta.color}40`,
            color: meta.color,
          }}
        >
          {enrolling ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Link2 className="h-3 w-3" />}
          {platform.status === "idle" ? "Enroll" : "Re-enroll"}
        </button>
        <button
          onClick={() => onViewReceipts(platform.id)}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border/40 text-xs font-mono text-foreground/55 hover:text-foreground hover:border-border/70 transition-all"
        >
          <Eye className="h-3 w-3" />
          Receipts
        </button>
      </div>
    </motion.div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function ZeroClawPlatformHub() {
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [loading, setLoading]     = useState(true);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [sdkResult, setSdkResult] = useState<EnrollResult | null>(null);
  const [receiptPlatform, setReceiptPlatform] = useState<Platform | null>(null);
  const [showChainsInfo, setShowChainsInfo] = useState(false);

  const API_BASE = getApiBase();

  const fetchPlatforms = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/api/zeroclaw/platforms`, { headers: apiHeaders() });
      if (!r.ok) return;
      const d = await r.json();
      setPlatforms(d.platforms ?? []);
    } finally {
      setLoading(false);
    }
  }, [API_BASE]);

  useEffect(() => { fetchPlatforms(); }, [fetchPlatforms]);

  // Poll for updates every 15s
  useEffect(() => {
    const t = setInterval(fetchPlatforms, 15_000);
    return () => clearInterval(t);
  }, [fetchPlatforms]);

  async function handleEnroll(platformId: string) {
    setEnrollingId(platformId);
    try {
      const meta = PLATFORM_META[platformId];
      const r = await fetch(`${API_BASE}/api/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformId, platformName: meta?.label }),
        credentials: "include",
      });
      const d: EnrollResult = await r.json();
      if (d.ok) {
        setSdkResult(d);
        await fetchPlatforms();
      }
    } finally {
      setEnrollingId(null);
    }
  }

  const activeCount = platforms.filter(p => p.status === "active").length;
  const enrolledCount = platforms.filter(p => p.status !== "idle").length;
  const totalReceipts = platforms.reduce((s, p) => s + p.eventCount, 0);

  const reveal = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.45 } } as const;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16 px-4">

      {/* Hero */}
      <motion.div {...reveal} className="space-y-4 pt-2">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400">
            SpiderClaw™ Platform Registry · Remote PCM
          </span>
        </div>
        <h1 className="text-3xl font-black tracking-tight">
          Platform{" "}
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(90deg, #00C8A0, #00E5FF)" }}>
            Compliance Hub
          </span>
        </h1>
        <p className="text-foreground/65 max-w-2xl leading-relaxed">
          Every Guardian Posse platform enrolled here gets a HMAC-keyed token. That token lets any remote
          codebase POST events directly to SpiderClaw — which then mints a cryptographic PCM receipt, chains
          it to that platform's head, and makes it verifiable here in real time.
          <strong className="text-foreground/85"> No agent required on the remote side — just a single POST.</strong>
        </p>

        {/* Stats */}
        <div className="flex flex-wrap gap-3 pt-1">
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 text-sm font-mono">
            <Activity className="h-4 w-4 text-emerald-400" />
            <span className="text-emerald-400 font-bold">{activeCount}</span>
            <span className="text-foreground/45">active</span>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-cyan-400/20 bg-cyan-400/5 text-sm font-mono">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span className="text-cyan-400 font-bold">{enrolledCount}</span>
            <span className="text-foreground/45">enrolled</span>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-border/30 bg-white/2 text-sm font-mono">
            <Radio className="h-4 w-4 text-foreground/40" />
            <span className="text-foreground/70 font-bold">{totalReceipts.toLocaleString()}</span>
            <span className="text-foreground/35">receipts issued</span>
          </div>
          <button
            onClick={() => setShowChainsInfo(c => !c)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-border/30 text-sm font-mono text-foreground/45 hover:text-foreground/70 transition-all"
          >
            {showChainsInfo ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            Active SpiderClaw Chains
          </button>
        </div>

        {/* SpiderClaw chain pills */}
        <AnimatePresence>
          {showChainsInfo && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-xl border border-border/35 bg-white/2 divide-y divide-border/25 overflow-hidden">
                {[
                  { id: "C2P-CR", name: "Command & Control Provenance", color: "#00E5FF", desc: "Every event command sealed before execution — who sent it, when, and under what context." },
                  { id: "ZTA-SR", name: "Zero Trust Architecture", color: "#00C8A0", desc: "Continuous identity verification on every platform session — no implicit trust." },
                  { id: "GPC-CR", name: "Guardian Posse Compliance", color: "#00C8A0", desc: "The cross-platform spine — bridges all enrolled platforms into one unified receipt chain." },
                ].map(c => (
                  <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="h-1.5 w-1.5 rounded-full animate-pulse shrink-0" style={{ background: c.color, boxShadow: `0 0 5px ${c.color}` }} />
                    <code className="text-[10px] font-mono font-bold w-16 shrink-0" style={{ color: c.color }}>{c.id}</code>
                    <span className="text-sm text-foreground/75 font-medium w-48 shrink-0">{c.name}</span>
                    <span className="text-xs text-foreground/40">{c.desc}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Platform grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-border/30 bg-card/20 h-52 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {platforms.map(p => (
            <PlatformCard
              key={p.id}
              platform={p}
              onEnroll={handleEnroll}
              onViewReceipts={id => setReceiptPlatform(platforms.find(x => x.id === id) ?? null)}
              enrolling={enrollingId === p.id}
            />
          ))}
        </div>
      )}

      {/* How it works strip */}
      <motion.section {...reveal}>
        <div className="rounded-2xl border border-border/30 bg-card/20 p-5 space-y-4">
          <div className="text-[10px] font-mono uppercase tracking-widest text-foreground/35 mb-1">How Remote PCM Works</div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { step: "01", label: "Enroll", desc: "Click Enroll on any platform. Backend mints a HMAC-keyed token tied to that platform ID.", color: "#00C8A0", icon: Link2 },
              { step: "02", label: "Integrate", desc: "Drop the one-liner fetch/curl into your remote codebase. POST any event with the token.", color: "#00E5FF", icon: Terminal },
              { step: "03", label: "SpiderClaw Receipts", desc: "SpiderClaw validates the token, hashes the payload, chains the receipt to your platform head.", color: "#F59E0B", icon: ShieldCheck },
              { step: "04", label: "Verify Here", desc: "Open the Receipts panel — every event is here, in order, tamper-evident, offline-verifiable.", color: "#A78BFA", icon: Eye },
            ].map(s => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${s.color}18`, border: `1px solid ${s.color}30` }}>
                      <Icon className="h-3.5 w-3.5" style={{ color: s.color }} />
                    </div>
                    <span className="text-[9px] font-mono text-foreground/30">{s.step}</span>
                    <span className="text-sm font-bold text-foreground">{s.label}</span>
                  </div>
                  <p className="text-xs text-foreground/50 leading-relaxed">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* Modals */}
      <AnimatePresence>
        {sdkResult && <SdkModal result={sdkResult} onClose={() => setSdkResult(null)} />}
        {receiptPlatform && (
          <ReceiptFeed
            platformId={receiptPlatform.id}
            platformName={PLATFORM_META[receiptPlatform.id]?.label ?? receiptPlatform.name}
            onClose={() => setReceiptPlatform(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
