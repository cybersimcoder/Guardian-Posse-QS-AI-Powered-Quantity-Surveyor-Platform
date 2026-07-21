import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  ArrowRight, ArrowLeftRight, CheckCircle2, XCircle, AlertTriangle,
  Loader2, RefreshCw, Download, Upload, Shield, Key,
  Clock, Hash, Copy, ChevronDown, ChevronUp, Wifi, WifiOff,
  Server, Globe, Lock,
} from "lucide-react";
import {
  getSpiderclawPipelineStatus, pullSpiderclawPipeline, pushSpiderclawPipeline,
  getSpiderclawPipelineLog,
  type SpiderclawPipelineStatus, type SpiderclawPipelineOpResult, type SpiderclawPipelineLogEntry,
} from "@/lib/api";

// ── VPS³ node card ────────────────────────────────────────────────────────────

function VpsNode({
  role, name, desc, color, active,
}: {
  role: string; name: string; desc: string; color: string; active?: boolean;
}) {
  const colors: Record<string, { bg: string; border: string; badge: string; dot: string }> = {
    teal:   { bg: "bg-teal-500/8",   border: "border-teal-500/30",   badge: "bg-teal-500/15 text-teal-300 border-teal-500/30",   dot: "bg-teal-400" },
    sky:    { bg: "bg-sky-500/8",    border: "border-sky-500/30",    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",       dot: "bg-sky-400" },
    violet: { bg: "bg-violet-500/8", border: "border-violet-500/30", badge: "bg-violet-500/15 text-violet-300 border-violet-500/30", dot: "bg-violet-400" },
  };
  const c = colors[color];
  return (
    <div className={`flex-1 rounded-xl border p-4 text-center ${c.bg} ${c.border}`}>
      <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-widest mb-2 ${c.badge}`}>
        {active && <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${c.dot}`} />}
        {role}
      </div>
      <div className="text-sm font-semibold mb-0.5">{name}</div>
      <div className="text-[11px] text-muted-foreground">{desc}</div>
    </div>
  );
}

// ── Arrow connector ───────────────────────────────────────────────────────────

function PipeArrow({ active, label }: { active?: boolean; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-1">
      <ArrowRight className={`w-5 h-5 shrink-0 ${active ? "text-primary animate-pulse" : "text-border"}`} />
      <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wider">{label}</span>
    </div>
  );
}

// ── Op result card ────────────────────────────────────────────────────────────

function OpResult({
  result, onDismiss,
}: {
  result: SpiderclawPipelineOpResult;
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  function copyHmac() {
    navigator.clipboard.writeText(result.receiptHmac ?? "").then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
      className={`rounded-xl border p-4 ${
        result.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5"
      }`}
    >
      <div className="flex items-start gap-3">
        {result.ok
          ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          : <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        }
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium mb-1">{result.detail}</p>
          {result.records !== undefined && result.records > 0 && (
            <p className="text-xs text-muted-foreground">
              {result.records} record{result.records !== 1 ? "s" : ""} transferred
            </p>
          )}
        </div>
        <button onClick={onDismiss} className="text-muted-foreground/50 hover:text-muted-foreground">
          <XCircle className="w-4 h-4" />
        </button>
      </div>

      {result.receiptHmac && (
        <div className="mt-3">
          <button
            onClick={() => setOpen(o => !o)}
            className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 hover:text-muted-foreground"
          >
            <Hash className="w-3 h-3" />
            VPS³ Receipt
            {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                className="overflow-hidden"
              >
                <div className="mt-2 flex items-center gap-2 bg-background/60 border border-border/50 rounded-lg px-3 py-2">
                  <code className="flex-1 text-[10px] font-mono text-primary/80 truncate">{result.receiptHmac}</code>
                  <button onClick={copyHmac} className="text-muted-foreground/50 hover:text-muted-foreground transition-colors">
                    <Copy className="w-3 h-3" />
                  </button>
                  {copied && <span className="text-[10px] text-emerald-400">copied</span>}
                </div>
                <p className="text-[10px] text-muted-foreground/40 mt-1 font-mono">
                  HMAC-SHA256 transfer receipt · keyed to this node + timestamp
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}

// ── Log table row ─────────────────────────────────────────────────────────────

function LogRow({ entry }: { entry: SpiderclawPipelineLogEntry }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border/30 last:border-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/20 transition-colors text-left"
      >
        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
          entry.status === "ok" ? "bg-emerald-500/15" : "bg-red-500/15"
        }`}>
          {entry.status === "ok"
            ? <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            : <XCircle className="w-3 h-3 text-red-400" />
          }
        </div>

        <div className={`px-1.5 py-0.5 rounded border text-[10px] font-mono shrink-0 ${
          entry.direction === "pull"
            ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
            : "border-violet-500/30 bg-violet-500/10 text-violet-300"
        }`}>
          {entry.direction === "pull" ? "↓ PULL" : "↑ PUSH"}
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium truncate">
            {entry.source} → {entry.dest}
          </div>
          <div className="text-[10px] text-muted-foreground/60">
            {new Date(entry.ts).toLocaleString()} · {entry.records} record{entry.records !== 1 ? "s" : ""}
          </div>
        </div>

        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
               : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
            className="overflow-hidden px-3 pb-3"
          >
            <p className="text-xs text-muted-foreground/70 mb-2">{entry.detail}</p>
            <div className="flex items-center gap-2 bg-background/50 border border-border/40 rounded px-2 py-1.5">
              <Hash className="w-3 h-3 text-muted-foreground/50 shrink-0" />
              <code className="text-[10px] font-mono text-primary/60 truncate">{entry.receiptHmac}</code>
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

  const { data: status, isLoading: statusLoading, refetch: refetchStatus } =
    useQuery({ queryKey: ["sc-pipeline-status"], queryFn: getSpiderclawPipelineStatus, refetchInterval: 30_000 });

  const { data: logData, isLoading: logLoading, refetch: refetchLog } =
    useQuery({ queryKey: ["sc-pipeline-log"], queryFn: getSpiderclawPipelineLog });

  const pullMut = useMutation({
    mutationFn: pullSpiderclawPipeline,
    onSuccess: (r) => { setPullResult(r); qc.invalidateQueries({ queryKey: ["sc-pipeline-status"] }); qc.invalidateQueries({ queryKey: ["sc-pipeline-log"] }); },
    onError: (e: Error) => setPullResult({ ok: false, detail: e.message, records: 0, receiptHmac: "", ts: new Date().toISOString(), id: "" }),
  });

  const pushMut = useMutation({
    mutationFn: pushSpiderclawPipeline,
    onSuccess: (r) => { setPushResult(r); qc.invalidateQueries({ queryKey: ["sc-pipeline-status"] }); qc.invalidateQueries({ queryKey: ["sc-pipeline-log"] }); },
    onError: (e: Error) => setPushResult({ ok: false, detail: e.message, records: 0, receiptHmac: "", ts: new Date().toISOString(), id: "" }),
  });

  const relayOk      = status?.relay.configured ?? false;
  const anchorOk     = status?.seals.anchor_committed ?? false;
  const keyOk        = status?.seals.key_provisioned ?? false;
  const pipelineReady = relayOk && anchorOk && keyOk;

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
              SCAW · SCGN sealed
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Manages the sealed data flow between otcomply.com (VPS-PT intake), SpiderClaw (VPS-IN edge seal),
            and gpcybersecurity.com (VPS-CO compliance portal). Every transfer is HMAC-receipted
            and bound to the node anchor.
          </p>
        </div>
      </div>

      {/* VPS³ architecture diagram */}
      <div className="glass-panel rounded-xl border border-border p-4 mb-5">
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
          VPS³ Verified Pipeline Stack
        </div>
        <div className="flex items-stretch gap-1">
          <VpsNode role="VPS-PT" name="otcomply.com" desc="Document intake" color="sky" active />
          <PipeArrow active={pipelineReady} label="Pull" />
          <VpsNode role="VPS-IN" name="SpiderClaw™" desc="Edge seal node" color="teal" active />
          <PipeArrow active={pipelineReady} label="Push" />
          <VpsNode role="VPS-CO" name="gpcybersecurity.com" desc="Compliance portal" color="violet" active />
        </div>
      </div>

      {/* Status strip */}
      {statusLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-5">
          <Loader2 className="w-4 h-4 animate-spin" /> Checking pipeline status…
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
          {/* Relay */}
          <div className={`rounded-xl border p-3 ${relayOk ? "border-emerald-500/25 bg-emerald-500/5" : "border-amber-500/25 bg-amber-500/5"}`}>
            <div className="flex items-center gap-1.5 mb-1">
              {relayOk ? <Wifi className="w-3.5 h-3.5 text-emerald-400" /> : <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Relay</span>
            </div>
            <div className={`text-sm font-semibold ${relayOk ? "text-emerald-300" : "text-amber-300"}`}>
              {relayOk ? "Configured" : "Not Set"}
            </div>
            {status?.relay.relay_id && (
              <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5 truncate">{status.relay.relay_id}</div>
            )}
          </div>

          {/* Anchor */}
          <div className={`rounded-xl border p-3 ${anchorOk ? "border-emerald-500/25 bg-emerald-500/5" : "border-red-500/25 bg-red-500/5"}`}>
            <div className="flex items-center gap-1.5 mb-1">
              <Lock className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Seal</span>
            </div>
            <div className={`text-sm font-semibold ${anchorOk ? "text-emerald-300" : "text-red-300"}`}>
              {anchorOk ? "Anchored" : "No Anchor"}
            </div>
            <div className="text-[10px] text-muted-foreground/60 mt-0.5">SCAW-CR</div>
          </div>

          {/* Last pull */}
          <div className="rounded-xl border border-border p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Last Pull</span>
            </div>
            {status?.lastPull ? (
              <>
                <div className="text-sm font-semibold text-sky-300">{status.lastPull.records} rec</div>
                <div className="text-[10px] text-muted-foreground/60 mt-0.5">
                  {new Date(status.lastPull.ts).toLocaleTimeString()}
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground/50">Never</div>
            )}
          </div>

          {/* Last push */}
          <div className="rounded-xl border border-border p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Upload className="w-3.5 h-3.5 text-violet-400" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Last Push</span>
            </div>
            {status?.lastPush ? (
              <>
                <div className="text-sm font-semibold text-violet-300">{status.lastPush.records} rec</div>
                <div className="text-[10px] text-muted-foreground/60 mt-0.5">
                  {new Date(status.lastPush.ts).toLocaleTimeString()}
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground/50">Never</div>
            )}
          </div>
        </div>
      )}

      {/* Readiness gate */}
      {!pipelineReady && !statusLoading && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 mb-5 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-200/80 space-y-1">
            {!keyOk    && <p>Node signing key not provisioned — run Phase 2 (Key Genesis) from the Ops Center.</p>}
            {!anchorOk && <p>Anchor web not committed — run SCAW from the Ops Center before sealing pipeline transfers.</p>}
            {!relayOk  && <p>GP_RELAY_ID not configured — relay credentials required to reach gpcybersecurity.com.</p>}
          </div>
        </div>
      )}

      {/* Pipeline actions */}
      <div className="grid sm:grid-cols-2 gap-4 mb-5">

        {/* Pull from otcomply.com */}
        <div className="glass-panel rounded-xl border border-sky-500/20 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Download className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <div className="text-sm font-semibold">Pull from otcomply.com</div>
              <div className="text-[10px] font-mono text-muted-foreground/60">VPS-PT → VPS-IN</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Fetches pending compliance intake records from otcomply.com and stages them
            in the SpiderClaw queue for sealing and forwarding.
          </p>
          <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50">
            <Globe className="w-3 h-3" />
            otcomply.com/api/spiderclaw/intake/pending
          </div>
          <button
            onClick={() => { setPullResult(null); pullMut.mutate(); }}
            disabled={pullMut.isPending}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-sky-500/30 bg-sky-500/10
              text-sky-300 text-sm font-medium hover:bg-sky-500/20 disabled:opacity-40 transition-colors"
          >
            {pullMut.isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Pulling…</>
              : <><Download className="w-4 h-4" /> Pull Records</>
            }
          </button>

          <AnimatePresence>
            {pullResult && (
              <OpResult result={pullResult} onDismiss={() => setPullResult(null)} />
            )}
          </AnimatePresence>
        </div>

        {/* Push to gpcybersecurity.com */}
        <div className="glass-panel rounded-xl border border-violet-500/20 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <Upload className="w-4 h-4 text-violet-400" />
            </div>
            <div>
              <div className="text-sm font-semibold">Push to gpcybersecurity.com</div>
              <div className="text-[10px] font-mono text-muted-foreground/60">VPS-IN → VPS-CO</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Seals the staged intake queue with the SCAW anchor HMAC and delivers the
            cryptographically bound bundle to the Guardian Posse compliance portal.
          </p>
          <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50">
            <Shield className="w-3 h-3" />
            gpcybersecurity.com/local-agent/api/relay/intake
          </div>
          <button
            onClick={() => { setPushResult(null); pushMut.mutate(); }}
            disabled={pushMut.isPending}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-violet-500/30 bg-violet-500/10
              text-violet-300 text-sm font-medium hover:bg-violet-500/20 disabled:opacity-40 transition-colors"
          >
            {pushMut.isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Sealing & Pushing…</>
              : <><Upload className="w-4 h-4" /> Push &amp; Seal Records</>
            }
          </button>

          <AnimatePresence>
            {pushResult && (
              <OpResult result={pushResult} onDismiss={() => setPushResult(null)} />
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Full pipeline action — pull + push in sequence */}
      <div className="glass-panel rounded-xl border border-primary/20 p-4 mb-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center">
              <ArrowRight className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold">Run Full Pipeline</div>
              <p className="text-xs text-muted-foreground">Pull from otcomply → seal → push to gpcybersecurity in one step</p>
            </div>
          </div>
          <button
            onClick={async () => {
              setPullResult(null); setPushResult(null);
              pullMut.mutate(undefined, {
                onSuccess: () => { pushMut.mutate(); },
              });
            }}
            disabled={pullMut.isPending || pushMut.isPending}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary/15 border border-primary/30
              text-primary text-sm font-medium hover:bg-primary/25 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {(pullMut.isPending || pushMut.isPending)
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Running…</>
              : <><ArrowRight className="w-4 h-4" /> Run Full Pipeline</>
            }
          </button>
        </div>
      </div>

      {/* Transfer log */}
      <div className="glass-panel rounded-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm font-semibold">Transfer Log</span>
            {logData?.count != null && (
              <span className="text-[10px] font-mono text-muted-foreground/60">
                {logData.count} entr{logData.count !== 1 ? "ies" : "y"}
              </span>
            )}
          </div>
          <button
            onClick={() => { refetchLog(); refetchStatus(); }}
            className="p-1.5 rounded-md text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted/40 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {logLoading ? (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading transfer log…
          </div>
        ) : !logData?.log?.length ? (
          <div className="px-4 py-8 text-center">
            <ArrowLeftRight className="w-8 h-8 text-muted-foreground/20 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground/50">No transfers yet — run Pull or Push to populate the log</p>
          </div>
        ) : (
          <div>
            {logData.log.map((entry) => (
              <LogRow key={entry.id} entry={entry} />
            ))}
          </div>
        )}
      </div>

      {/* Footer note */}
      <p className="text-[10px] font-mono text-muted-foreground/40 mt-4 leading-relaxed">
        All transfers are HMAC-SHA256 receipted and bound to the SCAW anchor. Seals are single-writer and gap-detectable.
        Guardian Posse never stores your private key — the seal key is derived from the node hostname and timestamp.
      </p>
    </AppLayout>
  );
}
