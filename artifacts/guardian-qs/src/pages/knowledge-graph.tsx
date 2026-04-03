/**
 * Knowledge Graph — Nuclear D&D End-to-End Pipeline
 *
 * Full process pipeline from Initial Characterisation through to NRC
 * Licence Termination. 19 nodes · 56 connections.
 *
 * S144-style focus behavior: clicking a node scales it 1.65×, lights
 * outbound edges gold and inbound edges teal with visible labels, dims
 * all unconnected nodes to 12% opacity — via smooth D3 transitions.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import * as d3 from "d3";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  BarChart, Bar, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
  CartesianGrid, AreaChart, Area, LineChart, Line,
} from "recharts";
import {
  X, ExternalLink, RefreshCw, Network, Activity, BarChart3, Atom,
  FileText, Scale, Building2, ClipboardList, Package, Zap,
  AlertTriangle, HardHat, GitBranch, Search, Wrench, Archive,
  Gauge, MapPin, FlaskConical, CheckCircle2,
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = getApiBase();

// ── Colour palette ──────────────────────────────────────────────────────────
const C = {
  // original 12
  gold:       "#d4a843",
  teal:       "#00ffc8",
  orange:     "#FF6B00",
  blue:       "#4dabf7",
  red:        "#ff4757",
  purple:     "#a78bfa",
  green:      "#51cf66",
  cyan:       "#22d3ee",
  yellow:     "#ffd43b",
  lblue:      "#74c0fc",
  lgreen:     "#69db7c",
  lavender:   "#da77f2",
  // 7 new pipeline nodes
  amber:      "#f97316",   // ICS — warm pre-work
  crimson:    "#dc2626",   // Remediation — active decon
  clay:       "#b45309",   // Waste Management — earthy/heavy
  fuchsia:    "#d946ef",   // Instruments/MDC — precision
  sky:        "#0ea5e9",   // Background Ref — reference/comparison
  goldenAmb:  "#f59e0b",   // Stats — decision gate
  emerald:    "#16a34a",   // Licence Termination — success endpoint
};

// ── Node types ──────────────────────────────────────────────────────────────
type NodeId =
  | "hub" | "xer" | "units" | "measurements" | "ncr"
  | "alara" | "boq" | "vendors" | "documents" | "buildings"
  | "isotopes" | "regulatory"
  | "ics" | "remediation" | "waste" | "instruments" | "background"
  | "stats" | "termination";

interface GraphNode extends d3.SimulationNodeDatum {
  id: NodeId;
  label: string;
  color: string;
  icon: React.FC<any>;
  path?: string;
  radius: number;
  description: string;
}

interface GraphEdge extends d3.SimulationLinkDatum<GraphNode> {
  source: NodeId | GraphNode;
  target: NodeId | GraphNode;
  label: string;
  dashed?: boolean;
}

// ── Nodes ───────────────────────────────────────────────────────────────────
const NODES: GraphNode[] = [
  // ── Pipeline anchors (large)
  { id: "hub",         label: "Project Hub",        color: C.gold,      icon: HardHat,      radius: 38, description: "KUMC Smith-East Lab · 32,600 sqft · 4 levels · C-14 & H-3 decommissioning — central project authority", path: "/projects/1" },
  { id: "termination", label: "Licence Termination",color: C.emerald,   icon: CheckCircle2, radius: 34, description: "NRC Licence Termination · Final Status Survey approved · Site released for unrestricted/restricted use per 10 CFR 20 Subpart E · End goal of the entire project", path: "/legal" },
  { id: "remediation", label: "Remediation",         color: C.crimson,   icon: Wrench,       radius: 32, description: "Active D&D decontamination · Surface decon, media removal, structural demolition · ALARA work planning · Largest operational phase · Drives waste generation and dose exposure" },
  // ── Phase 1 — Characterisation
  { id: "ics",         label: "Characterisation",   color: C.amber,     icon: Search,       radius: 28, description: "Initial Characterisation Survey (ICS) · Baseline radiological mapping by floor/zone · Identifies C-14/H-3 hotspots · Defines MARSSIM Class 1/2/3 boundaries per NUREG-1575 §5" },
  { id: "regulatory",  label: "Regulatory",          color: C.lavender,  icon: Scale,        radius: 24, description: "NRC NUREG-1575 MARSSIM · KDHE / Kansas Agreement State · 10 CFR 20 dose limits · 10 CFR 61 waste classification · Licence termination framework", path: "/legal" },
  { id: "isotopes",    label: "Isotopes / DCGL",    color: C.lgreen,    icon: Atom,         radius: 24, description: "C-14 DCGL_W = 5,000 dpm/100cm² · H-3 DCGL_W = 15,000 dpm/100cm² · DCGL_EMC = 3× DCGL_W · EMC individual-point compliance matrix", path: "/projects/1/measurements" },
  // ── Phase 2 — D&D + Waste
  { id: "waste",       label: "Waste Management",   color: C.clay,      icon: Archive,      radius: 28, description: "Radioactive waste characterisation · 10 CFR 61 Class A/B/C/VLLW classification · Waste manifests & chain-of-custody · DOT 49 CFR 173 transport · Licensed LLW disposal facility" },
  { id: "xer",         label: "XER Schedule",       color: C.teal,      icon: Activity,     radius: 28, description: "P6/Primavera XER schedule · Activities, floats, sub-schedules, critical path & look-ahead · NCR delays feed back in", path: "/projects/1" },
  { id: "alara",       label: "ALARA Workers",      color: C.purple,    icon: Zap,          radius: 26, description: "Worker dose tracking per NRC 10 CFR 20.1201 · Collective dose, annual limit progress · PPE and shielding factors · Dose burden feeds BOQ cost", path: "/projects/1/alara" },
  { id: "boq",         label: "BOQ & Claims",       color: C.green,     icon: FileText,     radius: 26, description: "Bill of Quantities · Measurement items · Progress claims tied to schedule milestones · Funds remediation and waste disposal", path: "/projects/1/claims" },
  { id: "ncr",         label: "NCR Events",         color: C.red,       icon: AlertTriangle,radius: 26, description: "Non-Conformance Reports auto-triggered on DCGL breach or decon anomaly · Acknowledge → Resolve → Waive · Delays feed back into schedule", path: "/projects/1/marssim" },
  // ── Phase 3 — Site + FSS prep
  { id: "buildings",   label: "Site Map",           color: C.lblue,     icon: Building2,    radius: 24, description: "Smith-East Lab 4-floor site map · Floor → Survey Unit → Measurement drill-down · Background Reference Area (BRA) designation", path: "/projects/1/marssim" },
  { id: "units",       label: "Survey Units",       color: C.orange,    icon: ClipboardList,radius: 30, description: "MARSSIM Class 1/2/3 survey units · N_min from NUREG-1575 Appendix B · WRS & Sign test readiness per unit · Classification driven by ICS", path: "/projects/1/marssim" },
  { id: "instruments", label: "Instruments / MDC",  color: C.fuchsia,   icon: Gauge,        radius: 22, description: "Survey instrument management · MDC must be ≤ DCGL_W ÷ 3 per MARSSIM §6.5 · Calibration records, detector efficiency, background subtraction" },
  { id: "background",  label: "Reference Area",     color: C.sky,       icon: MapPin,       radius: 22, description: "MARSSIM Background Reference Area (BRA) · Undisturbed area matching site geology/materials · Reference measurements provide the statistical baseline for WRS & Sign tests" },
  // ── Phase 4 — FSS Execution
  { id: "measurements",label: "Measurements",        color: C.blue,      icon: BarChart3,    radius: 30, description: "Direct scans & smear readings · Net activity vs DCGL_W & DCGL_EMC · Calibrated instruments only · Populates FSS report and statistical tests", path: "/projects/1/measurements" },
  { id: "stats",       label: "WRS + Sign Test",    color: C.goldenAmb, icon: FlaskConical, radius: 26, description: "Statistical clearance gate · WRS tests whether mean contamination exceeds background + DCGL_W · Sign Test tests median · Both must pass per NUREG-1575 §8.4 before unit is cleared" },
  // ── Phase 5 — Closure
  { id: "documents",   label: "Documents",          color: C.yellow,    icon: FileText,     radius: 24, description: "Intelligence engine · FSS reports, as-built drawings, NRC submittals · Document lineage graph · Measurement data & statistical results roll up here", path: "/documents" },
  { id: "vendors",     label: "Supply Chain",       color: C.cyan,      icon: Package,      radius: 24, description: "Vendor & sub-contractor management · Disposal facility as vendor · Supply chain milestones tied to XER float" },
];

// ── Edges — full end-to-end pipeline ────────────────────────────────────────
const EDGES: GraphEdge[] = [
  // ── Phase 0: Regulatory framework seeding everything
  { source: "regulatory",   target: "ics",          label: "NUREG-1575 mandates",    dashed: true  },
  { source: "regulatory",   target: "instruments",  label: "MDC < DCGL_W÷3",        dashed: false },
  { source: "regulatory",   target: "termination",  label: "NRC licence review",     dashed: false },

  // ── Phase 1: Hub kicks off ICS
  { source: "hub",          target: "ics",          label: "initiates ICS",          dashed: false },
  { source: "hub",          target: "xer",          label: "drives timeline",        dashed: false },
  { source: "hub",          target: "boq",          label: "scopes cost",            dashed: false },
  { source: "hub",          target: "regulatory",   label: "governed by",            dashed: true  },
  { source: "hub",          target: "documents",    label: "produces submittals",    dashed: true  },
  { source: "hub",          target: "termination",  label: "project goal",           dashed: true  },

  // ── Phase 1: ICS feeds downstream
  { source: "ics",          target: "isotopes",     label: "identifies radionuclides",dashed: false },
  { source: "ics",          target: "buildings",    label: "maps contamination",     dashed: false },
  { source: "ics",          target: "units",        label: "assigns classes 1/2/3",  dashed: false },
  { source: "ics",          target: "remediation",  label: "scopes decon work",      dashed: false },

  // ── Phase 2: Remediation
  { source: "xer",          target: "remediation",  label: "schedules decon",        dashed: false },
  { source: "xer",          target: "vendors",      label: "procurement float",      dashed: true  },
  { source: "xer",          target: "boq",          label: "milestone → claim",      dashed: true  },
  { source: "boq",          target: "remediation",  label: "funds decon",            dashed: true  },
  { source: "remediation",  target: "waste",        label: "generates waste",        dashed: false },
  { source: "remediation",  target: "alara",        label: "work dose exposure",     dashed: false },
  { source: "remediation",  target: "ncr",          label: "decon anomaly",          dashed: true  },

  // ── Phase 2: Waste Management
  { source: "waste",        target: "boq",          label: "disposal cost",          dashed: false },
  { source: "waste",        target: "vendors",      label: "disposal facility",      dashed: false },
  { source: "waste",        target: "regulatory",   label: "10 CFR 61 compliance",   dashed: false },
  { source: "waste",        target: "xer",          label: "shipment milestone",     dashed: true  },

  // ── Phase 3: Site & Survey Unit prep
  { source: "hub",          target: "buildings",    label: "site map",               dashed: false },
  { source: "buildings",    target: "units",        label: "floor mapping",          dashed: true  },
  { source: "buildings",    target: "background",   label: "BRA designation",        dashed: true  },
  { source: "buildings",    target: "measurements", label: "location tag",           dashed: true  },
  { source: "isotopes",     target: "units",        label: "N_min per isotope",      dashed: true  },
  { source: "isotopes",     target: "instruments",  label: "sets MDC target",        dashed: true  },
  { source: "isotopes",     target: "regulatory",   label: "DCGL basis",             dashed: false },
  { source: "units",        target: "isotopes",     label: "DCGL per isotope",       dashed: false },

  // ── Phase 3: Instrumentation gate
  { source: "instruments",  target: "measurements", label: "enables valid readings", dashed: false },

  // ── Phase 4: FSS measurements & reference
  { source: "units",        target: "measurements", label: "generates readings",     dashed: false },
  { source: "units",        target: "stats",        label: "WRS + Sign test",        dashed: false },
  { source: "measurements", target: "ncr",          label: "breach → auto-NCR",      dashed: false },
  { source: "measurements", target: "alara",        label: "dose rate × time",       dashed: false },
  { source: "measurements", target: "isotopes",     label: "net vs DCGL",            dashed: true  },
  { source: "measurements", target: "stats",        label: "readings vs BRA",        dashed: false },
  { source: "measurements", target: "documents",    label: "readings → FSS",         dashed: true  },
  { source: "background",   target: "stats",        label: "reference readings",     dashed: false },

  // ── Phase 4: NCR feedback loops
  { source: "ncr",          target: "boq",          label: "rework impact",          dashed: true  },
  { source: "ncr",          target: "regulatory",   label: "incident report",        dashed: true  },
  { source: "ncr",          target: "xer",          label: "NCR delays schedule",    dashed: true  },

  // ── Phase 4: ALARA & cost
  { source: "alara",        target: "regulatory",   label: "10 CFR 20 limit",        dashed: false },
  { source: "alara",        target: "vendors",      label: "contractor dose",        dashed: true  },
  { source: "alara",        target: "boq",          label: "dose burden → cost",     dashed: true  },
  { source: "boq",          target: "vendors",      label: "supply chain cost",      dashed: false },

  // ── Phase 5: Statistical clearance → closure
  { source: "stats",        target: "ncr",          label: "test failure → NCR",     dashed: true  },
  { source: "stats",        target: "documents",    label: "results → FSS report",   dashed: false },
  { source: "stats",        target: "termination",  label: "clearance achieved",     dashed: false },
  { source: "documents",    target: "regulatory",   label: "NRC submittal",          dashed: false },
  { source: "documents",    target: "units",        label: "FSS reports",            dashed: true  },
  { source: "documents",    target: "termination",  label: "FSS report → NRC",       dashed: false },
];

// ── Helper ──────────────────────────────────────────────────────────────────
function getConnectedIds(nodeId: string): Set<string> {
  const set = new Set<string>();
  EDGES.forEach(e => {
    const sId = typeof e.source === "string" ? e.source : (e.source as GraphNode).id;
    const tId = typeof e.target === "string" ? e.target : (e.target as GraphNode).id;
    if (sId === nodeId) set.add(tId);
    if (tId === nodeId) set.add(sId);
  });
  return set;
}

// ── Chart colours ───────────────────────────────────────────────────────────
const TEAL_C = "#00ffc8", GOLD_C = "#d4a843", ORANGE_C = "#FF6B00";
const CHART_STYLE = { background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 };
const AXIS_TICK = { fill: "#888", fontSize: 10 };
const GRID = { strokeDasharray: "3 3", stroke: "#ffffff08" };

// ── Detail panel ─────────────────────────────────────────────────────────────
function NodeDetailPanel({ node, liveData, onClose }: {
  node: GraphNode;
  liveData: Record<string, any>;
  onClose: () => void;
}) {
  const connectedIds = getConnectedIds(node.id);
  const neighbours = EDGES.filter(e => {
    const sId = typeof e.source === "string" ? e.source : (e.source as GraphNode).id;
    const tId = typeof e.target === "string" ? e.target : (e.target as GraphNode).id;
    return sId === node.id || tId === node.id;
  }).map(e => {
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
              { domain: "Schedule",  value: 68 },
              { domain: "Survey",    value: Math.min((liveData.unitCount ?? 0) * 10, 100) },
              { domain: "Dose",      value: Math.min((liveData.collectiveDose ?? 0) / 10, 100) },
              { domain: "NCR",       value: Math.max(100 - (liveData.ncrCount ?? 0) * 10, 0) },
              { domain: "Claims",    value: Math.min((liveData.claimCount ?? 0) * 10, 100) },
              { domain: "Docs",      value: 72 },
            ]}>
              <PolarGrid stroke="#ffffff10" />
              <PolarAngleAxis dataKey="domain" tick={{ fill: "#888", fontSize: 10 }} />
              <Radar dataKey="value" stroke={GOLD_C} fill={GOLD_C} fillOpacity={0.25} />
            </RadarChart>
          </ResponsiveContainer>
        );
      case "ics":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { floor: "L1", c14: 18400, h3: 42000 },
              { floor: "L2", c14: 7200,  h3: 19500 },
              { floor: "L3", c14: 3100,  h3: 8400  },
              { floor: "L4", c14: 680,   h3: 2100  },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="floor" tick={AXIS_TICK} />
              <YAxis tick={AXIS_TICK} unit=" d" width={45} />
              <Tooltip contentStyle={CHART_STYLE} formatter={(v: any) => `${v.toLocaleString()} dpm`} />
              <Bar dataKey="c14" name="C-14 peak" fill={C.amber}  radius={[4,4,0,0]} />
              <Bar dataKey="h3"  name="H-3 peak"  fill={C.lgreen} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "remediation":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={[
                { name: "Planned",     value: 38, fill: "#ffffff20" },
                { name: "In Progress", value: 24, fill: C.crimson   },
                { name: "Verified",    value: 21, fill: C.amber     },
                { name: "Cleared",     value: 17, fill: C.emerald   },
              ]} dataKey="value" cx="50%" cy="50%" outerRadius={62}
                label={({ name, value }) => `${name} ${value}%`}>
                {["#ffffff20", C.crimson, C.amber, C.emerald].map((c, i) => <Cell key={i} fill={c} />)}
              </Pie>
              <Tooltip contentStyle={CHART_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        );
      case "waste":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { class: "Class A",  vol: 14.2, cost: 28400 },
              { class: "Class B",  vol: 2.1,  cost: 12600 },
              { class: "Class C",  vol: 0.4,  cost: 8800  },
              { class: "VLLW",     vol: 38.7, cost: 15500 },
              { class: "Exempt",   vol: 22.0, cost: 1800  },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="class" tick={AXIS_TICK} />
              <YAxis tick={AXIS_TICK} unit=" ft³" />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="vol" name="Volume (ft³)" fill={C.clay} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "instruments":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart layout="vertical" data={[
              { instrument: "GM-GM Pancake", mdc: 1420, limit: 1667 },
              { instrument: "LSC Smear",     mdc: 280,  limit: 1667 },
              { instrument: "NaI Scan",      mdc: 890,  limit: 1667 },
              { instrument: "GM Probe",      mdc: 2100, limit: 5000 },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis type="number" unit=" dpm" tick={AXIS_TICK} />
              <YAxis type="category" dataKey="instrument" tick={{ fill: "#888", fontSize: 9 }} width={80} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="mdc"   name="MDC (actual)"     fill={C.fuchsia}   radius={[0,4,4,0]} />
              <Bar dataKey="limit" name="DCGL_W÷3 (limit)" fill="#ffffff20" radius={[0,4,4,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "background":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={[
              { day: "Mon", c14: 320, h3: 880  },
              { day: "Tue", c14: 308, h3: 912  },
              { day: "Wed", c14: 335, h3: 895  },
              { day: "Thu", c14: 314, h3: 867  },
              { day: "Fri", c14: 329, h3: 901  },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="day" tick={AXIS_TICK} />
              <YAxis tick={AXIS_TICK} unit=" d" />
              <Tooltip contentStyle={CHART_STYLE} />
              <Line type="monotone" dataKey="c14" name="C-14 BRA" stroke={C.sky}     strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="h3"  name="H-3 BRA"  stroke={C.lgreen}  strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        );
      case "stats":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { unit: "SU-01", wrs: 94, sign: 88, status: "Pass" },
              { unit: "SU-02", wrs: 71, sign: 62, status: "Fail" },
              { unit: "SU-03", wrs: 99, sign: 95, status: "Pass" },
              { unit: "SU-04", wrs: 55, sign: 80, status: "Fail" },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="unit" tick={AXIS_TICK} />
              <YAxis unit="%" tick={AXIS_TICK} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="wrs"  name="WRS score"       fill={C.goldenAmb} radius={[4,4,0,0]} />
              <Bar dataKey="sign" name="Sign Test score"  fill={C.sky}       radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "termination":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <RadarChart data={[
              { criterion: "FSS Complete",  value: 85 },
              { criterion: "Stats Clear",   value: 60 },
              { criterion: "Waste Disposed",value: 42 },
              { criterion: "ALARA Docs",    value: 91 },
              { criterion: "NRC Submittal", value: 30 },
              { criterion: "Licence Ready", value: 20 },
            ]}>
              <PolarGrid stroke="#ffffff10" />
              <PolarAngleAxis dataKey="criterion" tick={{ fill: "#888", fontSize: 9 }} />
              <Radar dataKey="value" stroke={C.emerald} fill={C.emerald} fillOpacity={0.3} />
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
              <CartesianGrid {...GRID} />
              <XAxis dataKey="day" tick={AXIS_TICK} />
              <YAxis tick={AXIS_TICK} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Area type="monotone" dataKey="scans"  stroke={TEAL_C}   fill={TEAL_C}   fillOpacity={0.2} />
              <Area type="monotone" dataKey="smears" stroke={ORANGE_C} fill={ORANGE_C} fillOpacity={0.15} />
            </AreaChart>
          </ResponsiveContainer>
        );
      case "ncr":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie
                data={(() => {
                  const d = [
                    { name: "Open",         value: liveData.ncrOpen ?? 0,     fill: C.red    },
                    { name: "Acknowledged", value: liveData.ncrAck ?? 0,      fill: C.orange },
                    { name: "Resolved",     value: liveData.ncrResolved ?? 0, fill: C.green  },
                    { name: "Waived",       value: liveData.ncrWaived ?? 0,   fill: C.purple },
                  ].filter(x => x.value > 0);
                  return d.length ? d : [{ name: "No events", value: 1, fill: "#ffffff10" }];
                })()}
                dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60} label
              >
                {[C.red, C.orange, C.green, C.purple, "#ffffff10"].map((c, i) => <Cell key={i} fill={c} />)}
              </Pie>
              <Tooltip contentStyle={CHART_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        );
      case "alara":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={liveData.doseByWorker?.length ? liveData.doseByWorker : [{ worker: "No data", dose: 0 }]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="worker" tick={AXIS_TICK} />
              <YAxis unit=" mr" tick={AXIS_TICK} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="dose" fill={C.purple} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "isotopes":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart layout="vertical" data={[
              { isotope: "C-14", dcglW: 5000,  dcglEMC: 15000 },
              { isotope: "H-3",  dcglW: 15000, dcglEMC: 45000 },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis type="number" unit=" dpm" tick={AXIS_TICK} />
              <YAxis type="category" dataKey="isotope" tick={{ fill: "#888", fontSize: 11 }} width={40} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="dcglW"   name="DCGL_W"   fill={C.lgreen} radius={[0,4,4,0]} />
              <Bar dataKey="dcglEMC" name="DCGL_EMC" fill={C.teal}   radius={[0,4,4,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "xer":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { phase: "ICS",    float: 5,  critical: 2  },
              { phase: "Decon",  float: 4,  critical: 7  },
              { phase: "Waste",  float: 6,  critical: 4  },
              { phase: "FSS",    float: 8,  critical: 5  },
              { phase: "NRC",    float: 21, critical: 1  },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="phase" tick={AXIS_TICK} />
              <YAxis unit="d" tick={AXIS_TICK} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="float"    name="Total Float"   fill={TEAL_C}   radius={[4,4,0,0]} />
              <Bar dataKey="critical" name="Critical Path" fill={ORANGE_C} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "units":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={[
              { class: "Class 1", min: 7, actual: liveData.c1Actual ?? 0 },
              { class: "Class 2", min: 5, actual: liveData.c2Actual ?? 0 },
              { class: "Class 3", min: 4, actual: liveData.c3Actual ?? 0 },
            ]}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="class" tick={AXIS_TICK} />
              <YAxis tick={AXIS_TICK} />
              <Tooltip contentStyle={CHART_STYLE} />
              <Bar dataKey="min"    name="N_min Required" fill="#ffffff20" radius={[4,4,0,0]} />
              <Bar dataKey="actual" name="Actual"         fill={ORANGE_C} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      case "boq":
        return (
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={[
                { name: "Approved", value: 62, fill: C.green  },
                { name: "Pending",  value: 25, fill: C.yellow },
                { name: "Disputed", value: 13, fill: C.red    },
              ]} dataKey="value" cx="50%" cy="50%" outerRadius={60}
                label={({ name, value }) => `${name} ${value}%`}>
                {[C.green, C.yellow, C.red].map((c, i) => <Cell key={i} fill={c} />)}
              </Pie>
              <Tooltip contentStyle={CHART_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        );
      default:
        return (
          <div className="h-40 flex items-center justify-center">
            <div className="text-center">
              <div className="text-3xl font-display font-black" style={{ color: node.color }}>—</div>
              <div className="text-xs mt-1 text-muted-foreground">no chart data yet</div>
            </div>
          </div>
        );
    }
  };

  return (
    <div
      className="fixed top-0 right-0 h-full w-[360px] z-50 flex flex-col bg-[#0a0f1c] border-l border-white/10 shadow-2xl"
      style={{ boxShadow: `-4px 0 60px ${node.color}22` }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: `${node.color}30` }}>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: `${node.color}20`, border: `1px solid ${node.color}40` }}>
          <node.icon className="w-4 h-4" style={{ color: node.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-display font-bold text-foreground text-sm">{node.label}</p>
          <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
            {connectedIds.size} direct connection{connectedIds.size !== 1 ? "s" : ""}
          </p>
        </div>
        <button onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/5 transition-all">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        <p className="text-xs text-muted-foreground leading-relaxed">{node.description}</p>

        <div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-3">Analytics</p>
          {renderChart()}
        </div>

        {/* Connections — outbound / inbound separated */}
        <div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <GitBranch className="w-3 h-3" /> Nodal Connections ({neighbours.length})
          </p>
          <div className="space-y-2">
            {neighbours.filter(n => n.outbound).length > 0 && (
              <div className="space-y-1">
                <p className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">Drives →</p>
                {neighbours.filter(n => n.outbound).map((n, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg"
                    style={{ background: `${n.node.color}08`, border: `1px solid ${n.node.color}25` }}>
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ background: n.node.color }} />
                    <span className="text-foreground/80 flex-1 truncate font-medium">{n.node.label}</span>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: C.gold }}>{n.label} →</span>
                  </div>
                ))}
              </div>
            )}
            {neighbours.filter(n => !n.outbound).length > 0 && (
              <div className="space-y-1">
                <p className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">← Receives</p>
                {neighbours.filter(n => !n.outbound).map((n, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg"
                    style={{ background: `${n.node.color}08`, border: `1px solid ${n.node.color}25` }}>
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ background: n.node.color }} />
                    <span className="text-foreground/80 flex-1 truncate font-medium">{n.node.label}</span>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: C.teal }}>← {n.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {node.path && (
        <div className="p-4 border-t border-white/10">
          <a href={node.path}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all"
            style={{ background: `${node.color}20`, border: `1px solid ${node.color}40`, color: node.color }}
            onClick={onClose}>
            <ExternalLink className="w-3.5 h-3.5" /> Open {node.label}
          </a>
        </div>
      )}
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────
export default function KnowledgeGraph() {
  const svgRef       = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simRef       = useRef<d3.Simulation<GraphNode, GraphEdge> | null>(null);

  const nodeGroupRef  = useRef<d3.Selection<SVGGElement,       GraphNode, SVGGElement, unknown> | null>(null);
  const coreCircleRef = useRef<d3.Selection<SVGCircleElement,  GraphNode, SVGGElement, unknown> | null>(null);
  const haloCircleRef = useRef<d3.Selection<SVGCircleElement,  GraphNode, SVGGElement, unknown> | null>(null);
  const ringCircleRef = useRef<d3.Selection<SVGCircleElement,  GraphNode, SVGGElement, unknown> | null>(null);
  const linesRef      = useRef<d3.Selection<SVGLineElement,    GraphEdge, SVGGElement, unknown> | null>(null);
  const labelsRef     = useRef<d3.Selection<SVGTextElement,    GraphEdge, SVGGElement, unknown> | null>(null);

  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [dims, setDims]                 = useState({ w: 1200, h: 780 });
  const [ready, setReady]               = useState(false);

  // ── Live data ──────────────────────────────────────────────────────────────
  const { data: allProjects = [] } = useQuery<any[]>({
    queryKey: ["kg-projects"],
    queryFn: () => fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() }).then(r => r.json()),
    staleTime: 60000,
  });
  const activeProjectId = (allProjects as any[])[0]?.id ?? null;

  const { data: ncrEvents    = [] } = useQuery<any[]>({ queryKey: [`kg-ncr-events`,    activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/ncr-events`,      { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });
  const { data: doseSummary       } = useQuery<any>({  queryKey: [`kg-dose-summary`,   activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/dose-summary`,     { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });
  const { data: doseRecords  = [] } = useQuery<any[]>({ queryKey: [`kg-dose-records`,  activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/dose-records`,     { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });
  const { data: photos       = [] } = useQuery<any[]>({ queryKey: [`kg-photos`,        activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/photos`,           { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });
  const { data: measurements = [] } = useQuery<any[]>({ queryKey: [`kg-measurements`,  activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/measurements`,     { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });
  const { data: surveys      = [] } = useQuery<any[]>({ queryKey: [`kg-surveys`,       activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/marssim/surveys`, { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });
  const { data: claims       = [] } = useQuery<any[]>({ queryKey: [`kg-claims`,        activeProjectId], queryFn: () => fetch(`${API_BASE}/api/projects/${activeProjectId}/claims`,           { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!activeProjectId });

  const liveData = {
    ncrCount:        ncrEvents.length,
    ncrOpen:         ncrEvents.filter((e: any) => e.status === "open").length,
    ncrAck:          ncrEvents.filter((e: any) => e.status === "acknowledged").length,
    ncrResolved:     ncrEvents.filter((e: any) => e.status === "resolved").length,
    ncrWaived:       ncrEvents.filter((e: any) => e.status === "waived").length,
    collectiveDose:  doseSummary?.collectiveDoseMrem ?? 0,
    workerCount:     doseSummary?.workerCount ?? 0,
    measurementCount: measurements.length,
    claimCount:      claims.length,
    photoCount:      photos.length,
    unitCount:       surveys.reduce((s: number, sv: any) => s + (sv.totalSurveyUnits ?? 0), 0),
    doseByWorker: (() => {
      const map: Record<string, number> = {};
      (doseRecords as any[]).forEach((r: any) => {
        map[r.workerName ?? "Unknown"] = (map[r.workerName] ?? 0) + Number(r.effectiveDoseMrem ?? 0);
      });
      return Object.entries(map).slice(0, 6).map(([worker, dose]) => ({ worker: worker.split(" ")[0], dose: +dose.toFixed(2) }));
    })(),
    c1Actual: measurements.filter((m: any) => m.classification === "class_1").length,
    c2Actual: measurements.filter((m: any) => m.classification === "class_2").length,
    c3Actual: measurements.filter((m: any) => m.classification === "class_3").length,
    measurementHistory: ["Mon","Tue","Wed","Thu","Fri"].map((day, i) => ({
      day,
      scans:  Math.max(0, measurements.filter((m: any) => m.measurementType === "scan").length  - (4 - i) * 3),
      smears: Math.max(0, measurements.filter((m: any) => m.measurementType === "smear").length - (4 - i)),
    })),
  };

  const nodeMetrics: Partial<Record<NodeId, string>> = {
    hub:         "KUMC Smith-East",
    termination: "Project endpoint",
    ics:         "4 floors mapped",
    remediation: "Active decon",
    waste:       "10 CFR 61",
    regulatory:  "NUREG-1575",
    isotopes:    "C-14 · H-3",
    xer:         "5 phases",
    alara:       `${liveData.collectiveDose.toFixed(1)} mr`,
    boq:         `${liveData.claimCount} claims`,
    ncr:         liveData.ncrCount ? `${liveData.ncrCount} events` : "0 events",
    buildings:   "4 floors",
    units:       `${liveData.unitCount} units`,
    instruments: "MDC < DCGL÷3",
    background:  "BRA readings",
    measurements:`${liveData.measurementCount} readings`,
    stats:       "WRS + Sign",
    documents:   `${liveData.photoCount} photos`,
    vendors:     "supply chain",
  };

  // ── Build graph ────────────────────────────────────────────────────────────
  const buildGraph = useCallback(() => {
    const svg = d3.select(svgRef.current!);
    svg.selectAll("*").remove();
    const { w, h } = dims;
    const root = svg.append("g").attr("class", "root");

    svg.call(
      d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.2, 3.5])
        .on("zoom", ev => root.attr("transform", ev.transform))
    );

    // Defs: glows + arrows
    const defs = svg.append("defs");
    NODES.forEach(n => {
      const g = defs.append("radialGradient")
        .attr("id", `glow-${n.id}`).attr("cx","50%").attr("cy","50%").attr("r","50%");
      g.append("stop").attr("offset","0%").attr("stop-color", n.color).attr("stop-opacity","0.65");
      g.append("stop").attr("offset","100%").attr("stop-color", n.color).attr("stop-opacity","0");
    });
    [
      { id: "arrow-dim",  color: "#ffffff18" },
      { id: "arrow-gold", color: C.gold      },
      { id: "arrow-teal", color: C.teal      },
    ].forEach(({ id, color }) => {
      defs.append("marker").attr("id", id)
        .attr("viewBox","0 -5 10 10").attr("refX",10).attr("refY",0)
        .attr("markerWidth",6).attr("markerHeight",6).attr("orient","auto")
        .append("path").attr("d","M0,-5L10,0L0,5").attr("fill", color);
    });

    const nodes: GraphNode[] = NODES.map(n => ({ ...n }));
    const edges: GraphEdge[] = EDGES.map(e => ({ ...e }));

    const sim = d3.forceSimulation<GraphNode>(nodes)
      .force("link", d3.forceLink<GraphNode, GraphEdge>(edges)
        .id(n => n.id)
        .distance(d => {
          const s = (d.source as GraphNode).id;
          const t = (d.target as GraphNode).id;
          const hubs = ["hub","termination","remediation","ics"];
          return (hubs.includes(s) || hubs.includes(t)) ? 220 : 170;
        })
        .strength(0.45))
      .force("charge", d3.forceManyBody().strength(-620))
      .force("center", d3.forceCenter(w / 2, h / 2))
      .force("collide", d3.forceCollide<GraphNode>(n => n.radius + 28));
    simRef.current = sim;

    // Halos
    const haloSel = root.append("g").attr("class","halos")
      .selectAll<SVGCircleElement, GraphNode>("circle")
      .data(nodes).enter().append("circle")
      .attr("r", n => n.radius + 24)
      .attr("fill", n => `url(#glow-${n.id})`)
      .attr("opacity", 0.45);
    haloCircleRef.current = haloSel;

    // Links
    const linkG = root.append("g").attr("class","links");
    const lineEls = linkG.selectAll<SVGLineElement, GraphEdge>("line")
      .data(edges).enter().append("line")
      .attr("stroke","#ffffff12")
      .attr("stroke-width", 0.9)
      .attr("stroke-dasharray", d => d.dashed ? "5 4" : "none")
      .attr("marker-end","url(#arrow-dim)");
    linesRef.current = lineEls;

    const labelEls = linkG.selectAll<SVGTextElement, GraphEdge>("text")
      .data(edges).enter().append("text")
      .attr("fill","#00000000")
      .attr("font-size", 9)
      .attr("font-family","monospace")
      .attr("text-anchor","middle")
      .attr("dominant-baseline","middle")
      .attr("pointer-events","none")
      .text(d => d.label);
    labelsRef.current = labelEls;

    // Nodes
    const nodeG = root.append("g").attr("class","nodes")
      .selectAll<SVGGElement, GraphNode>("g")
      .data(nodes).enter().append("g")
      .style("cursor","pointer")
      .call(
        d3.drag<SVGGElement, GraphNode>()
          .on("start", (ev, d) => { if (!ev.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
          .on("drag",  (ev, d) => { d.fx = ev.x; d.fy = ev.y; })
          .on("end",   (ev, d) => { if (!ev.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
      )
      .on("click", (_, d) => setSelectedNode(prev => prev?.id === d.id ? null : d));
    nodeGroupRef.current = nodeG;

    const ringSel = nodeG.append("circle")
      .attr("r", n => n.radius + 16).attr("fill","none")
      .attr("stroke", n => n.color).attr("stroke-width", 0.5).attr("opacity", 0.25);
    ringCircleRef.current = ringSel;

    const coreSel = nodeG.append("circle")
      .attr("r", n => n.radius)
      .attr("fill", n => `${n.color}15`)
      .attr("stroke", n => n.color)
      .attr("stroke-width", 1.5);
    coreCircleRef.current = coreSel;

    nodeG.append("circle").attr("r", 5).attr("fill", n => n.color);

    nodeG.append("text")
      .attr("y", n => n.radius + 15).attr("text-anchor","middle")
      .attr("fill","#e8eaf0").attr("font-size", 11).attr("font-weight","600")
      .attr("font-family","'DM Sans', sans-serif").attr("pointer-events","none")
      .text(n => n.label);

    nodeG.append("text")
      .attr("y", n => n.radius + 26).attr("text-anchor","middle")
      .attr("fill", n => n.color).attr("font-size", 8).attr("font-family","monospace")
      .attr("pointer-events","none")
      .text(n => nodeMetrics[n.id as NodeId] ?? "");

    sim.on("tick", () => {
      haloSel.attr("cx", n => n.x!).attr("cy", n => n.y!);
      lineEls
        .attr("x1", d => (d.source as GraphNode).x!)
        .attr("y1", d => (d.source as GraphNode).y!)
        .attr("x2", d => {
          const tx = (d.target as GraphNode).x!, sx = (d.source as GraphNode).x!;
          const ty = (d.target as GraphNode).y!, sy = (d.source as GraphNode).y!;
          return tx - Math.cos(Math.atan2(ty - sy, tx - sx)) * ((d.target as GraphNode).radius + 2);
        })
        .attr("y2", d => {
          const tx = (d.target as GraphNode).x!, sx = (d.source as GraphNode).x!;
          const ty = (d.target as GraphNode).y!, sy = (d.source as GraphNode).y!;
          return ty - Math.sin(Math.atan2(ty - sy, tx - sx)) * ((d.target as GraphNode).radius + 2);
        });
      labelEls
        .attr("x", d => ((d.source as GraphNode).x! + (d.target as GraphNode).x!) / 2)
        .attr("y", d => ((d.source as GraphNode).y! + (d.target as GraphNode).y!) / 2 - 6);
      nodeG.attr("transform", n => `translate(${n.x},${n.y})`);
    });

    setReady(true);
  }, [dims]);

  // ── Focus transitions — no rebuild ─────────────────────────────────────────
  useEffect(() => {
    if (!nodeGroupRef.current || !linesRef.current || !labelsRef.current) return;
    const focusId = selectedNode?.id ?? null;

    if (!focusId) {
      nodeGroupRef.current.transition().duration(400).style("opacity", 1);
      coreCircleRef.current?.transition().duration(400).attr("r", n => n.radius).attr("stroke-width", 1.5).attr("fill", n => `${n.color}15`);
      ringCircleRef.current?.transition().duration(400).attr("opacity", 0.25).attr("r", n => n.radius + 16);
      haloCircleRef.current?.transition().duration(400).attr("opacity", 0.45).attr("r", n => n.radius + 24);
      linesRef.current.transition().duration(400).attr("stroke","#ffffff12").attr("stroke-width", 0.9).attr("marker-end","url(#arrow-dim)");
      labelsRef.current.transition().duration(300).attr("fill","#00000000").attr("font-size", 9);
      return;
    }

    const connectedIds = getConnectedIds(focusId);

    nodeGroupRef.current.transition().duration(400)
      .style("opacity", n => n.id === focusId ? 1 : connectedIds.has(n.id) ? 0.85 : 0.12);

    coreCircleRef.current?.transition().duration(400)
      .attr("r", n => n.id === focusId ? n.radius * 1.65 : n.radius)
      .attr("stroke-width", n => n.id === focusId ? 3 : connectedIds.has(n.id) ? 2 : 1)
      .attr("fill", n => n.id === focusId ? `${n.color}30` : connectedIds.has(n.id) ? `${n.color}20` : `${n.color}10`);

    ringCircleRef.current?.transition().duration(400)
      .attr("opacity", n => n.id === focusId ? 0.7 : connectedIds.has(n.id) ? 0.35 : 0.08)
      .attr("r", n => n.id === focusId ? n.radius * 1.65 + 20 : n.radius + 16);

    haloCircleRef.current?.transition().duration(400)
      .attr("opacity", n => n.id === focusId ? 0.8 : connectedIds.has(n.id) ? 0.4 : 0.04)
      .attr("r", n => n.id === focusId ? n.radius * 1.65 + 36 : n.radius + 24);

    linesRef.current.transition().duration(400)
      .attr("stroke", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        if (sId === focusId) return C.gold;
        if (tId === focusId) return C.teal;
        return "#ffffff04";
      })
      .attr("stroke-width", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        return (sId === focusId || tId === focusId) ? 1.8 : 0.4;
      })
      .attr("marker-end", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        if (sId === focusId) return "url(#arrow-gold)";
        if (tId === focusId) return "url(#arrow-teal)";
        return "url(#arrow-dim)";
      });

    labelsRef.current.transition().duration(400)
      .attr("fill", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        if (sId === focusId) return `${C.gold}dd`;
        if (tId === focusId) return `${C.teal}bb`;
        return "#00000000";
      })
      .attr("font-size", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        return (sId === focusId || tId === focusId) ? 9.5 : 0;
      });
  }, [selectedNode]);

  // ── Resize observer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.max(width, 600), h: Math.max(height, 500) });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    buildGraph();
    return () => { simRef.current?.stop(); };
  }, [dims]);

  const restart = useCallback(() => {
    setSelectedNode(null);
    setReady(false);
    setTimeout(() => buildGraph(), 50);
  }, [buildGraph]);

  // ── Pipeline phase legend data ─────────────────────────────────────────────
  const phases = [
    { label: "Phase 0 · Regulatory",      color: C.lavender },
    { label: "Phase 1 · Characterisation", color: C.amber    },
    { label: "Phase 2 · Remediation",      color: C.crimson  },
    { label: "Phase 2 · Waste",            color: C.clay     },
    { label: "Phase 3 · FSS Prep",         color: C.fuchsia  },
    { label: "Phase 4 · FSS Execution",    color: C.blue     },
    { label: "Phase 4 · Statistics",       color: C.goldenAmb},
    { label: "Phase 5 · Closure",          color: C.emerald  },
  ];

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
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">
              KUMC Smith-East Lab · {NODES.length} domains · {EDGES.length} connections · End-to-end D&D pipeline
              {selectedNode ? ` · Focused: ${selectedNode.label}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-4 px-4 py-2 rounded-xl bg-white/5 border border-white/10">
            {[
              { label: "Readings", value: liveData.measurementCount, color: C.blue   },
              { label: "NCR Open", value: liveData.ncrOpen,          color: C.red    },
              { label: "Dose",     value: `${liveData.collectiveDose.toFixed(1)} mr`, color: C.purple },
              { label: "Workers",  value: liveData.workerCount,      color: C.cyan   },
            ].map(s => (
              <div key={s.label} className="text-center">
                <p className="text-sm font-display font-black" style={{ color: s.color }}>{s.value}</p>
                <p className="text-[9px] font-mono text-muted-foreground uppercase">{s.label}</p>
              </div>
            ))}
          </div>
          {selectedNode && (
            <button onClick={() => setSelectedNode(null)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all"
              style={{ borderColor: `${selectedNode.color}40`, color: selectedNode.color }}>
              <X className="w-3 h-3" /> Deselect
            </button>
          )}
          <button onClick={restart}
            className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/5 transition-all">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div ref={containerRef} className="flex-1 relative overflow-hidden">
        <svg ref={svgRef} width="100%" height="100%" />

        {/* Pipeline phase legend */}
        <div className="absolute bottom-4 left-4 bg-[#0a0f1c]/90 border border-white/10 rounded-xl px-4 py-3 backdrop-blur-sm pointer-events-none">
          <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">
            D&D Pipeline Phases
          </p>
          <div className="space-y-1.5">
            {phases.map(p => (
              <div key={p.label} className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />
                <span className="text-[10px] text-muted-foreground">{p.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Edge type legend */}
        <div className="absolute bottom-4 right-4 bg-[#0a0f1c]/90 border border-white/10 rounded-xl px-4 py-3 backdrop-blur-sm pointer-events-none">
          <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">Connection Types</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-px" style={{ background: C.gold }} />
              <span className="text-[10px] text-muted-foreground">Outbound from selected</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-px" style={{ background: C.teal }} />
              <span className="text-[10px] text-muted-foreground">Inbound to selected</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-px bg-white/25" />
              <span className="text-[10px] text-muted-foreground">Direct dependency</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-8 border-t border-dashed border-white/25" />
              <span className="text-[10px] text-muted-foreground">Indirect / derived</span>
            </div>
          </div>
        </div>

        {/* Stats pill */}
        <div className="absolute top-4 left-4 bg-[#0a0f1c]/90 border border-white/10 rounded-xl px-4 py-2 backdrop-blur-sm pointer-events-none">
          <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider">
            {NODES.length} nodes · {EDGES.length} edges
          </p>
        </div>

        {/* Hint */}
        {!selectedNode && ready && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none">
            <p className="text-[10px] font-mono text-muted-foreground/35 tracking-widest">
              Click any node to focus its pipeline connections · Drag · Scroll to zoom
            </p>
          </div>
        )}

        {/* Focus breadcrumb */}
        {selectedNode && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full backdrop-blur-sm"
              style={{ background: `${selectedNode.color}15`, border: `1px solid ${selectedNode.color}40` }}>
              <div className="w-2 h-2 rounded-full" style={{ background: selectedNode.color }} />
              <span className="text-xs font-mono" style={{ color: selectedNode.color }}>{selectedNode.label}</span>
              <span className="text-[10px] text-muted-foreground">· {getConnectedIds(selectedNode.id).size} connections</span>
              <span className="text-[10px] font-mono" style={{ color: C.gold }}>→ outbound</span>
              <span className="text-[10px] font-mono" style={{ color: C.teal }}>← inbound</span>
            </div>
          </div>
        )}
      </div>

      {selectedNode && (
        <NodeDetailPanel node={selectedNode} liveData={liveData} onClose={() => setSelectedNode(null)} />
      )}
    </div>
  );
}
