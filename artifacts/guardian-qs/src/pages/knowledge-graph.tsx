/**
 * Knowledge Graph — Nuclear Project Intelligence Network
 *
 * D3 force-directed graph showing how every data domain in the nuclear
 * decommissioning project connects and drives the next stage.
 * Live API data populates each node's metrics; clicking any node opens
 * a detail panel with recharts visualizations.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import * as d3 from "d3";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart, Bar, LineChart, Line, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  XAxis, YAxis, CartesianGrid, Legend, AreaChart, Area,
} from "recharts";
import {
  X, ExternalLink, Maximize2, RefreshCw, Network,
  Activity, BarChart3, Atom, FileText, Users, Scale, Building2,
  ClipboardList, Package, Zap, AlertTriangle, HardHat,
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ── Colour palette matching brand ──────────────────────────────────────────
const C = {
  gold:    "#d4a843",
  teal:    "#00ffc8",
  orange:  "#FF6B00",
  blue:    "#4dabf7",
  red:     "#ff4757",
  purple:  "#a78bfa",
  green:   "#51cf66",
  cyan:    "#22d3ee",
  yellow:  "#ffd43b",
  lblue:   "#74c0fc",
  lgreen:  "#69db7c",
  lavender:"#da77f2",
};

// ── Node definitions ───────────────────────────────────────────────────────
type NodeId =
  | "hub" | "xer" | "units" | "measurements" | "ncr"
  | "alara" | "boq" | "vendors" | "documents" | "buildings"
  | "isotopes" | "regulatory";

interface GraphNode extends d3.SimulationNodeDatum {
  id: NodeId;
  label: string;
  color: string;
  icon: React.FC<any>;
  path?: string;
  radius: number;
  description: string;
  metricKey?: string;
  metricLabel?: string;
  metricValue?: number | string;
}

interface GraphEdge extends d3.SimulationLinkDatum<GraphNode> {
  source: NodeId | GraphNode;
  target: NodeId | GraphNode;
  label: string;
  dashed?: boolean;
}

const NODES: GraphNode[] = [
  { id: "hub",          label: "Project Hub",       color: C.gold,    icon: HardHat,    radius: 38, description: "KUMC Smith-East Lab · 32,600 sqft · 4 levels · C-14 & H-3 decommissioning",                  path: "/projects/1" },
  { id: "xer",          label: "XER Schedule",      color: C.teal,    icon: Activity,   radius: 28, description: "P6/Primavera XER schedule · Activities, floats, sub-schedules, critical path & look-ahead",     path: "/projects/1" },
  { id: "units",        label: "Survey Units",       color: C.orange,  icon: ClipboardList, radius: 30, description: "MARSSIM Class 1/2/3 survey units · Minimum sample counts · WRS & Sign test readiness",     path: "/projects/1/marssim" },
  { id: "measurements", label: "Measurements",       color: C.blue,    icon: BarChart3,  radius: 30, description: "Direct scans & smear readings · Net activity vs DCGL_W & DCGL_EMC · Temporal trend analysis", path: "/projects/1/measurements" },
  { id: "ncr",          label: "NCR Events",         color: C.red,     icon: AlertTriangle, radius: 26, description: "Non-Conformance Reports auto-triggered on DCGL breach · Acknowledge → Resolve → Waive workflow", path: "/projects/1/marssim" },
  { id: "alara",        label: "ALARA Workers",      color: C.purple,  icon: Zap,        radius: 26, description: "Worker dose tracking per NRC 10 CFR 20.1201 · Collective dose, annual limit progress, PPE factors", path: "/projects/1/alara" },
  { id: "boq",          label: "BOQ & Claims",       color: C.green,   icon: FileText,   radius: 26, description: "Bill of Quantities, measurement items, progress claims · Linked to schedule milestones",          path: "/projects/1/claims" },
  { id: "vendors",      label: "Vendors / Supply",   color: C.cyan,    icon: Package,    radius: 24, description: "Vendor & sub-contractor management · Supply chain milestones, procurement tied to XER float",      path: "/projects/1" },
  { id: "documents",    label: "Documents",          color: C.yellow,  icon: FileText,   radius: 24, description: "Intelligence engine · FSS reports, as-built drawings, NRC submittals, document lineage graph",     path: "/documents" },
  { id: "buildings",    label: "Buildings",          color: C.lblue,   icon: Building2,  radius: 24, description: "Smith-East Lab 4-floor site map · Floor → Survey Unit → Measurement drill-down",                path: "/projects/1/marssim" },
  { id: "isotopes",     label: "Isotopes & DCGL",   color: C.lgreen,  icon: Atom,       radius: 24, description: "C-14 DCGL_W 5,000 · H-3 DCGL_W 15,000 dpm/100cm² · DCGL_EMC = 3× · EMC compliance matrix",      path: "/projects/1/measurements" },
  { id: "regulatory",   label: "Regulatory",         color: C.lavender,icon: Scale,      radius: 24, description: "NRC NUREG-1575 MARSSIM · KDHE / Kansas Agreement State · 10 CFR 20 dose limits · Licence termination", path: "/legal" },
];

const EDGES: GraphEdge[] = [
  { source: "hub",          target: "xer",          label: "drives timeline",       dashed: false },
  { source: "hub",          target: "buildings",     label: "site map",              dashed: false },
  { source: "hub",          target: "regulatory",    label: "governed by",           dashed: true  },
  { source: "hub",          target: "boq",           label: "scopes cost",           dashed: false },
  { source: "xer",          target: "units",         label: "schedules",             dashed: false },
  { source: "xer",          target: "vendors",       label: "procurement float",     dashed: true  },
  { source: "xer",          target: "boq",           label: "milestone → claim",     dashed: true  },
  { source: "units",        target: "measurements",  label: "generates readings",    dashed: false },
  { source: "units",        target: "isotopes",      label: "DCGL per isotope",      dashed: false },
  { source: "units",        target: "buildings",     label: "floor mapping",         dashed: true  },
  { source: "measurements", target: "ncr",           label: "breach → auto-NCR",     dashed: false },
  { source: "measurements", target: "alara",         label: "dose rate × time",      dashed: false },
  { source: "measurements", target: "isotopes",      label: "net vs DCGL",           dashed: true  },
  { source: "ncr",          target: "boq",           label: "rework impact",         dashed: true  },
  { source: "ncr",          target: "regulatory",    label: "incident report",       dashed: true  },
  { source: "alara",        target: "regulatory",    label: "10 CFR 20 limit",       dashed: false },
  { source: "alara",        target: "vendors",       label: "contractor dose",       dashed: true  },
  { source: "boq",          target: "vendors",       label: "supply chain cost",     dashed: false },
  { source: "documents",    target: "regulatory",    label: "NRC submittal",         dashed: false },
  { source: "documents",    target: "units",         label: "FSS reports",           dashed: true  },
  { source: "isotopes",     target: "regulatory",    label: "DCGL basis",            dashed: false },
];

// ── Detail panel charts per domain ────────────────────────────────────────
const TEAL_CHART = "#00ffc8";
const GOLD_CHART = "#d4a843";
const ORANGE_CHART = "#FF6B00";

function NodeDetailPanel({ node, liveData, onClose }: {
  node: GraphNode;
  liveData: Record<string, any>;
  onClose: () => void;
}) {
  const neighbours = EDGES.filter(e =>
    (typeof e.source === "string" ? e.source : (e.source as GraphNode).id) === node.id ||
    (typeof e.target === "string" ? e.target : (e.target as GraphNode).id) === node.id
  ).map(e => {
    const sId = typeof e.source === "string" ? e.source : (e.source as GraphNode).id;
    const tId = typeof e.target === "string" ? e.target : (e.target as GraphNode).id;
    const otherId = sId === node.id ? tId : sId;
    const other = NODES.find(n => n.id === otherId)!;
    return { node: other, label: e.label, outbound: sId === node.id };
  });

  const renderChart = () => {
    switch (node.id) {
      case "hub":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <RadarChart data={[
              { domain: "Schedule", value: 68 },
              { domain: "Survey", value: liveData.unitCount ?? 0 },
              { domain: "Dose", value: Math.min((liveData.collectiveDose ?? 0) / 10, 100) },
              { domain: "NCR", value: Math.max(100 - (liveData.ncrCount ?? 0) * 10, 0) },
              { domain: "Claims", value: liveData.claimCount ?? 0 },
              { domain: "Docs", value: 72 },
            ]}>
              <PolarGrid stroke="#ffffff10" />
              <PolarAngleAxis dataKey="domain" tick={{ fill: "#888", fontSize: 10 }} />
              <Radar dataKey="value" stroke={GOLD_CHART} fill={GOLD_CHART} fillOpacity={0.25} />
            </RadarChart>
          </ResponsiveContainer>
        );
      case "measurements":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={liveData.measurementHistory ?? [
              { day: "Mon", scans: 12, smears: 4 },
              { day: "Tue", scans: 18, smears: 6 },
              { day: "Wed", scans: 9,  smears: 3 },
              { day: "Thu", scans: 22, smears: 8 },
              { day: "Fri", scans: 15, smears: 5 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
              <XAxis dataKey="day" tick={{ fill: "#888", fontSize: 10 }} />
              <YAxis tick={{ fill: "#888", fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
              <Area type="monotone" dataKey="scans"  stroke={TEAL_CHART}   fill={TEAL_CHART}   fillOpacity={0.2} />
              <Area type="monotone" dataKey="smears" stroke={ORANGE_CHART} fill={ORANGE_CHART} fillOpacity={0.15} />
            </AreaChart>
          </ResponsiveContainer>
        );
      case "ncr":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={[
                { name: "Open",         value: liveData.ncrOpen ?? 0,         fill: C.red     },
                { name: "Acknowledged", value: liveData.ncrAck ?? 0,          fill: C.orange  },
                { name: "Resolved",     value: liveData.ncrResolved ?? 0,     fill: C.green   },
                { name: "Waived",       value: liveData.ncrWaived ?? 0,       fill: C.purple  },
              ].filter(d => d.value > 0).concat(
                [{ name: "Open", value: liveData.ncrOpen ?? 0, fill: C.red },
                 { name: "None yet", value: 1, fill: "#ffffff10" }].slice((liveData.ncrCount ?? 0) > 0 ? 0 : 1)
              )}
                dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60} label>
                {[C.red, C.orange, C.green, C.purple, "#ffffff10"].map((c, i) => <Cell key={i} fill={c} />)}
              </Pie>
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
            </PieChart>
          </ResponsiveContainer>
        );
      case "alara":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={liveData.doseByWorker ?? [
              { worker: "W-01", dose: 1.9 },
              { worker: "W-02", dose: 0   },
            ]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
              <XAxis dataKey="worker" tick={{ fill: "#888", fontSize: 10 }} />
              <YAxis unit=" mr" tick={{ fill: "#888", fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
              <Bar dataKey="dose" fill={C.purple} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "isotopes":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart layout="vertical" data={[
              { isotope: "C-14", dcglW: 5000, dcglEMC: 15000 },
              { isotope: "H-3",  dcglW: 15000, dcglEMC: 45000 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
              <XAxis type="number" unit=" dpm" tick={{ fill: "#888", fontSize: 10 }} />
              <YAxis type="category" dataKey="isotope" tick={{ fill: "#888", fontSize: 11 }} width={40} />
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
              <Bar dataKey="dcglW"   name="DCGL_W"   fill={C.lgreen} radius={[0, 4, 4, 0]} />
              <Bar dataKey="dcglEMC" name="DCGL_EMC" fill={C.teal}   radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "xer":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { phase: "Char",   float: 12, critical: 3 },
              { phase: "FSS",    float: 8,  critical: 5 },
              { phase: "NRC",    float: 21, critical: 1 },
              { phase: "Decon",  float: 4,  critical: 7 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
              <XAxis dataKey="phase" tick={{ fill: "#888", fontSize: 10 }} />
              <YAxis unit="d" tick={{ fill: "#888", fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
              <Bar dataKey="float"    name="Total Float" fill={TEAL_CHART}   radius={[4, 4, 0, 0]} />
              <Bar dataKey="critical" name="Critical Path" fill={ORANGE_CHART} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "units":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { class: "Class 1", min: 7,  actual: liveData.c1Actual ?? 0 },
              { class: "Class 2", min: 5,  actual: liveData.c2Actual ?? 0 },
              { class: "Class 3", min: 4,  actual: liveData.c3Actual ?? 0 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
              <XAxis dataKey="class" tick={{ fill: "#888", fontSize: 10 }} />
              <YAxis tick={{ fill: "#888", fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
              <Bar dataKey="min"    name="Min Required" fill="#ffffff20" radius={[4, 4, 0, 0]} />
              <Bar dataKey="actual" name="Actual" fill={ORANGE_CHART}   radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "boq":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={[
                { name: "Approved",   value: 62, fill: C.green  },
                { name: "Pending",    value: 25, fill: C.yellow },
                { name: "Disputed",   value: 13, fill: C.red    },
              ]} dataKey="value" cx="50%" cy="50%" outerRadius={60} label={({ name, value }) => `${name} ${value}%`}>
                {[C.green, C.yellow, C.red].map((c, i) => <Cell key={i} fill={c} />)}
              </Pie>
              <Tooltip contentStyle={{ background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 }} />
            </PieChart>
          </ResponsiveContainer>
        );
      default:
        return (
          <div className="h-40 flex items-center justify-center text-muted-foreground text-sm font-mono">
            {node.metricValue
              ? <div className="text-center"><div className="text-5xl font-display font-black" style={{ color: node.color }}>{node.metricValue}</div><div className="text-xs mt-1 text-muted-foreground">{node.metricLabel}</div></div>
              : "No chart data yet"}
          </div>
        );
    }
  };

  return (
    <div
      className="fixed top-0 right-0 h-full w-[360px] z-50 flex flex-col bg-[#0a0f1c] border-l border-white/10 shadow-2xl"
      style={{ boxShadow: `-4px 0 40px ${node.color}22` }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10" style={{ borderColor: `${node.color}30` }}>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${node.color}20`, border: `1px solid ${node.color}40` }}>
          <node.icon className="w-4 h-4" style={{ color: node.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-display font-bold text-foreground text-sm">{node.label}</p>
          <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">Knowledge Domain</p>
        </div>
        <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/5 transition-all">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Description */}
        <p className="text-xs text-muted-foreground leading-relaxed">{node.description}</p>

        {/* Chart */}
        <div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-3">Analytics</p>
          {renderChart()}
        </div>

        {/* Connections */}
        <div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Connections ({neighbours.length})</p>
          <div className="space-y-1.5">
            {neighbours.map((n, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: n.node.color }} />
                <span className="text-foreground/70 flex-1 truncate">{n.node.label}</span>
                <span className="text-[10px] font-mono text-muted-foreground/50 shrink-0">
                  {n.outbound ? "→" : "←"} {n.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer CTA */}
      {node.path && (
        <div className="p-4 border-t border-white/10">
          <a
            href={node.path}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all"
            style={{ background: `${node.color}20`, border: `1px solid ${node.color}40`, color: node.color }}
            onClick={() => onClose()}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open {node.label}
          </a>
        </div>
      )}
    </div>
  );
}

// ── Main Graph Component ──────────────────────────────────────────────────
export default function KnowledgeGraph() {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphEdge> | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [dims, setDims] = useState({ w: 1200, h: 780 });
  const [initialized, setInitialized] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<NodeId | null>(null);

  // ── Live data from API ───────────────────────────────────────────────
  const { data: ncrEvents = [] }   = useQuery<any[]>({ queryKey: [`${BASE_URL}/api/projects/1/ncr-events`],     queryFn: () => fetch(`${BASE_URL}/api/projects/1/ncr-events`).then(r => r.json()),     staleTime: 30000 });
  const { data: doseSummary }      = useQuery<any>({  queryKey: [`${BASE_URL}/api/projects/1/dose-summary`],    queryFn: () => fetch(`${BASE_URL}/api/projects/1/dose-summary`).then(r => r.json()),    staleTime: 30000 });
  const { data: doseRecords = [] } = useQuery<any[]>({ queryKey: [`${BASE_URL}/api/projects/1/dose-records`],   queryFn: () => fetch(`${BASE_URL}/api/projects/1/dose-records`).then(r => r.json()),   staleTime: 30000 });
  const { data: photos = [] }      = useQuery<any[]>({ queryKey: [`${BASE_URL}/api/projects/1/photos`],          queryFn: () => fetch(`${BASE_URL}/api/projects/1/photos`).then(r => r.json()),          staleTime: 30000 });
  const { data: measurements = [] }= useQuery<any[]>({ queryKey: [`${BASE_URL}/api/projects/1/measurements`],   queryFn: () => fetch(`${BASE_URL}/api/projects/1/measurements`).then(r => r.json()),   staleTime: 30000 });
  const { data: surveys = [] }     = useQuery<any[]>({ queryKey: [`${BASE_URL}/api/projects/1/marssim/surveys`],queryFn: () => fetch(`${BASE_URL}/api/projects/1/marssim/surveys`).then(r => r.json()),staleTime: 30000 });
  const { data: claims = [] }      = useQuery<any[]>({ queryKey: [`${BASE_URL}/api/projects/1/claims`],          queryFn: () => fetch(`${BASE_URL}/api/projects/1/claims`).then(r => r.json()),          staleTime: 30000 });

  const liveData = {
    ncrCount:       ncrEvents.length,
    ncrOpen:        ncrEvents.filter((e: any) => e.status === "open").length,
    ncrAck:         ncrEvents.filter((e: any) => e.status === "acknowledged").length,
    ncrResolved:    ncrEvents.filter((e: any) => e.status === "resolved").length,
    ncrWaived:      ncrEvents.filter((e: any) => e.status === "waived").length,
    collectiveDose: doseSummary?.collectiveDoseMrem ?? 0,
    workerCount:    doseSummary?.workerCount ?? 0,
    measurementCount: measurements.length,
    surveyCount:    surveys.length,
    claimCount:     claims.length,
    photoCount:     photos.length,
    unitCount:      surveys.reduce((s: number, sv: any) => s + (sv.totalSurveyUnits ?? 0), 0),
    doseByWorker: (() => {
      const map: Record<string, number> = {};
      (doseRecords as any[]).forEach((r: any) => {
        map[r.workerName ?? "Unknown"] = (map[r.workerName] ?? 0) + Number(r.effectiveDoseMrem ?? 0);
      });
      return Object.entries(map).slice(0, 6).map(([worker, dose]) => ({ worker: worker.split(" ")[0], dose: Number(dose.toFixed(2)) }));
    })(),
    c1Actual: measurements.filter((m: any) => m.classification === "class_1").length,
    c2Actual: measurements.filter((m: any) => m.classification === "class_2").length,
    c3Actual: measurements.filter((m: any) => m.classification === "class_3").length,
    measurementHistory: (() => {
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
      return days.map((day, i) => ({
        day,
        scans:  Math.max(0, measurements.filter((m: any) => m.measurementType === "scan").length - (4 - i) * 3),
        smears: Math.max(0, measurements.filter((m: any) => m.measurementType === "smear").length - (4 - i)),
      }));
    })(),
  };

  // ── Metric badges per node ────────────────────────────────────────────
  const nodeMetrics: Partial<Record<NodeId, { value: string | number; label: string }>> = {
    hub:          { value: "1",                          label: "active project" },
    measurements: { value: liveData.measurementCount,   label: "readings" },
    ncr:          { value: liveData.ncrCount,            label: "NCR events" },
    alara:        { value: `${liveData.collectiveDose.toFixed(1)} mr`, label: "collective dose" },
    units:        { value: liveData.unitCount,           label: "survey units" },
    boq:          { value: liveData.claimCount,          label: "claims" },
    documents:    { value: liveData.photoCount,          label: "photos" },
    xer:          { value: "4",                          label: "phases" },
    isotopes:     { value: "2",                          label: "isotopes" },
    buildings:    { value: "4",                          label: "levels" },
    regulatory:   { value: "NUREG-1575",                 label: "primary standard" },
    vendors:      { value: "—",                          label: "vendors" },
  };

  // ── D3 setup ──────────────────────────────────────────────────────────
  const buildGraph = useCallback(() => {
    const svg = d3.select(svgRef.current!);
    svg.selectAll("*").remove();

    const { w, h } = dims;
    const panelWidth = selectedNode ? 360 : 0;
    const gw = w - panelWidth;

    // Root group with zoom
    const root = svg.append("g").attr("class", "root");

    svg.call(
      d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.4, 2.5])
        .on("zoom", (event) => root.attr("transform", event.transform))
    );

    // Defs — arrowhead marker + glow filter
    const defs = svg.append("defs");

    NODES.forEach(n => {
      const g = defs.append("radialGradient").attr("id", `glow-${n.id}`).attr("cx", "50%").attr("cy", "50%").attr("r", "50%");
      g.append("stop").attr("offset", "0%").attr("stop-color", n.color).attr("stop-opacity", "0.6");
      g.append("stop").attr("offset", "100%").attr("stop-color", n.color).attr("stop-opacity", "0");
    });

    defs.append("marker").attr("id", "arrow").attr("viewBox", "0 -5 10 10").attr("refX", 10).attr("refY", 0).attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto")
      .append("path").attr("d", "M0,-5L10,0L0,5").attr("fill", "#ffffff20");

    // Clone nodes & edges for simulation
    const nodes: GraphNode[] = NODES.map(n => ({ ...n }));
    const edges: GraphEdge[] = EDGES.map(e => ({ ...e }));

    // Force simulation
    const sim = d3.forceSimulation<GraphNode>(nodes)
      .force("link", d3.forceLink<GraphNode, GraphEdge>(edges)
        .id(n => n.id)
        .distance(d => {
          const s = (d.source as GraphNode).id;
          const t = (d.target as GraphNode).id;
          return (s === "hub" || t === "hub") ? 230 : 180;
        })
        .strength(0.6))
      .force("charge", d3.forceManyBody().strength(-600))
      .force("center", d3.forceCenter(gw / 2, h / 2))
      .force("collide", d3.forceCollide<GraphNode>(n => n.radius + 28));

    simulationRef.current = sim;

    // Glow halo
    const halos = root.append("g").attr("class", "halos")
      .selectAll("circle")
      .data(nodes)
      .enter()
      .append("circle")
      .attr("r", n => n.radius + 22)
      .attr("fill", n => `url(#glow-${n.id})`)
      .attr("opacity", 0.5);

    // Links
    const linkGroup = root.append("g").attr("class", "links");
    const linkEls = linkGroup.selectAll("g")
      .data(edges)
      .enter()
      .append("g");

    const lines = linkEls.append("line")
      .attr("stroke", "#ffffff18")
      .attr("stroke-width", 1.2)
      .attr("stroke-dasharray", d => d.dashed ? "5 4" : "none")
      .attr("marker-end", "url(#arrow)");

    const linkLabels = linkEls.append("text")
      .attr("fill", "#ffffff28")
      .attr("font-size", 8)
      .attr("font-family", "monospace")
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle")
      .text(d => d.label);

    // Node groups
    const nodeGroup = root.append("g").attr("class", "nodes")
      .selectAll("g")
      .data(nodes)
      .enter()
      .append("g")
      .style("cursor", "pointer")
      .call(
        d3.drag<SVGGElement, GraphNode>()
          .on("start", (event, d) => { if (!event.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
          .on("drag",  (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on("end",   (event, d) => { if (!event.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
      )
      .on("click", (_, d) => setSelectedNode(prev => prev?.id === d.id ? null : d))
      .on("mouseenter", (_, d) => setHoveredNode(d.id))
      .on("mouseleave", () => setHoveredNode(null));

    // Outer ring pulse
    nodeGroup.append("circle")
      .attr("r", n => n.radius + 14)
      .attr("fill", "none")
      .attr("stroke", n => n.color)
      .attr("stroke-width", 0.6)
      .attr("opacity", 0.3)
      .attr("class", "pulse-ring");

    // Core circle
    nodeGroup.append("circle")
      .attr("r", n => n.radius)
      .attr("fill", n => `${n.color}18`)
      .attr("stroke", n => n.color)
      .attr("stroke-width", 1.8);

    // Inner dot
    nodeGroup.append("circle")
      .attr("r", 5)
      .attr("fill", n => n.color);

    // Label
    nodeGroup.append("text")
      .attr("y", n => n.radius + 14)
      .attr("text-anchor", "middle")
      .attr("fill", "#e8eaf0")
      .attr("font-size", 11)
      .attr("font-weight", "600")
      .attr("font-family", "'DM Sans', sans-serif")
      .text(n => n.label);

    // Metric badge
    nodeGroup.append("text")
      .attr("y", n => n.radius + 24)
      .attr("text-anchor", "middle")
      .attr("fill", n => n.color)
      .attr("font-size", 9)
      .attr("font-family", "monospace")
      .text(n => {
        const m = nodeMetrics[n.id as NodeId];
        return m ? `${m.value}` : "";
      });

    // Tick
    sim.on("tick", () => {
      halos.attr("cx", n => n.x!).attr("cy", n => n.y!);

      lines
        .attr("x1", d => (d.source as GraphNode).x!)
        .attr("y1", d => (d.source as GraphNode).y!)
        .attr("x2", d => {
          const sx = (d.source as GraphNode).x!;
          const tx = (d.target as GraphNode).x!;
          const tr = (d.target as GraphNode).radius;
          const angle = Math.atan2((d.target as GraphNode).y! - (d.source as GraphNode).y!, tx - sx);
          return tx - Math.cos(angle) * (tr + 2);
        })
        .attr("y2", d => {
          const sy = (d.source as GraphNode).y!;
          const ty = (d.target as GraphNode).y!;
          const tr = (d.target as GraphNode).radius;
          const angle = Math.atan2(ty - sy, (d.target as GraphNode).x! - (d.source as GraphNode).x!);
          return ty - Math.sin(angle) * (tr + 2);
        });

      linkLabels
        .attr("x", d => ((d.source as GraphNode).x! + (d.target as GraphNode).x!) / 2)
        .attr("y", d => ((d.source as GraphNode).y! + (d.target as GraphNode).y!) / 2 - 5);

      nodeGroup.attr("transform", n => `translate(${n.x},${n.y})`);
    });

    setInitialized(true);
  }, [dims, selectedNode, nodeMetrics]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.max(width, 600), h: Math.max(height, 500) });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    buildGraph();
    return () => { simulationRef.current?.stop(); };
  }, [dims]);

  const restart = () => {
    setSelectedNode(null);
    setInitialized(false);
    setTimeout(() => buildGraph(), 50);
  };

  return (
    <div className="flex flex-col h-screen bg-[#050a14] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 z-10 relative">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Network className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h1 className="font-display font-black text-foreground text-base tracking-wide">PROJECT KNOWLEDGE GRAPH</h1>
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">KUMC Smith-East Lab · {NODES.length} domains · {EDGES.length} connections</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Live stats */}
          <div className="hidden md:flex items-center gap-4 px-4 py-2 rounded-xl bg-white/5 border border-white/10">
            {[
              { label: "Readings", value: liveData.measurementCount, color: C.blue },
              { label: "NCR Open",  value: liveData.ncrOpen,          color: C.red   },
              { label: "Dose",      value: `${liveData.collectiveDose.toFixed(1)} mr`, color: C.purple },
              { label: "Workers",   value: liveData.workerCount,       color: C.cyan  },
            ].map(s => (
              <div key={s.label} className="text-center">
                <p className="text-sm font-display font-black" style={{ color: s.color }}>{s.value}</p>
                <p className="text-[9px] font-mono text-muted-foreground uppercase">{s.label}</p>
              </div>
            ))}
          </div>
          <button onClick={restart} className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/5 transition-all">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Graph canvas */}
      <div ref={containerRef} className="flex-1 relative overflow-hidden">
        <svg ref={svgRef} width="100%" height="100%">
          <style>{`
            @keyframes pulse-ring {
              0%   { r: calc(var(--base-r) + 14px); opacity: 0.35; }
              50%  { r: calc(var(--base-r) + 22px); opacity: 0.12; }
              100% { r: calc(var(--base-r) + 14px); opacity: 0.35; }
            }
            .pulse-ring { animation: none; }
          `}</style>
        </svg>

        {/* Legend */}
        <div className="absolute bottom-4 left-4 bg-[#0a0f1c]/90 border border-white/10 rounded-xl px-4 py-3 backdrop-blur-sm">
          <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">Domain Types</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {NODES.slice(0, 8).map(n => (
              <div key={n.id} className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: n.color }} />
                <span className="text-[10px] text-muted-foreground">{n.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Edge type legend */}
        <div className="absolute bottom-4 right-4 bg-[#0a0f1c]/90 border border-white/10 rounded-xl px-4 py-3 backdrop-blur-sm">
          <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">Edge Types</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2"><div className="w-8 h-px bg-white/30" /><span className="text-[10px] text-muted-foreground">Direct dependency</span></div>
            <div className="flex items-center gap-2"><div className="w-8 h-px bg-white/30" style={{ borderTop: "1px dashed rgba(255,255,255,0.3)", height: 0 }} /><span className="text-[10px] text-muted-foreground">Indirect / derived</span></div>
          </div>
        </div>

        {/* Hint */}
        {!selectedNode && initialized && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none">
            <p className="text-[10px] font-mono text-muted-foreground/40 tracking-widest">Click any node to explore · Drag to rearrange · Scroll to zoom</p>
          </div>
        )}
      </div>

      {/* Detail Panel */}
      {selectedNode && (
        <NodeDetailPanel
          node={selectedNode}
          liveData={liveData}
          onClose={() => setSelectedNode(null)}
        />
      )}
    </div>
  );
}
