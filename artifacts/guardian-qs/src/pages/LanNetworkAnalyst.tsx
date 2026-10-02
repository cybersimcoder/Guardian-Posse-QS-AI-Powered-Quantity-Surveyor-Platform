/**
 * FAM-LNA — LAN Network Analyst Dashboard
 * GP-#2260–#2269 · GP-NP-135 · "Inside-Out Network Attestation"
 *
 * Ten invention modules displayed here:
 *   LNAA ARP Discovery · LNAB mDNS Resolver · LNAC Port Fingerprinter
 *   LNAD Traffic Anomaly · LNAE Rogue Flagging · LNAF Topology Mapper
 *   LNAG Pi Fleet Monitor · LNAH Evidence Collector · LNAI Cross-View Reconciler
 *   LNAQ Compliance Relay
 */
import { useState, useEffect, useCallback } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { isOfflineHub } from "@/lib/hubUrl";
import SiteMeta from "@/components/SiteMeta";

// ─── types ────────────────────────────────────────────────────────────────────
interface Device {
  id: number;
  mac_address: string;
  ip_address: string | null;
  hostname: string | null;
  os_guess: string | null;
  open_ports: number[];
  mdns_services: string[];
  is_pi: boolean;
  is_rogue: boolean;
  vendor: string | null;
  cloud_visible: boolean;
  anomaly_score: number;
  crta_tag: string;
}

interface Session {
  id: number;
  agent_id: string;
  status: string;
  device_count: number;
  rogue_count: number;
  pi_count: number;
  lan_only_pi_count: number;
  crta_tag: string;
  started_at: string;
  completed_at: string | null;
}

interface Reconcile {
  noData?: boolean;
  sessionId?: number;
  discrepancyScore: number;
  posture: string;
  totalDevices: number;
  piCount: number;
  cloudVisiblePis: number;
  lanOnlyPis: number;
  rogueCount: number;
  highAnomalyCount: number;
  generated_at?: string;
  rogues: { mac: string; ip: string; hostname: string | null; ports: number[]; anomalyScore: number }[];
  lanOnlyPiList: { mac: string; ip: string; hostname: string | null; os: string; ports: number[] }[];
  crtaTag?: string;
  scannedAt?: string;
}

// ─── helpers ──────────────────────────────────────────────────────────────────
function PostureChip({ posture }: { posture: string }) {
  const cfg: Record<string, { bg: string; text: string; dot: string }> = {
    CLEAN:    { bg: "bg-emerald-500/10 border-emerald-500/30", text: "text-emerald-400", dot: "bg-emerald-400" },
    ADVISORY: { bg: "bg-blue-500/10 border-blue-500/30",     text: "text-blue-400",     dot: "bg-blue-400" },
    WARNING:  { bg: "bg-amber-500/10 border-amber-500/30",   text: "text-amber-400",     dot: "bg-amber-400 animate-pulse" },
    CRITICAL: { bg: "bg-red-500/10 border-red-500/30",       text: "text-red-400",       dot: "bg-red-400 animate-pulse" },
    NO_DATA:  { bg: "bg-slate-500/10 border-slate-500/20",   text: "text-slate-500",     dot: "bg-slate-600" },
  };
  const c = cfg[posture] ?? cfg.NO_DATA;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono font-bold tracking-widest uppercase ${c.bg} ${c.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
      {posture}
    </span>
  );
}

function DeviceCard({ d }: { d: Device }) {
  const ports = Array.isArray(d.open_ports) ? d.open_ports : [];
  const services = Array.isArray(d.mdns_services) ? d.mdns_services : [];
  return (
    <div className={`bg-[#0f1316] rounded-xl border p-4 relative overflow-hidden transition-colors ${
      d.is_rogue
        ? "border-red-500/40 hover:border-red-500/60"
        : d.is_pi
          ? "border-emerald-500/20 hover:border-emerald-500/35"
          : "border-[#2a2a3a] hover:border-[#3a3a4a]"
    }`}>
      {/* Classification badge */}
      <div className="flex items-start justify-between mb-2 gap-2">
        <div className="flex flex-wrap gap-1">
          {d.is_rogue && (
            <span className="text-[9px] font-mono font-bold tracking-widest uppercase px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/30">
              ROGUE
            </span>
          )}
          {d.is_pi && (
            <span className="text-[9px] font-mono font-bold tracking-widest uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              PI
            </span>
          )}
          {!d.cloud_visible && (
            <span className="text-[9px] font-mono font-bold tracking-widest uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400/80 border border-amber-500/20">
              LAN-ONLY
            </span>
          )}
          {d.cloud_visible && (
            <span className="text-[9px] font-mono font-bold tracking-widest uppercase px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400/80 border border-blue-500/20">
              CLOUD+LAN
            </span>
          )}
        </div>
        {d.anomaly_score > 0 && (
          <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
            d.anomaly_score > 50
              ? "bg-red-500/10 text-red-400 border-red-500/20"
              : "bg-amber-500/10 text-amber-400/80 border-amber-500/20"
          }`}>
            ANOMALY {d.anomaly_score}
          </span>
        )}
      </div>

      {/* IP + hostname */}
      <div className="mb-1">
        <span className="text-sm font-mono font-bold text-slate-200">
          {d.ip_address ?? "—"}
        </span>
        {d.hostname && (
          <span className="text-xs text-slate-500 ml-2">{d.hostname}</span>
        )}
      </div>

      {/* MAC + vendor */}
      <div className="text-[10px] font-mono text-slate-600 mb-2">
        {d.mac_address} · {d.vendor ?? "Unknown vendor"}
      </div>

      {/* OS */}
      {d.os_guess && (
        <div className="text-[10px] text-slate-600 mb-2">{d.os_guess}</div>
      )}

      {/* Ports */}
      {ports.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {ports.map(p => (
            <span key={p} className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
              [4444, 8888, 1337, 31337].includes(p)
                ? "bg-red-500/10 text-red-400 border-red-500/20"
                : "bg-[#161620] text-slate-500 border-[#2a2a3a]"
            }`}>
              :{p}
            </span>
          ))}
        </div>
      )}

      {/* mDNS services */}
      {services.length > 0 && (
        <div className="text-[9px] font-mono text-slate-700 truncate">
          {services.join(" · ")}
        </div>
      )}

      {/* CRTA tag */}
      <div className="mt-2 pt-2 border-t border-[#1a1a24]">
        <span className="text-[9px] font-mono text-slate-700">
          CRTA {d.crta_tag.slice(0, 16)}…
        </span>
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function LanNetworkAnalyst() {
  const [devices, setDevices]       = useState<Device[]>([]);
  const [sessions, setSessions]     = useState<Session[]>([]);
  const [reconcile, setReconcile]   = useState<Reconcile | null>(null);
  const [scanning, setScanning]     = useState(false);
  const [loading, setLoading]       = useState(true);
  const [tab, setTab]               = useState<"devices" | "reconciler" | "history">("devices");
  const [filter, setFilter]         = useState<"all" | "pi" | "rogue" | "lan-only">("all");
  const [scanError, setScanError]   = useState("");
  const [loadError, setLoadError]   = useState("");

  const base = getApiBase();
  const runningOnMacHub = isOfflineHub();
  // Use the installed frontend's API proxy; never downgrade an HTTPS Hub to
  // hardcoded HTTP or bypass same-origin authentication through port 8080.
  const apiOrigin = base;

  const lnaFetch = useCallback(async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
    const response = await fetch(`${apiOrigin}/api/lna${path}`, {
      ...options,
      credentials: "include",
      headers: apiHeaders(options.headers as Record<string, string> | undefined),
    });
    const payload = await response.json().catch(() => null) as ({ error?: string; detail?: string } & T) | null;
    if (!response.ok) throw new Error(payload?.detail || payload?.error || `LAN scan returned HTTP ${response.status}`);
    if (!payload) throw new Error("LAN scan returned an empty response");
    return payload;
  }, [apiOrigin]);

  const load = useCallback(async () => {
    try {
      const [devRes, sesRes, recRes] = await Promise.all([
        lnaFetch<{ devices: Device[] }>("/devices"),
        lnaFetch<{ sessions: Session[] }>("/sessions"),
        lnaFetch<Reconcile>("/reconcile"),
      ]);
      setDevices(devRes.devices ?? []);
      setSessions(sesRes.sessions ?? []);
      setReconcile(recRes);
      setLoadError("");
    } catch (error) {
      setDevices([]); setSessions([]); setReconcile(null);
      setLoadError(error instanceof Error ? error.message : "LAN observations could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [lnaFetch]);

  useEffect(() => {
    void load();
    if (
      runningOnMacHub &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("autorun") === "1"
    ) {
      window.history.replaceState({}, "", window.location.pathname);
      void runScan();
    }
  }, [load, runningOnMacHub]);

  async function runScan() {
    if (!runningOnMacHub && typeof window !== "undefined") {
      window.location.assign("http://10.0.0.1:5173/lan-network-analyst?autorun=1");
      return;
    }
    setScanError("");
    setScanning(true);
    try {
      await lnaFetch("/scan", {
        method: "POST",
        body: JSON.stringify({ agentId: "mac-hub", agentVersion: "native-host-scan" }),
      });
      await load();
    } catch (error) {
      setScanError(error instanceof Error ? error.message : "LAN scan failed.");
    } finally {
      setScanning(false);
    }
  }

  const filteredDevices = devices.filter(d => {
    if (filter === "pi") return d.is_pi;
    if (filter === "rogue") return d.is_rogue;
    if (filter === "lan-only") return !d.cloud_visible;
    return true;
  });

  const posture = reconcile?.posture ?? (loading ? "…" : "NO_DATA");
  const lastScan = reconcile?.scannedAt ? new Date(reconcile.scannedAt).toLocaleString() : null;

  return (
    <div className="min-h-screen bg-[#080b0d] text-slate-200 p-4 md:p-6">
      <SiteMeta title="LAN Network Analyst — Guardian Posse" description="Analyze LAN network posture, devices, and reconciliation results." />
      {loadError && <p role="alert" className="mb-4 rounded border border-amber-500/40 p-3 text-sm text-amber-200">
        {loadError} Discovery is unavailable; this is not evidence of an empty LAN.
      </p>}

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-[9px] font-mono tracking-widest uppercase text-emerald-500/70 border border-emerald-500/20 px-2 py-0.5 rounded">
            FAM-LNA · GP-#2260–#2269
          </span>
          <span className="text-[9px] font-mono tracking-widest uppercase text-amber-500/60 border border-amber-500/15 px-2 py-0.5 rounded">
            GP-NP-135 · Patent Pending
          </span>
          <PostureChip posture={posture} />
        </div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-100 mb-1">LAN Network Analyst</h1>
        <p className="text-sm text-slate-500 max-w-2xl">
          Inside-Out Network Attestation — the Desktop Agent scans your LAN from inside the subnet.
          Cross-referencing the cloud Hub's outside view surfaces threats neither perspective can catch alone.
        </p>
      </div>

      {/* ── Stats bar ───────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        {[
          { label: "Devices", value: reconcile?.totalDevices ?? devices.length, color: "text-slate-200" },
          { label: "Pi Nodes", value: reconcile?.piCount ?? devices.filter(d => d.is_pi).length, color: "text-emerald-400" },
          { label: "Cloud+LAN", value: reconcile?.cloudVisiblePis ?? 0, color: "text-blue-400" },
          { label: "LAN-Only Pi", value: reconcile?.lanOnlyPis ?? 0, color: "text-amber-400" },
          { label: "Rogues", value: reconcile?.rogueCount ?? devices.filter(d => d.is_rogue).length, color: "text-red-400" },
        ].map(s => (
          <div key={s.label} className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3">
            <div className={`text-2xl font-mono font-bold ${s.color}`}>{s.value}</div>
            <div className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Scan trigger ────────────────────────────────────────────────────── */}
      <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4 mb-6 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-mono text-slate-400 mb-0.5">LNAA–LNAE · Discovery + Fingerprint + Rogue Scan</div>
          <div className="text-[10px] text-slate-600">
            {lastScan ? `Last scan: ${lastScan}` : "No scan sessions yet — run your first scan below."}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {scanError && <span className="text-xs text-red-400 font-mono">{scanError}</span>}
          <button
            onClick={runScan}
            disabled={scanning}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-mono font-bold tracking-wider transition-all ${
              scanning
                ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-500/50 cursor-not-allowed"
                : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${scanning ? "bg-emerald-500 animate-ping" : "bg-emerald-400"}`} />
            {scanning ? "SCANNING…" : runningOnMacHub ? "RUN LAN SCAN" : "OPEN MAC HUB SCAN"}
          </button>
        </div>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 mb-5 border-b border-[#2a2a3a] pb-0">
        {(["devices", "reconciler", "history"] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono font-bold tracking-widest uppercase transition-colors border-b-2 -mb-px ${
              tab === t
                ? "border-emerald-500 text-emerald-400"
                : "border-transparent text-slate-600 hover:text-slate-400"
            }`}
          >
            {t === "devices" ? `Devices (${devices.length})`
              : t === "reconciler" ? "Cross-View Reconciler"
              : `Scan History (${sessions.length})`}
          </button>
        ))}
      </div>

      {/* ── Devices tab ─────────────────────────────────────────────────────── */}
      {tab === "devices" && (
        <div>
          {/* Filter bar */}
          <div className="flex flex-wrap gap-2 mb-4">
            {(["all", "pi", "rogue", "lan-only"] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-lg border text-[10px] font-mono font-bold tracking-widest uppercase transition-all ${
                  filter === f
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                    : "bg-[#0f1316] border-[#2a2a3a] text-slate-600 hover:text-slate-400"
                }`}
              >
                {f === "all" ? `All (${devices.length})`
                  : f === "pi" ? `Pi (${devices.filter(d => d.is_pi).length})`
                  : f === "rogue" ? `Rogue (${devices.filter(d => d.is_rogue).length})`
                  : `LAN-Only (${devices.filter(d => !d.cloud_visible).length})`}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="text-xs font-mono text-slate-600 py-8 text-center">Loading…</div>
          ) : filteredDevices.length === 0 ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center">
              <div className="text-slate-600 text-xs font-mono mb-2">No devices found</div>
              <div className="text-slate-700 text-xs">Run a LAN scan to discover devices on your subnet.</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredDevices.map(d => <DeviceCard key={d.id} d={d} />)}
            </div>
          )}
        </div>
      )}

      {/* ── Cross-View Reconciler tab ────────────────────────────────────────── */}
      {tab === "reconciler" && (
        <div className="space-y-4">
          {!reconcile || reconcile.noData ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center">
              <div className="text-slate-600 text-xs font-mono mb-2">No reconciler data</div>
              <div className="text-slate-700 text-xs">Run a LAN scan to generate a cross-view discrepancy report.</div>
            </div>
          ) : (
            <>
              {/* LNAI discrepancy score */}
              <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-5">
                <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-3">LNAI · Cross-View Discrepancy Score</div>
                <div className="flex items-end gap-4 mb-3">
                  <div className={`text-5xl font-mono font-bold ${
                    reconcile.discrepancyScore === 0 ? "text-emerald-400"
                    : reconcile.discrepancyScore < 25 ? "text-blue-400"
                    : reconcile.discrepancyScore < 50 ? "text-amber-400"
                    : "text-red-400"
                  }`}>
                    {reconcile.discrepancyScore}
                  </div>
                  <div className="mb-2">
                    <PostureChip posture={reconcile.posture} />
                    <div className="text-[10px] text-slate-600 mt-1">/ 100 · lower is better</div>
                  </div>
                </div>
                <div className="h-2 bg-[#161620] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      reconcile.discrepancyScore === 0 ? "bg-emerald-500"
                      : reconcile.discrepancyScore < 25 ? "bg-blue-500"
                      : reconcile.discrepancyScore < 50 ? "bg-amber-500"
                      : "bg-red-500"
                    }`}
                    style={{ width: `${reconcile.discrepancyScore}%` }}
                  />
                </div>
              </div>

              {/* Two-column: cloud vs LAN */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Cloud Hub — Outside View */}
                <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="text-[10px] font-mono text-emerald-500 tracking-widest uppercase">Cloud Hub · Outside View</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Pi nodes visible from cloud</span>
                      <span className="font-mono text-blue-400">{reconcile.cloudVisiblePis}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Rogue devices detected</span>
                      <span className="font-mono text-slate-600">0 (cloud is blind to LAN)</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">LAN-only devices</span>
                      <span className="font-mono text-slate-600">invisible from outside</span>
                    </div>
                  </div>
                </div>

                {/* Desktop Agent — Inside View */}
                <div className="bg-[#0f1316] border border-emerald-500/15 rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    <span className="text-[10px] font-mono text-amber-500/80 tracking-widest uppercase">Desktop Agent · Inside View</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Total devices discovered</span>
                      <span className="font-mono text-slate-200">{reconcile.totalDevices}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Pi nodes (LAN-side)</span>
                      <span className="font-mono text-emerald-400">{reconcile.piCount}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">LAN-only Pi (cloud-invisible)</span>
                      <span className="font-mono text-amber-400">{reconcile.lanOnlyPis}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Rogue devices flagged</span>
                      <span className={`font-mono ${reconcile.rogueCount > 0 ? "text-red-400" : "text-emerald-400"}`}>
                        {reconcile.rogueCount}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">High-anomaly devices</span>
                      <span className={`font-mono ${reconcile.highAnomalyCount > 0 ? "text-amber-400" : "text-slate-600"}`}>
                        {reconcile.highAnomalyCount}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rogue alerts */}
              {reconcile.rogues.length > 0 && (
                <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-5">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-red-400 mb-3">LNAE · Rogue Device Alerts</div>
                  {reconcile.rogues.map(r => (
                    <div key={r.mac} className="flex items-start gap-3 py-2 border-b border-red-500/10 last:border-0">
                      <span className="text-red-400 text-xs font-bold mt-0.5">!</span>
                      <div>
                        <div className="text-xs font-mono text-red-300">{r.ip} · {r.mac}</div>
                        <div className="text-[10px] text-red-400/60">{r.hostname ?? "No hostname"} · Anomaly score {r.anomalyScore}</div>
                        <div className="text-[9px] text-red-400/40 font-mono">Ports: {r.ports.join(", ")}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* LAN-only Pis */}
              {reconcile.lanOnlyPiList.length > 0 && (
                <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-5">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-amber-400/80 mb-1">LNAI · LAN-Only Pi Nodes</div>
                  <div className="text-[10px] text-slate-600 mb-3">These Pi devices broadcast on the LAN but are not reachable from the cloud Hub. The Hub cannot monitor their health — the Desktop Agent is their only observer.</div>
                  {reconcile.lanOnlyPiList.map(p => (
                    <div key={p.mac} className="flex items-start gap-3 py-2 border-b border-amber-500/10 last:border-0">
                      <div>
                        <div className="text-xs font-mono text-amber-300">{p.ip} · {p.mac}</div>
                        <div className="text-[10px] text-amber-400/60">{p.hostname ?? "No hostname"} · {p.os}</div>
                        <div className="text-[9px] text-amber-400/40 font-mono">Ports: {p.ports.join(", ")}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* LNAH CRTA seal */}
              {reconcile.crtaTag && (
                <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-1">LNAH · CRTA Evidence Seal</div>
                  <div className="font-mono text-[10px] text-slate-700 break-all">{reconcile.crtaTag}</div>
                  <div className="text-[9px] text-slate-700 mt-1">Generated {reconcile.generated_at ? new Date(reconcile.generated_at).toLocaleString() : "—"}</div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── History tab ─────────────────────────────────────────────────────── */}
      {tab === "history" && (
        <div className="space-y-2">
          {sessions.length === 0 ? (
            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center">
              <div className="text-slate-600 text-xs font-mono">No scan history yet.</div>
            </div>
          ) : (
            sessions.map(s => (
              <div key={s.id} className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3 flex items-center gap-4">
                <div className="text-xs font-mono text-slate-600 w-6 text-right flex-shrink-0">#{s.id}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-300 font-mono">{new Date(s.started_at).toLocaleString()}</div>
                  <div className="text-[10px] text-slate-600">{s.agent_id}</div>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono text-right">
                  <span className="text-slate-500">{s.device_count ?? 0} devices</span>
                  {(s.rogue_count ?? 0) > 0 && <span className="text-red-400">{s.rogue_count} rogues</span>}
                  {(s.pi_count ?? 0) > 0 && <span className="text-emerald-400">{s.pi_count} pi</span>}
                </div>
                <div className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${
                  s.status === "complete"
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                }`}>
                  {s.status.toUpperCase()}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Invention registry ──────────────────────────────────────────────── */}
      <div className="mt-10 pt-6 border-t border-[#1a1a24]">
        <div className="text-[9px] font-mono tracking-widest uppercase text-slate-700 mb-3">
          FAM-LNA Invention Registry · GP-#2260–#2269 · GP-NP-135
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            ["LNAA", "GP-#2260", "LAN ARP Discovery Engine"],
            ["LNAB", "GP-#2261", "mDNS Service Resolver"],
            ["LNAC", "GP-#2262", "LAN Port Fingerprinter"],
            ["LNAD", "GP-#2263", "Traffic Anomaly Detector"],
            ["LNAE", "GP-#2264", "Rogue Device Flagging"],
            ["LNAF", "GP-#2265", "Subnet Topology Mapper"],
            ["LNAG", "GP-#2266", "Pi Fleet Health Monitor"],
            ["LNAH", "GP-#2267", "LAN Evidence Collector (CRTA-sealed)"],
            ["LNAI", "GP-#2268", "Cross-View Reconciler"],
            ["LNAQ", "GP-#2269", "LNA Compliance Relay"],
          ].map(([code, gp, name]) => (
            <div key={code} className="flex items-center gap-2 py-1">
              <span className="text-[9px] font-mono text-emerald-500/60 w-10 flex-shrink-0">{code}</span>
              <span className="text-[9px] font-mono text-slate-700 w-16 flex-shrink-0">{gp}</span>
              <span className="text-[10px] text-slate-600">{name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
