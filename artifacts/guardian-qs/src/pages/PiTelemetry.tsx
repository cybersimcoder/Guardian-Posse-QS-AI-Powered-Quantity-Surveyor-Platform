import { useState, useEffect, useRef, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";
import { HubEdgeActivity } from "@/components/HubEdgeActivity";
import ProvenanceLegend, { freshAt, observedAt } from "@/components/ProvenanceLegend";
import {
  Cpu, Radio, Server, Wifi, WifiOff, Activity,
  Download, RefreshCw, Shield, ChevronRight, Clock,
  AlertTriangle, CheckCircle2, Circle,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface TelemetryNode {
  node_id: string;
  role: "field" | "relay" | "hub" | "edge";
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
  crypto_status?: "verified" | "legacy" | "failed";
  crypto_error?: string | null;
  key_id?: string | null;
  verified_at?: string | null;
  received_at: string;
}

interface Pi2LifecycleEvent {
  campaignId: string;
  eventType: string;
  cmdId: string | null;
  nodeId: string | null;
  createdAt: string;
  verificationStrength: "enrolled-device-signature-verified" | "bearer-reported-unverified" | "hub-lifecycle-integrity-checked";
  status: string | null;
  reasonCode: string | null;
}

interface Pi2LifecycleResponse {
  ok: boolean;
  campaignId: string;
  capturedAt: string;
  ledger: {
    valid: boolean;
    verificationScope?: "complete_ledger" | "bounded_tail";
    verifiedThrough: string | number | null;
    latestEventAt: string | null;
    returnedCount: number;
    hasMore: boolean;
  };
  events: Pi2LifecycleEvent[];
}

function isPi2LifecycleResponse(value: unknown, campaignId: string): value is Pi2LifecycleResponse {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<Pi2LifecycleResponse>;
  return result.ok === true && result.campaignId === campaignId && typeof result.capturedAt === "string" &&
    !!result.ledger && typeof result.ledger.valid === "boolean" &&
    typeof result.ledger.returnedCount === "number" && typeof result.ledger.hasMore === "boolean" &&
    Array.isArray(result.events) &&
    result.events.every(event => event && event.campaignId === campaignId &&
      typeof event.eventType === "string" && typeof event.createdAt === "string" &&
      ["enrolled-device-signature-verified", "bearer-reported-unverified", "hub-lifecycle-integrity-checked"].includes(event.verificationStrength));
}

const NODE_HEARTBEAT_STALE_MS = 150_000;

function effectiveNodeStatus(node: TelemetryNode, now: number, snapshotFailed: boolean): TelemetryNode["status"] {
  if (snapshotFailed || !node.last_seen) return "unknown";
  const heartbeatAt = Date.parse(node.last_seen);
  if (!Number.isFinite(heartbeatAt) || heartbeatAt > now) return "unknown";
  if (now - heartbeatAt > NODE_HEARTBEAT_STALE_MS) return "unknown";
  return node.status === "online" || node.status === "offline" ? node.status : "unknown";
}

type TelemetryTab = "topology" | "stream" | "install" | "patents";

function initialTelemetryTab(): TelemetryTab {
  if (typeof window === "undefined") return "topology";
  const tab = new URLSearchParams(window.location.search).get("tab");
  return tab === "stream" || tab === "install" || tab === "patents" ? tab : "topology";
}

// ── FAM-PCT Patents ───────────────────────────────────────────────────────────
const FAM_PCT_PATENTS = [
  { gp: "GP-#1264", code: "PCTFA", title: "Pi Cubed Field Agent", desc: "Sovereign OT/IT sensor node — signed telemetry with per-epoch CRTA chain." },
  { gp: "GP-#1265", code: "PCTRG", title: "Pi Cubed Relay Gateway", desc: "Verification hop with local packet cache on upstream disconnect." },
  { gp: "GP-#1266", code: "PCTHB", title: "Pi Cubed Hub Aggregator", desc: "API server truth anchor — SSE broadcast, DB audit trail, epoch receipts." },
  { gp: "GP-#1267", code: "PCTCA", title: "Pi Cubed CRTA Attestation", desc: "Per-packet SHA-256 hash chain: nodeId:epochSeq:payload:prevHash → CRTA." },
  { gp: "GP-#1268", code: "PCTSH", title: "Pi Cubed Sovereignty Hop Protocol", desc: "Node-to-node trust without a central CA — HMAC keyed per node at install." },
  { gp: "GP-#1269", code: "PCTOT", title: "Pi Cubed OT/IT Bridge", desc: "Dual-domain telemetry sovereignty for industrial control + enterprise IT." },
  { gp: "GP-#1270", code: "PCTAG", title: "Pi Cubed Air-Gap Relay", desc: "Relay cache survives upstream outage; flush-on-reconnect with no data loss." },
  { gp: "GP-#1271", code: "PCTSD-CR", title: "FAM-PCT Sovereign Dispatch", desc: "Compact Receipt anchor — notarises the Pi Cubed mesh as a GP patent chain." },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function roleIcon(role: string) {
  if (role === "field") return <Cpu className="w-5 h-5" />;
  if (role === "relay") return <Radio className="w-5 h-5" />;
  return <Server className="w-5 h-5" />;
}

function roleColor(role: string) {
  if (role === "field") return "text-emerald-400 bg-emerald-400/10 border-emerald-400/30";
  if (role === "relay") return "text-sky-400 bg-sky-400/10 border-sky-400/30";
  if (role === "edge") return "text-violet-300 bg-violet-400/10 border-violet-400/30";
  return "text-primary bg-primary/10 border-primary/30";
}

function statusDot(status: string) {
  if (status === "online") return <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse" />;
  if (status === "offline") return <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />;
  return <span className="w-2 h-2 rounded-full bg-slate-500 inline-block" />;
}

function elapsed(ts: string | null): string {
  if (!ts) return "never";
  const diff = Date.now() - new Date(ts).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "unknown";
  if (diff < 5000) return "just now";
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}

function shortHash(h: string) { return h ? `${h.slice(0, 8)}…${h.slice(-4)}` : "—"; }

function requestError(resource: string, error: unknown) {
  if (error instanceof Error && /^Telemetry .* HTTP \d+/.test(error.message)) {
    const status = Number(error.message.match(/HTTP (\d+)/)?.[1]);
    const reason = status === 401 ? "Authentication required (401)"
      : status === 403 ? "Access forbidden (403)"
        : status >= 500 ? `Telemetry service error (${status})`
          : `Request failed (${status})`;
    return `${resource}: ${reason}.`;
  }
  return `${resource}: network or response error${error instanceof Error ? ` — ${error.message}` : ""}.`;
}

// ── Main component ────────────────────────────────────────────────────────────
export default function PiTelemetry() {
  const [nodes, setNodes] = useState<TelemetryNode[]>([]);
  const [packets, setPackets] = useState<TelemetryPacket[]>([]);
  const [livePackets, setLivePackets] = useState<TelemetryPacket[]>([]);
  const [sseStatus, setSseStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [nodesError, setNodesError] = useState<string | null>(null);
  const [packetsError, setPacketsError] = useState<string | null>(null);
  const [sseError, setSseError] = useState<string | null>(null);
  const [nodesLastSuccess, setNodesLastSuccess] = useState<string | null>(null);
  const [packetsLastSuccess, setPacketsLastSuccess] = useState<string | null>(null);
  const [streamLastConnected, setStreamLastConnected] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [hubUrl, setHubUrl] = useState("");
  const [campaignInput, setCampaignInput] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState("");
  const [pi2ReadRevision, setPi2ReadRevision] = useState(0);
  const [pi2Data, setPi2Data] = useState<Pi2LifecycleResponse | null>(null);
  const [pi2Loading, setPi2Loading] = useState(false);
  const [pi2Error, setPi2Error] = useState<string | null>(null);
  const [pi2LastRead, setPi2LastRead] = useState<string | null>(null);
  const [relayUrl, setRelayUrl] = useState("http://pi-relay-ip:8421");
  const [activeTab, setActiveTab] = useState<TelemetryTab>(initialTelemetryTab);
  const streamRef = useRef<HTMLDivElement>(null);
  const { isLoaded, isSignedIn, apiSessionStatus } = useAuth();

  const api = getApiBase();

  useEffect(() => {
    const freshnessClock = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(freshnessClock);
  }, []);

  const fetchNodes = useCallback(async () => {
    if (apiSessionStatus !== "ready") return;
    try {
      const r = await fetch(`${api}/api/telemetry/nodes`, { credentials: "include" });
      if (!r.ok) throw new Error(`Telemetry nodes HTTP ${r.status}`);
      const d = await r.json();
      if (!Array.isArray(d.nodes)) throw new Error("Telemetry nodes response did not contain a nodes array");
      setNodes(d.nodes);
      setNodesLastSuccess(new Date().toISOString());
      setNow(Date.now());
      setNodesError(null);
    } catch (error) {
      setNodesError(requestError("Node status", error));
    }
    finally { setLoadingNodes(false); }
  }, [api, apiSessionStatus]);

  const fetchPackets = useCallback(async () => {
    if (apiSessionStatus !== "ready") return;
    try {
      const r = await fetch(`${api}/api/telemetry/packets?limit=30`, { credentials: "include" });
      if (!r.ok) throw new Error(`Telemetry packets HTTP ${r.status}`);
      const d = await r.json();
      if (!Array.isArray(d.packets)) throw new Error("Telemetry packets response did not contain a packets array");
      setPackets(d.packets);
      setPacketsLastSuccess(new Date().toISOString());
      setNow(Date.now());
      setPacketsError(null);
    } catch (error) {
      setPacketsError(requestError("Packet history", error));
    }
  }, [api, apiSessionStatus]);

  // Authenticated SSE stream. The browser sends the signed Clerk session cookie;
  // fetch keeps the session out of query strings and supports streamed parsing.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || apiSessionStatus !== "ready") {
      setSseStatus("disconnected");
      return;
    }

    const controller = new AbortController();
    let reconnectTimer: number | undefined;
    const consume = async () => {
      setSseStatus("connecting");
      setSseError(null);
      try {
        const response = await fetch(`${api}/api/telemetry/stream`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Telemetry stream HTTP ${response.status}`);
        if (!response.body) throw new Error("Telemetry stream response has no event body");
        setSseStatus("connected");
        setStreamLastConnected(new Date().toISOString());

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          for (const event of events) {
            const data = event
              .split("\n")
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim())
              .join("\n");
            if (!data) continue;
            try {
              const msg = JSON.parse(data);
              if (msg.type === "node-heartbeat") {
                void fetchNodes();
                continue;
              }
              if (msg.type !== "packet") continue;
              const pkt: TelemetryPacket = {
                id: msg.id,
                node_id: msg.nodeId,
                epoch_seq: msg.epochSeq,
                payload: msg.payload ?? {},
                crta_hash: msg.crtaHash ?? "",
                verified: msg.verification?.status === "verified",
                crypto_status: msg.verification?.status ?? "legacy",
                crypto_error: msg.verification?.reason ?? null,
                key_id: msg.verification?.keyId ?? null,
                verified_at: msg.verification?.verifiedAt ?? null,
                received_at: msg.receivedAt ?? new Date().toISOString(),
              };
              setLivePackets(prev => [pkt, ...prev].slice(0, 50));
              fetchNodes();
            } catch { /* ignore malformed event */ }
          }
        }
        if (!controller.signal.aborted) throw new Error("Telemetry stream ended unexpectedly");
      } catch (error) {
        if (!controller.signal.aborted) {
          setSseStatus("disconnected");
          setSseError(requestError("Live connection", error));
          reconnectTimer = window.setTimeout(() => { if (!controller.signal.aborted) void consume(); }, 5000);
        }
      }
    };

    void consume();
    return () => {
      controller.abort();
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      setSseStatus("disconnected");
    };
  }, [api, apiSessionStatus, fetchNodes, isLoaded, isSignedIn]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || apiSessionStatus !== "ready") return;
    fetchNodes();
    fetchPackets();
    const poll = window.setInterval(fetchNodes, 30_000);
    const packetPoll = window.setInterval(fetchPackets, 30_000);
    return () => { window.clearInterval(poll); window.clearInterval(packetPoll); };
  }, [apiSessionStatus, fetchNodes, fetchPackets, isLoaded, isSignedIn]);

  useEffect(() => {
    setPi2Data(null);
    setPi2Error(null);
    setPi2LastRead(null);
    if (!selectedCampaign || !isLoaded || !isSignedIn || apiSessionStatus !== "ready") {
      setPi2Loading(false);
      return;
    }
    const controller = new AbortController();
    const readLifecycle = async () => {
      setPi2Loading(true);
      try {
        const response = await fetch(`${api}/api/telemetry/pi2/command-lifecycle?campaignId=${encodeURIComponent(selectedCampaign)}&limit=50`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(response.status === 403
          ? "403 · Operator admin access required"
          : response.status === 401 ? "401 · Authentication required" : `HTTP ${response.status} · Lifecycle read failed`);
        const result: unknown = await response.json();
        if (!isPi2LifecycleResponse(result, selectedCampaign)) throw new Error("Lifecycle response invalid or campaign mismatch");
        if (controller.signal.aborted) return;
        setPi2Data(result);
        setPi2LastRead(new Date().toISOString());
        setNow(Date.now());
        setPi2Error(null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setPi2Data(null);
        setPi2Error(error instanceof Error ? error.message : "Lifecycle read failed");
      } finally {
        if (!controller.signal.aborted) setPi2Loading(false);
      }
    };
    void readLifecycle();
    const poll = window.setInterval(() => { void readLifecycle(); }, 30_000);
    return () => { controller.abort(); window.clearInterval(poll); };
  }, [api, apiSessionStatus, isLoaded, isSignedIn, selectedCampaign, pi2ReadRevision]);

  // Auto-scroll stream
  useEffect(() => {
    if (streamRef.current) streamRef.current.scrollTop = 0;
  }, [livePackets]);

  // Set hub URL from window
  useEffect(() => {
    setHubUrl(window.location.origin);
  }, []);

  const downloadScript = (role: "field" | "relay") => {
    const url = `${api}/api/telemetry/install-script?role=${role}&hubUrl=${encodeURIComponent(role === "relay" ? hubUrl : relayUrl)}&relayUrl=${encodeURIComponent(relayUrl)}`;
    const a = document.createElement("a");
    a.href = url; a.download = `install-${role}-agent.sh`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };

  const fieldNodes = nodes.filter(n => n.role === "field");
  const relayNodes = nodes.filter(n => n.role === "relay");
  const edgeNodes = nodes.filter(n => n.role === "edge");
  const hubNodes = nodes.filter(n => n.role === "hub");
  const nodeStatusKnown = freshAt(nodesLastSuccess, now) && nodesError === null;
  const packetStatusKnown = freshAt(packetsLastSuccess, now) && packetsError === null;
  const currentPackets = packetStatusKnown ? packets : [];
  const latestPacket = currentPackets[0];
  const signedPacket = latestPacket?.crypto_status === "verified" && latestPacket.verified === true;
  const pi2Current = pi2Data !== null && pi2Error === null &&
    freshAt(pi2LastRead, now) && freshAt(pi2Data.capturedAt, now);
  const onlineCount = nodes.filter(n => effectiveNodeStatus(n, now, !nodeStatusKnown) === "online").length;

  const allStream = [
    ...(sseStatus === "connected" ? livePackets : []),
    ...currentPackets.filter(p => !livePackets.some(l => l.id === p.id)),
  ].slice(0, 50);

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white font-mono">
      <ClusterAdminReport
        pageTitle="Pi Telemetry Mesh"
        getData={() => [
          { title: "Pi Telemetry Mesh Summary", rows: [
            { label: "Telemetry Nodes", value: (nodes ?? []).length },
            { label: "Packets", value: (packets ?? []).length },
            { label: "Live Packets", value: (livePackets ?? []).length },
            { label: "SSE Status", value: sseStatus ?? "—" },
            { label: "Active Tab", value: activeTab },
            { label: "Hub URL", value: hubUrl || "not connected" },
          ]},
        ]}
      />
      {/* Header */}
      <div className="border-b border-white/10 bg-[#0D1627]/80 px-6 py-5">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center">
                <Activity className="w-4 h-4 text-primary" />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight">Pi Cubed™ Telemetry</h1>
              <span className="text-[10px] font-mono text-slate-500 border border-slate-700 rounded px-1.5 py-0.5">FAM-PCT</span>
            </div>
            <p className="text-slate-400 text-xs">Sovereign live telemetry mesh · Pi fleet + Mac Mini Edge AI Server + Operations Hub</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs">
              {sseStatus === "connected"
                ? <><Wifi className="w-3.5 h-3.5 text-emerald-400" /><span className="text-emerald-400">Live</span></>
                : sseStatus === "connecting"
                  ? <><RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" /><span className="text-amber-400">Connecting</span></>
                  : <><WifiOff className="w-3.5 h-3.5 text-red-400" /><span className="text-red-400">Disconnected</span></>
              }
            </div>
            <div className="text-xs text-slate-400" data-testid="telemetry-node-count">
              {nodeStatusKnown
                ? <><span className="text-white font-bold">{onlineCount}</span>/{nodes.length} nodes online</>
                : <span className="text-amber-300">Node status unknown</span>}
            </div>
            <button onClick={() => { fetchNodes(); fetchPackets(); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-primary/40 text-xs text-slate-400 hover:text-white transition-all">
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/10 px-6">
        <div className="max-w-7xl mx-auto flex gap-0">
          {(["topology", "stream", "install", "patents"] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-3 text-xs font-mono uppercase tracking-wider border-b-2 transition-all ${
                activeTab === tab
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}>
              {tab === "topology" ? "Network Topology"
                : tab === "stream" ? `Live Stream ${livePackets.length > 0 ? `(${livePackets.length})` : ""}`
                : tab === "install" ? "Install Agents"
                : "FAM-PCT Patents"}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">

        <HubEdgeActivity enabled={isLoaded && isSignedIn && apiSessionStatus === "ready"} />

        <section className="rounded-xl border border-white/10 bg-[#0D1627]/60 px-4 py-3 text-[11px] text-slate-400 space-y-1" data-testid="telemetry-freshness">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="uppercase tracking-[0.16em] text-sky-300 font-semibold">Provenance · telemetry receipt</span>
            <span className="text-amber-300" data-testid="status-telemetry-evidence">{!packetStatusKnown ? "Packet evidence unknown" : latestPacket ? (signedPacket ? "Hub received · signature verified" : latestPacket.crypto_status === "failed" ? "Hub received · signature failed" : "Hub received · signature not verified") : "No packets in current snapshot"}</span>
          </div>
          <div data-testid="text-telemetry-provenance">Latest packet: {latestPacket ? `${latestPacket.node_id} · epoch ${latestPacket.epoch_seq} · received ${observedAt(latestPacket.received_at)} · ${signedPacket ? `verified ${observedAt(latestPacket.verified_at)}${latestPacket.key_id ? ` · key ${latestPacket.key_id}` : ""}` : latestPacket.crypto_error ?? (latestPacket.crypto_status === "legacy" ? "legacy / unsigned" : "signature evidence unavailable")}` : "unknown"}. Source: /api/telemetry/packets. Physical execution: unknown.</div>
          <div><span className="text-slate-300">Source:</span> authenticated Guardian QS telemetry API (node and packet endpoints); live connection uses authenticated telemetry SSE.</div>
          <div>
            <span className="text-slate-300">Node status last successful:</span> {nodesLastSuccess ? `${new Date(nodesLastSuccess).toLocaleString()} (${elapsed(nodesLastSuccess)})` : "Never — node freshness unknown"}.
            {!nodeStatusKnown && <span className="ml-2 text-amber-300">Snapshot unavailable or stale; cached online states are suppressed as unknown.</span>}
            {nodesError && <span className="ml-2 text-red-300" role="alert" data-testid="telemetry-nodes-error">{nodesError}</span>}
          </div>
          <div>
            <span className="text-slate-300">Packet history last successful:</span> {packetsLastSuccess ? `${new Date(packetsLastSuccess).toLocaleString()} (${elapsed(packetsLastSuccess)})` : "Never"}.
            {packetsError && <span className="ml-2 text-red-300" role="alert" data-testid="telemetry-packets-error">{packetsError}</span>}
            {!packetStatusKnown && <span className="ml-2 text-amber-300">Packet snapshot unavailable or stale; cached signatures are not current evidence.</span>}
          </div>
          <div>
            <span className="text-slate-300">Live connection:</span> {sseStatus}; last connected {streamLastConnected ? `${new Date(streamLastConnected).toLocaleString()} (${elapsed(streamLastConnected)})` : "never"}.
            {sseError && <span className="ml-2 text-red-300" role="alert" data-testid="telemetry-stream-error">{sseError}</span>}
          </div>
          <ProvenanceLegend />
        </section>

        <section className="rounded-xl border border-sky-400/25 bg-[#0D1627] overflow-hidden" data-testid="section-pi2-lifecycle">
          <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-sky-300 mb-1">Pi #2 · campaign provenance</div>
              <h2 className="text-sm font-semibold text-slate-100">Command lifecycle ledger</h2>
              <p className="text-[11px] text-slate-400 mt-1">Read-only Hub evidence for one selected campaign. No device command or result body is requested.</p>
            </div>
            <form className="flex flex-wrap gap-2 items-end" onSubmit={event => {
              event.preventDefault();
              const id = campaignInput.trim();
              setPi2Data(null); setPi2Error(null); setPi2LastRead(null);
              setSelectedCampaign(id);
              setPi2ReadRevision(revision => revision + 1);
            }}>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                Campaign ID
                <input data-testid="input-pi2-campaign" value={campaignInput} onChange={event => {
                  setCampaignInput(event.target.value);
                  setSelectedCampaign("");
                  setPi2Data(null); setPi2Error(null); setPi2LastRead(null);
                }} placeholder="Enter campaign ID" className="bg-[#080E1B] border border-white/20 rounded-md px-3 py-2 text-xs text-slate-100 min-w-[220px] outline-none focus:border-sky-400" />
              </label>
              <button data-testid="button-read-pi2-lifecycle" type="submit" disabled={!campaignInput.trim() || apiSessionStatus !== "ready"}
                className="px-4 py-2 rounded-md bg-sky-400/15 text-sky-200 border border-sky-400/40 text-xs hover:bg-sky-400/25 disabled:opacity-40">
                Read ledger
              </button>
            </form>
          </div>
          <div className="px-5 py-4 text-xs">
            {!selectedCampaign ? (
              <p className="text-slate-400" data-testid="status-pi2-no-campaign">Select a campaign ID to inspect its lifecycle evidence. No campaign is inferred from other telemetry.</p>
            ) : pi2Loading && !pi2Data ? (
              <div className="space-y-2 animate-pulse" data-testid="status-pi2-loading"><div className="h-3 w-1/2 bg-slate-700/60 rounded" /><div className="h-3 w-2/3 bg-slate-700/40 rounded" /></div>
            ) : pi2Error ? (
              <p className="text-amber-300" role="alert" data-testid="status-pi2-error">Lifecycle unknown · {pi2Error}. Last successful read {observedAt(pi2LastRead)}.</p>
            ) : !pi2Current ? (
              <p className="text-amber-300" data-testid="status-pi2-unknown">Lifecycle unknown · no current authenticated snapshot, or the Hub capture is stale. Last successful read {observedAt(pi2LastRead)}.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-slate-300" data-testid="status-pi2-ledger">
                  <span>Ledger integrity ({pi2Data.ledger.verificationScope === "complete_ledger" ? "complete ledger" : pi2Data.ledger.verificationScope === "bounded_tail" ? "bounded tail only" : "scope unknown"}): <strong className={pi2Data.ledger.valid ? "text-emerald-300" : "text-red-300"}>{pi2Data.ledger.valid ? "valid within stated scope" : "invalid · signature claims suppressed"}</strong></span>
                  <span>Through: {pi2Data.ledger.verifiedThrough ?? "unknown"}</span>
                  <span>Returned: {pi2Data.ledger.returnedCount}{pi2Data.ledger.hasMore ? " · more events available" : ""}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2" data-testid="text-pi2-source">Source: authenticated GET /api/telemetry/pi2/command-lifecycle · campaign {selectedCampaign} · Hub captured {observedAt(pi2Data.capturedAt)} · read {observedAt(pi2LastRead)} · latest event {observedAt(pi2Data.ledger.latestEventAt)}.</p>
                {pi2Data.events.length === 0 ? <p className="mt-4 text-slate-400" data-testid="status-pi2-empty">No lifecycle events returned for this campaign in the current ledger window. This does not establish execution.</p> : (
                  <div className="mt-4 divide-y divide-white/5 border-t border-white/10">
                    {pi2Data.events.map((item, index) => (
                      <div key={`${item.cmdId ?? "hub"}-${item.eventType}-${item.createdAt}-${index}`} className="py-3 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-2" data-testid={`row-pi2-event-${index}`}>
                        <div><span className="text-slate-200 font-medium">{item.eventType}</span><span className="text-slate-500 ml-2">{item.status ?? "status unknown"}</span><div className="text-[11px] text-slate-500 mt-1">Command {item.cmdId ?? "not supplied"} · node {item.nodeId ?? "not supplied"} · {observedAt(item.createdAt)}</div></div>
                        <div className="text-[11px]"><span className={pi2Data.ledger.valid && item.verificationStrength === "enrolled-device-signature-verified" ? "text-emerald-300" : "text-amber-300"}>{!pi2Data.ledger.valid ? "Ledger invalid · verification unknown" : item.verificationStrength === "enrolled-device-signature-verified" ? "Enrolled device signature verified" : item.verificationStrength === "bearer-reported-unverified" ? "Bearer reported · device signature unverified" : "Hub lifecycle integrity checked · not device-signed"}</span>{item.reasonCode && <div className="text-slate-500 mt-1">Reason: {item.reasonCode}</div>}</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            <p className="mt-4 text-[11px] text-slate-500">Physical execution: unknown. Hub receipt, bearer report, and enrolled-device signature are separate claims; none proves a physical outcome.</p>
          </div>
        </section>

        {/* ── TOPOLOGY TAB ── */}
        {activeTab === "topology" && (
          <>
            {/* Architecture diagram */}
            <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-6">
              <h2 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-2">Configured Hub Telemetry Architecture</h2>
              <p className="text-[11px] text-slate-500 mb-6">Nodes reach this view through operator-configured hub and relay addresses. This dashboard does not perform LAN auto-discovery or direct peer-to-peer transport.</p>
              <div className="flex items-center justify-center gap-0 flex-wrap">
                {/* Pi #1 */}
                <div className="flex flex-col items-center gap-2 w-44">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-400/10 border border-emerald-400/30 flex items-center justify-center">
                    <Cpu className="w-8 h-8 text-emerald-400" />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-bold text-emerald-400">Pi #1</div>
                    <div className="text-[10px] text-slate-400">Field Agent</div>
                    <div className="text-[10px] text-slate-500 mt-1">Sensor data · CRTA sign</div>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">:8420</div>
                </div>

                {/* Arrow */}
                <div className="flex flex-col items-center gap-1 px-4">
                  <div className="h-px w-20 bg-gradient-to-r from-emerald-400/60 to-sky-400/60 relative">
                    <ChevronRight className="w-3 h-3 text-sky-400 absolute -right-1.5 -top-1.5" />
                  </div>
                  <div className="text-[9px] text-slate-600 font-mono">CRTA signed</div>
                </div>

                {/* Pi #2 */}
                <div className="flex flex-col items-center gap-2 w-44">
                  <div className="w-16 h-16 rounded-2xl bg-sky-400/10 border border-sky-400/30 flex items-center justify-center">
                    <Radio className="w-8 h-8 text-sky-400" />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-bold text-sky-400">Pi #2</div>
                    <div className="text-[10px] text-slate-400">Relay Gateway</div>
                    <div className="text-[10px] text-slate-500 mt-1">Verify · Forward · Cache</div>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">:8421</div>
                </div>

                {/* Arrow */}
                <div className="flex flex-col items-center gap-1 px-4">
                  <div className="h-px w-14 bg-gradient-to-r from-sky-400/60 to-violet-400/60 relative">
                    <ChevronRight className="w-3 h-3 text-violet-300 absolute -right-1.5 -top-1.5" />
                  </div>
                  <div className="text-[9px] text-slate-600 font-mono">LAN relay</div>
                </div>

                {/* Mac Mini Edge */}
                <div className="flex flex-col items-center gap-2 w-44">
                  <div className={`w-16 h-16 rounded-2xl bg-violet-400/10 border flex items-center justify-center ${
                      edgeNodes.some(node => effectiveNodeStatus(node, now, !nodeStatusKnown) === "online") ? "border-emerald-400/50" : "border-violet-400/30"
                  }`}>
                    <Server className="w-8 h-8 text-violet-300" />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-bold text-violet-300">Mac Mini</div>
                    <div className="text-[10px] text-slate-400">Edge AI Server</div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      {edgeNodes.length === 0
                        ? "Awaiting heartbeat"
                        : edgeNodes.some(node => effectiveNodeStatus(node, now, !nodeStatusKnown) === "online") ? "Heartbeat received" : "Heartbeat unknown"}
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">:8090</div>
                </div>

                {/* Arrow */}
                <div className="flex flex-col items-center gap-1 px-4">
                  <div className="h-px w-14 bg-gradient-to-r from-violet-400/60 to-primary/60 relative">
                    <ChevronRight className="w-3 h-3 text-primary absolute -right-1.5 -top-1.5" />
                  </div>
                  <div className="text-[9px] text-slate-600 font-mono">Hub uplink</div>
                </div>

                {/* Hub */}
                <div className="flex flex-col items-center gap-2 w-44">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
                    <Server className="w-8 h-8 text-primary" />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-bold text-primary">GP Server</div>
                    <div className="text-[10px] text-slate-400">Hub Aggregator</div>
                    <div className="text-[10px] text-slate-500 mt-1">Store · Broadcast · Audit</div>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">API</div>
                </div>
              </div>

              {/* Trust model note */}
              <div className="mt-6 pt-4 border-t border-white/5 grid grid-cols-3 gap-4 text-center">
                {[
                  { icon: <Shield className="w-3.5 h-3.5 text-emerald-400" />, label: "No implicit trust", sub: "Each hop re-verifies CRTA" },
                  { icon: <Activity className="w-3.5 h-3.5 text-sky-400" />, label: "Air-gap ready", sub: "Relay caches on disconnect" },
                  { icon: <CheckCircle2 className="w-3.5 h-3.5 text-primary" />, label: "Replay-proof", sub: "Monotonic epoch sequence" },
                ].map((f, i) => (
                  <div key={i} className="flex flex-col items-center gap-1.5">
                    {f.icon}
                    <div className="text-[11px] font-semibold text-white">{f.label}</div>
                    <div className="text-[10px] text-slate-500">{f.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Node cards */}
            <div>
              <h2 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-3">Node Status</h2>
              {loadingNodes ? (
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Loading nodes…
                </div>
              ) : !nodeStatusKnown ? (
                <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-8 text-center" data-testid="telemetry-nodes-unknown">
                  <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto mb-3" />
                  <p className="text-sm text-slate-300">Node status is unknown.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {nodesLastSuccess
                      ? "The latest snapshot failed; previously cached node data is retained but suppressed as online/offline truth."
                      : "No successful node response is available; an empty list is not evidence that the fleet is empty or online."}
                  </p>
                </div>
              ) : nodes.length === 0 ? (
                <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-8 text-center">
                  <Circle className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                  <p className="text-sm text-slate-400">No nodes registered yet.</p>
                  <p className="text-xs text-slate-600 mt-1">Install and configure a field agent with the shared hub address to get started.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {nodes.map(node => {
                    const nodeStatus = effectiveNodeStatus(node, now, !nodeStatusKnown);
                    return (
                      <div key={node.node_id}
                        className={`bg-[#0D1627]/60 border rounded-xl p-4 ${
                          nodeStatus === "online" ? "border-emerald-400/20" : "border-white/5"
                        }`}>
                        <div className="flex items-start justify-between mb-3">
                          <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border ${roleColor(node.role)}`}>
                            {roleIcon(node.role)}
                            <span className="text-xs font-bold capitalize">{node.role}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {statusDot(nodeStatus)}
                            <span data-testid={`telemetry-node-status-${node.node_id}`} className={`text-xs ${nodeStatus === "online" ? "text-emerald-400" : "text-slate-500"}`}>
                              {nodeStatus}
                            </span>
                          </div>
                        </div>
                        <div className="font-semibold text-sm text-white mb-1 truncate">{node.label}</div>
                        <div className="text-[10px] font-mono text-slate-500 mb-2 truncate">{node.node_id}</div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-slate-500">
                          <div>Last seen</div><div className="text-slate-400">{elapsed(node.last_seen)}</div>
                          <div>Heartbeat age</div><div className="text-slate-400">{node.last_seen ? elapsed(node.last_seen) : "unknown"}</div>
                          <div>Source</div><div className="text-slate-400">Telemetry API heartbeat</div>
                          {node.ip_address && (<><div>Address</div><div className="text-slate-400 truncate">{node.ip_address}</div></>)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Last 5 packets mini-table */}
             {currentPackets.length > 0 && (
              <div>
                <h2 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-3">Recent Packets</h2>
                <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl overflow-hidden">
                  <table className="w-full text-[11px] font-mono">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-500">
                        <th className="px-4 py-2.5 text-left">Node</th>
                        <th className="px-4 py-2.5 text-left">Epoch</th>
                        <th className="px-4 py-2.5 text-left">CRTA</th>
                        <th className="px-4 py-2.5 text-left">Verified</th>
                        <th className="px-4 py-2.5 text-left">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentPackets.slice(0, 10).map(pkt => (
                        <tr key={pkt.id} className="border-b border-white/5 hover:bg-white/2">
                          <td className="px-4 py-2 text-slate-300 truncate max-w-[120px]">{pkt.node_id}</td>
                          <td className="px-4 py-2 text-slate-400">{pkt.epoch_seq}</td>
                          <td className="px-4 py-2 text-primary">{shortHash(pkt.crta_hash)}</td>
                          <td className="px-4 py-2">
                            {pkt.verified && pkt.crypto_status === "verified" ? (
                              <span
                                title={`Ed25519 signature and receipt chain verified${pkt.key_id ? ` with ${pkt.key_id}` : ""}`}
                                className="inline-flex items-center gap-1.5 text-emerald-400"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verified</span>
                              </span>
                            ) : (
                              <span
                                title={pkt.crypto_error ?? "No independently verifiable device signature was supplied"}
                                className="inline-flex items-center gap-1.5 text-amber-300"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>{pkt.crypto_status === "failed" ? "Failed" : "Legacy — unsigned"}</span>
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-slate-500">{elapsed(pkt.received_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* ── STREAM TAB ── */}
        {activeTab === "stream" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-widest text-slate-400">
                Live Telemetry Stream {sseStatus === "connected" && <span className="text-emerald-400 ml-2">● LIVE</span>}
              </h2>
              <span className="text-xs text-slate-500">{allStream.length} packets buffered</span>
            </div>
            <div ref={streamRef}
              className="bg-[#060B14] border border-white/10 rounded-xl h-[560px] overflow-y-auto font-mono text-[11px] p-4 space-y-2">
              {allStream.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-3">
                  <Activity className="w-8 h-8" />
                  <p>Waiting for telemetry packets…</p>
                  <p className="text-[10px]">Install the field agent on Pi #1 to start the stream.</p>
                </div>
                ) : allStream.map((pkt, i) => (
                <div key={`${pkt.id}-${i}`}
                  className={`border rounded-lg px-3 py-2.5 ${
                    i === 0 && livePackets.includes(pkt)
                      ? "border-primary/30 bg-primary/5"
                      : "border-white/5 bg-white/2"
                  }`}>
                  <div className="flex items-center gap-3 mb-1.5">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                      pkt.node_id.startsWith("relay") || pkt.node_id.startsWith("pi-relay")
                        ? "text-sky-400 border-sky-400/30 bg-sky-400/10"
                        : pkt.node_id === "hub-server"
                          ? "text-primary border-primary/30 bg-primary/10"
                          : "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
                    }`}>
                      {pkt.node_id.startsWith("relay") ? "relay" : pkt.node_id === "hub-server" ? "hub" : "field"}
                    </span>
                    <span className="text-slate-300 truncate max-w-[160px]">{pkt.node_id}</span>
                    <span className="text-slate-600">epoch={pkt.epoch_seq}</span>
                    <span className="ml-auto text-slate-600">{elapsed(pkt.received_at)}</span>
                    {pkt.verified && pkt.crypto_status === "verified" ? (
                      <span
                        title={`Ed25519 signature and receipt chain verified${pkt.key_id ? ` with ${pkt.key_id}` : ""}`}
                        className="inline-flex items-center gap-1 text-emerald-400"
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        verified
                      </span>
                    ) : (
                      <span
                        title={pkt.crypto_error ?? "No independently verifiable device signature was supplied"}
                        className="inline-flex items-center gap-1 text-amber-300"
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        {pkt.crypto_status === "failed" ? "failed" : "legacy — unsigned"}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500 text-[10px] mb-1">
                    CRTA <span className="text-primary">{shortHash(pkt.crta_hash)}</span>
                  </div>
                  <div className="text-slate-600 text-[10px] truncate">
                    {JSON.stringify(pkt.payload)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── INSTALL TAB ── */}
        {activeTab === "install" && (
          <div className="space-y-6">
            <div className="bg-amber-400/10 border border-amber-400/30 rounded-xl p-4 text-xs text-amber-300">
              <strong>Requirements:</strong> Raspberry Pi OS 64-bit (Bookworm) · Pi 4/5 or compatible ARM64 host · sudo access · Internet for initial setup only. Hub and relay addresses below are operator-supplied; this installer does not discover devices on the LAN.
            </div>

            {/* Hub URL config */}
            <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-5 space-y-4">
              <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400">Configuration</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Hub URL (this server)</label>
                  <input value={hubUrl} onChange={e => setHubUrl(e.target.value)}
                    className="w-full bg-[#060B14] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-primary/50"
                    placeholder="https://your-hub-server.com" />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Relay URL (Pi #2 IP)</label>
                  <input value={relayUrl} onChange={e => setRelayUrl(e.target.value)}
                    className="w-full bg-[#060B14] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-primary/50"
                    placeholder="http://192.168.1.x:8421" />
                </div>
              </div>
            </div>

            {/* Install cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Pi #1 — Field Agent */}
              <div className="bg-[#0D1627]/60 border border-emerald-400/20 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-400/10 border border-emerald-400/30 flex items-center justify-center">
                    <Cpu className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-white">Pi #1 — Field Agent</div>
                    <div className="text-[10px] text-slate-500">GP-#1264 · PCTFA</div>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-slate-400">
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /> Reads CPU temp, memory, disk, load sensors</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /> Signs each packet with CRTA hash chain</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /> Sends to Pi #2 relay every 10 s (configurable)</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /> Retries on relay unreachable — no data loss</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /> Systemd service · auto-restarts · journal logs</div>
                </div>

                <div className="bg-[#060B14] rounded-lg p-3 text-[10px] font-mono text-slate-400 border border-white/5">
                  <div className="text-slate-600 mb-1"># One-line install on Pi #1:</div>
                  <div className="text-emerald-400 break-all">
                    curl -fsSL "{api}/api/telemetry/install-script?role=field&relayUrl={encodeURIComponent(relayUrl)}" | bash
                  </div>
                </div>

                <button onClick={() => downloadScript("field")}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 text-emerald-300 text-xs font-bold transition-all">
                  <Download className="w-3.5 h-3.5" />
                  Download install-field-agent.sh
                </button>
              </div>

              {/* Pi #2 — Relay Gateway */}
              <div className="bg-[#0D1627]/60 border border-sky-400/20 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-400/10 border border-sky-400/30 flex items-center justify-center">
                    <Radio className="w-5 h-5 text-sky-400" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-white">Pi #2 — Relay Gateway</div>
                    <div className="text-[10px] text-slate-500">GP-#1265 · PCTRG</div>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-slate-400">
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" /> Accepts packets from Pi #1 on :8421</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" /> Verifies CRTA hash before forwarding</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" /> Caches up to 500 packets on hub disconnect</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" /> Auto-flushes cache on reconnect</div>
                  <div className="flex items-start gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" /> Emits relay heartbeat to hub every 2 s</div>
                </div>

                <div className="bg-[#060B14] rounded-lg p-3 text-[10px] font-mono text-slate-400 border border-white/5">
                  <div className="text-slate-600 mb-1"># One-line install on Pi #2:</div>
                  <div className="text-sky-400 break-all">
                    curl -fsSL "{api}/api/telemetry/install-script?role=relay&hubUrl={encodeURIComponent(hubUrl)}" | bash
                  </div>
                </div>

                <button onClick={() => downloadScript("relay")}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500/20 border border-sky-500/40 hover:bg-sky-500/30 text-sky-300 text-xs font-bold transition-all">
                  <Download className="w-3.5 h-3.5" />
                  Download install-relay-agent.sh
                </button>
              </div>
            </div>

            {/* Deployment order */}
            <div className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-5">
              <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-4">Deployment Order</h3>
              <div className="space-y-3">
                {[
                  { step: "1", color: "text-primary border-primary/40 bg-primary/10", text: "Set Hub URL and Relay URL above to match your network" },
                  { step: "2", color: "text-sky-400 border-sky-400/40 bg-sky-400/10", text: "Install Pi #2 (relay) first — it must be listening before Pi #1 sends" },
                  { step: "3", color: "text-emerald-400 border-emerald-400/40 bg-emerald-400/10", text: "Install Pi #1 (field agent) — point it at Pi #2's IP:8421" },
                  { step: "4", color: "text-amber-400 border-amber-400/40 bg-amber-400/10", text: "Watch this dashboard — nodes appear online within 30 s" },
                  { step: "5", color: "text-slate-300 border-slate-500/40 bg-slate-700/10", text: "Switch to Live Stream tab to see real-time CRTA-verified packets" },
                ].map(({ step, color, text }) => (
                  <div key={step} className="flex items-start gap-3">
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border shrink-0 ${color}`}>{step}</span>
                    <span className="text-xs text-slate-400">{text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── PATENTS TAB ── */}
        {activeTab === "patents" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">FAM-PCT · Pi Cubed Telemetry Chain</h2>
                <p className="text-xs text-slate-400 mt-0.5">GP-#1264 – GP-#1271 · 8 inventions · OT/IT sovereign telemetry mesh</p>
              </div>
              <div className="text-[10px] text-slate-600 border border-slate-700 rounded px-2 py-1">
                stage: preparing → submitted
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FAM_PCT_PATENTS.map((p, i) => (
                <div key={p.gp}
                  className="bg-[#0D1627]/60 border border-white/10 rounded-xl p-4 hover:border-primary/20 transition-all">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-mono text-slate-600 border border-slate-700 rounded px-1.5 py-0.5">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[10px] font-mono text-primary">{p.gp}</span>
                    <span className="text-[10px] font-mono text-slate-500">{p.code}</span>
                  </div>
                  <div className="font-semibold text-sm text-white mb-1">{p.title}</div>
                  <div className="text-[11px] text-slate-400">{p.desc}</div>
                </div>
              ))}
            </div>

            {/* CRTA chain receipt */}
            <div className="bg-[#060B14] border border-primary/20 rounded-xl p-5 font-mono text-[10px] space-y-1.5 text-slate-500">
              <div className="text-primary text-xs mb-3">PCTSD-CR · Sovereign Dispatch Compact Receipt</div>
              {FAM_PCT_PATENTS.map((p, i) => (
                <div key={p.gp} className="flex items-center gap-2">
                  <span className="text-slate-400">{String(i + 1).padStart(2, "0")}.</span>
                  <span className="text-primary">{p.gp}</span>
                  <span className="text-slate-600">{p.code}</span>
                  <span className="text-slate-500">—</span>
                  <span className="text-slate-400">{p.title}</span>
                  <span className="ml-auto text-emerald-600">● SEALED</span>
                </div>
              ))}
              <div className="pt-3 border-t border-white/5 text-slate-600">
                chain: FAM-SC2 → FAM-PCT · next free GP-#1272
              </div>
              <div className="text-slate-400">issued: {new Date().toISOString().slice(0, 10)} · Guardian Posse™</div>
            </div>
          </div>
        )}

        {/* Info bar */}
        <div className="flex items-center gap-2 text-[10px] text-slate-600 border-t border-white/5 pt-4">
          <Clock className="w-3 h-3" />
          <span>Pi Cubed™ · FAM-PCT · GP-#1264–#1271 · Guardian Posse™ · 2026</span>
          <span className="ml-auto">OT/IT sovereign telemetry · CRTA chain · air-gap ready</span>
        </div>
      </div>
    </div>
  );
}
