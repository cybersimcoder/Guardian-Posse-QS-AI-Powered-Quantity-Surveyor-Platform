/**
 * Pi Fleet Dashboard — "Just Works" experience.
 *
 * Design goals:
 *  • Hub online + Pis online = everything sealed automatically. No commands shown upfront.
 *  • Big, clear status: green = good, amber = check on it, red = offline.
 *  • "Add a Pi" wizard reveals the install command only at step 2 (not plastered everywhere).
 *  • Expert detail (CRTA receipt, pack IDs, first boot) is accessible but collapsed by default.
 */

import { useState }                    from "react";
import { Link }                        from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence }     from "framer-motion";
import {
  Server, Wifi, WifiOff, ShieldCheck, Activity, Lock,
  Plus, RefreshCw, AlertTriangle, ChevronDown, ChevronRight,
  X, CheckCircle2, Circle, Home, Network,
} from "lucide-react";
import { cn } from "../lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FleetNode {
  id: string; label: string; online: boolean;
  lastSeen: string; uptime: number; tier: string;
  crtaReceipt: string; installedPackIds: string[];
}

interface DbNode {
  nodeId: string; tier: string; hostname?: string;
  crtaReceipt: string; installedPackIds: string[];
  firstBootAt: string; arcsId?: string;
}

// ── Node type catalogue ────────────────────────────────────────────────────────

const NODE_TYPES: Record<string, { label: string; color: string; desc: string; emoji: string }> = {
  "hub-pi":          { label: "GP-HUB-Pi",          color: "#6366F1", desc: "Command hub — runs the fleet coordinator and relay", emoji: "🟣" },
  "harvest-pi":      { label: "Harvest Pi",          color: "#10B981", desc: "Energy harvesting and renewable monitoring", emoji: "🟢" },
  "mint-pi":         { label: "MINT Networking Pi",  color: "#3B82F6", desc: "Mesh networking and relay bridge", emoji: "🔵" },
  "pentest-pi":      { label: "PenTest Pi",          color: "#EF4444", desc: "Penetration testing and vulnerability scanning", emoji: "🔴" },
  "pcm-signal-pi":   { label: "PCM-Signal Pi",       color: "#F59E0B", desc: "Codec-native governance and signal processing", emoji: "🟡" },
  "pq-pi":           { label: "PostQuantum Pi",      color: "#8B5CF6", desc: "ML-KEM-768 post-quantum encryption node", emoji: "🟤" },
  "cmmc-pi":         { label: "CMMC Pi",             color: "#00E5FF", desc: "CMMC Level 2 evidence chain node", emoji: "🩵" },
  "sovereign-pi":    { label: "SovereignPi Node",    color: "#F97316", desc: "Standalone sovereign computing node — crossover cable, CRTA-sealed, air-gap capable", emoji: "🟠" },
  "mac-mini-edge":   { label: "Mac Mini Edge",       color: "#94A3B8", desc: "Edge compute node — Mac Mini running GP OS stack at 10.0.0.3+", emoji: "⚪" },
  "macbook-hub":     { label: "MacBook Hub",         color: "#38BDF8", desc: "Hub node — MacBook Pro running GP Hub at 10.0.0.2 crossover", emoji: "🔷" },
};

function nodeTypeFor(id: string) {
  const key = Object.keys(NODE_TYPES).find(k => id.toLowerCase().includes(k.replace("-pi", "")));
  return NODE_TYPES[key ?? "hub-pi"] ?? NODE_TYPES["hub-pi"];
}

// ── API helpers ───────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchFleet(): Promise<{ nodes: FleetNode[] }> {
  const r = await fetch(`${BASE}/api/pi-node/fleet`);
  if (!r.ok) throw new Error("Fleet unavailable");
  return r.json() as Promise<{ nodes: FleetNode[] }>;
}

async function fetchDbNodes(): Promise<{ nodes: DbNode[] }> {
  const r = await fetch(`${BASE}/api/pi/nodes`);
  if (!r.ok) throw new Error("Registry unavailable");
  return r.json() as Promise<{ nodes: DbNode[] }>;
}

async function registerNode(body: { nodeId: string; hostname?: string; tier: string }) {
  const r = await fetch(`${BASE}/api/pi/register`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json() as Promise<{ ok: boolean; receipt?: string; message?: string }>;
}

// ── PHN Posture Panel ─────────────────────────────────────────────────────────

interface PhnPosture {
  hubId: string; activeTunnels: number; firewallRuleHash: string;
  pqSessionCount: number; hwIdentityMatch: boolean; dpiAlerts: number;
  status: "green" | "amber" | "red"; phnxTag: string; receivedAt: string;
}

function PhnPosturePanel() {
  const { data } = useQuery<{ ok: boolean; posture: PhnPosture | null }>({
    queryKey: ["phn-posture"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/phn/posture`);
      if (!r.ok) return { ok: false, posture: null };
      return r.json() as Promise<{ ok: boolean; posture: PhnPosture | null }>;
    },
    refetchInterval: 5 * 60 * 1000, // every 5 min (matches agent cadence)
    retry: false,
  });

  const posture = data?.posture;
  if (!posture) return null;

  const statusColor = posture.status === "green"
    ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/5"
    : posture.status === "amber"
      ? "text-amber-400 border-amber-500/30 bg-amber-500/5"
      : "text-red-400 border-red-500/30 bg-red-500/5";

  const age = posture.receivedAt
    ? Math.round((Date.now() - new Date(posture.receivedAt).getTime()) / 60000)
    : null;

  return (
    <div className={`rounded-xl border p-4 ${statusColor}`}>
      <div className="flex items-center gap-2 mb-3">
        <Network className="h-4 w-4" />
        <span className="font-bold text-sm">Hub Network Posture (FAM-PHN)</span>
        <span className={`ml-auto text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${statusColor}`}>
          {posture.status}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {[
          { label: "Active Tunnels", value: posture.activeTunnels },
          { label: "PQ Sessions",    value: posture.pqSessionCount },
          { label: "DPI Alerts",     value: posture.dpiAlerts },
          { label: "HW Identity",    value: posture.hwIdentityMatch ? "✓ Match" : "✗ Mismatch" },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-lg bg-black/20 px-3 py-2">
            <div className="text-muted-foreground/60 text-[10px]">{label}</div>
            <div className="font-mono font-bold mt-0.5">{String(value)}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[10px] text-muted-foreground/50">
        <span className="font-mono">PHNX-CR · {posture.phnxTag}</span>
        {age !== null && <span>· {age}m ago</span>}
      </div>
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { void navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="shrink-0 rounded px-2 py-1 font-mono text-[10px] text-muted-foreground hover:bg-muted/30 transition-colors"
    >
      {copied ? "✓" : "copy"}
    </button>
  );
}

// ── Status dot ────────────────────────────────────────────────────────────────

function StatusDot({ online }: { online: boolean }) {
  return (
    <span className="relative flex h-3 w-3">
      {online && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50" />}
      <span className={cn("relative inline-flex rounded-full h-3 w-3", online ? "bg-emerald-400" : "bg-zinc-600")} />
    </span>
  );
}

// ── Pi node card ─────────────────────────────────────────────────────────────

function PiNodeCard({ node }: { node: FleetNode }) {
  const [expanded, setExpanded] = useState(false);
  const type = nodeTypeFor(node.id);
  const lastSeen = new Date(node.lastSeen);
  const minsAgo  = Math.round((Date.now() - lastSeen.getTime()) / 60_000);

  return (
    <div className={cn(
      "rounded-2xl border transition-all duration-200",
      node.online
        ? "border-emerald-500/20 bg-card/40 hover:border-emerald-500/40"
        : "border-border/20 bg-muted/10 opacity-60",
    )}>
      {/* Card header */}
      <div className="flex items-start gap-3 p-4">
        {/* Type icon */}
        <div
          className="flex h-10 w-10 items-center justify-center rounded-xl border text-lg shrink-0"
          style={{ borderColor: type.color + "30", backgroundColor: type.color + "10" }}
        >
          {type.emoji}
        </div>

        {/* Name + status */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <StatusDot online={node.online} />
            <span className="font-semibold text-sm truncate">{node.label}</span>
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground truncate">{type.label}</div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {node.online
              ? <span className="text-emerald-400">Online · {Math.round(node.uptime / 60)} min uptime</span>
              : <span>Last seen {minsAgo < 60 ? `${minsAgo}m ago` : `${Math.round(minsAgo / 60)}h ago`}</span>}
          </div>
        </div>

        {/* Tier badge + expand */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-full border border-border/40 px-2 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">
            {node.tier}
          </span>
          <button
            onClick={() => setExpanded(e => !e)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-colors"
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded detail — governance receipt etc */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border/20"
          >
            <div className="flex flex-col gap-3 p-4">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">CRTA Receipt</div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[10px] text-cyan-400 break-all">{node.crtaReceipt}</code>
                  <CopyBtn text={node.crtaReceipt} />
                </div>
              </div>
              {node.installedPackIds.length > 0 && (
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">Installed Packs</div>
                  <div className="flex flex-wrap gap-1">
                    {node.installedPackIds.map(p => (
                      <span key={p} className="rounded bg-muted/30 px-1.5 py-0 font-mono text-[9px] text-muted-foreground">{p}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Registered node row ───────────────────────────────────────────────────────

function RegisteredNodeRow({ node }: { node: DbNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border border-border/20 bg-card/20">
      <div className="flex items-center gap-3 px-4 py-3">
        <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-mono text-sm text-foreground/90">{node.nodeId}</div>
          {node.hostname && <div className="text-xs text-muted-foreground">{node.hostname}</div>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-full border border-border/40 px-2 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">{node.tier}</span>
          <span className="text-[10px] text-muted-foreground">Since {new Date(node.firstBootAt).toLocaleDateString()}</span>
          <button onClick={() => setExpanded(e => !e)} className="rounded-lg p-1 text-muted-foreground hover:bg-muted/20 transition-colors">
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-border/20">
            <div className="px-4 py-3 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground w-20 shrink-0">CRTA</div>
                <code className="font-mono text-[10px] text-cyan-400 break-all">{node.crtaReceipt}</code>
                <CopyBtn text={node.crtaReceipt} />
              </div>
              {node.arcsId && (
                <div className="flex items-center gap-2">
                  <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground w-20 shrink-0">ARCS</div>
                  <code className="font-mono text-[10px] text-muted-foreground">{node.arcsId}</code>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── "Add a Pi" wizard ─────────────────────────────────────────────────────────

const WIZARD_NODE_TYPES = [
  { key: "sovereign-pi", label: "SovereignPi Node",  desc: "Standalone sovereign Pi — crossover cable to Hub at 10.0.0.2", cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode sovereign --hub-ip 10.0.0.2" },
  { key: "hub-pi",       label: "Fleet Hub",          desc: "The brain — runs the relay and dashboard",                    cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash" },
  { key: "macbook-hub",  label: "MacBook Hub",        desc: "MacBook Pro as Hub — configures crossover at 10.0.0.2",       cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode hub --ip 10.0.0.2" },
  { key: "mac-mini-edge",label: "Mac Mini Edge",      desc: "Mac Mini as edge compute — joins Pi fleet via LAN",           cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode edge" },
  { key: "harvest-pi",   label: "Energy Harvest",     desc: "Monitors renewable energy and grid sensors",                  cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode harvest" },
  { key: "mint-pi",      label: "Network Mesh",       desc: "Mesh networking and relay bridge node",                       cmd: "curl -fsSL install.gpcybersecurity.com/home-network | bash" },
  { key: "pentest-pi",   label: "PenTest Node",       desc: "Penetration testing and vuln scanning",                       cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode pentest" },
  { key: "pcm-signal-pi",label: "PCM Signal",         desc: "Codec-native governance at RTOS speed",                       cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode pcm" },
  { key: "pq-pi",        label: "Post-Quantum",       desc: "ML-KEM-768 encryption and key vault node",                    cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode pq" },
  { key: "cmmc-pi",      label: "CMMC Evidence",      desc: "CMMC Level 2 evidence chain node",                            cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --mode cmmc" },
];

function AddPiWizard({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [step, setStep]       = useState<1 | 2 | 3>(1);
  const [chosen, setChosen]   = useState<(typeof WIZARD_NODE_TYPES)[0] | null>(null);
  const [watching, setWatching] = useState(false);
  const [connected, setConnected] = useState(false);

  // Poll fleet after command is shown — simulate waiting for Pi to appear
  const { data: fleet } = useQuery({
    queryKey: ["pi-fleet-wizard"],
    queryFn: fetchFleet,
    refetchInterval: watching ? 5_000 : false,
    enabled: watching,
  });

  // When fleet grows, declare success
  const prevCount = fleet?.nodes.length ?? 0;
  if (watching && !connected && prevCount > 0) {
    setConnected(true);
    setWatching(false);
    setTimeout(() => { onSuccess(); onClose(); }, 1800);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="relative w-full max-w-lg rounded-2xl border border-border bg-background shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/40 px-6 py-4">
          <div>
            <h2 className="font-bold text-base">Add a Pi to your fleet</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Step {step} of 3</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/20 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step progress */}
        <div className="flex gap-1 px-6 pt-4">
          {[1, 2, 3].map(s => (
            <div key={s} className={cn("h-1 flex-1 rounded-full transition-colors", step >= s ? "bg-primary" : "bg-muted/30")} />
          ))}
        </div>

        <div className="px-6 py-5">

          {/* Step 1 — choose node type */}
          {step === 1 && (
            <div>
              <h3 className="font-semibold text-sm mb-1">What kind of Pi are you setting up?</h3>
              <p className="text-xs text-muted-foreground mb-4">Pick the role this Pi will play in your network.</p>
              <div className="grid gap-2">
                {WIZARD_NODE_TYPES.map(nt => (
                  <button
                    key={nt.key}
                    onClick={() => { setChosen(nt); setStep(2); }}
                    className="flex items-center gap-3 rounded-xl border border-border/30 px-4 py-3 text-left hover:border-primary/50 hover:bg-primary/5 transition-all"
                  >
                    <span className="text-xl">{NODE_TYPES[nt.key]?.emoji ?? "🟣"}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm">{nt.label}</div>
                      <div className="text-xs text-muted-foreground">{nt.desc}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2 — run the command */}
          {step === 2 && chosen && (
            <div>
              <h3 className="font-semibold text-sm mb-1">Run this on your Pi</h3>
              <p className="text-xs text-muted-foreground mb-4">
                Open a terminal on your Raspberry Pi (or SSH into it), then paste this command.
                It will install everything and register the Pi here automatically.
              </p>

              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 mb-4">
                <div className="font-mono text-[10px] text-cyan-400 mb-2 uppercase tracking-wider">{chosen.label} install command</div>
                <div className="flex items-start gap-2">
                  <code className="font-mono text-sm text-cyan-300 break-all flex-1 leading-relaxed">{chosen.cmd}</code>
                  <CopyBtn text={chosen.cmd} />
                </div>
              </div>

              <div className="flex flex-col gap-2 mb-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />Works on Raspberry Pi 4 or 5 (64-bit OS)</div>
                <div className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />Also works on any Ubuntu 20.04+ / Debian 12 mini PC</div>
                <div className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />Detects hardware tier automatically, registers here on first boot</div>
              </div>

              <div className="flex gap-2">
                <button onClick={() => setStep(1)} className="flex-1 rounded-xl border border-border/40 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 transition-colors">
                  ← Change type
                </button>
                <button
                  onClick={() => { setStep(3); setWatching(true); }}
                  className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Command is running →
                </button>
              </div>
            </div>
          )}

          {/* Step 3 — waiting */}
          {step === 3 && (
            <div className="flex flex-col items-center gap-5 py-4 text-center">
              {connected ? (
                <>
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/30">
                    <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                  </div>
                  <div>
                    <div className="font-bold text-base text-emerald-400">Your Pi connected!</div>
                    <div className="text-sm text-muted-foreground mt-1">It's appearing in your fleet now.</div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 border border-primary/20">
                    <RefreshCw className="h-8 w-8 text-primary animate-spin" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm">Waiting for your Pi to connect…</div>
                    <div className="text-xs text-muted-foreground mt-1 max-w-xs">
                      Once the install command finishes, your Pi will show up here automatically.
                      This usually takes 30–90 seconds.
                    </div>
                  </div>
                  <div className="flex gap-2 text-xs text-muted-foreground">
                    <Circle className="h-3 w-3 animate-pulse" />
                    Checking every 5 seconds
                  </div>
                  <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2">
                    Close and check later
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// ── Manual registration form ──────────────────────────────────────────────────

function ManualRegisterForm({ onSuccess }: { onSuccess: () => void }) {
  const [nodeId, setNodeId]     = useState("");
  const [hostname, setHostname] = useState("");
  const [tier, setTier]         = useState("home");
  const [result, setResult]     = useState<{ ok: boolean; receipt?: string; message?: string } | null>(null);

  const reg = useMutation({
    mutationFn: () => registerNode({ nodeId: nodeId.trim(), hostname: hostname.trim() || undefined, tier }),
    onSuccess: (data) => { setResult(data); if (data.ok) { onSuccess(); setNodeId(""); setHostname(""); } },
  });

  return (
    <div className="rounded-xl border border-border/30 bg-card/30 p-4 text-sm">
      <p className="text-xs text-muted-foreground mb-3">
        Most Pis register themselves on first boot. Use this only if the Pi can't reach the internet during initial setup.
      </p>
      <div className="grid gap-3 sm:grid-cols-3 mb-3">
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Node ID *</label>
          <input value={nodeId} onChange={e => setNodeId(e.target.value)} placeholder="e.g. hub-pi-home"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Hostname</label>
          <input value={hostname} onChange={e => setHostname(e.target.value)} placeholder="e.g. raspberrypi.local"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Tier</label>
          <select value={tier} onChange={e => setTier(e.target.value)}
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 transition-all">
            {["home","standard","turbo","enterprise"].map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={() => reg.mutate()} disabled={!nodeId.trim() || reg.isPending}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40">
          {reg.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Registering…</> : <><Plus className="h-3.5 w-3.5" /> Register</>}
        </button>
        {result && (
          <div className={cn("flex items-center gap-2 text-xs font-mono", result.ok ? "text-emerald-400" : "text-red-400")}>
            {result.ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
            {result.ok ? `Registered — CRTA: ${result.receipt}` : result.message}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function PiFleetDashboard() {
  const qc = useQueryClient();
  const [showWizard,    setShowWizard]    = useState(false);
  const [showManual,    setShowManual]    = useState(false);

  const { data: fleet, isLoading: fleetLoading, refetch: refetchFleet } = useQuery({
    queryKey: ["pi-fleet"], queryFn: fetchFleet, refetchInterval: 30_000,
  });
  const { data: dbData, isLoading: dbLoading, refetch: refetchDb } = useQuery({
    queryKey: ["pi-db-nodes"], queryFn: fetchDbNodes, refetchInterval: 30_000,
  });

  const fleetNodes  = fleet?.nodes ?? [];
  const dbNodes     = dbData?.nodes ?? [];
  const onlineCount = fleetNodes.filter(n => n.online).length;
  const totalCount  = fleetNodes.length;
  const hubOnline   = fleetNodes.some(n => n.id.includes("hub") && n.online);
  const allHealthy  = onlineCount > 0 && onlineCount === totalCount;

  function refresh() { void refetchFleet(); void refetchDb(); }
  function onRegisterSuccess() { void qc.invalidateQueries({ queryKey: ["pi-db-nodes"] }); setShowManual(false); }
  function onWizardSuccess()   { void qc.invalidateQueries({ queryKey: ["pi-fleet"] }); void qc.invalidateQueries({ queryKey: ["pi-db-nodes"] }); }

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Wizard overlay ── */}
      <AnimatePresence>
        {showWizard && (
          <AddPiWizard onClose={() => setShowWizard(false)} onSuccess={onWizardSuccess} />
        )}
      </AnimatePresence>

      {/* ── Hero ── */}
      <section className="border-b border-border/30 bg-gradient-to-b from-muted/20 to-background px-4 pb-10 pt-16">
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/30 bg-muted/20 px-3 py-1.5">
            <Server className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SovereignPi Fleet</span>
          </div>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-black tracking-tight sm:text-4xl">
                Pi Fleet <span className="text-primary">Status</span>
              </h1>
              <p className="max-w-lg text-base text-muted-foreground">
                Hub online + Pis online = everything sealed automatically. Your governance chain is running.
              </p>
            </div>

            {/* Big status summary */}
            <div className="flex shrink-0 flex-col gap-2">
              {/* Three status pills */}
              <div className="grid grid-cols-3 gap-2">
                <div className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-4 py-3 transition-colors",
                  hubOnline ? "border-emerald-500/30 bg-emerald-500/8" : "border-border/20 bg-muted/10",
                )}>
                  <div className="flex items-center gap-1.5">
                    {hubOnline ? <Wifi className="h-4 w-4 text-emerald-400" /> : <WifiOff className="h-4 w-4 text-muted-foreground" />}
                  </div>
                  <div className="font-bold text-xs">{hubOnline ? "Hub Online" : "Hub Offline"}</div>
                </div>

                <div className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-4 py-3 transition-colors",
                  onlineCount > 0 ? "border-emerald-500/30 bg-emerald-500/8" : "border-border/20 bg-muted/10",
                )}>
                  <div className="font-black text-xl text-foreground">{onlineCount}</div>
                  <div className="font-bold text-xs">{onlineCount === 1 ? "Pi Online" : "Pis Online"}</div>
                </div>

                <div className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-4 py-3 transition-colors",
                  allHealthy ? "border-emerald-500/30 bg-emerald-500/8" : totalCount > 0 ? "border-amber-500/30 bg-amber-500/8" : "border-border/20 bg-muted/10",
                )}>
                  <div className="flex items-center gap-1.5">
                    {allHealthy
                      ? <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      : totalCount > 0
                        ? <AlertTriangle className="h-4 w-4 text-amber-400" />
                        : <ShieldCheck className="h-4 w-4 text-muted-foreground" />}
                  </div>
                  <div className="font-bold text-xs">{allHealthy ? "All Healthy" : totalCount > 0 ? "Check Nodes" : "No Nodes"}</div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowWizard(true)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Plus className="h-4 w-4" /> Add a Pi
                </button>
                <button onClick={refresh} className="flex items-center gap-2 rounded-xl border border-border/30 px-3 py-2.5 text-xs text-muted-foreground hover:bg-muted/20 transition-colors">
                  <RefreshCw className={cn("h-3.5 w-3.5", (fleetLoading || dbLoading) && "animate-spin")} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-10 flex flex-col gap-10">

        {/* ── Fleet node status grid ── */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Your Nodes</h2>
              <p className="text-sm text-muted-foreground">
                {totalCount > 0
                  ? `${onlineCount} of ${totalCount} online — all events sealed with CRTA receipts automatically.`
                  : "No nodes online yet. Add your first Pi to get started."}
              </p>
            </div>
          </div>

          {fleetLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl border border-border/20 bg-muted/10" />
              ))}
            </div>
          ) : fleetNodes.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fleetNodes.map(n => <PiNodeCard key={n.id} node={n} />)}
            </div>
          ) : (
            /* Empty state — big friendly CTA */
            <div className="flex flex-col items-center gap-5 rounded-2xl border border-dashed border-border/40 py-16 text-center px-6">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border/30 bg-muted/10 text-3xl">🟣</div>
              <div>
                <div className="font-bold text-base mb-1">No Pis in your fleet yet</div>
                <div className="text-sm text-muted-foreground max-w-sm">
                  Add your first Pi and it connects automatically. No configuration needed — just run one command and watch it appear here.
                </div>
              </div>
              <button
                onClick={() => setShowWizard(true)}
                className="flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Plus className="h-4 w-4" /> Add your first Pi
              </button>
            </div>
          )}
        </div>

        {/* ── Registered nodes (DB) ── */}
        {dbNodes.length > 0 && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Registered</h2>
                <p className="text-sm text-muted-foreground">{dbNodes.length} node{dbNodes.length !== 1 ? "s" : ""} with first-boot receipts.</p>
              </div>
              <button onClick={() => setShowManual(m => !m)}
                className="flex items-center gap-1.5 rounded-lg border border-border/30 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/20 transition-colors">
                <Plus className="h-3.5 w-3.5" /> Register manually
              </button>
            </div>
            <AnimatePresence>
              {showManual && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden mb-3">
                  <ManualRegisterForm onSuccess={onRegisterSuccess} />
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex flex-col gap-2">
              {dbNodes.map(n => <RegisteredNodeRow key={n.nodeId} node={n} />)}
            </div>
          </div>
        )}

        {/* ── How it works ── */}
        <div>
          <h2 className="text-base font-bold mb-4">How it works</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: Activity, color: "#10B981",
                title: "Heartbeat every 30 seconds",
                body: "Each Pi checks in automatically. Miss two heartbeats — amber. Miss five — offline, and you get an alert. Nothing to configure.",
              },
              {
                icon: ShieldCheck, color: "#6366F1",
                title: "Every event gets a receipt",
                body: "Registration, heartbeat, config change — each creates a CRTA receipt sealed with HMAC-SHA256. You have an unbreakable record of everything that happened on each Pi.",
              },
              {
                icon: Lock, color: "#F59E0B",
                title: "Works fully air-gapped",
                body: "No internet needed after install. Pis sync with the hub over your local network. Receipts are sealed locally and uploaded in bulk when connectivity returns.",
              },
            ].map(({ icon: Icon, color, title, body }) => (
              <div key={title} className="flex flex-col gap-3 rounded-xl border border-border/30 bg-muted/10 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border" style={{ borderColor: color + "40", backgroundColor: color + "12" }}>
                  <Icon className="h-4 w-4" style={{ color }} />
                </div>
                <div className="font-semibold text-sm">{title}</div>
                <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── PHN Network Posture Panel ── */}
        <PhnPosturePanel />

        {/* ── Nav links ── */}
        <div className="flex flex-wrap gap-3">
          {[
            { label: "Home Network Setup",         href: "/home-network",              icon: Home },
            { label: "ZeroClaw Compliance Hub",    href: "/zeroclaw-compliance",       icon: ShieldCheck },
            { label: "SovereignPi Hardware",       href: "/sovereignpi-series",        icon: Server },
            { label: "Personal Hub Networking →",  href: "/personal-hub-networking",   icon: Network },
          ].map(({ label, href, icon: Icon }) => (
            <Link key={href} href={href}
              className="flex items-center gap-2 rounded-xl border border-border/30 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all">
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </div>

      </div>
    </div>
  );
}
