// SovereignPlatformNetwork.tsx — FAM-SPN Interactive Mesh Node Management
// Wires: POST /api/spn/discover · GET /api/spn/nodes · POST /api/spn/heartbeat
// GP-#1633–#1642 · SPNDI-CR · SPNMR-CR · SPNPR-CR · SPNCW-CR · SPNHB-CR
//                  SPNRC-CR · SPNFC-CR · SPNRL-CR · SPNGF-CR · SPNSD-CR

import { useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Globe, Network, ShieldCheck, AlertTriangle, RefreshCw, Plus,
  Copy, Check, Activity, Clock, ChevronDown, ChevronUp,
  Zap, Lock, Server, Wifi,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface SpnNode {
  site_id:      string;
  mesh_node_id: string;
  mesh_id:      string;
  status:       string;
  missed_hb:    number;
  enrolled_at:  string;
  last_hb_at:   string | null;
}

interface DiscoverResult {
  ok: boolean;
  meshNodeId: string;
  chainId:    string;
  receipts:   Record<string, string>;
  vgsBinding: { parentReceipt: string; transitiveBinding: string };
  ts:         string;
}

// ── API ───────────────────────────────────────────────────────────────────────

async function fetchNodes(): Promise<{ nodes: SpnNode[]; count: number }> {
  const r = await fetch(`${API_BASE}spn/nodes`, { credentials: "include" });
  return r.json();
}

async function discoverNode(body: { meshId: string; siteId: string; vgssdCr?: string }): Promise<DiscoverResult> {
  const r = await fetch(`${API_BASE}spn/discover`, {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json();
}

async function sendHeartbeat(siteId: string): Promise<{ ok: boolean; "SPNHB-CR": string; epoch: number }> {
  const r = await fetch(`${API_BASE}spn/heartbeat`, {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ siteId }),
  });
  return r.json();
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function timeAgo(ts: string | null): string {
  if (!ts) return "Never";
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function isStale(ts: string | null): boolean {
  if (!ts) return true;
  return Date.now() - new Date(ts).getTime() > 120_000; // 2 min stale threshold
}

function CopyButton({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return (
    <button onClick={() => { navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 2000); }}
      className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground hover:bg-muted/40 transition-colors">
      {c ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

// ── Node card ─────────────────────────────────────────────────────────────────

function NodeCard({ node, onHeartbeat }: { node: SpnNode; onHeartbeat: (siteId: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [hbResult, setHbResult] = useState<string | null>(null);
  const stale = isStale(node.last_hb_at);
  const statusColor = node.status === "ACTIVE" && !stale ? "#10B981" : stale ? "#F59E0B" : "#EF4444";

  const hb = useMutation({
    mutationFn: () => sendHeartbeat(node.site_id),
    onSuccess: (d) => {
      if (d.ok) { setHbResult(d["SPNHB-CR"]); setTimeout(() => setHbResult(null), 4000); }
      onHeartbeat(node.site_id);
    },
  });

  return (
    <div className={cn(
      "rounded-xl border p-4 transition-all",
      node.status === "ACTIVE" && !stale ? "border-emerald-500/25 bg-emerald-500/4" :
      stale ? "border-amber-500/20 bg-amber-500/4" : "border-red-500/20 bg-red-500/4"
    )}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
          style={{ borderColor: statusColor + "40", backgroundColor: statusColor + "15" }}>
          <Network className="h-4 w-4" style={{ color: statusColor }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] font-bold text-foreground">{node.site_id}</span>
            <span className={cn(
              "rounded-full border px-1.5 py-0 font-mono text-[9px] font-bold",
              node.status === "ACTIVE" && !stale ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" :
              stale ? "border-amber-500/30 bg-amber-500/10 text-amber-400" :
              "border-red-500/30 bg-red-500/10 text-red-400"
            )}>{node.status === "ACTIVE" && !stale ? "ACTIVE" : stale ? "STALE" : node.status}</span>
            {node.missed_hb > 0 && (
              <span className="rounded-full border border-red-500/20 bg-red-500/10 px-1.5 py-0 font-mono text-[9px] text-red-400">
                {node.missed_hb} missed hb
              </span>
            )}
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[10px] text-muted-foreground">
            <span>Mesh: {node.mesh_id}</span>
            <span>Last HB: {timeAgo(node.last_hb_at)}</span>
            <span className="col-span-2 truncate text-[9px] text-muted-foreground/60">Node ID: {node.mesh_node_id}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => hb.mutate()} disabled={hb.isPending}
            className="flex items-center gap-1.5 rounded-lg border border-border/30 px-2.5 py-1.5 font-mono text-[10px] font-bold text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all disabled:opacity-40">
            {hb.isPending ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Activity className="h-3 w-3" />}
            HB
          </button>
          <button onClick={() => setExpanded(e => !e)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/30 hover:bg-muted/30 transition-colors">
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {(expanded || hbResult) && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <div className="mt-3 border-t border-border/20 pt-3">
              {hbResult && (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[9px] uppercase tracking-wider text-emerald-400 mb-0.5">SPNHB-CR sealed</div>
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-[9px] text-cyan-400 truncate">{hbResult}</code>
                      <CopyButton text={hbResult} />
                    </div>
                  </div>
                </div>
              )}
              {expanded && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex flex-col gap-0.5">
                    <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Enrolled</div>
                    <span className="font-mono text-[10px] text-foreground/80">{new Date(node.enrolled_at).toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Mesh Node ID</div>
                    <div className="flex items-center gap-1">
                      <code className="font-mono text-[9px] text-cyan-400 truncate">{node.mesh_node_id}</code>
                      <CopyButton text={node.mesh_node_id} />
                    </div>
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

// ── Discover / enroll form ────────────────────────────────────────────────────

function DiscoverForm({ onSuccess }: { onSuccess: () => void }) {
  const [meshId, setMeshId]       = useState("");
  const [siteId, setSiteId]       = useState("");
  const [vgssdCr, setVgssdCr]     = useState("");
  const [result, setResult]       = useState<DiscoverResult | null>(null);
  const [showAll, setShowAll]     = useState(false);

  const discover = useMutation({
    mutationFn: () => discoverNode({ meshId: meshId.trim(), siteId: siteId.trim(), vgssdCr: vgssdCr.trim() || undefined }),
    onSuccess: (d) => { setResult(d); if (d.ok) { onSuccess(); setMeshId(""); setSiteId(""); setVgssdCr(""); } },
  });

  const receiptEntries = result?.receipts ? Object.entries(result.receipts) : [];
  const visibleReceipts = showAll ? receiptEntries : receiptEntries.slice(0, 4);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Mesh ID *</label>
          <input value={meshId} onChange={e => setMeshId(e.target.value)} placeholder="e.g. gp-home-mesh"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
          <div className="font-mono text-[9px] text-muted-foreground">The mesh network this node joins. Use the same ID across all nodes in the same site.</div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Site ID *</label>
          <input value={siteId} onChange={e => setSiteId(e.target.value)} placeholder="e.g. home-hub-pi"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
          <div className="font-mono text-[9px] text-muted-foreground">Unique ID for this specific node. Must be unique across the mesh.</div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">VGSSD-CR <span className="normal-case font-normal text-muted-foreground/60">(optional — binds this node to a VeriGate deployment)</span></label>
        <input value={vgssdCr} onChange={e => setVgssdCr(e.target.value)} placeholder="VGSSD-CR receipt from VeriGate deploy (optional)"
          className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
      </div>
      <button onClick={() => discover.mutate()} disabled={!meshId.trim() || !siteId.trim() || discover.isPending}
        className="flex w-fit items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40">
        {discover.isPending
          ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Enrolling…</>
          : <><Network className="h-3.5 w-3.5" /> Enroll Node in Mesh</>}
      </button>

      {/* Results */}
      <AnimatePresence>
        {result && result.ok && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
              <div>
                <div className="font-mono text-[11px] font-bold text-emerald-400">Node enrolled — 10 receipts sealed</div>
                <div className="font-mono text-[10px] text-muted-foreground">Chain ID: {result.chainId} · Node: {result.meshNodeId}</div>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Sealed Receipts (GP-#1633–#1642)</div>
                <button onClick={() => setShowAll(s => !s)} className="font-mono text-[9px] text-primary hover:underline">
                  {showAll ? "Show less" : `Show all ${receiptEntries.length}`}
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {visibleReceipts.map(([key, val]) => (
                  <div key={key} className="flex items-center gap-2 rounded-lg border border-border/20 bg-card/60 px-2.5 py-1.5">
                    <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span className="font-mono text-[9px] text-muted-foreground w-48 shrink-0">{key}</span>
                    <code className="flex-1 truncate font-mono text-[9px] text-cyan-400">{val}</code>
                    <CopyButton text={val} />
                  </div>
                ))}
              </div>
            </div>

            {result.vgsBinding && (
              <div className="rounded-lg border border-border/20 bg-card/40 px-3 py-2">
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">VGS Binding (Ω₁–Ω₄)</div>
                <div className="font-mono text-[9px] text-muted-foreground">{result.vgsBinding.transitiveBinding}</div>
                <code className="font-mono text-[9px] text-amber-400">{result.vgsBinding.parentReceipt}</code>
              </div>
            )}
          </motion.div>
        )}
        {result && !result.ok && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2">
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
            <span className="font-mono text-[11px] text-red-400">Enrollment failed — check server logs</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SovereignPlatformNetwork() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["spn-nodes"],
    queryFn: fetchNodes,
    refetchInterval: 30_000,
  });

  const nodes = data?.nodes ?? [];
  const activeCount  = nodes.filter(n => n.status === "ACTIVE" && !isStale(n.last_hb_at)).length;
  const staleCount   = nodes.filter(n => isStale(n.last_hb_at) && n.last_hb_at !== null).length;
  const pendingCount = nodes.filter(n => n.last_hb_at === null).length;

  function onEnrollSuccess() { void qc.invalidateQueries({ queryKey: ["spn-nodes"] }); setShowForm(false); }

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ── */}
      <section className="border-b border-border/30 bg-gradient-to-b from-muted/20 to-background px-4 pb-10 pt-16">
        <div className="mx-auto max-w-5xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/30 bg-muted/20 px-3 py-1.5">
            <Globe className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Sovereign Platform Network · FAM-SPN · GP-#1633–#1642</span>
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-black tracking-tight sm:text-4xl">
                Platform <span className="text-primary">Mesh Network</span>
              </h1>
              <p className="max-w-xl text-base text-muted-foreground">
                Every GP platform, Pi node, and field agent connected into a sovereign mesh. 
                Each enrollment issues 10 chained receipts — SPNDI through SPNSD — sealed and immutable.
              </p>
            </div>

            {/* Status summary */}
            <div className="flex shrink-0 flex-col gap-2">
              <div className="flex items-center gap-3 rounded-xl border border-border/30 bg-muted/20 px-4 py-3">
                {[
                  { label: "Active", count: activeCount, color: "#10B981" },
                  { label: "Stale", count: staleCount, color: "#F59E0B" },
                  { label: "Pending", count: pendingCount, color: "#06B6D4" },
                ].map(({ label, count, color }, i) => (
                  <div key={label} className="flex flex-col items-center gap-0.5">
                    {i > 0 && <div className="hidden" />}
                    <div className="font-mono text-2xl font-black" style={{ color }}>{count}</div>
                    <div className="font-mono text-[9px] uppercase" style={{ color }}>{label}</div>
                  </div>
                )).flatMap((el, i) => i < 2 ? [el, <div key={`sep-${i}`} className="h-8 w-px bg-border/30" />] : [el])}
              </div>
              <button onClick={() => void refetch()}
                className="flex items-center justify-center gap-2 rounded-xl border border-border/30 px-4 py-2 text-xs text-muted-foreground hover:bg-muted/20 transition-colors">
                <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} /> Refresh fleet
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-10 flex flex-col gap-10">

        {/* ── Receipt chain explainer ── */}
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
          {[
            { cr: "SPNDI-CR", num: "#1633", desc: "Discovery initiation" },
            { cr: "SPNMR-CR", num: "#1634", desc: "Coordinator co-sig" },
            { cr: "SPNHB-CR", num: "#1637", desc: "Liveness heartbeat" },
            { cr: "SPNGF-CR", num: "#1641", desc: "Genesis fingerprint" },
            { cr: "SPNSD-CR", num: "#1642", desc: "Sovereign domain seal" },
          ].map(({ cr, num, desc }) => (
            <div key={cr} className="flex flex-col gap-1 rounded-xl border border-border/25 bg-muted/10 p-3 text-center">
              <div className="font-mono text-[10px] font-bold text-primary">{cr}</div>
              <div className="font-mono text-[9px] text-muted-foreground/60">{num}</div>
              <div className="font-mono text-[9px] text-muted-foreground leading-tight">{desc}</div>
            </div>
          ))}
        </div>

        {/* ── Enrolled nodes ── */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Mesh Nodes</h2>
              <p className="text-sm text-muted-foreground">
                {nodes.length > 0
                  ? `${nodes.length} node${nodes.length !== 1 ? "s" : ""} enrolled in the sovereign mesh.`
                  : "No nodes enrolled yet — enroll your first node below."}
              </p>
            </div>
            <button onClick={() => setShowForm(s => !s)}
              className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 transition-colors">
              <Plus className="h-3.5 w-3.5" />
              Enroll Node
            </button>
          </div>

          <AnimatePresence>
            {showForm && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-4">
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-6">
                  <div className="mb-4 flex items-center gap-2">
                    <Network className="h-4 w-4 text-primary" />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Enroll a new mesh node</span>
                  </div>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Enrollment runs the full 10-receipt SPNDI→SPNSD chain handshake and registers the node 
                    in the sovereign mesh. The node will receive a unique mesh node ID and can heartbeat immediately.
                  </p>
                  <DiscoverForm onSuccess={onEnrollSuccess} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl border border-border/20 bg-muted/10" />
              ))}
            </div>
          ) : nodes.length > 0 ? (
            <div className="flex flex-col gap-3">
              {nodes.map(n => (
                <NodeCard key={n.site_id} node={n}
                  onHeartbeat={() => void qc.invalidateQueries({ queryKey: ["spn-nodes"] })} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/30 py-14 text-center">
              <Globe className="h-10 w-10 text-muted-foreground/20" />
              <div className="text-sm text-muted-foreground">No mesh nodes enrolled yet</div>
              <div className="max-w-sm text-xs text-muted-foreground">
                Enroll your first node above. Each Pi, mini PC, or VM you enroll receives 10 chained receipts 
                and starts heartbeating immediately.
              </div>
              <button onClick={() => setShowForm(true)}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-all">
                <Plus className="h-4 w-4" /> Enroll First Node
              </button>
            </div>
          )}
        </div>

        {/* ── How the mesh works ── */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Network, color: "#6366F1", title: "10 receipts on enroll", body: "SPNDI-CR through SPNSD-CR — discovery, coordinator co-signature, routing, codeword, heartbeat, route certificate, federation stub, relay wrapper, genesis fingerprint, and sovereign domain seal. Every enroll is fully attested." },
            { icon: Activity, color: "#10B981", title: "Heartbeat = sealed proof of life", body: "Each heartbeat creates a new SPNHB-CR chained to the previous one. If a node misses heartbeats, the counter increments — you can see exactly how long it's been dark and when it went silent." },
            { icon: Lock, color: "#F59E0B", title: "VGSSD-CR binding optional", body: "If you provide a VeriGate deployment receipt (VGSSD-CR), the SPN enrollment binds to it transitively through Ω₁–Ω₄. The mesh node's sovereign domain seal then inherits VeriGate chain provenance." },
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
            { label: "← Pi Fleet Dashboard", href: "/pi-fleet" },
            { label: "← Home Network Setup", href: "/home-network" },
            { label: "SpiderClaw Compliance →", href: "/spiderclaw-compliance" },
            { label: "SovereignPi Series →", href: "/sovereignpi-series" },
          ].map(({ label, href }) => (
            <Link key={href} href={href}
              className="flex items-center gap-2 rounded-xl border border-border/30 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all">
              {label}
            </Link>
          ))}
        </div>

        {/* ── Tech spec ── */}
        <div className="rounded-xl border border-border/20 bg-muted/10 p-6">
          <div className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Technical Specification — FAM-SPN GP-#1633–#1642</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Enroll endpoint", "POST /api/spn/discover (requireAuth)"],
              ["Fleet endpoint", "GET /api/spn/nodes (requireAuth)"],
              ["Heartbeat", "POST /api/spn/heartbeat — SPNHB-CR + epoch + nonce"],
              ["Stale threshold", "2 minutes without heartbeat → STALE"],
              ["Receipt chain", "SPNDI→SPNMR→SPNPR→SPNCW→SPNHB→SPNRC→SPNFC→SPNRL→SPNGF→SPNSD"],
              ["VGS binding", "SPNSD-CR transitively embeds VGSSD-CR via Ω₁–Ω₄"],
              ["Persistence", "PostgreSQL — spn_nodes + spn_heartbeats tables"],
              ["Coord key", "HMAC-SHA256 keyed to SESSION_SECRET (rotatable)"],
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
