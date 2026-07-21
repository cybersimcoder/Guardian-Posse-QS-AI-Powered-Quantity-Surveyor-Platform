import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  ArrowRight, ArrowLeftRight, CheckCircle2, XCircle, AlertTriangle,
  Loader2, RefreshCw, Download, Upload, Shield, Clock, Hash, Copy,
  ChevronDown, ChevronUp, Wifi, WifiOff, Lock, Globe, Settings,
  Activity, Server, RotateCcw, Zap, Info,
} from "lucide-react";
import {
  getSpiderclawPipelineStatus,
  getSpiderclawConnections,
  testSpiderclawConnection,
  getSpiderclawPipelineLog,
  getSpiderclawPipelineConfig,
  updateSpiderclawPipelineConfig,
  pullSpiderclawPipeline,
  pushSpiderclawPipeline,
  retrySpiderclawPush,
  type SpiderclawConnectionDetail,
  type SpiderclawPipelineOpResult,
  type SpiderclawPipelineLogEntry,
  type SpiderclawPipelineConfig,
} from "@/lib/api";

// ── Latency badge ─────────────────────────────────────────────────────────────

function LatencyBadge({ ms }: { ms: number | null }) {
  if (ms === null) return <span className="text-[10px] font-mono text-muted-foreground/40">—</span>;
  const color = ms < 300 ? "text-emerald-400" : ms < 800 ? "text-amber-400" : "text-red-400";
  return <span className={`text-[10px] font-mono font-semibold ${color}`}>{ms}ms</span>;
}

// ── Status dot ────────────────────────────────────────────────────────────────

function StatusDot({ reachable }: { reachable: boolean | null }) {
  if (reachable === null) return <span className="w-2 h-2 rounded-full bg-muted-foreground/30 shrink-0" />;
  return reachable
    ? <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
    : <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />;
}

// ── Connection card ───────────────────────────────────────────────────────────

function ConnectionCard({
  id, conn, onTest, isTesting,
}: {
  id: "otcomply" | "gpcybersecurity";
  conn: SpiderclawConnectionDetail;
  onTest: () => void;
  isTesting: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const isInbound  = id === "otcomply";
  const accent     = isInbound ? "sky" : "violet";
  const accentMap  = {
    sky:    { border: "border-sky-500/30",    bg: "bg-sky-500/8",    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",    btn: "border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20" },
    violet: { border: "border-violet-500/30", bg: "bg-violet-500/8", badge: "bg-violet-500/15 text-violet-300 border-violet-500/30", btn: "border-violet-500/30 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20" },
  };
  const ac = accentMap[accent];

  const endpoint = conn.intake_endpoint ?? conn.push_endpoint ?? conn.health_endpoint;

  function copyText(text: string, key: string) {
    navigator.clipboard.writeText(text).then(() => { setCopied(key); setTimeout(() => setCopied(null), 1500); });
  }

  const statusLabel = conn.reachable === null ? "Untested" : conn.reachable ? "Online" : "Unreachable";
  const statusColor = conn.reachable === null ? "text-muted-foreground/50" : conn.reachable ? "text-emerald-400" : "text-red-400";

  return (
    <div className={`rounded-xl border ${ac.border} ${ac.bg} overflow-hidden`}>
      {/* Header */}
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-widest ${ac.badge}`}>
              {conn.role}
            </div>
            <div className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
              conn.reachable === null ? "border-muted-foreground/20 text-muted-foreground/40"
              : conn.reachable ? "border-emerald-500/30 text-emerald-400 bg-emerald-500/5"
              : "border-red-500/30 text-red-400 bg-red-500/5"
            }`}>
              {statusLabel}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusDot reachable={conn.reachable} />
            <LatencyBadge ms={conn.latencyMs} />
          </div>
        </div>

        {/* Domain + icon */}
        <div className="flex items-center gap-2 mb-1">
          {isInbound
            ? <Download className="w-4 h-4 text-sky-400 shrink-0" />
            : <Upload className="w-4 h-4 text-violet-400 shrink-0" />
          }
          <span className="text-sm font-bold">{isInbound ? "otcomply.com" : "gpcybersecurity.com"}</span>
        </div>
        <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-3">{conn.description}</p>

        {/* Endpoint row */}
        <div className="flex items-center gap-1.5 bg-background/50 border border-border/40 rounded px-2.5 py-1.5 mb-3">
          <Lock className="w-3 h-3 text-emerald-400/60 shrink-0" />
          <code className="flex-1 text-[10px] font-mono text-muted-foreground/70 truncate">{endpoint}</code>
          <button onClick={() => copyText(endpoint, "ep")} className="text-muted-foreground/30 hover:text-muted-foreground/70 transition-colors">
            <Copy className="w-3 h-3" />
          </button>
          {copied === "ep" && <span className="text-[9px] text-emerald-400">copied</span>}
        </div>

        {/* Auth strip */}
        <div className="grid grid-cols-2 gap-2 mb-3 text-[10px]">
          <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
            <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Auth</div>
            <div className="font-medium text-muted-foreground/80 leading-tight">
              {conn.auth.relay_id_configured ? "Relay ID ✓" : "Relay ID ✗"}
              {" · "}
              {conn.auth.relay_key_configured ? "Key ✓" : "Key ✗"}
            </div>
          </div>
          <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
            <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">TLS</div>
            <div className="font-medium text-emerald-400/80">1.2+ encrypted</div>
          </div>
          <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
            <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Direction</div>
            <div className="font-medium text-muted-foreground/80">{conn.direction}</div>
          </div>
          <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
            <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Last Test</div>
            <div className="font-medium text-muted-foreground/80">
              {conn.lastTestedTs ? new Date(conn.lastTestedTs).toLocaleTimeString() : "Never"}
            </div>
          </div>
        </div>

        {/* HTTP status */}
        {conn.httpStatus !== null && (
          <div className={`flex items-center gap-2 text-[10px] font-mono mb-3 px-2 py-1 rounded border ${
            conn.httpStatus < 400 ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
            : conn.httpStatus < 500 ? "border-amber-500/20 bg-amber-500/5 text-amber-400"
            : "border-red-500/20 bg-red-500/5 text-red-400"
          }`}>
            <Activity className="w-3 h-3" />
            HTTP {conn.httpStatus}
            {conn.error && <span className="text-muted-foreground/60 ml-2 truncate">{conn.error}</span>}
          </div>
        )}

        {/* Error */}
        {conn.reachable === false && conn.error && !conn.httpStatus && (
          <div className="flex items-start gap-2 text-[10px] font-mono mb-3 px-2 py-1.5 rounded border border-red-500/20 bg-red-500/5 text-red-300/80">
            <XCircle className="w-3 h-3 shrink-0 mt-0.5" />
            <span className="break-words">{conn.error}</span>
          </div>
        )}

        {/* Test button */}
        <button
          onClick={onTest}
          disabled={isTesting}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors disabled:opacity-40 ${ac.btn}`}
        >
          {isTesting
            ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Testing…</>
            : <><Zap className="w-3.5 h-3.5" /> Test Connection</>
          }
        </button>
      </div>

      {/* Expandable technical details */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-4 py-2 border-t border-border/40 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 hover:text-muted-foreground/70 hover:bg-muted/10 transition-colors"
      >
        <Info className="w-3 h-3" />
        Technical Details
        {open ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
            className="overflow-hidden border-t border-border/30"
          >
            <div className="px-4 py-3 space-y-2 text-[10px] font-mono">
              <Row label="Auth Method" value={conn.auth.method} />
              {conn.auth.additional_header && <Row label="Extra Header" value={conn.auth.additional_header} />}
              <Row label="Node Identity" value={conn.auth.node_identity} />
              <Row label="Data Format" value={conn.data_format} />
              <Row label="Health Probe" value={conn.health_endpoint} copy={() => copyText(conn.health_endpoint, "hp")} copied={copied === "hp"} />
              {conn.seal_on_receive && <Row label="Seal Mode" value={conn.seal_on_receive} />}
              {conn.delivery_guarantee && <Row label="Delivery" value={conn.delivery_guarantee} />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Row({ label, value, copy, copied }: { label: string; value: string; copy?: () => void; copied?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-muted-foreground/40 shrink-0 w-28">{label}</span>
      <span className="text-muted-foreground/70 break-words flex-1">{value}</span>
      {copy && (
        <button onClick={copy} className="text-muted-foreground/30 hover:text-muted-foreground/70 shrink-0">
          <Copy className="w-2.5 h-2.5" />
        </button>
      )}
      {copied && <span className="text-emerald-400 text-[9px] shrink-0">copied</span>}
    </div>
  );
}

// ── VPS³ flow diagram ─────────────────────────────────────────────────────────

function FlowDiagram({ otcLatency, gpcLatency }: { otcLatency: number | null; gpcLatency: number | null }) {
  return (
    <div className="glass-panel rounded-xl border border-border p-4">
      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-4">
        VPS³ Verified Pipeline Stack — Live Topology
      </div>
      <div className="flex items-center gap-2">

        {/* VPS-PT */}
        <div className="flex-1 rounded-lg border border-sky-500/30 bg-sky-500/8 p-3 text-center">
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-sky-500/30 bg-sky-500/15 text-[9px] font-mono uppercase tracking-widest text-sky-300 mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            VPS-PT
          </div>
          <div className="text-xs font-bold mb-0.5">otcomply.com</div>
          <div className="text-[10px] text-muted-foreground/60">Intake portal</div>
          <div className="mt-1.5 text-[9px] font-mono text-sky-400/60">JSON records</div>
        </div>

        {/* Arrow: Pull */}
        <div className="flex flex-col items-center gap-1 px-1 shrink-0">
          <motion.div
            animate={{ x: [0, 4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <ArrowRight className="w-5 h-5 text-sky-400/60" />
          </motion.div>
          <span className="text-[8px] font-mono uppercase text-muted-foreground/40">Pull</span>
          <LatencyBadge ms={otcLatency} />
        </div>

        {/* VPS-IN */}
        <div className="flex-1 rounded-lg border border-primary/30 bg-primary/8 p-3 text-center">
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-primary/30 bg-primary/15 text-[9px] font-mono uppercase tracking-widest text-primary mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            VPS-IN
          </div>
          <div className="text-xs font-bold mb-0.5">SpiderClaw™</div>
          <div className="text-[10px] text-muted-foreground/60">Edge seal node</div>
          <div className="mt-1.5 text-[9px] font-mono text-primary/60">SCAW · HMAC</div>
        </div>

        {/* Arrow: Push */}
        <div className="flex flex-col items-center gap-1 px-1 shrink-0">
          <motion.div
            animate={{ x: [0, 4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
          >
            <ArrowRight className="w-5 h-5 text-violet-400/60" />
          </motion.div>
          <span className="text-[8px] font-mono uppercase text-muted-foreground/40">Push</span>
          <LatencyBadge ms={gpcLatency} />
        </div>

        {/* VPS-CO */}
        <div className="flex-1 rounded-lg border border-violet-500/30 bg-violet-500/8 p-3 text-center">
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-violet-500/30 bg-violet-500/15 text-[9px] font-mono uppercase tracking-widest text-violet-300 mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            VPS-CO
          </div>
          <div className="text-xs font-bold mb-0.5">gpcybersecurity.com</div>
          <div className="text-[10px] text-muted-foreground/60">Compliance portal</div>
          <div className="mt-1.5 text-[9px] font-mono text-violet-400/60">Sealed bundle</div>
        </div>

      </div>

      {/* Protocol legend */}
      <div className="flex items-center gap-4 mt-3 pt-3 border-t border-border/30 flex-wrap">
        {[
          { label: "TLS 1.2+", color: "text-emerald-400" },
          { label: "HMAC-SHA256 relay auth", color: "text-primary" },
          { label: "SCAW anchor seal", color: "text-amber-400" },
          { label: "Receipt logged", color: "text-muted-foreground/50" },
        ].map(({ label, color }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${color.replace("text-", "bg-")}`} />
            <span className={`text-[9px] font-mono ${color}`}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Config panel ──────────────────────────────────────────────────────────────

function ConfigPanel({ config, onSave }: {
  config: SpiderclawPipelineConfig;
  onSave: (c: Partial<SpiderclawPipelineConfig>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState<SpiderclawPipelineConfig>(config);
  const [saving, setSaving] = useState(false);

  function field(key: keyof SpiderclawPipelineConfig, label: string, unit: string, min: number, max: number) {
    return (
      <div>
        <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 block mb-1">{label}</label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={min}
            max={max}
            value={local[key]}
            onChange={e => setLocal(l => ({ ...l, [key]: Number(e.target.value) }))}
            className="flex-1 bg-background/60 border border-border rounded px-2.5 py-1.5 text-sm font-mono text-foreground focus:outline-none focus:border-primary/50"
          />
          <span className="text-[10px] font-mono text-muted-foreground/40 shrink-0">{unit}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel rounded-xl border border-border overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/10 transition-colors"
      >
        <Settings className="w-4 h-4 text-muted-foreground/60" />
        <span className="text-sm font-semibold">Pipeline Configuration</span>
        <div className="flex items-center gap-3 ml-auto text-[10px] font-mono text-muted-foreground/40">
          <span>retry ×{config.retryCount}</span>
          <span>batch {config.batchSize}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
            className="overflow-hidden border-t border-border/50"
          >
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {field("pullTimeoutMs", "Pull Timeout",  "ms",  2000,  60000)}
              {field("pushTimeoutMs", "Push Timeout",  "ms",  2000,  60000)}
              {field("retryCount",    "Retry Count",   "×",   0,     5)}
              {field("retryDelayMs",  "Retry Delay",   "ms",  500,   10000)}
              {field("batchSize",     "Batch Size",    "rec", 1,     500)}
            </div>
            <div className="px-4 pb-4 flex justify-end gap-2">
              <button
                onClick={() => setLocal(config)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:bg-muted/20"
              >
                Reset
              </button>
              <button
                onClick={() => { setSaving(true); onSave(local); setTimeout(() => setSaving(false), 800); }}
                disabled={saving}
                className="px-4 py-1.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20 disabled:opacity-40"
              >
                {saving ? "Saving…" : "Save Config"}
              </button>
            </div>
            <div className="px-4 pb-3 text-[10px] font-mono text-muted-foreground/30">
              Stored at STATE_DIR/pipeline-config.json · Clamped at min/max on save
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Op result ─────────────────────────────────────────────────────────────────

function OpResult({ result, onDismiss }: { result: SpiderclawPipelineOpResult; onDismiss: () => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className={`rounded-xl border p-3.5 ${result.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5"}`}
    >
      <div className="flex items-start gap-2">
        {result.ok
          ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          : <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        }
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{result.detail}</p>
          {result.records > 0 && <p className="text-xs text-muted-foreground mt-0.5">{result.records} record(s)</p>}
        </div>
        <button onClick={onDismiss}><XCircle className="w-4 h-4 text-muted-foreground/30 hover:text-muted-foreground/60" /></button>
      </div>

      {result.receiptHmac && (
        <div className="mt-2">
          <button onClick={() => setOpen(o => !o)} className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70">
            <Hash className="w-3 h-3" />
            VPS³ Receipt
            {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          <AnimatePresence>
            {open && (
              <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                <div className="mt-1 flex items-center gap-2 bg-background/50 border border-border/40 rounded px-2.5 py-1.5">
                  <code className="flex-1 text-[10px] font-mono text-primary/70 truncate">{result.receiptHmac}</code>
                  <button onClick={() => { navigator.clipboard.writeText(result.receiptHmac); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                    <Copy className="w-3 h-3 text-muted-foreground/40 hover:text-muted-foreground/70" />
                  </button>
                  {copied && <span className="text-[9px] text-emerald-400">copied</span>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}

// ── Log row ───────────────────────────────────────────────────────────────────

function LogRow({ entry }: { entry: SpiderclawPipelineLogEntry }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border/30 last:border-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/20 transition-colors text-left"
      >
        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${entry.status === "ok" ? "bg-emerald-500/15" : "bg-red-500/15"}`}>
          {entry.status === "ok"
            ? <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            : <XCircle className="w-3 h-3 text-red-400" />
          }
        </div>
        <div className={`px-1.5 py-0.5 rounded border text-[10px] font-mono shrink-0 ${
          entry.direction === "pull" ? "border-sky-500/30 bg-sky-500/10 text-sky-300" : "border-violet-500/30 bg-violet-500/10 text-violet-300"
        }`}>
          {entry.direction === "pull" ? "↓ PULL" : "↑ PUSH"}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium truncate">{entry.source} → {entry.dest}</div>
          <div className="text-[10px] text-muted-foreground/60">
            {new Date(entry.ts).toLocaleString()} · {entry.records} rec
          </div>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
               : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-3 pb-3">
            <p className="text-xs text-muted-foreground/70 mb-2">{entry.detail}</p>
            <div className="flex items-center gap-2 bg-background/50 border border-border/40 rounded px-2 py-1.5">
              <Hash className="w-3 h-3 text-muted-foreground/40 shrink-0" />
              <code className="text-[10px] font-mono text-primary/50 truncate">{entry.receiptHmac}</code>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SpiderClawPipeline() {
  const qc = useQueryClient();
  const [pullResult, setPullResult] = useState<SpiderclawPipelineOpResult | null>(null);
  const [pushResult, setPushResult] = useState<SpiderclawPipelineOpResult | null>(null);
  const [retryResult, setRetryResult] = useState<SpiderclawPipelineOpResult | null>(null);
  const [testingTarget, setTestingTarget] = useState<"otcomply" | "gpcybersecurity" | null>(null);

  const { data: status } =
    useQuery({ queryKey: ["sc-pipeline-status"], queryFn: getSpiderclawPipelineStatus, refetchInterval: 30_000 });

  const { data: connections, refetch: refetchConns } =
    useQuery({ queryKey: ["sc-connections"], queryFn: getSpiderclawConnections, refetchInterval: 60_000 });

  const { data: logData, refetch: refetchLog } =
    useQuery({ queryKey: ["sc-pipeline-log"], queryFn: getSpiderclawPipelineLog });

  const { data: configData, refetch: refetchConfig } =
    useQuery({ queryKey: ["sc-pipeline-config"], queryFn: getSpiderclawPipelineConfig });

  const testMut = useMutation({
    mutationFn: testSpiderclawConnection,
    onMutate: (target) => setTestingTarget(target),
    onSettled: () => { setTestingTarget(null); refetchConns(); },
  });

  const configMut = useMutation({
    mutationFn: updateSpiderclawPipelineConfig,
    onSuccess: () => refetchConfig(),
  });

  const pullMut = useMutation({
    mutationFn: pullSpiderclawPipeline,
    onSuccess: (r) => { setPullResult(r); qc.invalidateQueries({ queryKey: ["sc-pipeline-status"] }); refetchLog(); },
    onError: (e: Error) => setPullResult({ ok: false, detail: e.message, records: 0, receiptHmac: "", ts: new Date().toISOString(), id: "" }),
  });

  const pushMut = useMutation({
    mutationFn: pushSpiderclawPipeline,
    onSuccess: (r) => { setPushResult(r); qc.invalidateQueries({ queryKey: ["sc-pipeline-status"] }); refetchLog(); },
    onError: (e: Error) => setPushResult({ ok: false, detail: e.message, records: 0, receiptHmac: "", ts: new Date().toISOString(), id: "" }),
  });

  const retryMut = useMutation({
    mutationFn: retrySpiderclawPush,
    onSuccess: (r) => { setRetryResult(r); qc.invalidateQueries({ queryKey: ["sc-pipeline-status"] }); refetchLog(); },
    onError: (e: Error) => setRetryResult({ ok: false, detail: e.message, records: 0, receiptHmac: "", ts: new Date().toISOString(), id: "" }),
  });

  const relayOk   = status?.relay.configured ?? false;
  const anchorOk  = status?.seals.anchor_committed ?? false;
  const keyOk     = status?.seals.key_provisioned ?? false;
  const isReady   = relayOk && anchorOk && keyOk;

  const otcConn   = connections?.otcomply;
  const gpcConn   = connections?.gpcybersecurity;

  const otcLatency = otcConn?.latencyMs ?? null;
  const gpcLatency = gpcConn?.latencyMs ?? null;

  const liveConfig = configData?.config ?? {
    pullTimeoutMs: 12000, pushTimeoutMs: 12000, retryCount: 2, retryDelayMs: 1500, batchSize: 50,
  };

  const anyBusy = pullMut.isPending || pushMut.isPending || retryMut.isPending;

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-start gap-4 mb-6">
        <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
          <ArrowLeftRight className="w-6 h-6 text-sky-400" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <h1 className="text-2xl font-display font-bold">VPS³ Data Pipeline</h1>
            <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-sky-500/30 text-sky-400 bg-sky-500/10">
              on-prem · SCAW sealed
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Production-grade sealed data routing between otcomply.com (VPS-PT intake), SpiderClaw (VPS-IN edge seal),
            and gpcybersecurity.com (VPS-CO compliance portal). Every transfer is HMAC-receipted,
            TLS-encrypted, and retry-backed.
          </p>
        </div>
      </div>

      {/* Flow diagram */}
      <div className="mb-5">
        <FlowDiagram otcLatency={otcLatency} gpcLatency={gpcLatency} />
      </div>

      {/* ── Connection Cards ─────────────────────────────────────────────────── */}
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-3">
        Endpoint Connections
      </h2>
      <div className="grid sm:grid-cols-2 gap-4 mb-5">
        {otcConn ? (
          <ConnectionCard
            id="otcomply"
            conn={otcConn}
            onTest={() => testMut.mutate("otcomply")}
            isTesting={testingTarget === "otcomply"}
          />
        ) : (
          <div className="rounded-xl border border-border p-6 flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground/40" />
          </div>
        )}
        {gpcConn ? (
          <ConnectionCard
            id="gpcybersecurity"
            conn={gpcConn}
            onTest={() => testMut.mutate("gpcybersecurity")}
            isTesting={testingTarget === "gpcybersecurity"}
          />
        ) : (
          <div className="rounded-xl border border-border p-6 flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground/40" />
          </div>
        )}
      </div>

      {/* Test both */}
      <button
        onClick={() => { testMut.mutate("otcomply"); setTimeout(() => testMut.mutate("gpcybersecurity"), 500); }}
        disabled={testingTarget !== null}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-muted/10
          text-sm font-medium hover:bg-muted/20 disabled:opacity-40 transition-colors mb-5"
      >
        {testingTarget
          ? <><Loader2 className="w-4 h-4 animate-spin" /> Testing connections…</>
          : <><Activity className="w-4 h-4" /> Test Both Connections</>
        }
      </button>

      {/* Readiness gate */}
      {!isReady && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 mb-5 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-200/80 space-y-0.5">
            {!keyOk    && <p>Node signing key not provisioned — run Phase 2 (Key Genesis) from the Ops Center.</p>}
            {!anchorOk && <p>SCAW anchor not committed — run Anchor Web from the Ops Center first.</p>}
            {!relayOk  && <p>GP_RELAY_ID not set — relay credentials required to reach gpcybersecurity.com.</p>}
          </div>
        </div>
      )}

      {/* ── Pipeline Actions ──────────────────────────────────────────────────── */}
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-3">
        Pipeline Actions
      </h2>
      <div className="grid sm:grid-cols-2 gap-4 mb-4">

        {/* Pull */}
        <div className="glass-panel rounded-xl border border-sky-500/20 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Download className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <div className="text-sm font-semibold">Pull from otcomply.com</div>
              <div className="text-[10px] font-mono text-muted-foreground/50">VPS-PT → VPS-IN</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Fetch pending intake records. Staged to queue for sealing and delivery.
          </p>
          <div className="text-[10px] font-mono text-muted-foreground/40 flex items-center gap-1.5">
            <Globe className="w-3 h-3" />otcomply.com/api/spiderclaw/intake/pending
          </div>
          <button
            onClick={() => { setPullResult(null); pullMut.mutate(); }}
            disabled={pullMut.isPending}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-sm font-medium hover:bg-sky-500/20 disabled:opacity-40 transition-colors"
          >
            {pullMut.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Pulling…</> : <><Download className="w-4 h-4" /> Pull Records</>}
          </button>
          <AnimatePresence>
            {pullResult && <OpResult result={pullResult} onDismiss={() => setPullResult(null)} />}
          </AnimatePresence>
        </div>

        {/* Push */}
        <div className="glass-panel rounded-xl border border-violet-500/20 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <Upload className="w-4 h-4 text-violet-400" />
            </div>
            <div>
              <div className="text-sm font-semibold">Push to gpcybersecurity.com</div>
              <div className="text-[10px] font-mono text-muted-foreground/50">VPS-IN → VPS-CO</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Seal queue with SCAW anchor HMAC and deliver to the Guardian Posse compliance portal.
          </p>
          <div className="text-[10px] font-mono text-muted-foreground/40 flex items-center gap-1.5">
            <Shield className="w-3 h-3" />gpcybersecurity.com/local-agent/api/relay/intake
          </div>
          <button
            onClick={() => { setPushResult(null); pushMut.mutate(); }}
            disabled={pushMut.isPending}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-violet-500/30 bg-violet-500/10 text-violet-300 text-sm font-medium hover:bg-violet-500/20 disabled:opacity-40 transition-colors"
          >
            {pushMut.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Sealing…</> : <><Upload className="w-4 h-4" /> Push &amp; Seal</>}
          </button>
          <AnimatePresence>
            {pushResult && <OpResult result={pushResult} onDismiss={() => setPushResult(null)} />}
          </AnimatePresence>
        </div>
      </div>

      {/* Full pipeline + retry row */}
      <div className="flex gap-3 mb-5">
        <button
          onClick={() => {
            setPullResult(null); setPushResult(null);
            pullMut.mutate(undefined, { onSuccess: () => pushMut.mutate() });
          }}
          disabled={anyBusy}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-sm font-medium hover:bg-primary/20 disabled:opacity-40 transition-colors"
        >
          {anyBusy ? <><Loader2 className="w-4 h-4 animate-spin" /> Running…</> : <><ArrowRight className="w-4 h-4" /> Run Full Pipeline</>}
        </button>
        <button
          onClick={() => { setRetryResult(null); retryMut.mutate(); }}
          disabled={retryMut.isPending || anyBusy}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-amber-500/25 bg-amber-500/8 text-amber-300 text-sm font-medium hover:bg-amber-500/15 disabled:opacity-40 transition-colors"
          title="Retry last push with exponential back-off"
        >
          {retryMut.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Retrying…</> : <><RotateCcw className="w-4 h-4" /> Retry Push</>}
        </button>
      </div>
      <AnimatePresence>
        {retryResult && <div className="mb-5"><OpResult result={retryResult} onDismiss={() => setRetryResult(null)} /></div>}
      </AnimatePresence>

      {/* Config panel */}
      <div className="mb-5">
        <ConfigPanel config={liveConfig} onSave={(c) => configMut.mutate(c)} />
      </div>

      {/* Status strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
        <div className={`rounded-xl border p-3 ${relayOk ? "border-emerald-500/25 bg-emerald-500/5" : "border-amber-500/25 bg-amber-500/5"}`}>
          <div className="flex items-center gap-1.5 mb-1">
            {relayOk ? <Wifi className="w-3.5 h-3.5 text-emerald-400" /> : <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Relay</span>
          </div>
          <div className={`text-sm font-semibold ${relayOk ? "text-emerald-300" : "text-amber-300"}`}>{relayOk ? "Configured" : "Not Set"}</div>
        </div>
        <div className={`rounded-xl border p-3 ${anchorOk ? "border-emerald-500/25 bg-emerald-500/5" : "border-red-500/25 bg-red-500/5"}`}>
          <div className="flex items-center gap-1.5 mb-1">
            <Lock className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Seal</span>
          </div>
          <div className={`text-sm font-semibold ${anchorOk ? "text-emerald-300" : "text-red-300"}`}>{anchorOk ? "Anchored" : "No Anchor"}</div>
        </div>
        <div className="rounded-xl border border-border p-3">
          <div className="flex items-center gap-1.5 mb-1">
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Last Pull</span>
          </div>
          {status?.lastPull ? (
            <><div className="text-sm font-semibold text-sky-300">{status.lastPull.records} rec</div>
            <div className="text-[10px] text-muted-foreground/60">{new Date(status.lastPull.ts).toLocaleTimeString()}</div></>
          ) : <div className="text-sm text-muted-foreground/40">Never</div>}
        </div>
        <div className="rounded-xl border border-border p-3">
          <div className="flex items-center gap-1.5 mb-1">
            <Upload className="w-3.5 h-3.5 text-violet-400" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Last Push</span>
          </div>
          {status?.lastPush ? (
            <><div className="text-sm font-semibold text-violet-300">{status.lastPush.records} rec</div>
            <div className="text-[10px] text-muted-foreground/60">{new Date(status.lastPush.ts).toLocaleTimeString()}</div></>
          ) : <div className="text-sm text-muted-foreground/40">Never</div>}
        </div>
      </div>

      {/* Transfer log */}
      <div className="glass-panel rounded-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground/60" />
            <span className="text-sm font-semibold">Transfer Log</span>
            {logData?.count != null && (
              <span className="text-[10px] font-mono text-muted-foreground/50">{logData.count} entries</span>
            )}
          </div>
          <button onClick={() => { refetchLog(); }} className="p-1.5 rounded-md text-muted-foreground/40 hover:text-muted-foreground hover:bg-muted/30">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        {!logData?.log?.length ? (
          <div className="px-4 py-8 text-center">
            <ArrowLeftRight className="w-8 h-8 text-muted-foreground/15 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground/40">No transfers yet — run Pull or Push to populate the log</p>
          </div>
        ) : (
          <div>{logData.log.map(e => <LogRow key={e.id} entry={e} />)}</div>
        )}
      </div>

      <p className="text-[10px] font-mono text-muted-foreground/30 mt-4 leading-relaxed">
        VPS³ = Verified Pipeline Stack. All transfers HMAC-SHA256 receipted, TLS 1.2+ encrypted,
        retry-backed with exponential back-off. Seals keyed to node hostname + timestamp —
        Guardian Posse never holds the seal key.
      </p>
    </AppLayout>
  );
}
