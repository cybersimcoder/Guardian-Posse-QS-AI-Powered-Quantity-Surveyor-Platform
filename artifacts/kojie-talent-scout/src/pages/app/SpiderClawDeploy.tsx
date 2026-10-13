import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  Server, Key, Brain, Rocket, Wifi, WifiOff,
  CheckCircle2, Loader2, AlertTriangle, Terminal,
  RefreshCw, Cpu, MemoryStick, Clock,
} from "lucide-react";
import { getFieldStatus, type FieldStatus } from "@/lib/api";

const PHASES = [
  { id: 1, label: "Site Lace",    icon: Wifi,    desc: "Discovering local environment and network topology" },
  { id: 2, label: "Key Provision", icon: Key,    desc: "Generating ECDSA P-256 SCGN genesis signing keys" },
  { id: 3, label: "Model Pull",    icon: Brain,  desc: "Pulling offline AI model — no internet required after" },
  { id: 4, label: "Launched",      icon: Rocket, desc: "SpiderClaw online — running fully offline" },
];

function PhaseRow({ phase, current }: { phase: typeof PHASES[0]; current: number }) {
  const done    = current > phase.id;
  const active  = current === phase.id;
  const pending = current < phase.id;
  const Icon = phase.icon;

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: phase.id * 0.08 }}
      className={`flex items-start gap-4 p-4 rounded-xl border transition-all duration-500
        ${done    ? "border-emerald-500/30 bg-emerald-500/5"  : ""}
        ${active  ? "border-teal-400/40 bg-teal-500/10 shadow-sm shadow-teal-500/10" : ""}
        ${pending ? "border-border bg-card/40 opacity-50" : ""}
      `}
    >
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors
        ${done   ? "bg-emerald-500/20 text-emerald-400" : ""}
        ${active ? "bg-teal-500/20 text-teal-400" : ""}
        ${pending ? "bg-muted text-muted-foreground" : ""}
      `}>
        {done   ? <CheckCircle2 className="w-5 h-5" /> :
         active ? <Loader2 className="w-5 h-5 animate-spin" /> :
                  <Icon className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0 pt-0.5">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${active ? "text-teal-300" : done ? "text-emerald-300" : ""}`}>
            {phase.label}
          </span>
          <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border
            ${done   ? "border-emerald-500/30 text-emerald-300" : ""}
            ${active ? "border-teal-400/30 text-teal-400" : ""}
            ${pending ? "border-border text-muted-foreground" : ""}
          `}>
            {done ? "complete" : active ? "running" : "pending"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">{phase.desc}</p>
      </div>
      <span className="text-[10px] font-mono text-muted-foreground shrink-0 pt-1">GP-#{559 + phase.id}</span>
    </motion.div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="glass-panel rounded-lg border border-border p-3">
      <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold mt-0.5">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function formatUptime(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function CopyBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className="text-xs font-mono bg-black/40 border border-border rounded-lg p-3 overflow-x-auto text-teal-300 leading-relaxed">
        {code}
      </pre>
      <button
        onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
        className="absolute top-2 right-2 text-[10px] font-mono px-2 py-1 rounded border border-border
          bg-card hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
      >
        {copied ? "copied" : "copy"}
      </button>
    </div>
  );
}

export default function SpiderClawDeploy() {
  const [status, setStatus]     = useState<FieldStatus | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [polling, setPolling]   = useState(true);
  const [lastSeen, setLastSeen] = useState<Date | null>(null);

  async function fetch() {
    try {
      const s = await getFieldStatus();
      setStatus(s);
      setError(null);
      setLastSeen(new Date());
    } catch (e: any) {
      setError(e.message ?? "Cannot reach field status endpoint");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch();
    if (!polling) return;
    const id = setInterval(fetch, 5000);
    return () => clearInterval(id);
  }, [polling]);

  const phase   = status?.phase ?? 1;
  const isOnline = status?.ok ?? false;

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
            <Server className="w-4 h-4 text-teal-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-display font-bold">Pi Deployment</h1>
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-teal-500/30 text-teal-400 bg-teal-500/10">
                SpiderClaw™
              </span>
            </div>
            <p className="text-sm text-muted-foreground">Field node — plug in, boot, done.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isOnline
            ? <span className="flex items-center gap-1.5 text-xs text-emerald-400"><Wifi className="w-3.5 h-3.5" /> Online</span>
            : <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><WifiOff className="w-3.5 h-3.5" /> Offline</span>
          }
          <button onClick={fetch} className="p-1.5 rounded border border-border hover:bg-muted transition-colors">
            <RefreshCw className={`w-3.5 h-3.5 text-muted-foreground ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_300px] gap-4">
        {/* Left — Boot phases */}
        <div className="space-y-4">

          {/* Phase progress */}
          <div className="glass-panel rounded-xl border border-border p-5">
            <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">
              Boot Sequence
            </h2>
            <div className="space-y-2">
              {PHASES.map((p) => (
                <PhaseRow key={p.id} phase={p} current={phase} />
              ))}
            </div>
          </div>

          {/* Install instructions */}
          <div className="glass-panel rounded-xl border border-border p-5">
            <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" /> Quick Install
            </h2>
            <p className="text-xs text-muted-foreground mb-3">
              Flash Raspberry Pi OS (64-bit) to your SD card, SSH in as root, then run:
            </p>
            <CopyBlock code={`# On the Pi (as root)
curl -fsSL https://raw.githubusercontent.com/guardianposse/spiderclaw/main/install.sh | sudo bash

# Or copy the installer from this repo:
sudo bash scripts/spiderclaw-pi/install.sh`} />
            <p className="text-xs text-muted-foreground mt-3">
              The installer auto-detects your Pi's RAM, picks the right model size, provisions signing keys,
              and configures the systemd service to start on every boot.
            </p>
          </div>

          {/* Manual steps */}
          <div className="glass-panel rounded-xl border border-border p-5">
            <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              Manual Phase Commands
            </h2>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold mb-1.5 text-teal-400">Phase 3 — Pull model manually</p>
                <CopyBlock code={`ollama pull llama3.2:3b   # Pi 5 (4 GB)
ollama pull llama3.1:8b   # Pi 5 (8 GB)`} />
              </div>
              <div>
                <p className="text-xs font-semibold mb-1.5 text-teal-400">Phase 4 — Provision keys</p>
                <CopyBlock code={`sudo node scripts/spiderclaw-pi/provision-keys.mjs`} />
              </div>
              <div>
                <p className="text-xs font-semibold mb-1.5 text-teal-400">Service control</p>
                <CopyBlock code={`sudo systemctl status spiderclaw
sudo journalctl -u spiderclaw -f
sudo systemctl restart spiderclaw`} />
              </div>
            </div>
          </div>
        </div>

        {/* Right — Live field status */}
        <div className="space-y-3">
          <AnimatePresence mode="wait">
            {loading && !status ? (
              <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="glass-panel rounded-xl border border-border p-6 flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-teal-400" />
                <p className="text-xs text-muted-foreground">Polling field status…</p>
              </motion.div>
            ) : error ? (
              <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="glass-panel rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span className="text-sm font-semibold text-amber-400">No field node detected</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {error}
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  The field status endpoint is only available when the API server
                  is running locally on the Pi (<code className="font-mono">AI_PROVIDER_DEFAULT=local</code>).
                </p>
              </motion.div>
            ) : status ? (
              <motion.div key="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="space-y-3">
                {/* Status badge */}
                <div className={`glass-panel rounded-xl border p-4 text-center
                  ${isOnline ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
                  <div className={`text-sm font-semibold ${isOnline ? "text-emerald-400" : "text-amber-400"}`}>
                    {isOnline ? "✓ All Systems Ready" : `Phase ${phase} / 4 — ${status.description}`}
                  </div>
                  {lastSeen && (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Updated {lastSeen.toLocaleTimeString()}
                    </p>
                  )}
                </div>

                {/* Hardware stats */}
                <div className="grid grid-cols-2 gap-2">
                  <StatCard
                    label="Memory"
                    value={`${status.hardware.totalMemMb} MB`}
                    sub={`${status.hardware.freeMemMb} MB free`}
                  />
                  <StatCard
                    label="CPUs"
                    value={`${status.hardware.cpus} core${status.hardware.cpus !== 1 ? "s" : ""}`}
                    sub={status.hardware.arch}
                  />
                  <StatCard
                    label="Uptime"
                    value={formatUptime(status.hardware.uptimeSec)}
                    sub={status.hardware.isPi ? "Raspberry Pi" : status.hardware.platform}
                  />
                  <StatCard
                    label="Provider"
                    value={status.provider}
                    sub={status.provider === "local" ? "offline mode" : "cloud mode"}
                  />
                </div>

                {/* Model */}
                <div className="glass-panel rounded-xl border border-border p-3">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5" /> AI Model
                  </p>
                  {status.model.ok ? (
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-emerald-400">{status.model.name}</p>
                        <p className="text-xs text-muted-foreground">{status.model.latencyMs}ms ping</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-amber-400">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <p className="text-xs">Pulling model or Ollama not ready…</p>
                    </div>
                  )}
                </div>

                {/* Keys */}
                <div className="glass-panel rounded-xl border border-border p-3">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5" /> SCGN Keys
                  </p>
                  {status.keys.provisioned ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Key pair provisioned
                      </div>
                      {status.keys.genesisExists && (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Genesis bundle anchored
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" /> Not yet provisioned
                    </div>
                  )}
                </div>

                {/* Auto-poll toggle */}
                <button
                  onClick={() => setPolling(p => !p)}
                  className={`w-full text-xs py-2 rounded-lg border transition-colors
                    ${polling ? "border-teal-500/30 text-teal-400 hover:bg-teal-500/10" : "border-border text-muted-foreground hover:bg-muted"}`}
                >
                  {polling ? "⏸ Pause auto-refresh (5s)" : "▶ Resume auto-refresh"}
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </AppLayout>
  );
}
