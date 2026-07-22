/**
 * Nucleus Field Topology
 *
 * Live view of all registered VPS field nodes — encoder (OtCOMPLY) and
 * decoder (gpcybersecurity.com) — plus the CRTA receipt chain flowing
 * through Nucleus. Shows the split-field architecture in real time.
 */
import { useState, useEffect, useCallback } from "react";
import {
  Server, ArrowRight, RefreshCw, CheckCircle, XCircle, Clock,
  Radio, Shield, Package, BarChart3, Link, Zap, Download,
  Terminal, Copy, Check
} from "lucide-react";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FieldNode {
  nodeId: string; nodeLabel: string; mode: "encoder" | "decoder";
  registeredAt: string; lastHeartbeatAt: string | null; lastReceiptAt: string | null;
  platform: string | null; uptimeMs: number; sessionsTotal: number; blocksTotal: number;
  lastChainHead: string | null; status: "online" | "offline" | "unknown";
}

interface TopologyFlow { from: string; to: string; fromLabel: string; toLabel: string; active: boolean; }

interface TopologyData {
  summary: { totalNodes: number; onlineNodes: number; totalReceipts: number; encoderNodes: number; decoderNodes: number; };
  encoders: (FieldNode & { chainStats: { receipts: number; totalBlocks: number; lastRatio: number | null } | null })[];
  decoders: (FieldNode & { chainStats: { receipts: number; totalBlocks: number; lastRatio: number | null } | null })[];
  flow: TopologyFlow[];
  nucleusNode: { nodeId: string; nodeLabel: string; host: string; chainDepth: number; ts: string; };
  ts: string;
}

interface ChainReceipt {
  receiptId: string; type: string; nodeId: string; sessionId: string;
  chainHead: string; blockCount: number; originalBytes: number;
  compressionRatio?: number; chainValid?: boolean; ts: string; nucleusHmac: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function ago(ts: string | null): string {
  if (!ts) return "—";
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function uptime(ms: number): string {
  if (!ms) return "—";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function shortHex(h: string | null): string {
  if (!h) return "—";
  return `${h.slice(0, 8)}…${h.slice(-6)}`;
}

function statusColor(s: string) {
  if (s === "online")  return "text-emerald-400";
  if (s === "offline") return "text-red-400";
  return "text-zinc-500";
}

function statusDot(s: string) {
  const base = "inline-block w-2 h-2 rounded-full mr-1.5";
  if (s === "online")  return `${base} bg-emerald-400 shadow-[0_0_6px_#34d399]`;
  if (s === "offline") return `${base} bg-red-500`;
  return `${base} bg-zinc-600`;
}

// ── Install snippet ───────────────────────────────────────────────────────────

function InstallSnippet({ mode }: { mode: "encoder" | "decoder" }) {
  const [copied, setCopied] = useState(false);
  const label = mode === "encoder" ? "OtCOMPLY (encoder)" : "Nucleus Platform Decoder (self-hosted)";
  const code = [
    `# Nucleus Field SDK — ${label}`,
    `git clone https://github.com/guardian-posse/nucleus-field-sdk.git /opt/nucleus-field`,
    `cd /opt/nucleus-field`,
    `npm install`,
    `npm run build`,
    ``,
    `# Configure`,
    `cp .env.example .env`,
    `nano .env   # set NUCLEUS_MODE=${mode}, NUCLEUS_NODE_ID, NUCLEUS_API_URL`,
    ``,
    `# Start`,
    `npm start`,
    ``,
    `# Or install as systemd service:`,
    `chmod +x install.sh && sudo ./install.sh`,
  ].join("\n");

  function copy() { navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }

  return (
    <div className="relative bg-zinc-900/80 border border-zinc-700/50 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-700/50">
        <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
          {mode === "encoder" ? "🔵 Encoder VPS" : "🟢 Nucleus Platform / Decoder VPS"} — quick install
        </span>
        <button onClick={copy} className="flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white transition-colors">
          {copied ? <><Check className="w-3 h-3 text-emerald-400" />Copied</> : <><Copy className="w-3 h-3" />Copy</>}
        </button>
      </div>
      <pre className="p-3 text-[11px] text-zinc-300 font-mono overflow-x-auto leading-relaxed">{code}</pre>
    </div>
  );
}

// ── Node card ─────────────────────────────────────────────────────────────────

function NodeCard({ node }: { node: FieldNode & { chainStats: { receipts: number; totalBlocks: number; lastRatio: number | null } | null } }) {
  const isEnc = node.mode === "encoder";
  const accentBorder = isEnc ? "border-blue-500/30" : "border-emerald-500/30";
  const accentGlow   = isEnc ? "shadow-[0_0_20px_rgba(59,130,246,0.06)]" : "shadow-[0_0_20px_rgba(16,185,129,0.06)]";
  const icon = isEnc
    ? <Package className="w-4 h-4 text-blue-400" />
    : <Shield className="w-4 h-4 text-emerald-400" />;

  return (
    <div className={`bg-zinc-900/60 border ${accentBorder} ${accentGlow} rounded-xl p-4 space-y-3`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          {icon}
          <div>
            <div className="text-sm font-semibold text-white">{node.nodeLabel}</div>
            <div className="text-[10px] font-mono text-zinc-400">{node.nodeId}</div>
          </div>
        </div>
        <div className="flex items-center text-[11px]">
          <span className={statusDot(node.status)} />
          <span className={statusColor(node.status)}>{node.status}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="space-y-1">
          <div className="text-zinc-500">Heartbeat</div>
          <div className="text-zinc-300 font-mono">{ago(node.lastHeartbeatAt)}</div>
        </div>
        <div className="space-y-1">
          <div className="text-zinc-500">Uptime</div>
          <div className="text-zinc-300 font-mono">{uptime(node.uptimeMs)}</div>
        </div>
        <div className="space-y-1">
          <div className="text-zinc-500">Sessions</div>
          <div className="text-zinc-300 font-mono">{node.sessionsTotal}</div>
        </div>
        <div className="space-y-1">
          <div className="text-zinc-500">Blocks</div>
          <div className="text-zinc-300 font-mono">{node.blocksTotal.toLocaleString()}</div>
        </div>
        {node.chainStats?.lastRatio != null && (
          <>
            <div className="space-y-1">
              <div className="text-zinc-500">Compression</div>
              <div className="text-emerald-400 font-mono font-semibold">{node.chainStats.lastRatio}×</div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">Receipts</div>
              <div className="text-zinc-300 font-mono">{node.chainStats.receipts}</div>
            </div>
          </>
        )}
      </div>

      {node.lastChainHead && (
        <div className="pt-1 border-t border-zinc-800">
          <div className="text-[10px] text-zinc-400 mb-0.5">Last chain head</div>
          <div className="text-[10px] font-mono text-zinc-400">{shortHex(node.lastChainHead)}</div>
        </div>
      )}
    </div>
  );
}

// ── Receipt row ───────────────────────────────────────────────────────────────

function ReceiptRow({ r }: { r: ChainReceipt }) {
  const isEnc = r.type === "ENCODER-CRTA";
  const isDec = r.type === "DECODER-VERIFY";
  return (
    <tr className="border-b border-zinc-800/50 hover:bg-zinc-800/20 transition-colors">
      <td className="py-2 px-3">
        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
          isEnc ? "bg-blue-500/10 text-blue-400" :
          isDec ? "bg-emerald-500/10 text-emerald-400" :
          "bg-zinc-700/40 text-zinc-300"
        }`}>{r.type}</span>
      </td>
      <td className="py-2 px-3 text-[11px] font-mono text-zinc-300">{r.nodeId}</td>
      <td className="py-2 px-3 text-[11px] font-mono text-zinc-300">{r.sessionId.slice(0, 10)}…</td>
      <td className="py-2 px-3 text-[11px] font-mono text-zinc-300">
        {r.blockCount.toLocaleString()}
        {r.compressionRatio != null && (
          <span className="ml-1 text-emerald-400">× {r.compressionRatio}</span>
        )}
      </td>
      <td className="py-2 px-3">
        {isDec && r.chainValid != null && (
          r.chainValid
            ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
            : <XCircle className="w-3.5 h-3.5 text-red-400" />
        )}
      </td>
      <td className="py-2 px-3 text-[11px] font-mono text-zinc-400">{shortHex(r.chainHead)}</td>
      <td className="py-2 px-3 text-[10px] text-zinc-400">{ago(r.ts)}</td>
    </tr>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function NeurPacFieldTopology() {
  const [topology, setTopology] = useState<TopologyData | null>(null);
  const [chain, setChain]       = useState<ChainReceipt[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [tab, setTab]           = useState<"topology" | "chain" | "install">("topology");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = useCallback(async () => {
    try {
      const [topoRes, chainRes] = await Promise.all([
        fetch(`${API_BASE}nucleus/field/topology`),
        fetch(`${API_BASE}nucleus/field/chain?limit=50`),
      ]);
      if (topoRes.ok)  setTopology(await topoRes.json());
      if (chainRes.ok) { const d = await chainRes.json(); setChain(d.chain ?? []); }
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : "fetch error"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!autoRefresh) return;
    const t = setInterval(() => { void load(); }, 15_000);
    return () => clearInterval(t);
  }, [autoRefresh, load]);

  const TABS = [
    { id: "topology", label: "Live Topology" },
    { id: "chain",    label: `Receipt Chain (${chain.length})` },
    { id: "install",  label: "Install SDK" },
  ] as const;

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <div className="border-b border-zinc-800/60 bg-zinc-900/40 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Radio className="w-5 h-5 text-blue-400" />
                <span className="text-[11px] font-mono text-blue-400/70 uppercase tracking-widest">
                  Nucleus Field Deployment
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">
                Nucleus Field Topology
              </h1>
              <p className="text-zinc-300 text-sm max-w-xl">
                Live view of all field-deployed VPS nodes. Encoder (OtCOMPLY) compresses and seals
                data on-site. Decoder can be <strong className="text-emerald-300">this Nucleus platform</strong>{" "}
                or any authorized VPS — verifies the CRTA chain end-to-end. Only receipts reach
                Nucleus — raw data stays on-node.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setAutoRefresh(r => !r)}
                className={`flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded border transition-all ${
                  autoRefresh
                    ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                    : "border-zinc-700 text-zinc-400"
                }`}
              >
                <Zap className="w-3 h-3" />
                {autoRefresh ? "Live" : "Paused"}
              </button>
              <button onClick={() => { setLoading(true); void load(); }}
                className="flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 transition-all">
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
              </button>
            </div>
          </div>

          {/* Summary badges */}
          {topology && (
            <div className="flex flex-wrap gap-3 mt-5">
              {[
                { label: "Total Nodes",     val: topology.summary.totalNodes,    col: "text-white" },
                { label: "Online",          val: topology.summary.onlineNodes,   col: "text-emerald-400" },
                { label: "Encoders",        val: topology.summary.encoderNodes,  col: "text-blue-400" },
                { label: "Decoders",        val: topology.summary.decoderNodes,  col: "text-violet-400" },
                { label: "Chain Receipts",  val: topology.summary.totalReceipts, col: "text-amber-400" },
              ].map(({ label, val, col }) => (
                <div key={label} className="bg-zinc-800/40 border border-zinc-700/40 rounded-lg px-3 py-2 text-center min-w-[80px]">
                  <div className={`text-lg font-bold font-mono ${col}`}>{val}</div>
                  <div className="text-[10px] text-zinc-400">{label}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-zinc-800/60">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex gap-1">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-all ${
                  tab === t.id
                    ? "border-blue-400 text-white"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}>{t.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {error && (
          <div className="mb-6 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* ── Topology tab ────────────────────────────────────────────────── */}
        {tab === "topology" && (
          <div className="space-y-8">
            {/* Flow diagram */}
            <div className="bg-zinc-900/40 border border-zinc-700/40 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-zinc-300 flex items-center gap-2">
                  <Link className="w-4 h-4 text-blue-400" /> End-to-End Flow
                </h2>
                {topology && (
                  <span className="text-[10px] text-zinc-500 font-mono">
                    updated {ago(topology.ts)}
                  </span>
                )}
              </div>

              {!loading && error && (
                <div className="text-sm text-rose-400/80 flex items-center gap-2 py-2">
                  <span>⚠</span> API server offline — field nodes will appear once the API is running.
                </div>
              )}
              {topology ? (
                <div className="flex items-stretch gap-4 overflow-x-auto pb-2">
                  {/* Encoders */}
                  <div className="flex flex-col gap-2 min-w-[180px]">
                    <div className="text-[10px] font-mono text-blue-400/70 uppercase tracking-wider mb-1">Encoder VPS</div>
                    {topology.encoders.length === 0 ? (
                      <div className="text-sm text-zinc-600 italic">No encoders registered</div>
                    ) : topology.encoders.map(enc => (
                      <div key={enc.nodeId} className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3 text-xs">
                        <div className="flex items-center gap-1 mb-1">
                          <span className={statusDot(enc.status)} />
                          <span className="font-medium text-white">{enc.nodeLabel}</span>
                        </div>
                        <div className="text-zinc-500 font-mono text-[10px]">{enc.nodeId}</div>
                        {enc.chainStats?.lastRatio && (
                          <div className="mt-1 text-emerald-400 font-mono text-[10px] font-bold">
                            {enc.chainStats.lastRatio}× compression
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Arrow */}
                  <div className="flex flex-col items-center justify-center min-w-[120px] gap-1">
                    <div className="text-[9px] font-mono text-zinc-600 text-center">compressed payload</div>
                    <div className="text-[9px] font-mono text-blue-400/60 text-center">+ CRTA chain tag</div>
                    <ArrowRight className="w-8 h-8 text-zinc-600" />
                    <div className="text-[9px] font-mono text-zinc-700 text-center">raw data stays on-node</div>
                  </div>

                  {/* Decoders */}
                  <div className="flex flex-col gap-2 min-w-[180px]">
                    <div className="text-[10px] font-mono text-emerald-400/70 uppercase tracking-wider mb-1">Decoder VPS</div>
                    {topology.decoders.length === 0 ? (
                      <div className="text-sm text-zinc-600 italic">No decoders registered</div>
                    ) : topology.decoders.map(dec => (
                      <div key={dec.nodeId} className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 text-xs">
                        <div className="flex items-center gap-1 mb-1">
                          <span className={statusDot(dec.status)} />
                          <span className="font-medium text-white">{dec.nodeLabel}</span>
                        </div>
                        <div className="text-zinc-500 font-mono text-[10px]">{dec.nodeId}</div>
                        {dec.chainStats?.receipts != null && (
                          <div className="mt-1 text-zinc-400 font-mono text-[10px]">
                            {dec.chainStats.receipts} verify receipts
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Arrow to Nucleus */}
                  <div className="flex flex-col items-center justify-center min-w-[120px] gap-1">
                    <div className="text-[9px] font-mono text-zinc-600 text-center">receipts only</div>
                    <div className="text-[9px] font-mono text-amber-400/60 text-center">HMAC-bound</div>
                    <ArrowRight className="w-8 h-8 text-zinc-600" />
                    <div className="text-[9px] font-mono text-zinc-700 text-center">no raw data</div>
                  </div>

                  {/* Nucleus */}
                  <div className="flex flex-col gap-2 min-w-[180px]">
                    <div className="text-[10px] font-mono text-amber-400/70 uppercase tracking-wider mb-1">Nucleus</div>
                    {topology.nucleusNode && (
                      <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3 text-xs">
                        <div className="flex items-center gap-1 mb-1">
                          <span className="inline-block w-2 h-2 rounded-full mr-1.5 bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                          <span className="font-medium text-white">{topology.nucleusNode.nodeLabel}</span>
                        </div>
                        <div className="text-zinc-500 font-mono text-[10px]">{topology.nucleusNode.host}</div>
                        <div className="mt-1 text-amber-400 font-mono text-[10px] font-bold">
                          {topology.nucleusNode.chainDepth} receipts
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`text-sm ${loading ? "text-zinc-400 animate-pulse" : "text-zinc-400 italic"}`}>
                  {loading ? "Loading topology…" : "No field nodes registered yet — install the SDK below to connect your first node."}
                </div>
              )}
            </div>

            {/* Node grid */}
            {topology && (topology.encoders.length > 0 || topology.decoders.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[...topology.encoders, ...topology.decoders].map(n => (
                  <NodeCard key={n.nodeId} node={n} />
                ))}
              </div>
            )}

            {topology && topology.encoders.length === 0 && topology.decoders.length === 0 && (
              <div className="text-center py-16">
                <Server className="w-10 h-10 text-zinc-700 mx-auto mb-3" />
                <p className="text-zinc-500 text-sm mb-1">No field nodes registered yet</p>
                <p className="text-zinc-600 text-xs">
                  Install the Nucleus Field SDK on your OtCOMPLY and gpcybersecurity.com VPS nodes,
                  then call <code className="bg-zinc-800 px-1 rounded font-mono">/api/nucleus/field/register-node</code>
                </p>
                <button onClick={() => setTab("install")}
                  className="mt-4 flex items-center gap-1.5 mx-auto text-xs text-blue-400 hover:text-blue-300 border border-blue-500/30 px-3 py-1.5 rounded hover:bg-blue-500/10 transition-all">
                  <Download className="w-3 h-3" /> See install guide
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Chain tab ───────────────────────────────────────────────────── */}
        {tab === "chain" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-300 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-400" /> CRTA Receipt Chain
                <span className="text-[10px] font-mono text-zinc-600">(Nucleus-bound, newest first)</span>
              </h2>
            </div>
            {chain.length === 0 ? (
              <div className="text-center py-12 text-zinc-600 text-sm">No receipts yet</div>
            ) : (
              <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[10px] font-mono text-zinc-600 uppercase tracking-wider">
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Node</th>
                      <th className="px-3 py-2">Session</th>
                      <th className="px-3 py-2">Blocks</th>
                      <th className="px-3 py-2">Valid</th>
                      <th className="px-3 py-2">Chain Head</th>
                      <th className="px-3 py-2">Age</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chain.map(r => <ReceiptRow key={r.receiptId} r={r} />)}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── Install tab ─────────────────────────────────────────────────── */}
        {tab === "install" && (
          <div className="space-y-8">
            {/* Architecture overview */}
            <div className="bg-zinc-900/40 border border-zinc-700/40 rounded-xl p-6">
              <h2 className="text-sm font-semibold text-zinc-300 mb-3 flex items-center gap-2">
                <Server className="w-4 h-4 text-blue-400" /> Split-Field Architecture
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12px]">
                {[
                  {
                    icon: <Package className="w-4 h-4 text-blue-400" />,
                    title: "OtCOMPLY VPS", sub: "Encoder node", color: "border-blue-500/30",
                    points: ["Compresses OT/sensor data locally", "Starts CRTA session chain", "Sends payload → decoder VPS", "Sends receipt only → Nucleus"],
                  },
                  {
                    icon: <Shield className="w-4 h-4 text-emerald-400" />,
                    title: "Nucleus Platform Decoder", sub: "Built-in or external VPS", color: "border-emerald-500/30",
                    points: ["Receives compressed payload from encoder", "Verifies CRTA chain end-to-end locally", "Raises alert if chain broken or tampered", "Sends verify receipt → Nucleus (same host OK)"],
                  },
                  {
                    icon: <Radio className="w-4 h-4 text-amber-400" />,
                    title: "Nucleus", sub: "Governance hub", color: "border-amber-500/30",
                    points: ["Receives only HMAC receipts", "Maintains field node registry", "Shows live topology + chain audit", "Raw data never arrives here"],
                  },
                ].map(({ icon, title, sub, color, points }) => (
                  <div key={title} className={`border ${color} rounded-lg p-4 space-y-2`}>
                    <div className="flex items-center gap-2">{icon}<div><div className="font-semibold text-white">{title}</div><div className="text-zinc-400 text-[10px]">{sub}</div></div></div>
                    <ul className="space-y-1">
                      {points.map(p => <li key={p} className="text-zinc-400 flex items-start gap-1.5"><span className="text-zinc-600 mt-0.5">▸</span>{p}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Env vars */}
            <div className="bg-zinc-900/40 border border-zinc-700/40 rounded-xl p-6 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-300 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-violet-400" /> Environment Variables
              </h2>
              <div className="space-y-2 text-[12px]">
                {[
                  { k: "NUCLEUS_MODE", v: "encoder | decoder", d: "Required. Which role this VPS plays." },
                  { k: "NUCLEUS_NODE_ID", v: "e.g. otcomply-vps-01", d: "Unique ID for this node in Nucleus." },
                  { k: "NUCLEUS_API_URL", v: "https://your-api.replit.app/api-server", d: "Where to send heartbeats + receipts." },
                  { k: "NUCLEUS_SESSION_KEY_HEX", v: "64-char hex (openssl rand -hex 32)", d: "CRTA HMAC key. Keep private on-node." },
                  { k: "DECODER_ENDPOINT_URL", v: "https://your-nucleus.replit.app/api-server/api/nucleus/field/decode  OR  https://your-vps/decode", d: "Encoder side only — Nucleus platform or any authorized decoder VPS." },
                  { k: "PORT", v: "7340", d: "Local HTTP port for the field API." },
                ].map(({ k, v, d }) => (
                  <div key={k} className="grid grid-cols-[1fr_1fr_2fr] gap-3 py-2 border-b border-zinc-800/50">
                    <code className="font-mono text-amber-300">{k}</code>
                    <code className="font-mono text-zinc-400">{v}</code>
                    <span className="text-zinc-500">{d}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Install snippets */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-blue-300 mb-3 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" /> Encoder VPS (OtCOMPLY)
                </h3>
                <InstallSnippet mode="encoder" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-emerald-300 mb-3 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" /> Decoder (Nucleus platform or external VPS)
                </h3>
                <InstallSnippet mode="decoder" />
              </div>
            </div>

            {/* Register node example */}
            <div className="bg-zinc-900/40 border border-zinc-700/40 rounded-xl p-6">
              <h2 className="text-sm font-semibold text-zinc-300 flex items-center gap-2 mb-3">
                <Link className="w-4 h-4 text-blue-400" /> Register a Node with Nucleus
              </h2>
              <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">{
`curl -X POST https://<your-nucleus>/api-server/api/nucleus/field/register-node \\
  -H "Content-Type: application/json" \\
  -d '{
    "nodeId":    "otcomply-vps-01",
    "nodeLabel": "OtCOMPLY Encoder",
    "mode":      "encoder",
    "platform":  "otcomply"
  }'

# ➜ Returns: nodeId, registeredAt, nucleusEndpoints, NFREG-CR receipt`
              }</pre>
            </div>

            {/* Clock honesty note */}
            <div className="bg-zinc-800/30 border border-zinc-700/30 rounded-lg px-4 py-3 text-[11px] text-zinc-500">
              <span className="font-semibold text-zinc-400">Honesty note:</span>{" "}
              The Nucleus Field SDK ships a demo-grade codec (GCQ-lite EMA centroids, APWR distance-penalty, real HMAC-SHA256 CRTA chain).
              Production encoding uses the full Nucleus GCQ codec via the C-ABI seam in the native harness —
              the codec.ts module is the drop-in point. All CRTA chain arithmetic is production-quality.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
