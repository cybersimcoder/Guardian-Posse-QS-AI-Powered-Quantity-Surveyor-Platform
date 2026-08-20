import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { 
  Server, Cpu, Radio, Shield, Download, ChevronRight, Activity, 
  TerminalSquare, Clock, Hash, CheckCircle2, AlertTriangle, 
  ArrowRight, Wifi, WifiOff, RefreshCw, Box
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface TelemetryNode {
  node_id: string;
  role: "field" | "relay" | "hub";
  label: string;
  status: "online" | "offline" | "unknown";
  last_seen: string | null;
  ip_address: string | null;
}

interface TelemetryPacket {
  id: number;
  node_id: string;
  epoch_seq: number | string;
  payload: Record<string, unknown>;
  crta_hash: string;
  verified: boolean;
  received_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function roleIcon(role: string) {
  if (role === "field") return <Cpu className="w-5 h-5" />;
  if (role === "relay") return <Radio className="w-5 h-5" />;
  return <Server className="w-5 h-5" />;
}

function roleColor(role: string) {
  if (role === "field") return "text-emerald-400 bg-emerald-400/10 border-emerald-400/30";
  if (role === "relay") return "text-sky-400 bg-sky-400/10 border-sky-400/30";
  return "text-primary bg-primary/10 border-primary/30";
}

function elapsed(ts: string | null): string {
  if (!ts) return "never";
  const diff = Date.now() - new Date(ts).getTime();
  if (diff < 5000) return "just now";
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}

function shortHash(h: string) { return h ? `${h.slice(0, 8)}…${h.slice(-4)}` : "—"; }

// ── Main Component ────────────────────────────────────────────────────────────
export default function SovereignPiDemo() {
  const [nodes, setNodes] = useState<TelemetryNode[]>([]);
  const [packets, setPackets] = useState<TelemetryPacket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const { isLoaded, isSignedIn, apiSessionStatus } = useAuth();
  const api = getApiBase();

  const fetchData = useCallback(async () => {
    if (apiSessionStatus !== "ready") return;
    try {
      setLoading(true);
      const [nodesRes, packetsRes] = await Promise.all([
        fetch(`${api}/api/telemetry/nodes`, { credentials: "include" }),
        fetch(`${api}/api/telemetry/packets?limit=30`, { credentials: "include" })
      ]);
      
      if (!nodesRes.ok || !packetsRes.ok) {
        throw new Error(`HTTP Error: Nodes ${nodesRes.status}, Packets ${packetsRes.status}`);
      }
      
      const nodesData = await nodesRes.json();
      const packetsData = await packetsRes.json();
      
      setNodes(nodesData.nodes ?? []);
      setPackets(packetsData.packets ?? []);
      setError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch telemetry data");
    } finally {
      setLoading(false);
    }
  }, [api, apiSessionStatus]);

  useEffect(() => {
    if (isLoaded && isSignedIn && apiSessionStatus === "ready") {
      fetchData();
      const interval = setInterval(fetchData, 15000);
      return () => clearInterval(interval);
    }
  }, [isLoaded, isSignedIn, apiSessionStatus, fetchData]);

  useEffect(() => {
    if (isLoaded && (!isSignedIn || apiSessionStatus !== "ready")) {
      setLoading(false);
      setError("Connected telemetry is unavailable until a signed-in API session is ready.");
    }
  }, [apiSessionStatus, isLoaded, isSignedIn]);

  const onlineNodesCount = nodes.filter(n => n.status === "online").length;

  return (
    <div className="min-h-screen bg-[#060B14] text-slate-300 font-sans selection:bg-primary/30">
      
      {/* ── Top Nav / Status Bar ────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0D1627]/80 backdrop-blur-md px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center">
              <Activity className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight leading-none mb-1">
                SovereignPi Demo
              </h1>
              <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <span>Walkthrough</span>
                <span className="w-1 h-1 rounded-full bg-slate-600" />
                <span>FAM-PCT</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-xs font-mono">
              {loading ? (
                <span className="flex items-center gap-1.5 text-slate-400">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Fetching...
                </span>
              ) : error ? (
                <span className="flex items-center gap-1.5 text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5" /> Error
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Clock className="w-3.5 h-3.5" /> 
                  {lastRefreshed ? lastRefreshed.toLocaleTimeString() : "—"}
                </span>
              )}
            </div>
            <div
              aria-label="ARM64 Pi release unavailable from this x64 build"
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-500/10 border border-slate-500/30 text-slate-400 text-xs font-bold"
            >
              <Box className="w-4 h-4" />
              ARM64 Pi release unavailable
            </div>
          </div>
        </div>
      </header>

      {/* ── Main Content ────────────────────────────────────────────────────── */}
      <main className="max-w-6xl mx-auto px-6 py-12 space-y-16">
        {error && (
          <div role="alert" className="rounded-xl border border-red-400/25 bg-red-400/5 px-4 py-3 text-xs text-red-200">
            <span className="font-semibold">Telemetry unavailable:</span> {error}
          </div>
        )}
        
        {/* Intro Section */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <h2 className="text-3xl font-black text-white tracking-tight">
              Air-gapped telemetry, <br />
              verification-ready.
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed max-w-lg">
              SovereignPi is a field-deployable, hub-connected telemetry system for OT/IT
              environments. Nodes appear here only after an operator installs and configures
              them against a shared hub. This walkthrough shows API-reported node roles and
              the explicit verified-versus-legacy receipt status.
            </p>
            <div className="flex items-center gap-4">
              <Link href="/pi-telemetry?tab=topology" className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#060B14] hover:bg-slate-200 text-xs font-bold transition-colors">
                Open Hub Telemetry
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
          
          <div className="bg-[#0D1627] border border-white/10 rounded-2xl p-6 relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-500 mb-6 flex items-center gap-2">
              <Shield className="w-4 h-4" /> Security Model
            </h3>
            <ul className="space-y-4 text-sm text-slate-300">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-1">Per-Epoch CRTA Receipts</strong>
                  <span className="text-slate-500 text-xs">Signed receipts are verified in sequence; PI2 bootstrap telemetry remains visibly marked legacy until device-key enrollment is complete.</span>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-1">Relay Resilience</strong>
                  <span className="text-slate-500 text-xs">If upstream goes offline, the PI2 relay caches packets and replays them upon reconnection without data loss.</span>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-1">No Implicit Trust</strong>
                  <span className="text-slate-500 text-xs">A node key must be enrolled before a signed receipt is accepted by the hub.</span>
                </div>
              </li>
            </ul>
          </div>
        </section>

        {/* ── Node Topology Walkthrough ─────────────────────────────────────── */}
        <section className="space-y-6">
          <div className="flex items-end justify-between pb-4 border-b border-white/10">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
                Step 1: Network Topology & Nodes
              </h2>
              <p className="text-xs text-slate-500">Live observations reported through an explicitly configured shared hub; LAN auto-discovery and direct peer-to-peer transport are not implemented.</p>
            </div>
            <Link href="/pi-telemetry?tab=topology" className="flex items-center gap-1.5 text-xs font-mono text-primary hover:text-primary/80 transition-colors">
              View Topology Tab <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400">Live Telemetry Nodes</h3>
              <div className="text-xs font-mono">
                <span className="text-white font-bold">{onlineNodesCount}</span>
                <span className="text-slate-500"> / {nodes.length} online</span>
              </div>
            </div>

            {loading && nodes.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-3">
                <RefreshCw className="w-6 h-6 animate-spin" />
                <span className="text-xs font-mono">Querying network...</span>
              </div>
            ) : nodes.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <WifiOff className="w-10 h-10 text-slate-600 mb-4" />
                <p className="text-sm text-slate-300 font-bold mb-1">No live nodes detected</p>
                <p className="text-xs text-slate-500 max-w-sm mb-6">
                  No nodes are configured for this hub yet. Install field agents with the hub
                  address to populate this table; this page does not scan the LAN for devices.
                  Zero-data states are preserved exactly as reported by the API server.
                </p>
                <Link href="/pi-telemetry?tab=install" className="px-4 py-2 rounded border border-white/20 text-xs font-mono hover:bg-white/5 transition-colors">
                  Agent Install Instructions
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {nodes.map(node => (
                  <div key={node.node_id} className={`p-4 rounded-xl border ${node.status === "online" ? "bg-emerald-950/10 border-emerald-900/30" : "bg-white/5 border-white/10"}`}>
                    <div className="flex items-start justify-between mb-4">
                      <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded border ${roleColor(node.role)}`}>
                        {roleIcon(node.role)}
                        <span className="text-[10px] font-bold uppercase tracking-wider">{node.role}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${node.status === "online" ? "bg-emerald-500 animate-pulse" : node.status === "offline" ? "bg-red-500" : "bg-slate-500"}`} />
                        <span className={`text-[10px] uppercase tracking-wider font-bold ${node.status === "online" ? "text-emerald-500" : "text-slate-500"}`}>
                          {node.status}
                        </span>
                      </div>
                    </div>
                    <h4 className="text-sm font-bold text-white mb-1">{node.label}</h4>
                    <p className="text-[10px] font-mono text-slate-500 mb-4 truncate">{node.node_id}</p>
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono pt-3 border-t border-white/5">
                      <div>
                        <span className="text-slate-600 block mb-0.5">Last Seen</span>
                        <span className="text-slate-400">{elapsed(node.last_seen)}</span>
                      </div>
                      <div>
                        <span className="text-slate-600 block mb-0.5">IP Address</span>
                        <span className="text-slate-400">{node.ip_address || "—"}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── Packet Stream Walkthrough ──────────────────────────────────────── */}
        <section className="space-y-6">
          <div className="flex items-end justify-between pb-4 border-b border-white/10">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
                Step 2: Attested Packet Stream
              </h2>
              <p className="text-xs text-slate-500">Inspecting recent verified payloads.</p>
            </div>
            <Link href="/pi-telemetry?tab=stream" className="flex items-center gap-1.5 text-xs font-mono text-primary hover:text-primary/80 transition-colors">
              View Stream Tab <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-black/20">
              <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400">Recent Ledger ({packets.length})</h3>
              <TerminalSquare className="w-4 h-4 text-slate-600" />
            </div>

            {loading && packets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-3">
                <RefreshCw className="w-6 h-6 animate-spin" />
                <span className="text-xs font-mono">Awaiting packets...</span>
              </div>
            ) : packets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Activity className="w-10 h-10 text-slate-700 mb-4" />
                <p className="text-sm text-slate-300 font-bold mb-1">No telemetry packets received</p>
                <p className="text-xs text-slate-500 max-w-sm">
                  The API has not recorded any validated packets yet. Ensure the PI1 node is online and generating epochs.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/5 bg-[#060B14]">
                      <th className="px-4 py-3 text-[10px] font-mono text-slate-500 font-normal">Node ID</th>
                      <th className="px-4 py-3 text-[10px] font-mono text-slate-500 font-normal">Epoch</th>
                      <th className="px-4 py-3 text-[10px] font-mono text-slate-500 font-normal">Payload Sample</th>
                      <th className="px-4 py-3 text-[10px] font-mono text-slate-500 font-normal">CRTA Hash</th>
                      <th className="px-4 py-3 text-[10px] font-mono text-slate-500 font-normal text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono text-xs">
                    {packets.map(pkt => (
                      <tr key={pkt.id} className="hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 text-slate-400 max-w-[120px] truncate" title={pkt.node_id}>
                          {pkt.node_id}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {pkt.epoch_seq}
                        </td>
                        <td className="px-4 py-3 max-w-[200px] truncate text-slate-500">
                          {JSON.stringify(pkt.payload)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-1 rounded bg-black/40 border border-white/5 text-primary">
                            {shortHash(pkt.crta_hash)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-[10px] text-slate-500">{elapsed(pkt.received_at)}</span>
                            {pkt.verified ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-500" />
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

      </main>
    </div>
  );
}
