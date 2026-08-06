// PiFleetDashboard.tsx — SovereignPi Fleet Management
// Wires: GET /api/pi-node/fleet · GET /api/pi/nodes · POST /api/pi/register
// GP-#1847–#1853 · FPEH-CR · GHUB-CR · MNTX-CR · PTEX-CR · PCMS-CR · PQPI-CR · CCPI-CR

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Server, Wifi, WifiOff, ShieldCheck, AlertTriangle, RefreshCw,
  Plus, Copy, Check, ChevronDown, ChevronUp, Clock, Cpu,
  Activity, Home, HardDrive, Globe, Lock, Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FleetNode {
  id: string; name: string; tier: string;
  firmwareVersion: string | null; lastHeartbeatTs: string | null; online: boolean;
}

interface DbNode {
  nodeId: string; hostname: string | null; tier: string;
  installedPackIds: string[]; arcsId: string | null;
  firstBootAt: string; lastSeenAt: string; ipAddress: string | null;
  osVersion: string | null; crtaReceipt: string;
}

// ── Node type catalogue ───────────────────────────────────────────────────────

const NODE_CATALOGUE: Record<string, { label: string; desc: string; color: string; useCase: string }> = {
  "hub-pi":         { label: "GP-HUB-Pi Pro",      color: "#6366F1", desc: "Command & relay hub — the brain of your Pi fleet", useCase: "Runs the GP relay, dashboard, and fleet coordinator" },
  "harvest-pi":     { label: "FPE-HARVEST-Pi",     color: "#F59E0B", desc: "Forward Plan Engine data collector", useCase: "Gathers project schedule data from field sensors" },
  "mint-pi":        { label: "MINT-Pi Industrial", color: "#10B981", desc: "MINT networking sovereignty node", useCase: "Manages industrial protocol translation and mesh routing" },
  "pentest-pi":     { label: "PenTest-Pi Elite",   color: "#EF4444", desc: "Continuous pen-testing and vulnerability scanning", useCase: "Scans your network for threats 24/7" },
  "pcmsignal-pi":   { label: "PCM-SIGNAL-Pi",      color: "#8B5CF6", desc: "PCM^RTOS signal codec node", useCase: "Real-time signal processing with hard WCET guarantees" },
  "postquantum-pi": { label: "PostQuantum-Pi",     color: "#06B6D4", desc: "ML-KEM-768 + ML-DSA-65 key vault", useCase: "Quantum-resistant encryption for your whole network" },
  "cmmc-pi":        { label: "CMMC-Pi",            color: "#EC4899", desc: "CMMC compliance evidence collector", useCase: "Continuously gathers and seals compliance evidence" },
};

// ── API helpers ───────────────────────────────────────────────────────────────

async function fetchFleet(): Promise<{ ok: boolean; nodes: FleetNode[]; generatedAt: string }> {
  const r = await fetch(`${API_BASE}pi-node/fleet`, { credentials: "include" });
  return r.json();
}

async function fetchDbNodes(): Promise<{ ok: boolean; nodes: DbNode[]; count: number }> {
  const r = await fetch(`${API_BASE}pi/nodes`, { credentials: "include" });
  return r.json();
}

async function registerNode(body: { nodeId: string; hostname?: string; tier?: string }): Promise<{ ok: boolean; nodeId: string; registered: boolean; receipt: string; message: string }> {
  const r = await fetch(`${API_BASE}pi/register`, {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json();
}

// ── Small helpers ─────────────────────────────────────────────────────────────

function timeAgo(ts: string | null): string {
  if (!ts) return "Never";
  const diff = Date.now() - new Date(ts).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function isStale(ts: string | null, staleMs = 300_000): boolean {
  if (!ts) return true;
  return Date.now() - new Date(ts).getTime() > staleMs;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors">
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// ── Fleet node card ───────────────────────────────────────────────────────────

function FleetNodeCard({ node }: { node: FleetNode }) {
  const info = NODE_CATALOGUE[node.id] ?? { label: node.name, color: "#64748B", desc: "", useCase: "" };
  const stale = isStale(node.lastHeartbeatTs);
  const status = node.online ? "online" : !node.lastHeartbeatTs ? "awaiting" : stale ? "stale" : "offline";

  return (
    <div className={cn(
      "flex flex-col gap-3 rounded-xl border p-4 transition-all",
      status === "online"   ? "border-emerald-500/30 bg-emerald-500/3" :
      status === "stale"    ? "border-amber-500/20 bg-amber-500/3" :
      status === "awaiting" ? "border-cyan-500/20 bg-cyan-500/3" :
      "border-border/30 bg-muted/10"
    )}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={cn("h-2 w-2 shrink-0 rounded-full mt-0.5", status === "awaiting" && "animate-pulse")} style={{
            backgroundColor: status === "online" ? "#10B981" : status === "stale" ? "#F59E0B" : status === "awaiting" ? "#06B6D4" : "#475569",
            boxShadow: status === "online" ? "0 0 6px #10B98160" : status === "awaiting" ? "0 0 6px #06B6D460" : "none",
          }} />
          <span className="font-mono text-[11px] font-bold text-foreground truncate">{info.label}</span>
        </div>
        <span className={cn(
          "shrink-0 rounded-full border px-2 py-0 font-mono text-[9px] font-bold uppercase",
          status === "online"   ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" :
          status === "stale"    ? "border-amber-500/30 bg-amber-500/10 text-amber-400" :
          status === "awaiting" ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-400" :
          "border-border/30 bg-muted/20 text-muted-foreground"
        )}>{status === "awaiting" ? "awaiting first heartbeat" : status}</span>
      </div>

      <p className="text-[11px] text-muted-foreground leading-relaxed">{info.useCase}</p>

      <div className="flex flex-col gap-1 text-[10px] text-muted-foreground font-mono">
        <div className="flex items-center gap-2">
          <Clock className="h-3 w-3 shrink-0" />
          <span>Last heartbeat: {timeAgo(node.lastHeartbeatTs)}</span>
        </div>
        {node.firmwareVersion && (
          <div className="flex items-center gap-2">
            <HardDrive className="h-3 w-3 shrink-0" />
            <span>FW {node.firmwareVersion}</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Cpu className="h-3 w-3 shrink-0" />
          <span className="capitalize">{node.tier} tier</span>
        </div>
      </div>

      <div className="mt-auto rounded-lg bg-muted/20 px-2.5 py-1.5">
        <div className="font-mono text-[9px] text-muted-foreground/60 mb-0.5">Install command</div>
        <div className="group relative">
          <code className="font-mono text-[9px] text-cyan-400 break-all">
            {`curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --node ${node.id}`}
          </code>
          <CopyButton text={`curl -fsSL install.gpcybersecurity.com/gp | bash -s -- --node ${node.id}`} />
        </div>
      </div>
    </div>
  );
}

// ── DB registered node card ───────────────────────────────────────────────────

function DbNodeCard({ node }: { node: DbNode }) {
  const [expanded, setExpanded] = useState(false);
  const info = NODE_CATALOGUE[node.tier] ?? NODE_CATALOGUE[node.nodeId.split("-")[0] ?? ""] ?? { label: node.tier, color: "#64748B" };
  const stale = isStale(node.lastSeenAt, 5 * 60_000);

  return (
    <div className={cn(
      "rounded-xl border p-4 transition-all",
      stale ? "border-amber-500/20 bg-amber-500/3" : "border-emerald-500/20 bg-emerald-500/3"
    )}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
          style={{ borderColor: (info.color ?? "#64748B") + "40", backgroundColor: (info.color ?? "#64748B") + "15" }}>
          <Server className="h-4 w-4" style={{ color: info.color ?? "#64748B" }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] font-bold text-foreground">{node.hostname ?? node.nodeId}</span>
            <code className="font-mono text-[9px] text-muted-foreground">{node.nodeId}</code>
            <span className={cn(
              "rounded-full border px-1.5 py-0 font-mono text-[9px]",
              stale ? "border-amber-500/30 bg-amber-500/10 text-amber-400" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
            )}>{stale ? "stale" : "active"}</span>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px] font-mono text-muted-foreground">
            <span>IP: {node.ipAddress ?? "—"}</span>
            <span>Tier: {node.tier}</span>
            <span>Last seen: {timeAgo(node.lastSeenAt)}</span>
            <span>OS: {node.osVersion ?? "—"}</span>
          </div>
        </div>
        <button onClick={() => setExpanded(e => !e)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/30 hover:bg-muted/30 transition-colors">
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <div className="mt-3 flex flex-col gap-2 border-t border-border/20 pt-3">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-0.5">CRTA Receipt</div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[10px] text-cyan-400">{node.crtaReceipt}</code>
                  <CopyButton text={node.crtaReceipt} />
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
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-muted-foreground">
                <div><span className="text-muted-foreground/60">First boot:</span> {new Date(node.firstBootAt).toLocaleDateString()}</div>
                {node.arcsId && <div><span className="text-muted-foreground/60">ARCS:</span> {node.arcsId}</div>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Register form ─────────────────────────────────────────────────────────────

function RegisterForm({ onSuccess }: { onSuccess: () => void }) {
  const [nodeId, setNodeId]     = useState("");
  const [hostname, setHostname] = useState("");
  const [tier, setTier]         = useState("home");
  const [result, setResult]     = useState<{ ok: boolean; receipt?: string; message?: string } | null>(null);

  const register = useMutation({
    mutationFn: () => registerNode({ nodeId: nodeId.trim(), hostname: hostname.trim() || undefined, tier }),
    onSuccess: (data) => { setResult(data); if (data.ok) { onSuccess(); setNodeId(""); setHostname(""); } },
  });

  return (
    <div className="rounded-xl border border-border/30 bg-card/30 p-5">
      <div className="mb-4 flex items-center gap-2">
        <Plus className="h-4 w-4 text-primary" />
        <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Register a Pi manually</span>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Most Pis register themselves on first boot. Use this form if you need to manually register a node
        or if the Pi can't reach the internet during first-boot.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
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
            <option value="home">Home</option>
            <option value="standard">Standard</option>
            <option value="turbo">Turbo</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button onClick={() => register.mutate()} disabled={!nodeId.trim() || register.isPending}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40">
          {register.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Registering…</> : <><Plus className="h-3.5 w-3.5" /> Register Node</>}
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
  const [showRegister, setShowRegister] = useState(false);

  const { data: fleet, isLoading: fleetLoading, refetch: refetchFleet } = useQuery({
    queryKey: ["pi-fleet"],
    queryFn: fetchFleet,
    refetchInterval: 30_000,
  });

  const { data: dbData, isLoading: dbLoading, refetch: refetchDb } = useQuery({
    queryKey: ["pi-db-nodes"],
    queryFn: fetchDbNodes,
    refetchInterval: 30_000,
  });

  const fleetNodes = fleet?.nodes ?? [];
  const dbNodes    = dbData?.nodes ?? [];
  const onlineCount = fleetNodes.filter(n => n.online).length;
  const totalCount  = fleetNodes.length;

  function refreshAll() { void refetchFleet(); void refetchDb(); }
  function onRegisterSuccess() { void qc.invalidateQueries({ queryKey: ["pi-db-nodes"] }); setShowRegister(false); }

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ── */}
      <section className="border-b border-border/30 bg-gradient-to-b from-muted/20 to-background px-4 pb-10 pt-16">
        <div className="mx-auto max-w-5xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/30 bg-muted/20 px-3 py-1.5">
            <Server className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SovereignPi Fleet · GP-#1847–#1853</span>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-black tracking-tight sm:text-4xl">
                Pi Fleet <span className="text-primary">Dashboard</span>
              </h1>
              <p className="max-w-xl text-base text-muted-foreground">
                Every Raspberry Pi, mini PC, and SovereignPi node in your network — their health, last heartbeat, and sealed receipt — in one place.
              </p>
            </div>

            {/* Summary bar */}
            <div className="flex shrink-0 flex-col gap-2">
              <div className="flex items-center gap-3 rounded-xl border border-border/30 bg-muted/20 px-4 py-3">
                <div className="flex flex-col items-center">
                  <div className="font-mono text-2xl font-black text-foreground">{onlineCount}</div>
                  <div className="font-mono text-[9px] uppercase text-emerald-400">Online</div>
                </div>
                <div className="h-8 w-px bg-border/30" />
                <div className="flex flex-col items-center">
                  <div className="font-mono text-2xl font-black text-foreground">{totalCount - onlineCount}</div>
                  <div className="font-mono text-[9px] uppercase text-muted-foreground">Offline</div>
                </div>
                <div className="h-8 w-px bg-border/30" />
                <div className="flex flex-col items-center">
                  <div className="font-mono text-2xl font-black text-foreground">{dbNodes.length}</div>
                  <div className="font-mono text-[9px] uppercase text-cyan-400">Registered</div>
                </div>
              </div>
              <button onClick={refreshAll} className="flex items-center justify-center gap-2 rounded-xl border border-border/30 px-4 py-2 text-xs text-muted-foreground hover:bg-muted/20 transition-colors">
                <RefreshCw className="h-3.5 w-3.5" /> Refresh all
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-10 flex flex-col gap-10">

        {/* ── One-command install ── */}
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-6">
          <div className="mb-3 flex items-center gap-2">
            <Terminal className="h-4 w-4 text-cyan-400" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-400">Install on any Pi or mini PC</span>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Run this one command on any Raspberry Pi (4 or 5), Intel NUC, Byte Plus QB10, or any Linux x86_64 mini PC. 
            The installer detects your hardware tier, registers the node here, and starts the first heartbeat automatically.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: "Home install (GP-HUB-Pi)", cmd: "curl -fsSL install.gpcybersecurity.com/gp | bash" },
              { label: "Home Network mode (HNS)", cmd: "curl -fsSL install.gpcybersecurity.com/home-network | bash" },
            ].map(({ label, cmd }) => (
              <div key={label} className="flex flex-col gap-1.5">
                <div className="font-mono text-[10px] text-muted-foreground">{label}</div>
                <div className="group relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-border/30 bg-card/60 px-3 py-2.5">
                  <code className="font-mono text-[11px] text-cyan-300 truncate">{cmd}</code>
                  <CopyButton text={cmd} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 font-mono text-[10px] text-muted-foreground">
            Works on: Raspberry Pi 4/5 · Intel NUC 6-12th gen · Byte Plus QB10 · MinisForum · Any Ubuntu 20.04+ / Debian 12 / Windows 11 x86_64
          </p>
        </div>

        {/* ── Fleet node status (7 known types) ── */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Fleet Node Status</h2>
              <p className="text-sm text-muted-foreground">The 7 SovereignPi node types — go online when a Pi sends its first heartbeat.</p>
            </div>
            {fleetLoading && <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {fleetNodes.length > 0
              ? fleetNodes.map(n => <FleetNodeCard key={n.id} node={n} />)
              : fleetLoading
                ? Array.from({ length: 7 }).map((_, i) => (
                    <div key={i} className="h-48 animate-pulse rounded-xl border border-border/20 bg-muted/10" />
                  ))
                : (
                  <div className="col-span-full flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/30 py-12 text-center">
                    <Server className="h-8 w-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">Fleet data unavailable — is the API server running?</p>
                  </div>
                )
            }
          </div>
        </div>

        {/* ── DB-registered nodes ── */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Registered Nodes</h2>
              <p className="text-sm text-muted-foreground">
                {dbNodes.length > 0
                  ? `${dbNodes.length} node${dbNodes.length !== 1 ? "s" : ""} registered via first-boot or manual enrollment.`
                  : "No nodes registered yet — install on a Pi to register automatically."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {dbLoading && <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />}
              <button onClick={() => setShowRegister(r => !r)}
                className="flex items-center gap-1.5 rounded-lg border border-border/30 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/20 transition-colors">
                <Plus className="h-3.5 w-3.5" /> Register manually
              </button>
            </div>
          </div>

          <AnimatePresence>
            {showRegister && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-4">
                <RegisterForm onSuccess={onRegisterSuccess} />
              </motion.div>
            )}
          </AnimatePresence>

          {dbNodes.length > 0 ? (
            <div className="flex flex-col gap-3">
              {dbNodes.map(n => <DbNodeCard key={n.nodeId} node={n} />)}
            </div>
          ) : !dbLoading && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/30 py-12 text-center">
              <Server className="h-8 w-8 text-muted-foreground/20" />
              <div className="text-sm text-muted-foreground">No Pi nodes registered yet</div>
              <div className="text-xs text-muted-foreground max-w-sm">
                Run the install command above on any Raspberry Pi or mini PC. It will register itself here automatically on first boot.
              </div>
            </div>
          )}
        </div>

        {/* ── How it works ── */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Activity, color: "#10B981", title: "Heartbeat every 30 seconds", body: "Each Pi pings the fleet hub every 30 seconds. If it misses two in a row, it goes amber. Miss five and it goes offline — your guardian gets an alert." },
            { icon: ShieldCheck, color: "#6366F1", title: "Every event gets a receipt", body: "Registration, heartbeat, config change — each one creates a CRTA receipt sealed with HMAC-SHA256. You have an unbreakable record of what happened on each Pi." },
            { icon: Lock, color: "#F59E0B", title: "Works fully air-gapped", body: "No internet needed after install. Pis sync with the hub over your local network. Receipts are sealed locally and uploaded in bulk when connectivity returns." },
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

        {/* ── Nav links ── */}
        <div className="flex flex-wrap gap-3">
          {[
            { label: "→ Set up Home Network (HNS)", href: "/home-network", icon: Home },
            { label: "→ ZeroClaw Compliance Hub", href: "/zeroclaw-compliance", icon: ShieldCheck },
            { label: "→ SovereignPi Series Hardware", href: "/sovereignpi-series", icon: Globe },
          ].map(({ label, href, icon: Icon }) => (
            <a key={href} href={href}
              className="flex items-center gap-2 rounded-xl border border-border/30 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all">
              <Icon className="h-4 w-4" />
              {label}
            </a>
          ))}
        </div>

        {/* ── Tech spec ── */}
        <div className="rounded-xl border border-border/20 bg-muted/10 p-6">
          <div className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Technical Specification</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Nodes", "FPEH-CR · GHUB-CR · MNTX-CR · PTEX-CR · PCMS-CR · PQPI-CR · CCPI-CR"],
              ["Fleet APIs", "GET /api/pi-node/fleet · GET /api/pi/nodes · POST /api/pi/register"],
              ["Heartbeat interval", "30 seconds (configurable per tier)"],
              ["Stale threshold", "90 seconds = offline · 5 min = stale in DB"],
              ["CRTA receipt", "PIREG-CR-{sha256[0:12].upper()} · per-registration + per-heartbeat"],
              ["Hardware support", "Raspberry Pi 4/5 · NUC · Any Linux x86_64 · Windows (WSL2)"],
            ].map(([k, v]) => (
              <div key={k as string} className="flex flex-col gap-0.5">
                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{k}</span>
                <span className="font-mono text-[10px] text-foreground/80">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
