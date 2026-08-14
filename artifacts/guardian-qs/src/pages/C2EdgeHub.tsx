import { useState, useEffect } from "react";
import {
  Server, Wifi, WifiOff, Shield, ShieldCheck, Activity,
  Cpu, HardDrive, Key, Network, Radio, GitMerge, Zap,
  AlertTriangle, CheckCircle, Clock, ArrowRightLeft,
  Terminal, Layers, Link2, Lock,
} from "lucide-react";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

// ── Types ────────────────────────────────────────────────────────────────────
interface EdgeNode {
  node_id: string;
  role: string;
  hub_url: string | null;
  edge_api_url: string | null;
  pi_nodes: string | null;
  os: string | null;
  chip: string | null;
  arcs_receipt: {
    status?: string;
    assuranceScore?: number;
    timestamp?: string;
  } | null;
  last_heartbeat: string | null;
  hub_absent: boolean;
}

interface FleetReport {
  node_id: string;
  payload: {
    fleet?: Array<{ ip: string; status: string; lastSeen?: string }>;
    ts?: string;
  };
  ts: string;
}

interface AttestationEntry {
  node_id: string;
  payload: unknown;
  hub_sig?: string;
  ts: string;
}

// ── API ──────────────────────────────────────────────────────────────────────
function getApiBase(): string {
  return (import.meta as unknown as { env: Record<string, string> }).env?.VITE_API_BASE ?? "";
}

async function apiFetch<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${getApiBase()}/api/c2edge${path}`, { credentials: "include" });
    if (!r.ok) return null;
    return r.json() as Promise<T>;
  } catch { return null; }
}

// ── Status helpers ────────────────────────────────────────────────────────────
function secondsAgo(ts: string | null): string {
  if (!ts) return "never";
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function arcsColor(status?: string): string {
  if (!status) return "text-slate-400";
  if (status === "CERTIFIED") return "text-emerald-400";
  if (status === "CERTIFIED_WITH_WARNINGS") return "text-amber-400";
  return "text-red-400";
}

// ── Regulatory control definitions ───────────────────────────────────────────
interface RegMapping { fw: string; id: string; title: string }
interface SecurityControl {
  label: string;
  detail: string;
  alwaysActive: boolean;
  activeKey?: string; // resolved at render time
  regs: RegMapping[];
}

const SECURITY_CONTROLS: SecurityControl[] = [
  {
    label: "API Key Auth (x-api-key)",
    detail: "Every Hub route requires x-api-key before the handler executes",
    alwaysActive: true,
    regs: [
      { fw: "NIST SP 800-53", id: "AC-3",        title: "Access Enforcement" },
      { fw: "CMMC L2",        id: "AC.L2-3.1.2", title: "Transaction Control" },
      { fw: "IEC 62443",      id: "SR 1.1",       title: "Human User Identification" },
    ],
  },
  {
    label: "VeriGate CRTA Attestation",
    detail: "Hub countersigns every Edge attestation; Merkle-chained records",
    alwaysActive: false,
    activeKey: "anchors",
    regs: [
      { fw: "NIST SP 800-53", id: "AU-10",         title: "Non-Repudiation" },
      { fw: "CMMC L2",        id: "AU.L2-3.3.1",   title: "Audit Events Recorded" },
      { fw: "IEC 62443",      id: "SR 6.1",         title: "Audit Log Accessibility" },
    ],
  },
  {
    label: "ML-KEM-768 PQ Key Vault",
    detail: "Post-quantum key grants issued by Hub, delivered to Pi via Edge",
    alwaysActive: false,
    activeKey: "grants",
    regs: [
      { fw: "NIST SP 800-53", id: "SC-12",          title: "Cryptographic Key Mgmt" },
      { fw: "CMMC L2",        id: "SC.L2-3.13.10",  title: "Key Management" },
      { fw: "NIST SP 800-208",id: "§4",              title: "Post-Quantum Readiness" },
    ],
  },
  {
    label: "WireGuard PQ Channels (C2EN-CR)",
    detail: "ML-KEM-768 session keys; CRTA receipt on every topology change",
    alwaysActive: false,
    activeKey: "nodes",
    regs: [
      { fw: "NIST SP 800-53", id: "SC-8",           title: "Transmission Confidentiality" },
      { fw: "CMMC L2",        id: "SC.L2-3.13.8",   title: "Data-in-Transit Encryption" },
      { fw: "IEC 62443",      id: "SR 4.1",          title: "Comms Integrity" },
    ],
  },
  {
    label: "Hub Absence Protocol (C2EH-CR)",
    detail: "90 s gap triggers self-issued emergency delegation; scoped token only",
    alwaysActive: true,
    regs: [
      { fw: "NIST SP 800-53", id: "CP-9",           title: "System Backup / Continuity" },
      { fw: "CMMC L2",        id: "RE.L2-3.11.2",   title: "System Recovery Practice" },
      { fw: "IEC 62443",      id: "SR 7.1",          title: "DoS Protection" },
    ],
  },
  {
    label: "Audit Log Chain (c2e_attestation_log)",
    detail: "Every action writes a tamper-evident type+payload row; full audit trail",
    alwaysActive: true,
    regs: [
      { fw: "NIST SP 800-53", id: "AU-9",           title: "Audit Log Protection" },
      { fw: "CMMC L2",        id: "AU.L2-3.3.2",    title: "User Actions Traceable" },
      { fw: "IEC 62443",      id: "SR 6.2",          title: "Continuous Monitoring" },
    ],
  },
  {
    label: "Pi Log Ingestion Audit (C2EL-CR)",
    detail: "Pi-side events buffered to .jsonl and audit-logged before Hub flush",
    alwaysActive: true,
    regs: [
      { fw: "NIST SP 800-53", id: "AU-2",           title: "Event Logging" },
      { fw: "CMMC L2",        id: "AU.L2-3.3.1",    title: "Audit Logging" },
      { fw: "IEC 62443",      id: "SR 6.1",          title: "Audit Log Availability" },
    ],
  },
  {
    label: "Edge Inference Relay Auth (C2EI-CR)",
    detail: "Pi inference requests authenticated before proxying to Ollama; 502 on Ollama down",
    alwaysActive: true,
    regs: [
      { fw: "NIST SP 800-53", id: "SI-10",          title: "Information Input Validation" },
      { fw: "CMMC L2",        id: "IA.L2-3.5.1",    title: "Authenticator Mgmt" },
      { fw: "IEC 62443",      id: "SR 1.13",         title: "Access via Untrusted Networks" },
    ],
  },
];

// ── Security Controls Panel ───────────────────────────────────────────────────
function SecurityControlsPanel({
  nodes, anchors, grants,
}: {
  nodes: EdgeNode[];
  anchors: AttestationEntry[];
  grants: AttestationEntry[];
}) {
  const activeMap: Record<string, boolean> = {
    anchors: anchors.length > 0,
    grants:  grants.length > 0,
    nodes:   nodes.length > 0,
  };

  const activeCount = SECURITY_CONTROLS.filter(
    c => c.alwaysActive || (c.activeKey ? activeMap[c.activeKey] : false),
  ).length;

  return (
    <div className="rounded-xl border border-emerald-900/40 bg-emerald-950/20 p-4">
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <Shield size={14} className="text-emerald-400" />
        <span className="text-sm font-semibold text-emerald-300">Security Controls Active</span>
        <span className={`text-xs font-mono rounded-full px-2 py-0.5 ${activeCount === SECURITY_CONTROLS.length ? "bg-emerald-900/50 text-emerald-300" : "bg-amber-900/50 text-amber-300"}`}>
          {activeCount}/{SECURITY_CONTROLS.length}
        </span>
        <span className="ml-auto text-[10px] text-slate-500 font-mono hidden sm:inline">
          NIST SP 800-53 · CMMC L2 · IEC 62443-3-3
        </span>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
        {SECURITY_CONTROLS.map(ctrl => {
          const active = ctrl.alwaysActive || (ctrl.activeKey ? activeMap[ctrl.activeKey] : false);
          return (
            <div
              key={ctrl.label}
              className={`rounded-lg border px-3 py-2 flex flex-col gap-1 ${
                active
                  ? "border-emerald-800/40 bg-emerald-950/30"
                  : "border-slate-700/40 bg-slate-800/30"
              }`}
            >
              <div className="flex items-center gap-1.5">
                {active
                  ? <CheckCircle size={11} className="text-emerald-400 flex-shrink-0" />
                  : <AlertTriangle size={11} className="text-amber-500 flex-shrink-0" />}
                <span className={`text-[11px] font-semibold leading-tight ${active ? "text-emerald-200" : "text-slate-400"}`}>
                  {ctrl.label}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 leading-tight">{ctrl.detail}</p>
              <div className="flex flex-wrap gap-0.5 mt-1">
                {ctrl.regs.map(r => (
                  <span
                    key={r.id}
                    title={`${r.fw} ${r.id} — ${r.title}`}
                    className="text-[9px] font-mono rounded px-1 py-0.5 bg-slate-800/60 border border-slate-700/40 text-slate-400 cursor-default"
                  >
                    <span className="text-violet-400">{r.id}</span>
                    <span className="text-slate-500"> {r.fw.replace("NIST SP 800-53", "800-53").replace("IEC 62443", "62443").replace("NIST SP 800-208", "800-208")}</span>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────
function InventionBadge({ gp, code, label }: { gp: string; code: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-950/60 border border-violet-800/50 px-2 py-0.5 text-[10px] font-mono text-violet-300">
      <span className="text-violet-500">{gp}</span>
      <span className="text-violet-100 font-semibold">{code}</span>
      <span className="text-slate-400">{label}</span>
    </span>
  );
}

function StatusDot({ ok, pulsing }: { ok: boolean; pulsing?: boolean }) {
  return (
    <span className={`inline-block w-2 h-2 rounded-full ${ok ? "bg-emerald-400" : "bg-red-500"} ${pulsing && ok ? "animate-pulse" : ""}`} />
  );
}

function SectionCard({
  title, icon: Icon, gp, code, label, children, accent = "violet",
}: {
  title: string;
  icon: typeof Server;
  gp: string;
  code: string;
  label: string;
  children: React.ReactNode;
  accent?: string;
}) {
  const border = accent === "emerald" ? "border-emerald-900/50" : accent === "amber" ? "border-amber-900/50" : "border-violet-900/50";
  const iconBg = accent === "emerald" ? "bg-emerald-950/50" : accent === "amber" ? "bg-amber-950/50" : "bg-violet-950/50";
  const iconColor = accent === "emerald" ? "text-emerald-400" : accent === "amber" ? "text-amber-400" : "text-violet-400";

  return (
    <div className={`rounded-xl border ${border} bg-slate-900/60 backdrop-blur-sm p-4 flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg ${iconBg} flex items-center justify-center flex-shrink-0`}>
            <Icon size={14} className={iconColor} />
          </div>
          <span className="text-sm font-semibold text-white">{title}</span>
        </div>
        <InventionBadge gp={gp} code={code} label={label} />
      </div>
      {children}
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────
export default function C2EdgeHub() {
  const [nodes, setNodes] = useState<EdgeNode[]>([]);
  const [fleetReports, setFleetReports] = useState<FleetReport[]>([]);
  const [relays, setRelays] = useState<AttestationEntry[]>([]);
  const [anchors, setAnchors] = useState<AttestationEntry[]>([]);
  const [models, setModels] = useState<AttestationEntry[]>([]);
  const [grants, setGrants] = useState<AttestationEntry[]>([]);
  const [gapRecords, setGapRecords] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const loadAll = async () => {
    const [statusRes, fleetRes, relayRes, anchorRes, modelsRes, grantsRes, gapRes] = await Promise.all([
      apiFetch<{ edgeNodes: EdgeNode[] }>("/status"),
      apiFetch<{ fleetReports: FleetReport[] }>("/fleet/status"),
      apiFetch<{ relays: AttestationEntry[] }>("/log-relay/status"),
      apiFetch<{ anchors: AttestationEntry[] }>("/verigate/anchors"),
      apiFetch<{ edges: AttestationEntry[] }>("/inference/models"),
      apiFetch<{ grants: AttestationEntry[] }>("/key-grant/active"),
      apiFetch<{ records: unknown[] }>("/gap-records"),
    ]);
    if (statusRes) setNodes(statusRes.edgeNodes ?? []);
    if (fleetRes) setFleetReports(fleetRes.fleetReports ?? []);
    if (relayRes) setRelays(relayRes.relays ?? []);
    if (anchorRes) setAnchors(anchorRes.anchors ?? []);
    if (modelsRes) setModels(modelsRes.edges ?? []);
    if (grantsRes) setGrants(grantsRes.grants ?? []);
    if (gapRes) setGapRecords(gapRes.records ?? []);
    setLastRefresh(new Date());
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    const t = setInterval(loadAll, 30_000);
    return () => clearInterval(t);
  }, []);

  const primaryNode = nodes[0];
  const hubOnline = primaryNode && !primaryNode.hub_absent;
  const piList = primaryNode?.pi_nodes?.split(",").filter(Boolean) ?? [];

  // Latest fleet from first report
  const latestFleet = fleetReports[0]?.payload?.fleet ?? [];
  const healthyPis = latestFleet.filter(p => p.status?.startsWith("healthy")).length;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <ClusterAdminReport
        pageTitle="C2 Edge Hub"
        getData={() => [
          { title: "C2 Edge Hub Summary", rows: [
            { label: "Edge Nodes", value: (nodes ?? []).length },
            { label: "Fleet Reports", value: (fleetReports ?? []).length },
            { label: "Active Relays", value: (relays ?? []).length },
            { label: "CRTA Anchors", value: (anchors ?? []).length },
            { label: "AI Models", value: (models ?? []).length },
            { label: "Key Grants", value: (grants ?? []).length },
            { label: "Gap Records", value: (gapRecords ?? []).length },
            { label: "Loading", value: loading },
          ]},
        ]}
      />
      {/* ── Hero ── */}
      <div className="border-b border-slate-800 bg-slate-900/80">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-lg bg-violet-600/20 border border-violet-700/40 flex items-center justify-center">
                  <Server size={16} className="text-violet-400" />
                </div>
                <h1 className="text-xl font-bold text-white">C2 Edge Sovereignty Hub</h1>
              </div>
              <p className="text-sm text-slate-400 max-w-xl">
                MacBook Pro (Hub) → Mac Mini (C2 Edge) → Pi Fleet · FAM-C2E · GP-#2020–#2029
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              {lastRefresh && <span>Updated {secondsAgo(lastRefresh.toISOString())}</span>}
              <button
                onClick={loadAll}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors"
              >
                Refresh
              </button>
            </div>
          </div>

          {/* Topology diagram */}
          <div className="mt-4 flex items-center gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-800/60 px-3 py-1.5 border border-slate-700/50">
              <Cpu size={12} className="text-blue-400" />
              <span className="text-blue-300 font-medium">MacBook Pro</span>
              <span className="text-slate-500">Hub</span>
            </div>
            <ArrowRightLeft size={12} className="text-slate-600" />
            <div className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 border ${
              hubOnline
                ? "bg-emerald-950/40 border-emerald-800/40"
                : nodes.length === 0
                  ? "bg-slate-800/60 border-slate-700/50"
                  : "bg-amber-950/40 border-amber-800/40"
            }`}>
              <StatusDot ok={!!hubOnline} pulsing />
              <Server size={12} className={hubOnline ? "text-emerald-400" : "text-amber-400"} />
              <span className={`font-medium ${hubOnline ? "text-emerald-300" : "text-amber-300"}`}>
                Mac Mini
              </span>
              <span className="text-slate-500">C2 Edge</span>
              {!hubOnline && nodes.length > 0 && (
                <span className="text-amber-500 text-[10px]">Hub absent — autonomous</span>
              )}
            </div>
            <ArrowRightLeft size={12} className="text-slate-600" />
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-800/60 px-3 py-1.5 border border-slate-700/50">
              <Radio size={12} className="text-sky-400" />
              <span className="text-sky-300 font-medium">{piList.length || "?"} Pi</span>
              <span className="text-slate-500">Field nodes</span>
              {latestFleet.length > 0 && (
                <span className={`text-[10px] ${healthyPis === latestFleet.length ? "text-emerald-400" : "text-amber-400"}`}>
                  {healthyPis}/{latestFleet.length} healthy
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64 text-slate-500 text-sm">
          Loading C2 Edge telemetry…
        </div>
      ) : (
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col gap-4">

          {/* ── Security Controls + Regulatory Mapping (full-width, always first) ── */}
          <SecurityControlsPanel nodes={nodes} anchors={anchors} grants={grants} />

          {/* ── Invention cards ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">

          {/* C2EA-CR — Edge Node Status */}
          <SectionCard title="Edge Node Status" icon={ShieldCheck} gp="GP-#2020" code="C2EA-CR" label="ARCS" accent="emerald">
            {primaryNode ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Node ID</span>
                  <span className="font-mono text-white">{primaryNode.node_id}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>OS / Chip</span>
                  <span className="text-slate-300">{primaryNode.os ?? "—"}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Edge API</span>
                  <span className="font-mono text-slate-300 truncate max-w-[140px]">{primaryNode.edge_api_url ?? "—"}</span>
                </div>
                {primaryNode.arcs_receipt && (
                  <div className="mt-2 rounded-lg bg-slate-800/60 p-2 border border-slate-700/40">
                    <div className="flex items-center gap-1.5 mb-1">
                      <ShieldCheck size={11} className="text-emerald-400" />
                      <span className={`font-semibold ${arcsColor(primaryNode.arcs_receipt.status)}`}>
                        {primaryNode.arcs_receipt.status ?? "UNKNOWN"}
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Assurance</span>
                      <span className="text-slate-300">{primaryNode.arcs_receipt.assuranceScore ?? "—"}/100</span>
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">
                      {primaryNode.arcs_receipt.timestamp ? secondsAgo(primaryNode.arcs_receipt.timestamp) : "—"}
                    </div>
                  </div>
                )}
                {!primaryNode.arcs_receipt && (
                  <p className="text-slate-500 text-[11px]">No ARCS cert — run certify-c2edge.sh</p>
                )}
              </div>
            ) : (
              <p className="text-slate-500 text-xs">No C2 Edge node registered yet.<br/>Run install-c2edge.sh on your Mac Mini.</p>
            )}
          </SectionCard>

          {/* C2EH-CR — Hub Absence Protocol */}
          <SectionCard title="Hub Absence Protocol" icon={hubOnline ? Wifi : WifiOff} gp="GP-#2021" code="C2EH-CR" label="Absence" accent={hubOnline ? "emerald" : "amber"}>
            <div className="space-y-2 text-xs">
              <div className={`rounded-lg p-2.5 border ${
                !primaryNode
                  ? "bg-slate-800/60 border-slate-700/40"
                  : hubOnline
                    ? "bg-emerald-950/30 border-emerald-800/30"
                    : "bg-amber-950/30 border-amber-800/30"
              }`}>
                <div className="flex items-center gap-1.5">
                  <StatusDot ok={!!hubOnline} pulsing />
                  <span className={`font-semibold ${!primaryNode ? "text-slate-400" : hubOnline ? "text-emerald-300" : "text-amber-300"}`}>
                    {!primaryNode ? "No Edge node" : hubOnline ? "Hub reachable — standard command" : "Hub ABSENT — autonomous mode armed"}
                  </span>
                </div>
                {primaryNode?.last_heartbeat && (
                  <div className="text-[10px] text-slate-500 mt-1">
                    Last heartbeat: {secondsAgo(primaryNode.last_heartbeat)}
                  </div>
                )}
              </div>
              <div className="text-[10px] text-slate-500 space-y-0.5">
                <p>Absence threshold: 90 s · Daemon polls: 30 s</p>
                <p>On absence: issues emergency delegation (C2ED-CR)</p>
              </div>
            </div>
          </SectionCard>

          {/* C2EF-CR — Fleet Health Broker */}
          <SectionCard title="Pi Fleet Health" icon={Radio} gp="GP-#2028" code="C2EF-CR" label="Fleet" accent="violet">
            {latestFleet.length > 0 ? (
              <div className="space-y-1.5">
                {latestFleet.slice(0, 6).map(pi => (
                  <div key={pi.ip} className="flex items-center justify-between text-xs rounded bg-slate-800/40 px-2 py-1">
                    <span className="font-mono text-slate-300">{pi.ip}</span>
                    <span className={`text-[10px] ${pi.status?.startsWith("healthy") ? "text-emerald-400" : "text-red-400"}`}>
                      {pi.status}
                    </span>
                  </div>
                ))}
                {latestFleet.length > 6 && (
                  <p className="text-[10px] text-slate-500">+{latestFleet.length - 6} more nodes</p>
                )}
                <div className="text-[10px] text-slate-500 mt-1">
                  Report: {fleetReports[0]?.ts ? secondsAgo(fleetReports[0].ts) : "—"} · Poll: 45 s
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {piList.length > 0 ? (
                  piList.slice(0, 4).map(ip => (
                    <div key={ip} className="flex items-center justify-between text-xs rounded bg-slate-800/40 px-2 py-1">
                      <span className="font-mono text-slate-300">{ip.trim()}</span>
                      <span className="text-[10px] text-slate-500">awaiting report</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 text-xs">Set GP_PI_NODES in .env.offline to configure Pi fleet</p>
                )}
              </div>
            )}
          </SectionCard>

          {/* C2EL-CR — Log Relay */}
          <SectionCard title="Edge Log Aggregation" icon={HardDrive} gp="GP-#2025" code="C2EL-CR" label="Log Relay" accent="violet">
            <div className="space-y-2 text-xs">
              {relays.length > 0 ? (
                <>
                  {relays.slice(0, 4).map((r, i) => {
                    const p = r.payload as { eventCount?: number; ts?: string };
                    return (
                      <div key={i} className="flex justify-between items-center rounded bg-slate-800/40 px-2 py-1">
                        <span className="text-slate-400">{secondsAgo(r.ts)}</span>
                        <span className="text-emerald-300">{p?.eventCount ?? 0} events flushed</span>
                      </div>
                    );
                  })}
                  <p className="text-[10px] text-slate-500">Flush interval: 60 s · Pi logs buffer locally when Hub absent</p>
                </>
              ) : (
                <p className="text-slate-500">No relay sessions yet — daemon will flush Pi logs every 60 s</p>
              )}
            </div>
          </SectionCard>

          {/* C2EI-CR — Inference Relay */}
          <SectionCard title="Edge Inference Relay" icon={Cpu} gp="GP-#2024" code="C2EI-CR" label="Ollama" accent="violet">
            <div className="space-y-2 text-xs">
              {models.length > 0 ? (
                models.map((m, i) => {
                  const p = m.payload as { models?: Array<{ name: string }>; ollamaUrl?: string };
                  return (
                    <div key={i} className="rounded bg-slate-800/40 px-2 py-1.5">
                      <div className="flex justify-between items-center">
                        <span className="font-mono text-sky-300">{m.node_id}</span>
                        <span className="text-[10px] text-slate-500">{secondsAgo(m.ts)}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(p?.models ?? []).map(mdl => (
                          <span key={mdl.name} className="text-[10px] bg-sky-950/50 border border-sky-800/40 rounded px-1.5 py-0.5 text-sky-300">
                            {mdl.name}
                          </span>
                        ))}
                        {(p?.models ?? []).length === 0 && (
                          <span className="text-[10px] text-slate-500">No models loaded</span>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-slate-500">No Ollama models registered. Start Ollama on Mac Mini: <code className="text-sky-400">ollama serve</code></p>
              )}
            </div>
          </SectionCard>

          {/* C2ED-CR — Delegated Token Authority */}
          <SectionCard title="Delegated Authority" icon={Lock} gp="GP-#2022" code="C2ED-CR" label="Delegation" accent="amber">
            <div className="space-y-2 text-xs">
              <p className="text-slate-400">
                Hub issues scoped authority grants to Edge. When Hub is absent, Edge self-issues an emergency delegation for log buffering and fleet health.
              </p>
              <div className="rounded bg-slate-800/40 px-2 py-2 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Grant TTL</span>
                  <span className="text-slate-300">2 hours (standard)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Emergency scope</span>
                  <span className="text-amber-300">log-relay · fleet-health</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Full scope</span>
                  <span className="text-emerald-300">+ inference · key-dist · verigate</span>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* C2EK-CR — Key Vault */}
          <SectionCard title="PQ Key Vault" icon={Key} gp="GP-#2026" code="C2EK-CR" label="ML-KEM-768" accent="violet">
            <div className="space-y-2 text-xs">
              {grants.length > 0 ? (
                <>
                  {grants.slice(0, 4).map((g, i) => {
                    const p = g.payload as { forPiIp?: string; algorithm?: string; ttlSec?: number };
                    return (
                      <div key={i} className="flex justify-between items-center rounded bg-slate-800/40 px-2 py-1">
                        <span className="font-mono text-violet-300">{p?.forPiIp ?? "—"}</span>
                        <span className="text-[10px] text-slate-500">{p?.algorithm ?? "ML-KEM-768"} · {secondsAgo(g.ts)}</span>
                      </div>
                    );
                  })}
                  <p className="text-[10px] text-slate-500">Refresh interval: 1 h · Hub signs, Edge delivers to Pi</p>
                </>
              ) : (
                <p className="text-slate-500">No active key grants. Daemon requests grants hourly when Hub is online.</p>
              )}
            </div>
          </SectionCard>

          {/* C2EN-CR — Network Governance */}
          <SectionCard title="Network Governance" icon={Network} gp="GP-#2027" code="C2EN-CR" label="WireGuard" accent="violet">
            <div className="space-y-2 text-xs">
              <p className="text-slate-400">
                WireGuard session topology changes are CRTA-recorded every 2 minutes. Hub countersigns session receipts.
              </p>
              <div className="rounded bg-slate-800/40 px-2 py-2 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Algorithm</span>
                  <span className="text-violet-300 font-mono">ML-KEM-768</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Topology check</span>
                  <span className="text-slate-300">every 2 min</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Session receipts</span>
                  <span className="text-slate-300">on topology change</span>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* C2EV-CR — VeriGate Anchor */}
          <SectionCard title="VeriGate Anchors" icon={GitMerge} gp="GP-#2029" code="C2EV-CR" label="Attestation" accent="violet">
            <div className="space-y-2 text-xs">
              {anchors.length > 0 ? (
                <>
                  {anchors.slice(0, 4).map((a, i) => {
                    const p = a.payload as { chainHash?: string; hubAbsent?: boolean };
                    return (
                      <div key={i} className="rounded bg-slate-800/40 px-2 py-1.5">
                        <div className="flex justify-between">
                          <span className="font-mono text-[10px] text-violet-300">{a.hub_sig?.slice(0, 12)}…</span>
                          <span className="text-[10px] text-slate-500">{secondsAgo(a.ts)}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 flex gap-2">
                          <span>chain: {String(p?.chainHash ?? "—").slice(0, 8)}…</span>
                          {p?.hubAbsent && <span className="text-amber-400">gap-period</span>}
                        </div>
                      </div>
                    );
                  })}
                  <p className="text-[10px] text-slate-500">Anchor interval: 5 min · Gap-period anchors queued for countersign</p>
                </>
              ) : (
                <p className="text-slate-500">No anchors yet — daemon submits every 5 minutes.</p>
              )}
            </div>
          </SectionCard>

          {/* C2ER-CR — Resume Attestation */}
          <SectionCard title="Resume Attestation" icon={CheckCircle} gp="GP-#2023" code="C2ER-CR" label="Gap Seal" accent={gapRecords.length > 0 ? "amber" : "emerald"}>
            <div className="space-y-2 text-xs">
              {gapRecords.length > 0 ? (
                <>
                  {(gapRecords as Array<{ node_id: string; gap_start?: string; gap_end?: string; event_count?: number; merkle_root?: string; hub_validated?: boolean }>)
                    .slice(0, 3)
                    .map((r, i) => (
                    <div key={i} className="rounded bg-slate-800/40 px-2 py-1.5">
                      <div className="flex justify-between">
                        <span className="font-mono text-[10px] text-amber-300">{r.node_id}</span>
                        <span className={`text-[10px] ${r.hub_validated ? "text-emerald-400" : "text-amber-400"}`}>
                          {r.hub_validated ? "sealed" : "pending"}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {r.event_count ?? 0} events · root: {String(r.merkle_root ?? "").slice(0, 8)}…
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="flex items-center gap-1.5">
                  <CheckCircle size={12} className="text-emerald-400 flex-shrink-0" />
                  <span className="text-emerald-300">No gap periods recorded — Hub has been continuously reachable</span>
                </div>
              )}
            </div>
          </SectionCard>

          {/* Quick-start guide */}
          <div className="md:col-span-2 xl:col-span-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Terminal size={14} className="text-slate-400" />
              <span className="text-sm font-semibold text-slate-300">C2 Edge Quick Start</span>
              <span className="text-xs text-slate-500 ml-2">Run these on your Mac Mini</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="rounded-lg bg-slate-800/60 border border-slate-700/40 p-3">
                <div className="text-violet-400 mb-1.5">1 · Install</div>
                <div className="text-slate-300 leading-relaxed">
                  bash scripts/c2edge/install-c2edge.sh \<br/>
                  &nbsp;&nbsp;--hub-url http://macbook.local:3000 \<br/>
                  &nbsp;&nbsp;--api-key $GP_API_KEY \<br/>
                  &nbsp;&nbsp;--pi-nodes 192.168.1.10,11
                </div>
              </div>
              <div className="rounded-lg bg-slate-800/60 border border-slate-700/40 p-3">
                <div className="text-emerald-400 mb-1.5">2 · Certify (ARCS)</div>
                <div className="text-slate-300 leading-relaxed">
                  bash scripts/c2edge/certify-c2edge.sh \<br/>
                  &nbsp;&nbsp;--hub-url http://macbook.local:3000<br/>
                  <br/>
                  # Receipt → Hub auto-upload
                </div>
              </div>
              <div className="rounded-lg bg-slate-800/60 border border-slate-700/40 p-3">
                <div className="text-sky-400 mb-1.5">3 · Monitor</div>
                <div className="text-slate-300 leading-relaxed">
                  tail -f /tmp/gp-c2edge/daemon.log<br/>
                  <br/>
                  # Daemon logs Hub absence,<br/>
                  # delegations, log relay,<br/>
                  # fleet health, key grants
                </div>
              </div>
            </div>
          </div>

          </div>
        </div>
      )}
    </div>
  );
}
