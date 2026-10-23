/**
 * Fleet Deploy Tab — Pi Vertical Fleet Deployment Console
 * 4 sub-tabs: Quick Install · Nodes · Configure · Reference
 * Part of the Kojie Hub (/kojie) — gated to KOJIE_EMAILS.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Cpu, RefreshCw, CheckCircle2, AlertTriangle, Clock, MinusCircle,
  ChevronDown, ChevronRight, Printer, Upload, Square, CheckSquare,
  MapPin, Shield, Server, Radio, Trash2, Monitor, GitBranch,
  Copy, Check, Zap, Settings, BookOpen, Network as NetworkIcon,
} from "lucide-react";
import { openPrintReport } from "@/lib/print-report";
import { useAuth } from "@/lib/authContext";

// ── Types ─────────────────────────────────────────────────────────────────────

type MeshPeer = {
  node_id: string;
  label: string;
  ip_address: string | null;
  status: string;
  last_seen: string | null;
};

type NodeInlineStatus = {
  node_id: string;
  inline_mode: boolean;
  lan_iface: string | null;
  wan_iface: string | null;
  nfqueue_num: number | null;
  nkscv_hash: string | null;
  last_receipt_at: string;
};
type WupNode = {
  node_id: string;
  wl_id: string;
  current_version: string;
  target_version: string | null;
  ack_status: string | null;
  last_ack_at: string | null;
  last_check_at: string | null;
  ip_addr: string | null;
};

type DeployAssignment = {
  nodeId: string;
  domain: string;
  tier: string;
  placement: PlacementData;
};

type PlacementData = {
  locationLabel: string;
  rackRoom: string;
  networkInterface: string;
  powerSource: string;
  connectedSensors: string;
  regulatoryZone: string;
};

type BatchNodeStatus = {
  nodeId: string;
  domain: string;
  tier: string;
  releaseId: string | null;
  status: string;
  ackStatus: string | null;
};

type SubTab = "install" | "nodes" | "configure" | "reference";

// ── Constants ─────────────────────────────────────────────────────────────────

const DOMAIN_OPTIONS: { value: string; label: string }[] = [
  { value: "",                          label: "— unassigned —" },
  { value: "nuclear-dnd",              label: "Nuclear D&D Monitor" },
  { value: "doe-facility",             label: "DOE Facility Intelligence" },
  { value: "ot-sensor",                label: "OT Security Sensor" },
  { value: "sfp-guardian",             label: "Spent Fuel Pool Guardian" },
  { value: "arcs-certifier",           label: "ARCS Node Certifier" },
  { value: "arcs-mesh-monitor",        label: "ARCS Mesh Monitor" },
  { value: "medical-device-sentinel",  label: "Medical Device Sentinel" },
  { value: "biosensor-gateway",        label: "Biosensor Gateway" },
  { value: "drone-c2-station",         label: "Drone C2 Ground Station" },
  { value: "linac-safety-monitor",     label: "Linac Safety Monitor" },
  { value: "mcp-doc-server",           label: "MCP Documentation Server" },
  { value: "mcp-relay-bridge",         label: "MCP Relay Bridge" },
  { value: "water-scada-sentinel",     label: "Water SCADA Sentinel" },
  { value: "chemical-safety-monitor",  label: "Chemical Safety Monitor" },
];

const DOMAIN_LABELS: Record<string, string> = Object.fromEntries(
  DOMAIN_OPTIONS.filter(d => d.value).map(d => [d.value, d.label])
);

const TIER_OPTIONS: { value: string; label: string }[] = [
  { value: "home",       label: "Home" },
  { value: "enterprise", label: "Enterprise" },
  { value: "ot",         label: "OT / Industrial" },
  { value: "nuclear",    label: "Nuclear DMZ" },
];

const TIER_APPS: Record<string, string> = {
  home:       "guardian-qs",
  enterprise: "guardian-qs · grid",
  ot:         "guardian-qs · grid · nuclear",
  nuclear:    "guardian-qs · grid · nuclear · legal-ai",
};

const TIER_COLORS: Record<string, string> = {
  home:       "text-sky-400 border-sky-700/50 bg-sky-950/20",
  enterprise: "text-violet-400 border-violet-700/50 bg-violet-950/20",
  ot:         "text-amber-400 border-amber-700/50 bg-amber-950/20",
  nuclear:    "text-rose-400 border-rose-700/50 bg-rose-950/20",
};

/** Per-vertical process management checklists */
const PROCESS_STEPS: Record<string, string[]> = {
  "nuclear-dnd": [
    "Place Pi in MARSSIM survey trailer or instrument shelter, away from primary radiation fields",
    "Connect to LSC lab LAN (static IP) — isolated from OT and IT networks",
    "Attach Geiger counter to /dev/ttyUSB0 and contamination detector via GPIO",
    "Confirm PQC enclave sealed (10 CFR 50 Appendix B) before the first survey begins",
    "Start: `sudo systemctl start gp-nuclear-dnd` — verify NDPRA receipt in hub ≤30s",
  ],
  "doe-facility": [
    "Place Pi in operations network closet on DOE DMZ segment",
    "Set DOE PKI cert path: `export GP_DOE_CERT_PATH=/etc/ssl/doe/cert.pem`",
    "Connect DHT22 or BME280 I2C sensor to GPIO pins 2/3 (SDA/SCL)",
    "Verify `/api/pi-doe/topology` heartbeat visible in hub within 60s of boot",
  ],
  "ot-sensor": [
    "Place Pi on ICS/SCADA DMZ with span or mirror port access to OT traffic",
    "Confirm IEC 62443 zone isolation — no routing bridge between OT and IT",
    "Enable promiscuous mode: `sudo ip link set eth1 promisc on`",
    "Set ARCS threshold 90: add `GP_ARC_THRESH=90` to `/opt/gp-ot/.env`",
    "Verify DFIOT-CR receipts in hub within 60s of first detected OT traffic",
  ],
  "sfp-guardian": [
    "Place Pi in spent-fuel pool monitoring room, away from primary radiation fields",
    "Connect radiation sensor to /dev/ttyUSB0 (GMC-300/500 or equivalent)",
    "Verify NDPRA dose rate receipts posting every 30s citing 10 CFR 50.65(a)(2)",
    "Confirm ARCS mesh-monitor quorum: minimum 2 certifier nodes must be online",
  ],
  "arcs-certifier": [
    "Place Pi on certification authority host network segment",
    "Run: `curl -fsSL ${HUB_URL}/api/arc/certify-script | bash --hub-url ${HUB_URL}`",
    "Confirm ARCSD-CR receipt visible in hub under `/api/arc/score`",
  ],
  "arcs-mesh-monitor": [
    "Deploy alongside Pi1 hub on the same LAN segment",
    "Confirm `/api/pi-mesh/topology` polls every 60s from this node",
    "Verify ARCS-INTRUDER-CR fires in hub when an uncertified node joins the mesh",
  ],
  "medical-device-sentinel": [
    "Place Pi on healthcare LAN with RTL-SDR dongle attached (402–405 MHz MICS band)",
    "Run install script and verify CIED-ANOMALY-CR receipt chain starts",
    "Confirm ARCS self-certification meets FDA 2023 cybersecurity threshold",
  ],
  "biosensor-gateway": [
    "Place Pi on healthcare LAN segment — BlueZ in monitor mode",
    "Run install script and confirm BLE CGM readings captured within first 5 minutes",
    "Verify CGMCA-CR closed-loop command attestation receipts posting",
  ],
  "drone-c2-station": [
    "Place Pi on site command LAN with UDP 14550 accessible from drone GCS",
    "Connect GPS and MAVLink telemetry source (UDP 14550)",
    "Verify DACML-CR flight receipt and DACHS-CR pre-flight health check posting",
  ],
  "linac-safety-monitor": [
    "Connect Pi to accelerator control network with EPICS CA access",
    "Verify EPICS PV subscription: BEAM_CURRENT_MA, INTLK_STATUS reachable",
    "Confirm LCIL-CR interlock chain receipt generates before each beam-on event",
  ],
  "mcp-doc-server": [
    "Place Pi on site LAN accessible to field AI agents (Cursor, Claude Desktop)",
    "Load domain doc bundles: run `/opt/gp-mcp/load-bundles.sh`",
    "Verify MCP-REQ-CR receipts posting on first AI agent doc query",
  ],
  "mcp-relay-bridge": [
    "Deploy alongside MCP Doc Server Pi or Pi1 hub",
    "Confirm federated index registration: run `/opt/gp-mcp/register-relay.sh`",
    "Verify MCP-RELAY-CR receipts posting when a cross-node doc query is bridged",
  ],
  "water-scada-sentinel": [
    "Place Pi on SCADA DMZ with mirror port access to OT traffic (DNP3/Modbus)",
    "Enable promiscuous mode: `sudo ip link set eth1 promisc on`",
    "Verify WSCADA-CR receipts posting within 60s of first OT packet capture",
  ],
  "chemical-safety-monitor": [
    "Connect Pi to SIS network with Modbus/HART-IP access to safety I/O",
    "Configure SIS endpoints: set `GP_SIS_HOST=<modbus-server-ip>` in `.env`",
    "Verify CHEM-SIS-CR and CHEM-PHA-CR receipts posting correctly",
  ],
};

const PLACEMENT_DEFAULTS: Record<string, Partial<PlacementData>> = {
  "nuclear-dnd":             { networkInterface: "eth0 — LSC lab LAN (isolated)",  regulatoryZone: "10 CFR 50 Appendix B" },
  "doe-facility":            { networkInterface: "eth0 — DOE DMZ segment",          regulatoryZone: "DOE Order 473.3" },
  "ot-sensor":               { networkInterface: "eth1 — OT DMZ mirror port",       regulatoryZone: "IEC 62443 Zone 3" },
  "sfp-guardian":            { networkInterface: "eth0 — Safety network",           regulatoryZone: "10 CFR 50.65(a)(2)" },
  "arcs-certifier":          { networkInterface: "eth0 — CA network segment",       regulatoryZone: "CMMC L2 / NIST SP 800-171" },
  "arcs-mesh-monitor":       { networkInterface: "eth0 — Hub LAN",                  regulatoryZone: "NIST SP 800-82 Rev 3" },
  "medical-device-sentinel": { networkInterface: "eth0 — Healthcare LAN",           regulatoryZone: "FDA 2023 / IEC 62443-4-2" },
  "biosensor-gateway":       { networkInterface: "eth0 — Healthcare LAN",           regulatoryZone: "HIPAA §164.312 / 21 CFR 820" },
  "drone-c2-station":        { networkInterface: "eth0 — Site command LAN",         regulatoryZone: "FAA Part 107 / 10 CFR 50.59" },
  "linac-safety-monitor":    { networkInterface: "eth0 — Accelerator control LAN",  regulatoryZone: "IEC 60601-2-1 / 10 CFR 35.2063" },
  "mcp-doc-server":          { networkInterface: "eth0 — Site LAN",                 regulatoryZone: "CMMC L2 AC.2.005" },
  "mcp-relay-bridge":        { networkInterface: "eth0 — Hub LAN",                  regulatoryZone: "FAM-PMN mesh" },
  "water-scada-sentinel":    { networkInterface: "eth1 — SCADA DMZ mirror port",    regulatoryZone: "AWIA 2018 §2013" },
  "chemical-safety-monitor": { networkInterface: "eth0 — SIS network",              regulatoryZone: "OSHA 29 CFR 1910.119" },
};

const EMPTY_PLACEMENT: PlacementData = {
  locationLabel: "", rackRoom: "", networkInterface: "",
  powerSource: "", connectedSensors: "", regulatoryZone: "",
};

function getDefaultPlacement(domain: string): PlacementData {
  return { ...EMPTY_PLACEMENT, ...(PLACEMENT_DEFAULTS[domain] ?? {}) };
}

// ── Small sub-components ──────────────────────────────────────────────────────

function InlineBadge({ info }: { info: NodeInlineStatus }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative inline-block">
      <button
        data-testid="inline-badge"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border border-sky-600 bg-sky-900/40 text-sky-300 hover:bg-sky-800/60 transition-colors cursor-pointer"
        title="Click for interface details"
      >
        <GitBranch className="w-3 h-3" />
        INLINE
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1 z-20 w-64 rounded-xl border border-sky-700/60 bg-slate-900 shadow-xl p-3">
            <div className="flex items-center gap-2 mb-2">
              <GitBranch className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-xs font-bold text-sky-300 uppercase tracking-wide">Inline Deployment</span>
              <span className="text-[9px] font-mono text-slate-600 ml-auto">NKSCV-CR</span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">LAN iface</span>
                <span className="font-mono text-slate-200">{info.lan_iface ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">WAN iface</span>
                <span className="font-mono text-slate-200">{info.wan_iface ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">NFQUEUE</span>
                <span className="font-mono text-slate-200">{info.nfqueue_num ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Last receipt</span>
                <span className="font-mono text-slate-400 text-[10px]">
                  {new Date(info.last_receipt_at).toLocaleString()}
                </span>
              </div>
              {info.nkscv_hash && (
                <div className="mt-1 pt-1 border-t border-slate-800">
                  <span className="text-[9px] font-mono text-emerald-500 break-all">CRTA·{info.nkscv_hash.slice(0, 16)}…</span>
                </div>
              )}
            </div>
            <p className="mt-2 text-[9px] text-slate-600 leading-snug">
              Bump-in-the-wire: packets forwarded LAN↔WAN via NFQUEUE {info.nfqueue_num ?? "?"}.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function WupBadge({ status }: { status: string | null }) {
  if (!status) return <span className="text-xs font-mono text-slate-600">— never</span>;
  if (status === "applied")
    return <span className="flex items-center gap-1 text-xs font-mono text-emerald-400"><CheckCircle2 className="w-3 h-3" />current</span>;
  if (status === "pending")
    return <span className="flex items-center gap-1 text-xs font-mono text-amber-400"><Clock className="w-3 h-3" />pending</span>;
  if (status === "failed" || status === "rolled_back")
    return <span className="flex items-center gap-1 text-xs font-mono text-rose-400"><AlertTriangle className="w-3 h-3" />{status}</span>;
  return <span className="flex items-center gap-1 text-xs font-mono text-slate-500"><MinusCircle className="w-3 h-3" />{status}</span>;
}

function BatchBadge({ status }: { status: string }) {
  if (status === "dispatched" || status === "pending")
    return <span className="text-xs font-mono text-amber-400 animate-pulse">● dispatching</span>;
  if (status === "applied")
    return <span className="text-xs font-mono text-emerald-400">✓ applied</span>;
  if (status === "failed")
    return <span className="text-xs font-mono text-rose-400">✗ failed</span>;
  return <span className="text-xs font-mono text-slate-500">{status}</span>;
}

function CopyButton({ text, label = "Copy Command" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* fallback: select text */
    }
  };
  return (
    <button
      onClick={copy}
      className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
        copied
          ? "bg-emerald-700 text-white border border-emerald-600"
          : "bg-amber-600 hover:bg-amber-500 text-white border border-amber-500"
      }`}
    >
      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
      {copied ? "Copied!" : label}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface FleetDeployTabProps {
  userEmail: string;
  API: string;
}

export default function FleetDeployTab({ userEmail, API }: FleetDeployTabProps) {
  const { getApiToken } = useAuth();
  const [signedInstaller, setSignedInstaller] = useState<{ target: string; url: string } | null>(null);
  const [installerBusy, setInstallerBusy] = useState(false);
  const [installerError, setInstallerError] = useState<string | null>(null);
  const [peers,       setPeers]       = useState<MeshPeer[]>([]);
  const [wupNodes,    setWupNodes]    = useState<WupNode[]>([]);
  const [assignments, setAssignments] = useState<Record<string, DeployAssignment>>({});
  const [loading,     setLoading]     = useState(false);
  const [inlineMap,   setInlineMap]   = useState<Record<string, NodeInlineStatus>>({});

  const [selectedNodes,    setSelectedNodes]    = useState<Set<string>>(new Set());
  const [expandedNode,     setExpandedNode]     = useState<string | null>(null);

  const [topologyOffline, setTopologyOffline] = useState(false);

  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [batchNodes,    setBatchNodes]    = useState<BatchNodeStatus[]>([]);
  const [deploying,     setDeploying]     = useState(false);

  const [hubServiceInfo, setHubServiceInfo] = useState<{
    badge: string; os: string; serviceManager: string;
    plistPath?: string; unitPath?: string;
    keepAlive: boolean; runAtLoad: boolean;
  } | null>(null);

  const [placementEdits, setPlacementEdits] = useState<Record<string, PlacementData>>({});

  const [checks, setChecks] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("gp-fleet-checks") ?? "{}"); }
    catch { return {}; }
  });

  // ── Sub-tab state ─────────────────────────────────────────────────────────
  const [subTab, setSubTab] = useState<SubTab>("install");

  // Quick Install state
  const [installVertical, setInstallVertical] = useState(DOMAIN_OPTIONS[1].value);
  const [installTier,     setInstallTier]     = useState("ot");

  // Configure tab: selected node
  const [configNode, setConfigNode] = useState<string>("");

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const emailQ  = encodeURIComponent(userEmail);

  // ── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => {
    fetch(`${API}/api/hub/service-info`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.badge) setHubServiceInfo(d); })
      .catch(() => {});
  }, [API]);

  const authHeaders = (): Record<string, string> => {
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("gp_token") : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // ── Data fetching ──────────────────────────────────────────────────────────

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [topoRes, fleetRes, assignRes, inlineRes] = await Promise.all([
        fetch(`${API}/api/pi-mesh/topology`).catch(() => null),
        fetch(`${API}/api/kojie/fleet-status?email=${emailQ}`, { headers: authHeaders() }),
        fetch(`${API}/api/kojie/deploy-assignments?email=${emailQ}`, { headers: authHeaders() }),
        fetch(`${API}/api/kojie/fleet-inline`, { headers: authHeaders() }).catch(() => null),
      ]);

      const topoOk = topoRes !== null && topoRes.ok;
      setTopologyOffline(!topoOk);
      const topoData = topoOk ? await topoRes!.json().catch(() => ({})) : {};

      const [fleetData, assignData] = await Promise.all([
        fleetRes.json().catch(() => ({})),
        assignRes.json().catch(() => ({})),
      ]);
      if (Array.isArray(topoData?.peers))        setPeers(topoData.peers);
      if (Array.isArray(fleetData?.nodes))       setWupNodes(fleetData.nodes);
      if (Array.isArray(assignData?.assignments)) {
        const map: Record<string, DeployAssignment> = {};
        for (const a of assignData.assignments) map[a.nodeId] = a;
        setAssignments(map);
      }

      if (inlineRes?.ok) {
        const inlineData = await inlineRes.json().catch(() => ({})) as { nodes?: NodeInlineStatus[] };
        if (Array.isArray(inlineData?.nodes)) {
          const m: Record<string, NodeInlineStatus> = {};
          for (const n of inlineData.nodes) m[n.node_id] = n;
          setInlineMap(m);
        }
      }
    } catch { /* silent */ } finally { setLoading(false); }
  }, [API, emailQ]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!activeBatchId) { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } return; }
    const poll = async () => {
      try {
        const r = await fetch(`${API}/api/kojie/bulk-deploy/${activeBatchId}?email=${emailQ}`, { headers: authHeaders() });
        const d = await r.json();
        if (Array.isArray(d?.nodes)) {
          setBatchNodes(d.nodes);
          const allDone = d.nodes.every((n: BatchNodeStatus) =>
            n.ackStatus === "applied" || n.ackStatus === "failed" || n.ackStatus === "rolled_back"
          );
          if (allDone && pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        }
      } catch { /* silent */ }
    };
    poll();
    pollRef.current = setInterval(poll, 5_000);
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [activeBatchId, API, emailQ]);

  // ── Assignment helpers ────────────────────────────────────────────────────

  const saveAssignment = useCallback(async (
    nodeId: string, domain: string, tier: string, placement?: PlacementData
  ) => {
    const p = placement ?? assignments[nodeId]?.placement ?? getDefaultPlacement(domain);
    try {
      const r = await fetch(`${API}/api/kojie/deploy-assignments/${encodeURIComponent(nodeId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ domain, tier, placement: p }),
      });
      const d = await r.json();
      if (d.ok) setAssignments(prev => ({ ...prev, [nodeId]: { nodeId, domain, tier, placement: p } }));
    } catch { /* silent */ }
  }, [API, emailQ, assignments]);

  const updateDomain = (nodeId: string, domain: string) => {
    const current = assignments[nodeId];
    const tier = current?.tier ?? "ot";
    const placement = domain ? getDefaultPlacement(domain) : EMPTY_PLACEMENT;
    saveAssignment(nodeId, domain, tier, placement);
  };

  const updateTier = (nodeId: string, tier: string) => {
    const current = assignments[nodeId];
    if (!current?.domain) return;
    saveAssignment(nodeId, current.domain, tier, current.placement);
  };

  const savePlacement = (nodeId: string) => {
    const edit = placementEdits[nodeId];
    const current = assignments[nodeId];
    if (!edit || !current) return;
    saveAssignment(nodeId, current.domain, current.tier, edit);
    setPlacementEdits(prev => { const n = { ...prev }; delete n[nodeId]; return n; });
  };

  const clearAssignment = useCallback(async (nodeId: string) => {
    try {
      const r = await fetch(`${API}/api/kojie/deploy-assignments/${encodeURIComponent(nodeId)}?email=${emailQ}`, {
        method: "DELETE",
        headers: { ...authHeaders() },
      });
      if (!r.ok) return;
      const d = await r.json().catch(() => ({}));
      if (d.ok !== false) {
        setAssignments(prev => { const next = { ...prev }; delete next[nodeId]; return next; });
        setExpandedNode(prev => (prev === nodeId ? null : prev));
        setPlacementEdits(prev => { const n = { ...prev }; delete n[nodeId]; return n; });
        if (configNode === nodeId) setConfigNode("");
      }
    } catch { /* silent */ }
  }, [API, emailQ, configNode]);

  // ── Deploy ────────────────────────────────────────────────────────────────

  const deploy = async (nodeIds: string[]) => {
    const nodes = nodeIds
      .map(id => { const a = assignments[id]; return a?.domain ? { nodeId: id, domain: a.domain, tier: a.tier } : null; })
      .filter((n): n is { nodeId: string; domain: string; tier: string } => !!n);
    if (nodes.length === 0) { alert("Assign a vertical to each selected node first."); return; }
    setDeploying(true);
    try {
      const r = await fetch(`${API}/api/kojie/bulk-deploy?email=${emailQ}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ nodes }),
      });
      const d = await r.json();
      if (d.batchId) {
        setActiveBatchId(d.batchId);
        setBatchNodes(d.nodes ?? []);
        setSubTab("nodes"); // Switch to Nodes so user can watch the batch
      } else {
        alert(d.error ?? "Deploy failed");
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : "Deploy failed");
    } finally { setDeploying(false); }
  };

  // ── Checklist helpers ────────────────────────────────────────────────────

  const toggleCheck = (key: string) => {
    const next = { ...checks, [key]: !checks[key] };
    setChecks(next);
    try { localStorage.setItem("gp-fleet-checks", JSON.stringify(next)); } catch { /* private mode */ }
  };

  // ── Print manifest ────────────────────────────────────────────────────────

  const printManifest = () => {
    const esc = (v: unknown): string => {
      const s = v == null ? "" : String(v);
      return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
               .replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
    };
    function p_locationLabel(a: DeployAssignment) {
      return esc(a.placement?.locationLabel || a.placement?.rackRoom || "location TBD");
    }
    const rows = allNodes.map(peer => {
      const a   = assignments[peer.node_id];
      const wup = wupNodes.find(w => w.node_id === peer.node_id);
      const ip  = esc(peer.ip_address ?? wup?.ip_addr ?? "—");
      const domain = esc(a ? (DOMAIN_LABELS[a.domain] ?? a.domain) : "Unassigned");
      const tier   = esc(a?.tier ?? "—");
      const ack    = esc(wup?.ack_status ?? "never");
      const p      = a?.placement;
      const scriptUrl = a?.domain
        ? esc(`${API}/api/kojie/pi/script?target=${a.domain}`)
        : "—";
      const statusClass = wup?.ack_status === "applied" ? "pass"
        : wup?.ack_status === "failed" ? "fail" : "warn";
      return `<tr>
        <td><b>${esc(peer.node_id)}</b></td><td>${domain}</td><td>${tier}</td><td>${ip}</td>
        <td>${esc(p?.locationLabel ?? "—")}</td><td>${esc(p?.rackRoom ?? "—")}</td>
        <td>${esc(p?.networkInterface ?? "—")}</td><td>${esc(p?.regulatoryZone ?? "—")}</td>
        <td class="${statusClass}">${ack}</td>
        <td style="font-family:monospace;font-size:8px;word-break:break-all">${scriptUrl}</td>
      </tr>`;
    }).join("");
    const checklists = allNodes
      .filter(n => !!assignments[n.node_id]?.domain)
      .map(peer => {
        const a = assignments[peer.node_id]!;
        const steps = PROCESS_STEPS[a.domain] ?? [];
        const stepsHtml = steps.map(s => `<li style="margin-bottom:2px">${esc(s)}</li>`).join("");
        return `<div style="margin-bottom:12px">
          <b>${esc(peer.node_id)}</b> — ${esc(DOMAIN_LABELS[a.domain] ?? a.domain)}
          (${esc(a.tier)} tier · ${p_locationLabel(a)})<br/>
          <ol style="margin:4px 0 0 16px;font-size:9px;">${stepsHtml}</ol>
        </div>`;
      }).join("");
    openPrintReport(
      "GP™ Fleet Deployment Manifest",
      `<h2>Pi Fleet Deployment Manifest</h2>
       <div class="sub">Generated ${new Date().toLocaleString()} · ${allNodes.length} nodes · Guardian Posse™ Super-Admin</div>
       <table><thead><tr>
         <th>Node ID</th><th>Vertical</th><th>Tier</th><th>IP</th>
         <th>Location</th><th>Rack/Room</th><th>Network If.</th>
         <th>Reg. Zone</th><th>WUP Status</th><th>Install Script URL</th>
       </tr></thead><tbody>${rows}</tbody></table>
       <h2>Process Checklists</h2>${checklists}`
    );
  };

  // ── Derived data ──────────────────────────────────────────────────────────

  const wupOnlyNodes: MeshPeer[] = wupNodes
    .filter(w => !peers.find(p => p.node_id === w.node_id))
    .map(w => ({ node_id: w.node_id, label: w.node_id, ip_address: w.ip_addr, status: "wup-only", last_seen: w.last_check_at }));
  const allNodes     = [...peers, ...wupOnlyNodes];
  const assignedCount  = allNodes.filter(n => !!assignments[n.node_id]?.domain).length;
  const selectedArr    = Array.from(selectedNodes).filter(id => allNodes.find(n => n.node_id === id));
  const allSelected    = allNodes.length > 0 && selectedNodes.size === allNodes.length;
  const assignedNodes  = allNodes.filter(n => !!assignments[n.node_id]?.domain);

  const toggleSelect    = (nodeId: string) => setSelectedNodes(prev => { const n = new Set(prev); if (n.has(nodeId)) n.delete(nodeId); else n.add(nodeId); return n; });
  const toggleSelectAll = () => setSelectedNodes(allSelected ? new Set() : new Set(allNodes.map(n => n.node_id)));

  // Quick Install derived
  const installCmd = signedInstaller?.target === installVertical
    ? `curl -fsSL '${signedInstaller.url.replaceAll("'", "'\"'\"'")}' | bash`
    : "";
  const generateInstaller = async () => {
    setInstallerBusy(true);
    setSignedInstaller(null);
    setInstallerError(null);
    try {
      const token = await getApiToken?.();
      if (!token) throw new Error("Sign in again before generating an install command.");
      const result = await fetch(`${API}/api/kojie/pi/script/signed-url?target=${encodeURIComponent(installVertical)}`,
        { headers: { Authorization: `Bearer ${token}` } });
      const body = await result.json();
      if (!result.ok) throw new Error(body?.error ?? `Installer request failed (HTTP ${result.status}).`);
      if (typeof body?.scriptUrl !== "string" || !/^https?:\/\//.test(body.scriptUrl))
        throw new Error("Installer response did not contain an absolute download URL.");
      setSignedInstaller({ target: installVertical, url: body.scriptUrl });
    } catch (error) {
      setInstallerError(error instanceof Error ? error.message : "Installer command unavailable.");
    } finally { setInstallerBusy(false); }
  };
  const installApps = TIER_APPS[installTier] ?? installTier;
  const installRegZone = PLACEMENT_DEFAULTS[installVertical]?.regulatoryZone ?? "—";
  const installNetIface = PLACEMENT_DEFAULTS[installVertical]?.networkInterface ?? "eth0";
  const installSteps = PROCESS_STEPS[installVertical] ?? [];

  // Configure tab
  const configAssignment = assignments[configNode];
  const configPeer = allNodes.find(n => n.node_id === configNode);
  const configPlacement = placementEdits[configNode] ?? configAssignment?.placement ?? (configAssignment?.domain ? getDefaultPlacement(configAssignment.domain) : EMPTY_PLACEMENT);
  const configIsEditing = !!placementEdits[configNode];

  // ── Tab bar ───────────────────────────────────────────────────────────────

  const TAB_DEFS: { id: SubTab; icon: React.ComponentType<{ className?: string }>; label: string; badge?: string }[] = [
    { id: "install",   icon: Zap,         label: "Quick Install" },
    { id: "nodes",     icon: NetworkIcon, label: "Nodes",          badge: allNodes.length > 0 ? String(allNodes.length) : undefined },
    { id: "configure", icon: Settings,    label: "Configure",      badge: assignedCount > 0 ? String(assignedCount) : undefined },
    { id: "reference", icon: BookOpen,    label: "Reference" },
  ];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-0">

      {/* ── Sub-tab bar ──────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 border-b border-slate-800 pb-0 mb-5">
        {TAB_DEFS.map(t => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            aria-pressed={subTab === t.id}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-all ${
              subTab === t.id
                ? "border-cyan-500 text-cyan-300 bg-cyan-950/20"
                : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/40"
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
            {t.badge && (
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ml-0.5 ${
                subTab === t.id ? "bg-amber-700/60 text-amber-200" : "bg-slate-700 text-slate-400"
              }`}>
                {t.badge}
              </span>
            )}
          </button>
        ))}

        {/* Right-side actions always visible */}
        <div className="ml-auto flex items-center gap-2">
          {hubServiceInfo && (
            <span
              data-testid="hub-service-badge"
              title={hubServiceInfo.plistPath ?? hubServiceInfo.unitPath ?? hubServiceInfo.badge}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono font-semibold ${
                hubServiceInfo.os === "darwin"
                  ? "border-sky-700/60 bg-sky-900/20 text-sky-300"
                  : "border-emerald-700/60 bg-emerald-900/20 text-emerald-300"
              }`}
            >
              <Monitor className="w-3 h-3" />
              {hubServiceInfo.badge}
            </span>
          )}
          <button onClick={loadAll} disabled={loading}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 text-xs transition-colors disabled:opacity-50">
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          TAB: Quick Install
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === "install" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-amber-800/40 bg-amber-950/10 p-5">
            <div className="flex items-center gap-2 mb-4">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="text-amber-300 font-bold text-sm uppercase tracking-wide">Fresh Pi? Get your command in seconds.</span>
            </div>

            {/* Pickers */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1.5">Vertical / Domain</label>
                <select
                  value={installVertical}
                  disabled={installerBusy}
                  onChange={e => {
                    setInstallVertical(e.target.value);
                    setSignedInstaller(null);
                    setInstallerError(null);
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
                >
                  {DOMAIN_OPTIONS.filter(d => d.value).map(d => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1.5">Tier</label>
                <select
                  value={installTier}
                  onChange={e => setInstallTier(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
                >
                  {TIER_OPTIONS.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Metadata strip */}
            {installVertical && (
              <div className={`flex flex-wrap gap-3 mb-5 p-3 rounded-lg border text-xs font-mono ${TIER_COLORS[installTier] ?? "border-slate-700 bg-slate-900/40 text-slate-400"}`}>
                <span><span className="text-slate-500">apps:</span> {installApps}</span>
                <span className="text-slate-700">·</span>
                <span><span className="text-slate-500">reg:</span> {installRegZone}</span>
                <span className="text-slate-700">·</span>
                <span><span className="text-slate-500">iface:</span> {installNetIface}</span>
              </div>
            )}

            {/* Command box */}
            <button type="button" disabled={installerBusy || !installVertical}
              onClick={() => void generateInstaller()}
              className="mb-3 rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {installerBusy ? "Generating…" : "Generate Signed Install Command"}
            </button>
            <p className="mb-4 text-xs text-slate-400">Generates an authenticated, short-lived download link. Nothing runs until you review and execute it on the selected Pi. Tier labels describe configuration intent, not qualification.</p>
            {installerError && <p role="alert" className="mb-3 text-xs text-rose-300">{installerError}</p>}
            {installCmd && (
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 mb-4">
                <div className="text-[10px] text-slate-600 font-mono uppercase tracking-widest mb-2">Install command — run this on your Pi</div>
                <code className="text-emerald-300 text-sm font-mono break-all leading-relaxed">{installCmd}</code>
              </div>
            )}

            {/* Action buttons */}
            {installCmd && (
              <div className="flex flex-wrap items-center gap-3">
                <CopyButton text={installCmd} label="Copy Command" />
                <a
                  href={signedInstaller?.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border border-sky-700/60 bg-sky-950/20 text-sky-300 hover:bg-sky-900/30 transition-all"
                >
                  View Script
                </a>
                <button
                  onClick={() => { setSubTab("nodes"); }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-700/60 transition-all"
                >
                  See Fleet Nodes →
                </button>
              </div>
            )}
          </div>

          {/* Process steps for selected vertical */}
          {installVertical && installSteps.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-300 text-xs font-bold uppercase tracking-wide">Deployment steps — {DOMAIN_LABELS[installVertical]}</span>
              </div>
              <ol className="space-y-2">
                {installSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-slate-800 border border-slate-700 text-slate-500 text-xs font-bold flex items-center justify-center mt-0.5">{i + 1}</span>
                    <span className="text-slate-400 leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB: Nodes
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === "nodes" && (
        <div className="space-y-4">

          {/* Action bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-slate-400 text-xs">
                {allNodes.length} {allNodes.length === 1 ? "node" : "nodes"} in mesh · {assignedCount} assigned · bulk push via WUP release chain
              </p>
            </div>
            <button onClick={printManifest} disabled={allNodes.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50">
              <Printer className="w-3.5 h-3.5" />
              Print Manifest
            </button>
            <button onClick={() => deploy(selectedArr)} disabled={deploying || selectedArr.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-700/60 bg-sky-900/30 hover:bg-sky-800/40 text-sky-300 text-xs font-semibold transition-colors disabled:opacity-40">
              <Upload className="w-3.5 h-3.5" />
              Deploy Selected ({selectedArr.length})
            </button>
            <button onClick={() => deploy(allNodes.map(n => n.node_id))} disabled={deploying || assignedCount === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-600 disabled:bg-amber-900/40 text-white text-xs font-bold transition-colors disabled:opacity-40">
              <Cpu className="w-3.5 h-3.5" />
              {deploying ? "Deploying…" : `Deploy All (${assignedCount})`}
            </button>
          </div>

          {/* Batch progress */}
          {activeBatchId && batchNodes.length > 0 && (
            <div className="rounded-xl border border-amber-800/50 bg-amber-950/10 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="text-amber-300 text-xs font-bold uppercase tracking-wide">Deploy Batch Active</span>
                  <span className="font-mono text-xs text-slate-500">{activeBatchId}</span>
                </div>
                <button onClick={() => setActiveBatchId(null)} className="text-xs text-slate-600 hover:text-slate-400 transition-colors">dismiss</button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
                {batchNodes.map(bn => (
                  <div key={bn.nodeId} className="rounded-lg bg-slate-900/60 border border-slate-800 p-2.5 flex flex-col gap-1">
                    <div className="text-slate-200 text-xs font-bold truncate">{bn.nodeId}</div>
                    <div className="text-slate-500 text-xs truncate">{DOMAIN_LABELS[bn.domain] ?? bn.domain}</div>
                    <BatchBadge status={bn.ackStatus ?? bn.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Topology offline banner */}
          {topologyOffline && (
            <div role="alert" data-testid="topology-offline-banner"
              className="flex items-center gap-2 rounded-xl border border-yellow-700/60 bg-yellow-950/30 px-4 py-3 text-yellow-300 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-yellow-400" />
              Pi mesh topology is unavailable — showing WUP-registered nodes only
            </div>
          )}

          {/* Node table */}
          {loading && allNodes.length === 0 ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => <div key={i} className="h-14 rounded-xl border border-slate-800 bg-slate-900/40 animate-pulse" />)}
            </div>
          ) : allNodes.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-10 text-center">
              <Radio className="w-8 h-8 text-slate-600 mx-auto mb-3" />
              <div className="text-slate-400 text-sm font-semibold">No Pi nodes discovered yet</div>
              <div className="text-slate-600 text-xs mt-1 max-w-sm mx-auto">
                Nodes appear once they announce via <code className="font-mono">/api/pi-mesh/announce</code> or check in via the WUP polling cycle.
              </div>
              <button
                onClick={() => setSubTab("install")}
                className="mt-4 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-xs font-semibold transition-colors"
              >
                ← Get install command
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-700/50 overflow-hidden">
              {/* Header */}
              <div className="grid grid-cols-[32px_minmax(0,1fr)_180px_140px_110px_80px_72px] gap-2 px-4 py-2.5 bg-slate-900/80 border-b border-slate-800 text-xs font-bold text-slate-500 uppercase tracking-wide items-center">
                <div>
                  <button onClick={toggleSelectAll} className="hover:text-amber-400 transition-colors">
                    {allSelected ? <CheckSquare className="w-3.5 h-3.5 text-amber-400" /> : <Square className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div>Node ID</div>
                <div>Vertical</div>
                <div>Tier</div>
                <div>WUP Status</div>
                <div>IP</div>
                <div />
              </div>

              {allNodes.map(peer => {
                const a          = assignments[peer.node_id];
                const wup        = wupNodes.find(w => w.node_id === peer.node_id);
                const isExpanded = expandedNode === peer.node_id;
                const batchResult = batchNodes.find(bn => bn.nodeId === peer.node_id);
                const isSelected  = selectedNodes.has(peer.node_id);
                const inlineInfo  = inlineMap[peer.node_id];
                const isInline    = inlineInfo?.inline_mode === true;

                return (
                  <div key={peer.node_id} className="border-b border-slate-800/60 last:border-0">
                    <div className={`grid grid-cols-[32px_minmax(0,1fr)_180px_140px_110px_80px_72px] gap-2 px-4 py-3 items-center hover:bg-slate-800/30 transition-colors ${isExpanded ? "bg-slate-800/20" : ""}`}>
                      <div>
                        <button onClick={() => toggleSelect(peer.node_id)} className="text-slate-500 hover:text-amber-400 transition-colors">
                          {isSelected ? <CheckSquare className="w-3.5 h-3.5 text-amber-400" /> : <Square className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-slate-200 text-xs font-bold truncate">{peer.node_id}</span>
                          {isInline && <InlineBadge info={inlineInfo} />}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${peer.status === "active" ? "bg-emerald-400" : "bg-slate-600"}`} />
                          <span className="text-xs text-slate-600 truncate">
                            {peer.last_seen ? new Date(peer.last_seen).toLocaleTimeString() : "never seen"}
                          </span>
                        </div>
                      </div>
                      <div>
                        <select value={a?.domain ?? ""} onChange={e => updateDomain(peer.node_id, e.target.value)}
                          className="w-full bg-slate-900/60 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-600">
                          {DOMAIN_OPTIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <select value={a?.tier ?? "ot"} onChange={e => updateTier(peer.node_id, e.target.value)}
                          disabled={!a?.domain}
                          className="w-full bg-slate-900/60 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-600 disabled:opacity-40">
                          {TIER_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                      </div>
                      <div>
                        {batchResult
                          ? <BatchBadge status={batchResult.ackStatus ?? batchResult.status} />
                          : <WupBadge status={a?.domain ? (wup?.ack_status ?? null) : null} />}
                      </div>
                      <div className="text-xs font-mono text-slate-500 truncate">{peer.ip_address ?? wup?.ip_addr ?? "—"}</div>
                      <div className="flex items-center justify-end gap-1">
                        {a?.domain && (
                          <>
                            <button
                              onClick={() => { setConfigNode(peer.node_id); setSubTab("configure"); }}
                              title="Configure placement & checklist"
                              className="text-slate-600 hover:text-sky-400 transition-colors"
                            >
                              <Settings className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => clearAssignment(peer.node_id)}
                              title="Clear vertical assignment"
                              className="text-slate-600 hover:text-rose-400 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {isInline && (
                          <button onClick={() => setExpandedNode(isExpanded ? null : peer.node_id)}
                            className="text-slate-500 hover:text-amber-400 transition-colors">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expanded — only for inline details (placement moved to Configure tab) */}
                    {isExpanded && isInline && (
                      <div className="px-4 pb-3 pt-2 bg-slate-900/20 border-t border-slate-800/60">
                        <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                          <div className="text-xs text-slate-500 mb-1.5 font-mono uppercase tracking-wide">Install command for this node</div>
                          {a?.domain ? (
                            <>
                              <code className="text-xs text-emerald-300 font-mono break-all">
                                curl -fsSL "{API}/api/kojie/pi/script?target={a.domain}" | bash
                              </code>
                              <div className="mt-1 text-xs text-slate-600 font-mono">
                                tier: <span className="text-slate-400">{a.tier}</span>
                                {" · "}apps: <span className="text-slate-400">{TIER_APPS[a.tier] ?? a.tier}</span>
                              </div>
                            </>
                          ) : (
                            <span className="text-xs text-slate-600">Assign a vertical first</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB: Configure
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === "configure" && (
        <div className="space-y-5">
          {/* Node selector */}
          <div className="flex items-center gap-3">
            <label className="text-xs text-slate-400 font-semibold whitespace-nowrap">Select node:</label>
            {assignedNodes.length === 0 ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-600">No assigned nodes yet.</span>
                <button onClick={() => setSubTab("nodes")}
                  className="text-xs text-amber-400 hover:text-amber-300 underline">
                  Go to Nodes → assign a vertical first
                </button>
              </div>
            ) : (
              <select
                value={configNode}
                onChange={e => setConfigNode(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="">— pick a node —</option>
                {assignedNodes.map(n => {
                  const a = assignments[n.node_id];
                  return (
                    <option key={n.node_id} value={n.node_id}>
                      {n.node_id} — {DOMAIN_LABELS[a?.domain] ?? a?.domain}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {configNode && configAssignment && (
            <>
              {/* Header strip */}
              <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/40 px-4 py-2.5">
                <div className="w-2 h-2 rounded-full flex-shrink-0 bg-emerald-400" />
                <span className="text-slate-200 text-sm font-bold">{configNode}</span>
                <span className="text-xs text-slate-500">{DOMAIN_LABELS[configAssignment.domain] ?? configAssignment.domain}</span>
                <span className={`ml-auto text-xs font-mono px-2 py-0.5 rounded border ${TIER_COLORS[configAssignment.tier] ?? "border-slate-700 text-slate-400"}`}>
                  {configAssignment.tier}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Physical Placement */}
                <div className="rounded-xl border border-slate-700/60 bg-slate-900/40 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <MapPin className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300 text-xs font-bold uppercase tracking-wide">Physical Placement</span>
                  </div>
                  <div className="space-y-3">
                    {(([
                      ["locationLabel",    "Location Label",    "e.g. Survey Trailer A — East Wing"],
                      ["rackRoom",         "Rack / Room",       "e.g. Rack 3B, Row 2, Slot 4"],
                      ["networkInterface", "Network Interface", "e.g. eth0 — LSC lab LAN"],
                      ["powerSource",      "Power Source",      "e.g. UPS-backed 5V/3A supply"],
                      ["connectedSensors", "Connected Sensors", "e.g. GMC-500 (USB0), DHT22 (GPIO)"],
                      ["regulatoryZone",   "Regulatory Zone",   "e.g. 10 CFR 50 Appendix B Zone"],
                    ] as const)).map(([key, label, ph]) => (
                      <div key={key}>
                        <label className="block text-xs text-slate-500 mb-0.5">{label}</label>
                        <input type="text" value={configPlacement[key as keyof PlacementData]} placeholder={ph}
                          onChange={e => setPlacementEdits(prev => ({
                            ...prev,
                            [configNode]: { ...configPlacement, [key]: e.target.value }
                          }))}
                          className="w-full bg-slate-950/60 border border-slate-700/60 rounded-md px-2.5 py-2 text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-amber-600" />
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => savePlacement(configNode)}
                    disabled={!configIsEditing}
                    className="mt-4 w-full py-2 rounded-lg bg-amber-700 hover:bg-amber-600 disabled:bg-slate-800 disabled:text-slate-600 text-white text-xs font-bold transition-colors"
                  >
                    {configIsEditing ? "Save Placement" : "Placement Saved ✓"}
                  </button>
                </div>

                {/* Process Checklist */}
                <div className="rounded-xl border border-slate-700/60 bg-slate-900/40 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Shield className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300 text-xs font-bold uppercase tracking-wide">Deployment Checklist</span>
                    {(PROCESS_STEPS[configAssignment.domain] ?? []).length > 0 && (
                      <span className="ml-auto text-xs font-mono text-slate-600">
                        {(PROCESS_STEPS[configAssignment.domain] ?? []).filter((_, i) => !!checks[`${configNode}:${i}`]).length}
                        /{(PROCESS_STEPS[configAssignment.domain] ?? []).length} done
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(PROCESS_STEPS[configAssignment.domain] ?? []).map((step, i) => {
                      const key  = `${configNode}:${i}`;
                      const done = !!checks[key];
                      return (
                        <button key={i} onClick={() => toggleCheck(key)}
                          className={`w-full flex items-start gap-2.5 text-left p-2.5 rounded-lg transition-colors ${done ? "bg-emerald-950/30 border border-emerald-800/40" : "bg-slate-900/40 border border-slate-800/40 hover:border-slate-700"}`}>
                          <span className={`mt-0.5 flex-shrink-0 w-4 h-4 rounded border flex items-center justify-center text-xs font-bold ${done ? "bg-emerald-600 border-emerald-500 text-white" : "border-slate-600"}`}>
                            {done ? "✓" : ""}
                          </span>
                          <span className={`text-xs leading-relaxed ${done ? "text-emerald-300/60 line-through" : "text-slate-400"}`}>{step}</span>
                        </button>
                      );
                    })}
                    {(PROCESS_STEPS[configAssignment.domain] ?? []).length === 0 && (
                      <p className="text-xs text-slate-600 text-center py-4">No checklist defined for this vertical.</p>
                    )}
                  </div>
                  <div className="mt-3 text-[10px] text-slate-600 text-center">Checklist saved in this browser</div>
                </div>
              </div>

              {/* Install command */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-xs text-slate-500 font-mono uppercase tracking-wide">Install command for {configNode}</div>
                  <CopyButton
                    text={`curl -fsSL "${API}/api/kojie/pi/script?target=${configAssignment.domain}" | bash`}
                    label="Copy"
                  />
                </div>
                <code className="text-xs text-emerald-300 font-mono break-all">
                  curl -fsSL "{API}/api/kojie/pi/script?target={configAssignment.domain}" | bash
                </code>
                <div className="mt-1.5 text-xs text-slate-600 font-mono">
                  tier: <span className="text-slate-400">{configAssignment.tier}</span>
                  {" · "}apps: <span className="text-slate-400">{TIER_APPS[configAssignment.tier] ?? configAssignment.tier}</span>
                </div>
              </div>
            </>
          )}

          {configNode && !configAssignment && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-6 text-center">
              <p className="text-slate-500 text-sm">Node <code className="font-mono">{configNode}</code> has no vertical assignment.</p>
              <button onClick={() => setSubTab("nodes")} className="mt-3 text-xs text-amber-400 underline">Go assign one →</button>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB: Reference
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === "reference" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-1">
            <BookOpen className="w-4 h-4 text-sky-400" />
            <span className="text-sky-300 text-xs font-bold uppercase tracking-wide">Vertical Deployment Reference</span>
            <span className="text-xs text-slate-600 ml-auto">{Object.keys(PROCESS_STEPS).length} verticals</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {Object.entries(PROCESS_STEPS).map(([domain, steps]) => (
              <div key={domain} className="rounded-xl border border-slate-800 bg-slate-900/20 overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/60">
                  <div>
                    <div className="text-slate-200 text-xs font-bold">{DOMAIN_LABELS[domain] ?? domain}</div>
                    <div className="text-slate-600 text-[10px] font-mono mt-0.5">{domain}</div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs font-mono text-slate-600">{steps.length} steps</span>
                    <button
                      onClick={() => {
                        setInstallVertical(domain);
                        setSubTab("install");
                      }}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded border border-amber-700/60 bg-amber-950/20 text-amber-400 hover:bg-amber-900/30 transition-colors"
                    >
                      Install →
                    </button>
                  </div>
                </div>
                <ol className="px-4 py-3 space-y-1.5 list-decimal list-inside">
                  {steps.map((s, i) => (
                    <li key={i} className="text-slate-500 text-[11px] leading-relaxed pt-0.5">{s}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
