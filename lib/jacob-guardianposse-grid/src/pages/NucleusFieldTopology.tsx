/**
 * Nucleus Field Topology
 *
 * Live view of all registered VPS field nodes — encoder (OtCOMPLY) and
 * decoder (gpcybersecurity.com) — plus the CRTA receipt chain flowing
 * through Nucleus. Shows the split-field architecture in real time.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Server, ArrowRight, RefreshCw, CheckCircle, XCircle, Clock,
  Radio, Shield, Package, BarChart3, Link, Zap, Download,
  Terminal, Copy, Check
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { API_BASE } from "@/lib/api";
import { SpiderClawPaywallGate } from "@/components/SpiderClawPaywallGate";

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

function randHex(len = 8): string {
  return Array.from({ length: len }, () =>
    Math.floor(Math.random() * 16).toString(16)).join("");
}

// ── Demo flow diagram ─────────────────────────────────────────────────────────
// Always-visible animated demo of the full Nucleus CRTA Encoder→Decoder→Hub cycle

function DemoFlowDiagram() {
  const [phase, setPhase] = useState(0); // 0=encode 1=payload-fly 2=verify 3=receipt-fly
  const countRef = useRef(47);
  const [count,  setCount]  = useState(47);
  const [head,   setHead]   = useState(() => `${randHex(8)}…${randHex(6)}`);
  const [tag,    setTag]    = useState(() => randHex(12));
  const [enc,    setEnc]    = useState("0.28");
  const [ver,    setVer]    = useState("0.31");
  const [ratio,  setRatio]  = useState("8.4");
  const [log,    setLog]    = useState<string[]>([
    `CRTA-INIT  session/${randHex(6)}  OK`,
    `ENCODE     ${randHex(8)}  8.4×  0.28ms`,
    `VERIFY     chain/47  hmac/${randHex(8)}  0.31ms`,
  ]);

  useEffect(() => {
    const t = setInterval(() => {
      setPhase(p => {
        const next = (p + 1) % 4;
        if (next === 0) {
          const newEnc  = (0.22 + Math.random() * 0.12).toFixed(2);
          const newVer  = (0.24 + Math.random() * 0.14).toFixed(2);
          const newRatio = (7.8 + Math.random() * 1.8).toFixed(1);
          const newTag  = randHex(12);
          const newHead = `${randHex(8)}…${randHex(6)}`;
          countRef.current += 1;
          const c = countRef.current;
          setCount(c);
          setHead(newHead);
          setTag(newTag);
          setEnc(newEnc);
          setVer(newVer);
          setRatio(newRatio);
          setLog(prev => [
            ...prev.slice(-4),
            `ENCODE     ${randHex(8)}  ${newRatio}×  ${newEnc}ms`,
            `VERIFY     chain/${c}  hmac/${randHex(8)}  ${newVer}ms`,
          ]);
        }
        return next;
      });
    }, 900);
    return () => clearInterval(t);
  }, []);

  const encActive  = phase === 0;
  const payFly     = phase === 1;
  const decActive  = phase === 2;
  const rcptFly    = phase === 3;

  return (
    <div className="space-y-4">
      {/* Badge row */}
      <div className="flex items-center flex-wrap gap-2">
        <span className="text-[13px] font-mono px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-400 bg-emerald-500/10 uppercase tracking-widest animate-pulse">
          ◉ Live Demo
        </span>
        <span className="text-[13px] font-mono px-2 py-0.5 rounded border border-violet-500/40 text-violet-400 bg-violet-500/10 uppercase tracking-widest">
          Sub-1ms CRTA
        </span>
        <span className="text-[13px] font-mono px-2 py-0.5 rounded border border-blue-500/30 text-blue-400 bg-blue-500/10 uppercase tracking-widest">
          Zero raw-data egress
        </span>
        <span className="text-[13px] font-mono text-zinc-500 ml-1">
          OtCOMPLY Encoder → Nucleus Platform Decoder → Governance Hub
        </span>
      </div>

      {/* Flow diagram */}
      <div className="flex items-stretch gap-3 overflow-x-auto pb-2 min-w-0">

        {/* Encoder VPS */}
        <div className={`min-w-[168px] rounded-xl p-4 border transition-all duration-500 ${
          encActive
            ? "border-blue-400/70 bg-blue-500/10 shadow-[0_0_24px_rgba(59,130,246,0.18)]"
            : "border-blue-500/25 bg-blue-500/5"
        }`}>
          <div className="flex items-center gap-2 mb-2">
            <Package className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="text-[13px] font-bold text-white">Encoder VPS</span>
          </div>
          <div className="text-[13px] font-mono text-blue-300/50 mb-3">OtCOMPLY node</div>

          <div className={`text-[13px] font-mono uppercase tracking-widest mb-3 ${
            encActive ? "text-blue-400 animate-pulse" : "text-zinc-500"
          }`}>{encActive ? "◉ ENCODING…" : "● READY"}</div>

          <div className="space-y-1.5 text-[13px]">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Encode time</span>
              <span className="font-mono font-bold text-blue-300">{enc}ms</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Compression</span>
              <span className="font-mono font-bold text-emerald-400">{ratio}×</span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-zinc-800/80">
            <div className="text-[8px] text-zinc-400 mb-0.5 uppercase tracking-wide">CRTA session tag</div>
            <div className={`text-[13px] font-mono break-all transition-colors ${encActive ? "text-blue-300" : "text-zinc-500"}`}>
              {tag.slice(0, 8)}…{tag.slice(-4)}
            </div>
          </div>
        </div>

        {/* Arrow 1: Encoder → Decoder */}
        <div className="flex flex-col items-center justify-center min-w-[88px] gap-1.5 shrink-0">
          <div className="text-[8px] font-mono text-zinc-500 text-center leading-tight">compressed<br/>payload</div>
          <div className="relative w-full h-5 flex items-center">
            <div className="w-full h-px bg-gradient-to-r from-blue-500/40 to-emerald-500/40" />
            <AnimatePresence>
              {payFly && (
                <motion.div
                  key={`pay-${count}`}
                  initial={{ left: 0 }}
                  animate={{ left: "calc(100% - 10px)" }}
                  exit={{ opacity: 0, scale: 0 }}
                  transition={{ duration: 0.82, ease: "easeInOut" }}
                  className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-blue-400 shadow-[0_0_10px_#60a5fa]"
                  style={{ position: "absolute" }}
                />
              )}
            </AnimatePresence>
            <ArrowRight className="absolute right-0 w-3 h-3 text-zinc-500" />
          </div>
          <div className="text-[8px] font-mono text-blue-400/60 text-center leading-tight">+ CRTA tag</div>
        </div>

        {/* Decoder / Nucleus Platform */}
        <div className={`min-w-[168px] rounded-xl p-4 border transition-all duration-500 ${
          decActive
            ? "border-emerald-400/70 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.18)]"
            : "border-emerald-500/25 bg-emerald-500/5"
        }`}>
          <div className="flex items-center gap-2 mb-2">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-[13px] font-bold text-white">Decoder</span>
          </div>
          <div className="text-[13px] font-mono text-emerald-300/50 mb-3">Nucleus Platform</div>

          <div className={`text-[13px] font-mono uppercase tracking-widest mb-3 ${
            decActive ? "text-emerald-400 animate-pulse" : "text-zinc-500"
          }`}>{decActive ? "◉ VERIFYING…" : "● STANDBY"}</div>

          <div className="space-y-1.5 text-[13px]">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Verify time</span>
              <span className="font-mono font-bold text-emerald-300">{ver}ms</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Chain status</span>
              <span className={`font-mono font-bold ${decActive || rcptFly ? "text-emerald-400" : "text-zinc-500"}`}>
                {decActive || rcptFly ? "VALID ✓" : "—"}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-zinc-800/80">
            <div className="text-[8px] text-zinc-400 mb-0.5 uppercase tracking-wide">Verify receipts</div>
            <div className="text-[13px] font-mono text-emerald-400">{count} issued</div>
          </div>
        </div>

        {/* Arrow 2: Decoder → Nucleus (receipts only) */}
        <div className="flex flex-col items-center justify-center min-w-[88px] gap-1.5 shrink-0">
          <div className="text-[8px] font-mono text-zinc-500 text-center leading-tight">receipt only<br/>no raw data</div>
          <div className="relative w-full h-5 flex items-center">
            <div className="w-full h-px bg-gradient-to-r from-emerald-500/40 to-amber-500/40" />
            <AnimatePresence>
              {rcptFly && (
                <motion.div
                  key={`rcpt-${count}`}
                  initial={{ left: 0 }}
                  animate={{ left: "calc(100% - 10px)" }}
                  exit={{ opacity: 0, scale: 0 }}
                  transition={{ duration: 0.82, ease: "easeInOut" }}
                  className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#fbbf24]"
                  style={{ position: "absolute" }}
                />
              )}
            </AnimatePresence>
            <ArrowRight className="absolute right-0 w-3 h-3 text-zinc-500" />
          </div>
          <div className="text-[8px] font-mono text-amber-400/60 text-center leading-tight">HMAC-bound</div>
        </div>

        {/* Nucleus Hub */}
        <div className={`min-w-[168px] rounded-xl p-4 border transition-all duration-500 ${
          rcptFly
            ? "border-amber-400/60 bg-amber-500/8 shadow-[0_0_20px_rgba(251,191,36,0.14)]"
            : "border-amber-500/25 bg-amber-500/5"
        }`}>
          <div className="flex items-center gap-2 mb-2">
            <Radio className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-[13px] font-bold text-white">Nucleus Hub</span>
          </div>
          <div className="text-[13px] font-mono text-amber-300/50 mb-3">Governance root</div>

          <div className="text-[13px] font-mono text-amber-400 uppercase tracking-widest mb-3">
            ● ONLINE
          </div>

          <div className="space-y-1.5 text-[13px]">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Chain depth</span>
              <span className="font-mono font-bold text-amber-300">{count}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Raw data in</span>
              <span className="font-mono font-bold text-emerald-400">NONE ✓</span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-zinc-800/80">
            <div className="text-[8px] text-zinc-400 mb-0.5 uppercase tracking-wide">Chain head</div>
            <div className="text-[13px] font-mono text-amber-400/80">{head}</div>
          </div>
        </div>
      </div>

      {/* Rolling CRTA chain log */}
      <div className="bg-zinc-950 border border-zinc-800/80 rounded-lg px-4 py-3">
        <div className="text-[8px] font-mono text-zinc-400 uppercase tracking-widest mb-2">CRTA Chain Log</div>
        <div className="space-y-0.5 font-mono text-[13px]">
          {log.slice(-4).map((line, i, arr) => (
            <div key={i} className={i === arr.length - 1 ? "text-emerald-400" : i === arr.length - 2 ? "text-zinc-400" : "text-zinc-500"}>
              {line}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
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
        <span className="text-[13px] font-mono text-zinc-400 uppercase tracking-wider">
          {mode === "encoder" ? "🔵 Encoder VPS" : "🟢 Nucleus Platform / Decoder VPS"} — quick install
        </span>
        <button onClick={copy} className="flex items-center gap-1 text-[13px] text-zinc-400 hover:text-white transition-colors">
          {copied ? <><Check className="w-3 h-3 text-emerald-400" />Copied</> : <><Copy className="w-3 h-3" />Copy</>}
        </button>
      </div>
      <pre className="p-3 text-[13px] text-zinc-300 font-mono overflow-x-auto leading-relaxed">{code}</pre>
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
            <div className="text-[13px] font-mono text-zinc-400">{node.nodeId}</div>
          </div>
        </div>
        <div className="flex items-center text-[13px]">
          <span className={statusDot(node.status)} />
          <span className={statusColor(node.status)}>{node.status}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[13px]">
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
          <div className="text-[13px] text-zinc-400 mb-0.5">Last chain head</div>
          <div className="text-[13px] font-mono text-zinc-400">{shortHex(node.lastChainHead)}</div>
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
        <span className={`text-[13px] font-mono font-bold px-1.5 py-0.5 rounded ${
          isEnc ? "bg-blue-500/10 text-blue-400" :
          isDec ? "bg-emerald-500/10 text-emerald-400" :
          "bg-zinc-700/40 text-zinc-300"
        }`}>{r.type}</span>
      </td>
      <td className="py-2 px-3 text-[13px] font-mono text-zinc-300">{r.nodeId}</td>
      <td className="py-2 px-3 text-[13px] font-mono text-zinc-300">{r.sessionId.slice(0, 10)}…</td>
      <td className="py-2 px-3 text-[13px] font-mono text-zinc-300">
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
      <td className="py-2 px-3 text-[13px] font-mono text-zinc-400">{shortHex(r.chainHead)}</td>
      <td className="py-2 px-3 text-[13px] text-zinc-400">{ago(r.ts)}</td>
    </tr>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function NucleusFieldTopology() {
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
                <span className="text-[13px] font-mono text-blue-400/70 uppercase tracking-widest">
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
                className={`flex items-center gap-1.5 text-[13px] px-3 py-1.5 rounded border transition-all ${
                  autoRefresh
                    ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                    : "border-zinc-700 text-zinc-400"
                }`}
              >
                <Zap className="w-3 h-3" />
                {autoRefresh ? "Live" : "Paused"}
              </button>
              <button onClick={() => { setLoading(true); void load(); }}
                className="flex items-center gap-1.5 text-[13px] px-3 py-1.5 rounded border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 transition-all">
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
                  <div className="text-[13px] text-zinc-400">{label}</div>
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
                  <span className="text-[13px] text-zinc-500 font-mono">
                    updated {ago(topology.ts)}
                  </span>
                )}
              </div>

              {!loading && error && (
                <div className="text-sm text-rose-400/80 flex items-center gap-2 mb-4">
                  <span>⚠</span> API server offline — registered live nodes appear once the API is running.
                </div>
              )}

              {/* Always-on animated CRTA flow demo */}
              <DemoFlowDiagram />

              {/* Live node overlay — shown only when real nodes are registered */}
              {topology && (topology.encoders.length > 0 || topology.decoders.length > 0) && (
                <div className="mt-4 pt-4 border-t border-zinc-700/40">
                  <div className="text-[13px] font-mono text-zinc-500 uppercase tracking-wider mb-3">
                    ◉ Live registered nodes
                  </div>
                  <div className="flex items-stretch gap-4 overflow-x-auto pb-2">
                    <div className="flex flex-col gap-2 min-w-[180px]">
                      <div className="text-[13px] font-mono text-blue-400/70 uppercase tracking-wider mb-1">Encoder VPS</div>
                      {topology.encoders.map(enc => (
                        <div key={enc.nodeId} className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3 text-xs">
                          <div className="flex items-center gap-1 mb-1">
                            <span className={statusDot(enc.status)} />
                            <span className="font-medium text-white">{enc.nodeLabel}</span>
                          </div>
                          <div className="text-zinc-400 font-mono text-[13px]">{enc.nodeId}</div>
                          {enc.chainStats?.lastRatio && (
                            <div className="mt-1 text-emerald-400 font-mono text-[13px] font-bold">{enc.chainStats.lastRatio}× compression</div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-col items-center justify-center min-w-[80px] gap-1">
                      <ArrowRight className="w-6 h-6 text-zinc-600" />
                    </div>
                    <div className="flex flex-col gap-2 min-w-[180px]">
                      <div className="text-[13px] font-mono text-emerald-400/70 uppercase tracking-wider mb-1">Decoder</div>
                      {topology.decoders.map(dec => (
                        <div key={dec.nodeId} className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 text-xs">
                          <div className="flex items-center gap-1 mb-1">
                            <span className={statusDot(dec.status)} />
                            <span className="font-medium text-white">{dec.nodeLabel}</span>
                          </div>
                          <div className="text-zinc-400 font-mono text-[13px]">{dec.nodeId}</div>
                          {dec.chainStats?.receipts != null && (
                            <div className="mt-1 text-zinc-400 font-mono text-[13px]">{dec.chainStats.receipts} verify receipts</div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-col items-center justify-center min-w-[80px] gap-1">
                      <ArrowRight className="w-6 h-6 text-zinc-600" />
                    </div>
                    {topology.nucleusNode && (
                      <div className="flex flex-col gap-2 min-w-[180px]">
                        <div className="text-[13px] font-mono text-amber-400/70 uppercase tracking-wider mb-1">Nucleus</div>
                        <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3 text-xs">
                          <div className="flex items-center gap-1 mb-1">
                            <span className="inline-block w-2 h-2 rounded-full mr-1.5 bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                            <span className="font-medium text-white">{topology.nucleusNode.nodeLabel}</span>
                          </div>
                          <div className="text-zinc-400 font-mono text-[13px]">{topology.nucleusNode.host}</div>
                          <div className="mt-1 text-amber-400 font-mono text-[13px] font-bold">{topology.nucleusNode.chainDepth} receipts</div>
                        </div>
                      </div>
                    )}
                  </div>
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

            {/* Install-guide nudge — compact, shown only when no nodes are registered */}
            {!loading && topology && topology.encoders.length === 0 && topology.decoders.length === 0 && (
              <div className="flex items-center gap-3 px-4 py-3 bg-zinc-900/40 border border-zinc-700/40 rounded-lg text-xs text-zinc-500">
                <Server className="w-4 h-4 text-zinc-600 shrink-0" />
                <span>No field nodes registered yet.</span>
                <button onClick={() => setTab("install")}
                  className="ml-auto flex items-center gap-1.5 text-blue-400 hover:text-blue-300 border border-blue-500/30 px-2.5 py-1 rounded hover:bg-blue-500/10 transition-all whitespace-nowrap">
                  <Download className="w-3 h-3" /> Install SDK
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
                <span className="text-[13px] font-mono text-zinc-600">(Nucleus-bound, newest first)</span>
              </h2>
            </div>
            {chain.length === 0 ? (
              <div className="text-center py-12 text-zinc-600 text-sm">No receipts yet</div>
            ) : (
              <div className="bg-zinc-900/40 border border-zinc-800/60 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[13px] font-mono text-zinc-600 uppercase tracking-wider">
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[14px]">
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
                    <div className="flex items-center gap-2">{icon}<div><div className="font-semibold text-white">{title}</div><div className="text-zinc-400 text-[13px]">{sub}</div></div></div>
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
              <div className="space-y-2 text-[14px]">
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
            <SpiderClawPaywallGate label="Nucleus Field SDK install commands">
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
            </SpiderClawPaywallGate>

            {/* Register node example */}
            <div className="bg-zinc-900/40 border border-zinc-700/40 rounded-xl p-6">
              <h2 className="text-sm font-semibold text-zinc-300 flex items-center gap-2 mb-3">
                <Link className="w-4 h-4 text-blue-400" /> Register a Node with Nucleus
              </h2>
              <pre className="text-[13px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">{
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
            <div className="bg-zinc-800/30 border border-zinc-700/30 rounded-lg px-4 py-3 text-[13px] text-zinc-500">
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
