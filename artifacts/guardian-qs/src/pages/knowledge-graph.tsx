/**
 * Knowledge Graph — Fractal Nuclear D&D Intelligence Universe
 *
 * Five drillable levels:
 *   Universe  — 19-node D&D process pipeline (force-directed)
 *   Site      — Elk Creek Aux Building floors in orbital formation
 *   Floor     — Rooms/areas on a given floor
 *   Room      — Individual survey measurement nodes (live data)
 *   Documents — Document intelligence constellation
 *
 * Each level transition fades out → re-initialises D3 → fades in.
 * A starfield canvas lives behind every level for the "universe" feel.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "wouter";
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
  Gauge, MapPin, FlaskConical, CheckCircle2, ChevronRight,
  ZoomIn, Home, ArrowLeft, Layers, Radiation,
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = getApiBase();

// ── Colour palette ───────────────────────────────────────────────────────────
const C = {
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
  amber:      "#f97316",
  crimson:    "#dc2626",
  clay:       "#b45309",
  fuchsia:    "#d946ef",
  sky:        "#0ea5e9",
  goldenAmb:  "#f59e0b",
  emerald:    "#16a34a",
};

// ── Universe node / edge types ───────────────────────────────────────────────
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
  drillTarget?: LevelKind;
}

interface GraphEdge extends d3.SimulationLinkDatum<GraphNode> {
  source: NodeId | GraphNode;
  target: NodeId | GraphNode;
  label: string;
  dashed?: boolean;
}

// ── Fractal level types ──────────────────────────────────────────────────────
type LevelKind =
  | "universe"
  | "site"
  | "floor-1" | "floor-2" | "floor-3" | "floor-4"
  | "room-2013" | "room-2011" | "room-2010"
  | "documents";

interface DrillEntry {
  kind: LevelKind;
  label: string;
}

interface FractalNode extends d3.SimulationNodeDatum {
  id: string;
  label: string;
  sublabel?: string;
  color: string;
  radius: number;
  isHub?: boolean;
  drillTarget?: LevelKind;
  link?: string;
  badge?: string;
  badgeColor?: string;
  value?: number;
  dcglPct?: number;
}

interface FractalEdge {
  source: string;
  target: string;
  dashed?: boolean;
}

// ── Universe nodes ────────────────────────────────────────────────────────────
const NODES: GraphNode[] = [
  { id: "hub",         label: "Project Hub",        color: C.gold,      icon: HardHat,      radius: 38, description: "WCOC Elk Creek Generating Station · 1,200 MWe PWR · ~520 acres · 5 major structures · C-14, H-3, Co-60, Cs-137 decommissioning — central project authority", path: "/projects/1", drillTarget: "site" },
  { id: "termination", label: "Licence Termination",color: C.emerald,   icon: CheckCircle2, radius: 34, description: "NRC Licence Termination · Final Status Survey approved · Site released for unrestricted/restricted use per 10 CFR 20 Subpart E · End goal of the entire project", path: "/legal" },
  { id: "remediation", label: "Remediation",         color: C.crimson,   icon: Wrench,       radius: 32, description: "Active D&D decontamination · Surface decon, media removal, structural demolition · ALARA work planning · Largest operational phase · Drives waste generation and dose exposure" },
  { id: "ics",         label: "Characterisation",   color: C.amber,     icon: Search,       radius: 28, description: "Initial Characterisation Survey (ICS) · Baseline radiological mapping by floor/zone · Identifies C-14/H-3 hotspots · Defines MARSSIM Class 1/2/3 boundaries per NUREG-1575 §5" },
  { id: "regulatory",  label: "Regulatory",          color: C.lavender,  icon: Scale,        radius: 24, description: "NRC NUREG-1575 MARSSIM · KDHE / Kansas Agreement State · 10 CFR 20 dose limits · 10 CFR 61 waste classification · Licence termination framework", path: "/legal" },
  { id: "isotopes",    label: "Isotopes / DCGL",    color: C.lgreen,    icon: Atom,         radius: 24, description: "C-14 DCGL_W = 18,000 dpm/100cm² · H-3 DCGL_W = 350,000 dpm/100cm² · DCGL_EMC = 1.8× DCGL_W · EMC individual-point compliance matrix", path: "/projects/1/measurements" },
  { id: "waste",       label: "Waste Management",   color: C.clay,      icon: Archive,      radius: 28, description: "Radioactive waste characterisation · 10 CFR 61 Class A/B/C/VLLW classification · Waste manifests & chain-of-custody · DOT 49 CFR 173 transport · Licensed LLW disposal facility" },
  { id: "xer",         label: "XER Schedule",       color: C.teal,      icon: Activity,     radius: 28, description: "P6/Primavera XER schedule · Activities, floats, sub-schedules, critical path & look-ahead · NCR delays feed back in", path: "/projects/1" },
  { id: "alara",       label: "ALARA Workers",      color: C.purple,    icon: Zap,          radius: 26, description: "Worker dose tracking per NRC 10 CFR 20.1201 · Collective dose, annual limit progress · PPE and shielding factors · Dose burden feeds BOQ cost", path: "/projects/1/alara" },
  { id: "boq",         label: "BOQ & Claims",       color: C.green,     icon: FileText,     radius: 26, description: "Bill of Quantities · Measurement items · Progress claims tied to schedule milestones · Funds remediation and waste disposal", path: "/projects/1/claims" },
  { id: "ncr",         label: "NCR Events",         color: C.red,       icon: AlertTriangle,radius: 26, description: "Non-Conformance Reports auto-triggered on DCGL breach or decon anomaly · Acknowledge → Resolve → Waive · Delays feed back into schedule", path: "/projects/1/marssim" },
  { id: "buildings",   label: "Site Map",           color: C.lblue,     icon: Building2,    radius: 24, description: "Elk Creek Aux Building 4-floor site map · Floor → Survey Unit → Measurement drill-down · Background Reference Area (BRA) designation", path: "/projects/1/marssim", drillTarget: "site" },
  { id: "units",       label: "Survey Units",       color: C.orange,    icon: ClipboardList,radius: 30, description: "MARSSIM Class 1/2/3 survey units · N_min from NUREG-1575 Appendix B · WRS & Sign test readiness per unit · Classification driven by ICS", path: "/projects/1/marssim" },
  { id: "instruments", label: "Instruments / MDC",  color: C.fuchsia,   icon: Gauge,        radius: 22, description: "Survey instrument management · MDC must be ≤ DCGL_W ÷ 3 per MARSSIM §6.5 · Calibration records, detector efficiency, background subtraction" },
  { id: "background",  label: "Reference Area",     color: C.sky,       icon: MapPin,       radius: 22, description: "MARSSIM Background Reference Area (BRA) · Undisturbed area matching site geology/materials · Reference measurements provide the statistical baseline for WRS & Sign tests" },
  { id: "measurements",label: "Measurements",       color: C.blue,      icon: BarChart3,    radius: 30, description: "Direct scans & smear readings · Net activity vs DCGL_W & DCGL_EMC · Calibrated instruments only · Populates FSS report and statistical tests", path: "/projects/1/measurements" },
  { id: "stats",       label: "WRS + Sign Test",    color: C.goldenAmb, icon: FlaskConical, radius: 26, description: "Statistical clearance gate · WRS tests whether mean contamination exceeds background + DCGL_W · Sign Test tests median · Both must pass per NUREG-1575 §8.4 before unit is cleared" },
  { id: "documents",   label: "Documents",          color: C.yellow,    icon: FileText,     radius: 24, description: "Intelligence engine · FSS reports, as-built drawings, NRC submittals · Document lineage graph · Measurement data & statistical results roll up here", path: "/documents", drillTarget: "documents" },
  { id: "vendors",     label: "Supply Chain",       color: C.cyan,      icon: Package,      radius: 24, description: "Vendor & sub-contractor management · Disposal facility as vendor · Supply chain milestones tied to XER float" },
];

const EDGES: GraphEdge[] = [
  { source: "regulatory",   target: "ics",          label: "NUREG-1575 mandates",    dashed: true  },
  { source: "regulatory",   target: "instruments",  label: "MDC < DCGL_W÷3",        dashed: false },
  { source: "regulatory",   target: "termination",  label: "NRC licence review",     dashed: false },
  { source: "hub",          target: "ics",          label: "initiates ICS",          dashed: false },
  { source: "hub",          target: "xer",          label: "drives timeline",        dashed: false },
  { source: "hub",          target: "boq",          label: "scopes cost",            dashed: false },
  { source: "hub",          target: "regulatory",   label: "governed by",            dashed: true  },
  { source: "hub",          target: "documents",    label: "produces submittals",    dashed: true  },
  { source: "hub",          target: "termination",  label: "project goal",           dashed: true  },
  { source: "ics",          target: "isotopes",     label: "identifies radionuclides",dashed: false },
  { source: "ics",          target: "buildings",    label: "maps contamination",     dashed: false },
  { source: "ics",          target: "units",        label: "assigns classes 1/2/3",  dashed: false },
  { source: "ics",          target: "remediation",  label: "scopes decon work",      dashed: false },
  { source: "xer",          target: "remediation",  label: "schedules decon",        dashed: false },
  { source: "xer",          target: "vendors",      label: "procurement float",      dashed: true  },
  { source: "xer",          target: "boq",          label: "milestone → claim",      dashed: true  },
  { source: "boq",          target: "remediation",  label: "funds decon",            dashed: true  },
  { source: "remediation",  target: "waste",        label: "generates waste",        dashed: false },
  { source: "remediation",  target: "alara",        label: "work dose exposure",     dashed: false },
  { source: "remediation",  target: "ncr",          label: "decon anomaly",          dashed: true  },
  { source: "waste",        target: "boq",          label: "disposal cost",          dashed: false },
  { source: "waste",        target: "vendors",      label: "disposal facility",      dashed: false },
  { source: "waste",        target: "regulatory",   label: "10 CFR 61 compliance",   dashed: false },
  { source: "waste",        target: "xer",          label: "shipment milestone",     dashed: true  },
  { source: "hub",          target: "buildings",    label: "site map",               dashed: false },
  { source: "buildings",    target: "units",        label: "floor mapping",          dashed: true  },
  { source: "buildings",    target: "background",   label: "BRA designation",        dashed: true  },
  { source: "buildings",    target: "measurements", label: "location tag",           dashed: true  },
  { source: "isotopes",     target: "units",        label: "N_min per isotope",      dashed: true  },
  { source: "isotopes",     target: "instruments",  label: "sets MDC target",        dashed: true  },
  { source: "isotopes",     target: "regulatory",   label: "DCGL basis",             dashed: false },
  { source: "units",        target: "isotopes",     label: "DCGL per isotope",       dashed: false },
  { source: "instruments",  target: "measurements", label: "enables valid readings", dashed: false },
  { source: "units",        target: "measurements", label: "generates readings",     dashed: false },
  { source: "units",        target: "stats",        label: "WRS + Sign test",        dashed: false },
  { source: "measurements", target: "ncr",          label: "breach → auto-NCR",      dashed: false },
  { source: "measurements", target: "alara",        label: "dose rate × time",       dashed: false },
  { source: "measurements", target: "isotopes",     label: "net vs DCGL",            dashed: true  },
  { source: "measurements", target: "stats",        label: "readings vs BRA",        dashed: false },
  { source: "measurements", target: "documents",    label: "readings → FSS",         dashed: true  },
  { source: "background",   target: "stats",        label: "reference readings",     dashed: false },
  { source: "ncr",          target: "boq",          label: "rework impact",          dashed: true  },
  { source: "ncr",          target: "regulatory",   label: "incident report",        dashed: true  },
  { source: "ncr",          target: "xer",          label: "NCR delays schedule",    dashed: true  },
  { source: "alara",        target: "regulatory",   label: "10 CFR 20 limit",        dashed: false },
  { source: "alara",        target: "vendors",      label: "contractor dose",        dashed: true  },
  { source: "alara",        target: "boq",          label: "dose burden → cost",     dashed: true  },
  { source: "boq",          target: "vendors",      label: "supply chain cost",      dashed: false },
  { source: "stats",        target: "ncr",          label: "test failure → NCR",     dashed: true  },
  { source: "stats",        target: "documents",    label: "results → FSS report",   dashed: false },
  { source: "stats",        target: "termination",  label: "clearance achieved",     dashed: false },
  { source: "documents",    target: "regulatory",   label: "NRC submittal",          dashed: false },
  { source: "documents",    target: "units",        label: "FSS reports",            dashed: true  },
  { source: "documents",    target: "termination",  label: "FSS report → NRC",       dashed: false },
];

// ── Fractal level data ────────────────────────────────────────────────────────

const SITE_NODES: FractalNode[] = [
  { id: "site-hub",  label: "Elk Creek Station",  sublabel: "1,200 MWe PWR · ~520 acres", color: C.gold,    radius: 44, isHub: true },
  { id: "fl-1",      label: "Level 1",         sublabel: "Service · 8,150 sqft",   color: C.green,   radius: 28, drillTarget: "floor-1",  badge: "Class 2", badgeColor: C.yellow },
  { id: "fl-2",      label: "Level 2",         sublabel: "HOT Labs · 9,200 sqft",  color: C.crimson, radius: 36, drillTarget: "floor-2",  badge: "Class 1 ⚠", badgeColor: C.red },
  { id: "fl-3",      label: "Level 3",         sublabel: "Lab Support · 7,800 sqft",color: C.orange, radius: 30, drillTarget: "floor-3",  badge: "Class 1", badgeColor: C.orange },
  { id: "fl-4",      label: "Level 4",         sublabel: "Admin · 7,450 sqft",     color: C.lblue,   radius: 24, drillTarget: "floor-4",  badge: "Class 3", badgeColor: C.green },
];
const SITE_EDGES: FractalEdge[] = [
  { source: "site-hub", target: "fl-1" },
  { source: "site-hub", target: "fl-2" },
  { source: "site-hub", target: "fl-3" },
  { source: "site-hub", target: "fl-4" },
];

const FLOOR_1_NODES: FractalNode[] = [
  { id: "f1-hub",  label: "Level 1",         sublabel: "Service & Support",           color: C.green,    radius: 38, isHub: true },
  { id: "f1-r010", label: "1010 Mechanical", sublabel: "Class 2 · 580 sqft",          color: C.yellow,   radius: 24 },
  { id: "f1-r011", label: "1011 Electrical", sublabel: "Class 3 · 320 sqft",          color: C.green,    radius: 20 },
  { id: "f1-r012", label: "1012 HVAC",       sublabel: "Class 3 · 410 sqft",          color: C.green,    radius: 20 },
  { id: "f1-r013", label: "1013 Receiving",  sublabel: "Class 2 · 480 sqft",          color: C.yellow,   radius: 22 },
  { id: "f1-r014", label: "1014 Corridor",   sublabel: "Class 3 · 890 sqft",          color: C.lgreen,   radius: 18 },
  { id: "f1-r015", label: "1015 Storage",    sublabel: "Class 2 · 360 sqft",          color: C.teal,     radius: 22 },
  { id: "f1-bra",  label: "BRA Zone",        sublabel: "Background Ref. Area",        color: C.sky,      radius: 24, link: `${BASE_URL}/projects/1/marssim`, badge: "Undisturbed", badgeColor: C.sky },
];
const FLOOR_1_EDGES: FractalEdge[] = FLOOR_1_NODES.filter(n => !n.isHub).map(n => ({ source: "f1-hub", target: n.id }));

const FLOOR_2_NODES: FractalNode[] = [
  { id: "f2-hub",  label: "Level 2",         sublabel: "HOT Labs · C-14 + H-3",      color: C.crimson,  radius: 40, isHub: true },
  { id: "f2-2013", label: "2013 Cell",       sublabel: "C-14+H-3 · 450 sqft · HOT",  color: C.crimson,  radius: 34, drillTarget: "room-2013", badge: "EXCEEDS EMC", badgeColor: C.crimson },
  { id: "f2-2011", label: "2011 Lab",        sublabel: "C-14 · 380 sqft · Elevated",  color: C.orange,   radius: 28, drillTarget: "room-2011", badge: "EXCEEDS DCGL", badgeColor: C.red },
  { id: "f2-2010", label: "2010 Hood Room",  sublabel: "H-3 · 220 sqft · Moderate",   color: C.amber,    radius: 26, drillTarget: "room-2010", badge: "ELEVATED", badgeColor: C.orange },
  { id: "f2-2009", label: "2009 Corridor",   sublabel: "Class 2 · 480 sqft · Low",    color: C.yellow,   radius: 20 },
  { id: "f2-2008", label: "2008 Equip Rm",   sublabel: "Class 2 · 310 sqft · Low",    color: C.teal,     radius: 20 },
  { id: "f2-2007", label: "2007 Restroom",   sublabel: "Class 3 · 120 sqft",          color: C.lgreen,   radius: 18 },
  { id: "f2-2006", label: "2006 Storage",    sublabel: "Class 3 · 260 sqft",          color: C.lblue,    radius: 18 },
];
const FLOOR_2_EDGES: FractalEdge[] = FLOOR_2_NODES.filter(n => !n.isHub).map(n => ({ source: "f2-hub", target: n.id }));

const FLOOR_3_NODES: FractalNode[] = [
  { id: "f3-hub",  label: "Level 3",         sublabel: "Lab Support · Class 1",       color: C.orange,   radius: 38, isHub: true },
  { id: "f3-3001", label: "3001 Research A", sublabel: "Class 1 · C-14 · 520 sqft",   color: C.orange,   radius: 28, badge: "ELEVATED", badgeColor: C.orange },
  { id: "f3-3002", label: "3002 Research B", sublabel: "Class 1 · H-3 · 480 sqft",    color: C.amber,    radius: 26, badge: "MODERATE", badgeColor: C.amber },
  { id: "f3-3003", label: "3003 Cold Lab",   sublabel: "Class 2 · 350 sqft",          color: C.yellow,   radius: 22 },
  { id: "f3-3004", label: "3004 Instruments",sublabel: "Class 2 · 280 sqft",          color: C.teal,     radius: 22 },
  { id: "f3-3005", label: "3005 Corridor",   sublabel: "Class 3 · 740 sqft",          color: C.lgreen,   radius: 18 },
  { id: "f3-3006", label: "3006 Staging",    sublabel: "Class 2 · 310 sqft",          color: C.yellow,   radius: 22 },
];
const FLOOR_3_EDGES: FractalEdge[] = FLOOR_3_NODES.filter(n => !n.isHub).map(n => ({ source: "f3-hub", target: n.id }));

const FLOOR_4_NODES: FractalNode[] = [
  { id: "f4-hub",  label: "Level 4",         sublabel: "Admin & Archive",             color: C.lblue,    radius: 34, isHub: true },
  { id: "f4-4001", label: "4001 Director",   sublabel: "Class 3 · 280 sqft",          color: C.green,    radius: 20 },
  { id: "f4-4002", label: "4002 Conference", sublabel: "Class 3 · 360 sqft",          color: C.lgreen,   radius: 20 },
  { id: "f4-4003", label: "4003 Server Room",sublabel: "Class 3 · 210 sqft",          color: C.blue,     radius: 22 },
  { id: "f4-4004", label: "4004 Archive",    sublabel: "Class 2 · 440 sqft",          color: C.teal,     radius: 26, badge: "MODERATE", badgeColor: C.teal },
  { id: "f4-4005", label: "4005 Break Room", sublabel: "Class 3 · 180 sqft",          color: C.lgreen,   radius: 18 },
];
const FLOOR_4_EDGES: FractalEdge[] = FLOOR_4_NODES.filter(n => !n.isHub).map(n => ({ source: "f4-hub", target: n.id }));

// Measurement nodes sized by % of DCGL_W. C-14 DCGL_W = 5000 dpm, H-3 DCGL_W = 15000 dpm
function dcglColor(pct: number): string {
  if (pct >= 300) return C.crimson;
  if (pct >= 100) return C.red;
  if (pct >= 60)  return C.orange;
  if (pct >= 30)  return C.amber;
  if (pct >= 10)  return C.yellow;
  return C.lgreen;
}
function dcglBadge(pct: number): string {
  if (pct >= 300) return "EXCEEDS EMC";
  if (pct >= 100) return "EXCEEDS DCGL";
  if (pct >= 60)  return "ELEVATED";
  if (pct >= 30)  return "MODERATE";
  return "ACCEPTABLE";
}

const ROOM_2013_NODES: FractalNode[] = (() => {
  const pts: Array<{ id: string; label: string; sublabel: string; dpm: number; limit: number }> = [
    { id: "m-Aa1", label: "Grid A-a-1", sublabel: "Floor · C-14",   dpm: 18400, limit: 5000  },
    { id: "m-Aa2", label: "Grid A-a-2", sublabel: "Floor · C-14",   dpm: 22100, limit: 5000  },
    { id: "m-Ab1", label: "Grid A-b-1", sublabel: "Wall-N · C-14",  dpm: 14800, limit: 5000  },
    { id: "m-Ba1", label: "Grid B-a-1", sublabel: "Floor · C-14",   dpm:  9200, limit: 5000  },
    { id: "m-Bb1", label: "Grid B-b-1", sublabel: "Ceiling · C-14", dpm:  3800, limit: 5000  },
    { id: "m-Bb2", label: "Grid B-b-2", sublabel: "Floor · C-14",   dpm:  7100, limit: 5000  },
    { id: "m-S1",  label: "Smear SU-A1",sublabel: "LSC · H-3",      dpm: 12400, limit: 15000 },
    { id: "m-S2",  label: "Smear SU-A2",sublabel: "LSC · H-3",      dpm:  8900, limit: 15000 },
    { id: "m-S3",  label: "Smear SU-B1",sublabel: "LSC · H-3",      dpm:  4200, limit: 15000 },
  ];
  return [
    { id: "r2013-hub", label: "2013 Cell", sublabel: "Class 1 · MARSSIM FSS", color: C.crimson, radius: 38, isHub: true },
    ...pts.map(p => {
      const pct = (p.dpm / p.limit) * 100;
      const r   = Math.max(14, Math.min(28, 14 + (pct / 300) * 14));
      return {
        id:         p.id,
        label:      p.label,
        sublabel:   `${p.sublabel} · ${p.dpm.toLocaleString()} dpm`,
        color:      dcglColor(pct),
        radius:     r,
        dcglPct:    pct,
        badge:      dcglBadge(pct),
        badgeColor: dcglColor(pct),
      } as FractalNode;
    }),
  ];
})();
const ROOM_2013_EDGES: FractalEdge[] = ROOM_2013_NODES.filter(n => !n.isHub).map(n => ({ source: "r2013-hub", target: n.id }));

const ROOM_2011_NODES: FractalNode[] = [
  { id: "r2011-hub", label: "2011 Lab",    sublabel: "Class 1 · C-14",          color: C.orange, radius: 36, isHub: true },
  { id: "r11-Aa1",   label: "Grid A-a-1", sublabel: "Bench · 6,800 dpm C-14",   color: dcglColor(136), radius: 20, badge: "ELEVATED", badgeColor: C.orange },
  { id: "r11-Aa2",   label: "Grid A-a-2", sublabel: "Floor · 5,400 dpm C-14",   color: dcglColor(108), radius: 20, badge: "EXCEEDS DCGL", badgeColor: C.red },
  { id: "r11-Ab1",   label: "Grid A-b-1", sublabel: "Wall · 3,900 dpm C-14",    color: dcglColor(78),  radius: 18, badge: "MODERATE", badgeColor: C.amber },
  { id: "r11-S1",    label: "Smear A1",   sublabel: "LSC · 4,100 dpm H-3",      color: dcglColor(27),  radius: 16, badge: "MODERATE", badgeColor: C.amber },
  { id: "r11-S2",    label: "Smear B1",   sublabel: "LSC · 1,800 dpm H-3",      color: dcglColor(12),  radius: 14, badge: "ACCEPTABLE", badgeColor: C.yellow },
];
const ROOM_2011_EDGES: FractalEdge[] = ROOM_2011_NODES.filter(n => !n.isHub).map(n => ({ source: "r2011-hub", target: n.id }));

const ROOM_2010_NODES: FractalNode[] = [
  { id: "r2010-hub", label: "2010 Hood Rm",sublabel: "Class 1 · H-3",           color: C.amber,  radius: 34, isHub: true },
  { id: "r10-Aa1",   label: "Grid A-a-1", sublabel: "Hood · 2,200 dpm C-14",    color: dcglColor(44),  radius: 18, badge: "MODERATE", badgeColor: C.amber },
  { id: "r10-S1",    label: "Smear A1",   sublabel: "LSC · 9,400 dpm H-3",      color: dcglColor(63),  radius: 20, badge: "ELEVATED", badgeColor: C.orange },
  { id: "r10-S2",    label: "Smear A2",   sublabel: "LSC · 6,100 dpm H-3",      color: dcglColor(41),  radius: 18, badge: "MODERATE", badgeColor: C.amber },
  { id: "r10-S3",    label: "Smear B1",   sublabel: "LSC · 2,800 dpm H-3",      color: dcglColor(19),  radius: 16, badge: "ACCEPTABLE", badgeColor: C.yellow },
];
const ROOM_2010_EDGES: FractalEdge[] = ROOM_2010_NODES.filter(n => !n.isHub).map(n => ({ source: "r2010-hub", target: n.id }));

const DOCUMENTS_NODES: FractalNode[] = [
  { id: "doc-hub",    label: "Documents",         sublabel: "Intelligence Engine",      color: C.yellow,  radius: 40, isHub: true },
  { id: "doc-fss",    label: "FSS Report",        sublabel: "Draft · Level 2 Priority", color: C.orange,  radius: 28, link: `${BASE_URL}/documents`, badge: "DRAFT", badgeColor: C.orange },
  { id: "doc-plan",   label: "MARSSIM Plan",      sublabel: "Survey Plan v2.1",          color: C.teal,    radius: 24, link: `${BASE_URL}/documents`, badge: "ACTIVE", badgeColor: C.teal },
  { id: "doc-ncr001", label: "NCR-001",           sublabel: "DCGL Breach · 2013 Cell",  color: C.crimson, radius: 22, link: `${BASE_URL}/projects/1/marssim`, badge: "OPEN", badgeColor: C.red },
  { id: "doc-wm001",  label: "Waste Manifest",    sublabel: "Class A · 14.2 ft³",       color: C.clay,    radius: 24, link: `${BASE_URL}/documents` },
  { id: "doc-nrc",    label: "NRC Submittal",     sublabel: "Draft · Pending Review",   color: C.emerald, radius: 26, link: `${BASE_URL}/legal`, badge: "PENDING", badgeColor: C.goldenAmb },
  { id: "doc-intel",  label: "Site Intelligence", sublabel: "Regulatory Context Brief",  color: C.purple,  radius: 22, link: `${BASE_URL}/site-intelligence` },
  { id: "doc-asbuilt",label: "As-Built Drawings", sublabel: "Rev 3 · 12 sheets",        color: C.lblue,   radius: 20, link: `${BASE_URL}/documents` },
];
const DOCUMENTS_EDGES: FractalEdge[] = DOCUMENTS_NODES.filter(n => !n.isHub).map(n => ({ source: "doc-hub", target: n.id }));

function getFractalLevel(stack: DrillEntry[]): { nodes: FractalNode[]; edges: FractalEdge[]; title: string } {
  if (stack.length === 0) return { nodes: SITE_NODES, edges: SITE_EDGES, title: "" };
  const top = stack[stack.length - 1];
  switch (top.kind) {
    case "site":       return { nodes: SITE_NODES,      edges: SITE_EDGES,      title: "Elk Creek Aux Building" };
    case "floor-1":    return { nodes: FLOOR_1_NODES,   edges: FLOOR_1_EDGES,   title: "Level 1 — Service" };
    case "floor-2":    return { nodes: FLOOR_2_NODES,   edges: FLOOR_2_EDGES,   title: "Level 2 — HOT Labs" };
    case "floor-3":    return { nodes: FLOOR_3_NODES,   edges: FLOOR_3_EDGES,   title: "Level 3 — Lab Support" };
    case "floor-4":    return { nodes: FLOOR_4_NODES,   edges: FLOOR_4_EDGES,   title: "Level 4 — Admin" };
    case "room-2013":  return { nodes: ROOM_2013_NODES, edges: ROOM_2013_EDGES, title: "2013 Cell — Measurements" };
    case "room-2011":  return { nodes: ROOM_2011_NODES, edges: ROOM_2011_EDGES, title: "2011 Lab — Measurements" };
    case "room-2010":  return { nodes: ROOM_2010_NODES, edges: ROOM_2010_EDGES, title: "2010 Hood Room" };
    case "documents":  return { nodes: DOCUMENTS_NODES, edges: DOCUMENTS_EDGES, title: "Document Intelligence" };
    default:           return { nodes: SITE_NODES,      edges: SITE_EDGES,      title: "Elk Creek Aux Building" };
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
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

// ── Chart / panel constants ───────────────────────────────────────────────────
const TEAL_C = "#00ffc8", GOLD_C = "#d4a843", ORANGE_C = "#FF6B00";
const CHART_STYLE = { background: "#0f1626", border: "1px solid #ffffff15", borderRadius: 8 };
const AXIS_TICK = { fill: "#888", fontSize: 10 };
const GRID = { strokeDasharray: "3 3", stroke: "#ffffff08" };

// ── Starfield ─────────────────────────────────────────────────────────────────
function Starfield({ w, h }: { w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || w === 0 || h === 0) return;
    canvas.width  = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;

    const stars = Array.from({ length: 220 }, () => ({
      x:     Math.random() * w,
      y:     Math.random() * h,
      r:     Math.random() * 1.3 + 0.15,
      phase: Math.random() * Math.PI * 2,
      speed: 0.004 + Math.random() * 0.012,
    }));

    // A few faint nebula blobs
    const nebulae = [
      { x: w * 0.15, y: h * 0.25, r: 180, color: "rgba(212,168,67,0.03)"  },
      { x: w * 0.80, y: h * 0.70, r: 140, color: "rgba(0,255,200,0.025)"  },
      { x: w * 0.55, y: h * 0.12, r: 100, color: "rgba(167,139,250,0.02)" },
    ];

    let frame = 0;
    let raf: number;

    function draw() {
      ctx.fillStyle = "#07111f";
      ctx.fillRect(0, 0, w, h);

      nebulae.forEach(n => {
        const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
        g.addColorStop(0, n.color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
      });

      stars.forEach(s => {
        const alpha = 0.1 + 0.65 * (0.5 + 0.5 * Math.sin(frame * s.speed + s.phase));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fill();
      });

      frame++;
      raf = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(raf);
  }, [w, h]);

  return (
    <canvas
      ref={ref}
      style={{ position: "absolute", inset: 0, width: w, height: h, zIndex: 0, pointerEvents: "none" }}
    />
  );
}

// ── Universe node detail panel ────────────────────────────────────────────────
function NodeDetailPanel({ node, liveData, onClose, onDrill }: {
  node: GraphNode;
  liveData: Record<string, any>;
  onClose: () => void;
  onDrill?: (target: LevelKind, label: string) => void;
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
      case "hub": return (
        <ResponsiveContainer width="100%" height={160}>
          <RadarChart data={[
            { domain: "Schedule", value: 68 },
            { domain: "Survey",   value: Math.min((liveData.unitCount ?? 0) * 10, 100) },
            { domain: "Dose",     value: Math.min((liveData.collectiveDose ?? 0) / 10, 100) },
            { domain: "NCR",      value: Math.max(100 - (liveData.ncrCount ?? 0) * 10, 0) },
            { domain: "Claims",   value: Math.min((liveData.claimCount ?? 0) * 10, 100) },
            { domain: "Docs",     value: 72 },
          ]}>
            <PolarGrid stroke="#ffffff10" /><PolarAngleAxis dataKey="domain" tick={{ fill: "#888", fontSize: 10 }} />
            <Radar dataKey="value" stroke={GOLD_C} fill={GOLD_C} fillOpacity={0.25} />
          </RadarChart>
        </ResponsiveContainer>
      );
      case "ics": return (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={[
            { floor: "L1", c14: 18400, h3: 42000 },
            { floor: "L2", c14: 7200,  h3: 19500 },
            { floor: "L3", c14: 3100,  h3: 8400  },
            { floor: "L4", c14: 680,   h3: 2100  },
          ]}>
            <CartesianGrid {...GRID} /><XAxis dataKey="floor" tick={AXIS_TICK} /><YAxis tick={AXIS_TICK} unit=" d" width={45} />
            <Tooltip contentStyle={CHART_STYLE} formatter={(v: any) => `${v.toLocaleString()} dpm`} />
            <Bar dataKey="c14" name="C-14 peak" fill={C.amber}  radius={[4,4,0,0]} />
            <Bar dataKey="h3"  name="H-3 peak"  fill={C.lgreen} radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      );
      case "remediation": return (
        <ResponsiveContainer width="100%" height={160}>
          <PieChart>
            <Pie data={[
              { name: "Planned",     value: 38, fill: "#ffffff20" },
              { name: "In Progress", value: 24, fill: C.crimson   },
              { name: "Verified",    value: 21, fill: C.amber     },
              { name: "Cleared",     value: 17, fill: C.emerald   },
            ]} dataKey="value" cx="50%" cy="50%" outerRadius={62} label={({ name, value }) => `${name} ${value}%`}>
              {["#ffffff20", C.crimson, C.amber, C.emerald].map((c, i) => <Cell key={i} fill={c} />)}
            </Pie>
            <Tooltip contentStyle={CHART_STYLE} />
          </PieChart>
        </ResponsiveContainer>
      );
      case "waste": return (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={[
            { class: "Class A",  vol: 14.2 },{ class: "Class B",  vol: 2.1  },
            { class: "Class C",  vol: 0.4  },{ class: "VLLW",     vol: 38.7 },
            { class: "Exempt",   vol: 22.0 },
          ]}>
            <CartesianGrid {...GRID} /><XAxis dataKey="class" tick={AXIS_TICK} /><YAxis tick={AXIS_TICK} unit=" ft³" />
            <Tooltip contentStyle={CHART_STYLE} />
            <Bar dataKey="vol" name="Volume (ft³)" fill={C.clay} radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      );
      case "measurements": return (
        <ResponsiveContainer width="100%" height={160}>
          <AreaChart data={liveData.measurementHistory ?? [
            { day: "Mon", scans: 12, smears: 4 },{ day: "Tue", scans: 18, smears: 6 },
            { day: "Wed", scans: 9,  smears: 3 },{ day: "Thu", scans: 22, smears: 8 },
            { day: "Fri", scans: 15, smears: 5 },
          ]}>
            <CartesianGrid {...GRID} /><XAxis dataKey="day" tick={AXIS_TICK} /><YAxis tick={AXIS_TICK} />
            <Tooltip contentStyle={CHART_STYLE} />
            <Area type="monotone" dataKey="scans"  stroke={TEAL_C}   fill={TEAL_C}   fillOpacity={0.2} />
            <Area type="monotone" dataKey="smears" stroke={ORANGE_C} fill={ORANGE_C} fillOpacity={0.2} />
          </AreaChart>
        </ResponsiveContainer>
      );
      case "alara": return (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={liveData.doseByWorker?.length ? liveData.doseByWorker : [{ worker: "No data", dose: 0 }]}>
            <CartesianGrid {...GRID} /><XAxis dataKey="worker" tick={AXIS_TICK} /><YAxis unit=" mr" tick={AXIS_TICK} />
            <Tooltip contentStyle={CHART_STYLE} />
            <Bar dataKey="dose" fill={C.purple} radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      );
      case "termination": return (
        <ResponsiveContainer width="100%" height={160}>
          <RadarChart data={[
            { criterion: "FSS Complete",   value: 85 },{ criterion: "Stats Clear",    value: 60 },
            { criterion: "Waste Disposed", value: 42 },{ criterion: "ALARA Docs",     value: 91 },
            { criterion: "NRC Submittal",  value: 30 },{ criterion: "Licence Ready",  value: 20 },
          ]}>
            <PolarGrid stroke="#ffffff10" /><PolarAngleAxis dataKey="criterion" tick={{ fill: "#888", fontSize: 9 }} />
            <Radar dataKey="value" stroke={C.emerald} fill={C.emerald} fillOpacity={0.3} />
          </RadarChart>
        </ResponsiveContainer>
      );
      case "isotopes": return (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart layout="vertical" data={[
            { isotope: "C-14", dcglW: 5000,  dcglEMC: 15000 },
            { isotope: "H-3",  dcglW: 15000, dcglEMC: 45000 },
          ]}>
            <CartesianGrid {...GRID} /><XAxis type="number" unit=" dpm" tick={AXIS_TICK} />
            <YAxis type="category" dataKey="isotope" tick={{ fill: "#888", fontSize: 11 }} width={40} />
            <Tooltip contentStyle={CHART_STYLE} />
            <Bar dataKey="dcglW"   name="DCGL_W"   fill={C.lgreen} radius={[0,4,4,0]} />
            <Bar dataKey="dcglEMC" name="DCGL_EMC" fill={C.teal}   radius={[0,4,4,0]} />
          </BarChart>
        </ResponsiveContainer>
      );
      case "stats": return (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={[
            { unit: "SU-01", wrs: 94, sign: 88 },{ unit: "SU-02", wrs: 71, sign: 62 },
            { unit: "SU-03", wrs: 99, sign: 95 },{ unit: "SU-04", wrs: 55, sign: 80 },
          ]}>
            <CartesianGrid {...GRID} /><XAxis dataKey="unit" tick={AXIS_TICK} /><YAxis unit="%" tick={AXIS_TICK} />
            <Tooltip contentStyle={CHART_STYLE} />
            <Bar dataKey="wrs"  name="WRS score"      fill={C.goldenAmb} radius={[4,4,0,0]} />
            <Bar dataKey="sign" name="Sign Test score" fill={C.sky}       radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      );
      case "ncr": return (
        <ResponsiveContainer width="100%" height={160}>
          <PieChart>
            <Pie dataKey="value" cx="50%" cy="50%" outerRadius={60}
              label={({ name, value }) => value > 0 ? `${name} ${value}` : ""}
              data={(() => {
                const d = [
                  { name: "Open",       value: liveData.ncrOpen ?? 0,     fill: C.red    },
                  { name: "Ack",        value: liveData.ncrAck ?? 0,      fill: C.orange },
                  { name: "Resolved",   value: liveData.ncrResolved ?? 0, fill: C.green  },
                  { name: "Waived",     value: liveData.ncrWaived ?? 0,   fill: C.purple },
                ].filter(x => x.value > 0);
                return d.length ? d : [{ name: "No events", value: 1, fill: "#ffffff10" }];
              })()}>
              {[C.red, C.orange, C.green, C.purple, "#ffffff10"].map((c, i) => <Cell key={i} fill={c} />)}
            </Pie>
            <Tooltip contentStyle={CHART_STYLE} />
          </PieChart>
        </ResponsiveContainer>
      );
      default: return (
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

        {/* Drill-in CTA for drillable nodes */}
        {node.drillTarget && onDrill && (
          <button
            onClick={() => { onClose(); onDrill(node.drillTarget!, node.label); }}
            className="w-full flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-bold transition-all border"
            style={{ background: `${node.color}15`, borderColor: `${node.color}40`, color: node.color }}
          >
            <ZoomIn className="w-4 h-4" />
            <span className="flex-1 text-left">Explore inside this universe</span>
            <ChevronRight className="w-4 h-4 opacity-60" />
          </button>
        )}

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
          <a href={`${BASE_URL}${node.path}`}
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

// ── Sub-level node info card ──────────────────────────────────────────────────
function SubLevelCard({ node, onClose, onDrill }: {
  node: FractalNode;
  onClose: () => void;
  onDrill?: (target: LevelKind, label: string) => void;
}) {
  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[420px] rounded-2xl border shadow-2xl p-5"
      style={{
        background: "#0a0f1cee",
        borderColor: `${node.color}40`,
        boxShadow: `0 0 60px ${node.color}30`,
        backdropFilter: "blur(12px)",
      }}
    >
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: `${node.color}20`, border: `1px solid ${node.color}40` }}>
          <div className="w-3 h-3 rounded-full" style={{ background: node.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold text-foreground text-sm">{node.label}</p>
            {node.badge && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full"
                style={{ background: `${node.badgeColor ?? node.color}20`, color: node.badgeColor ?? node.color, border: `1px solid ${node.badgeColor ?? node.color}40` }}>
                {node.badge}
              </span>
            )}
          </div>
          {node.sublabel && <p className="text-xs text-muted-foreground mt-0.5">{node.sublabel}</p>}
          {node.dcglPct !== undefined && (
            <div className="mt-2">
              <div className="flex justify-between text-[10px] font-mono mb-1">
                <span className="text-muted-foreground">vs DCGL_W</span>
                <span style={{ color: node.color }}>{node.dcglPct.toFixed(0)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10">
                <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(node.dcglPct, 100)}%`, background: node.color }} />
              </div>
            </div>
          )}
        </div>
        <button onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-white hover:bg-white/5 transition-all shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex gap-2 mt-4 flex-wrap">
        {node.drillTarget && onDrill && (
          <button
            onClick={() => { onClose(); onDrill(node.drillTarget!, node.label); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
            style={{ background: `${node.color}20`, border: `1px solid ${node.color}40`, color: node.color }}>
            <ZoomIn className="w-3.5 h-3.5" /> Zoom into sub-universe
          </button>
        )}
        {node.link && (
          <a href={node.link}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white/5 border border-white/15 text-foreground/70 hover:text-foreground transition-all">
            <ExternalLink className="w-3.5 h-3.5" /> Open in GQS
          </a>
        )}
      </div>
    </div>
  );
}

// ── Breadcrumb ────────────────────────────────────────────────────────────────
function Breadcrumb({ stack, onNavigate }: {
  stack: DrillEntry[];
  onNavigate: (depth: number) => void;
}) {
  const crumbs = [{ label: "Universe", depth: -1 }, ...stack.map((s, i) => ({ label: s.label, depth: i }))];
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {crumbs.map((c, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="w-3 h-3 text-white/25" />}
          <button
            onClick={() => onNavigate(c.depth)}
            className={`text-xs font-mono font-bold px-2 py-1 rounded-md transition-all ${
              i === crumbs.length - 1
                ? "text-white bg-white/10"
                : "text-white/40 hover:text-white/70 hover:bg-white/5"
            }`}
          >
            {i === 0 ? <><Home className="w-3 h-3 inline mr-1" />{c.label}</> : c.label}
          </button>
        </span>
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function KnowledgeGraph() {
  const svgRef       = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simRef       = useRef<d3.Simulation<any, any> | null>(null);

  // Universe-level refs for focus transitions
  const nodeGroupRef  = useRef<d3.Selection<SVGGElement,       GraphNode, SVGGElement, unknown> | null>(null);
  const coreCircleRef = useRef<d3.Selection<SVGCircleElement,  GraphNode, SVGGElement, unknown> | null>(null);
  const haloCircleRef = useRef<d3.Selection<SVGCircleElement,  GraphNode, SVGGElement, unknown> | null>(null);
  const ringCircleRef = useRef<d3.Selection<SVGCircleElement,  GraphNode, SVGGElement, unknown> | null>(null);
  const linesRef      = useRef<d3.Selection<SVGLineElement,    GraphEdge, SVGGElement, unknown> | null>(null);
  const labelsRef     = useRef<d3.Selection<SVGTextElement,    GraphEdge, SVGGElement, unknown> | null>(null);

  const [drillStack,    setDrillStack]    = useState<DrillEntry[]>([]);
  const [transitioning, setTransitioning] = useState(false);
  const [selectedNode,  setSelectedNode]  = useState<GraphNode | null>(null);       // universe panel
  const [subSelected,   setSubSelected]   = useState<FractalNode | null>(null);     // sub-level card
  const [dims, setDims]                   = useState({ w: 1200, h: 760 });
  const [ready, setReady]                 = useState(false);

  const isUniverse = drillStack.length === 0;

  // ── Drill navigation ─────────────────────────────────────────────────────
  function drillInto(kind: LevelKind, label: string) {
    setSelectedNode(null);
    setSubSelected(null);
    setTransitioning(true);
    setTimeout(() => {
      setDrillStack(prev => [...prev, { kind, label }]);
      setTransitioning(false);
    }, 380);
  }
  function drillTo(depth: number) { // -1 = universe, 0..n = stack depth
    setSubSelected(null);
    setSelectedNode(null);
    setTransitioning(true);
    setTimeout(() => {
      if (depth < 0) setDrillStack([]);
      else setDrillStack(prev => prev.slice(0, depth + 1));
      setTransitioning(false);
    }, 380);
  }

  // ── Resize ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.max(width, 600), h: Math.max(height, 400) });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // ── API data ──────────────────────────────────────────────────────────────
  const { data: allProjects = [] } = useQuery<any[]>({
    queryKey: ["kg-projects"],
    queryFn: () => fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() }).then(r => r.json()),
    staleTime: 60000,
  });
  const pid = (allProjects as any[])[0]?.id ?? null;

  const { data: ncrEvents    = [] } = useQuery<any[]>({ queryKey: [`kg-ncr`, pid],  queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/ncr-events`,      { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!pid });
  const { data: doseSummary       } = useQuery<any>({  queryKey: [`kg-dose`, pid],  queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/dose-summary`,     { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!pid });
  const { data: doseRecords  = [] } = useQuery<any[]>({ queryKey: [`kg-dr`, pid],   queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/dose-records`,     { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!pid });
  const { data: photos       = [] } = useQuery<any[]>({ queryKey: [`kg-ph`, pid],   queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/photos`,           { headers: apiHeaders() }).then(r => r.json()).then((d: any) => Array.isArray(d) ? d : (d.photos ?? [])), staleTime: 30000, enabled: !!pid });
  const { data: measurements = [] } = useQuery<any[]>({ queryKey: [`kg-ms`, pid],   queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/measurements`,     { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!pid });
  const { data: surveys      = [] } = useQuery<any[]>({ queryKey: [`kg-sv`, pid],   queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/marssim/surveys`, { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!pid });
  const { data: claims       = [] } = useQuery<any[]>({ queryKey: [`kg-cl`, pid],   queryFn: () => fetch(`${API_BASE}/api/projects/${pid}/claims`,           { headers: apiHeaders() }).then(r => r.json()), staleTime: 30000, enabled: !!pid });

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
      (doseRecords as any[]).forEach((r: any) => { map[r.workerName ?? "Unknown"] = (map[r.workerName] ?? 0) + Number(r.effectiveDoseMrem ?? 0); });
      return Object.entries(map).slice(0, 6).map(([worker, dose]) => ({ worker: worker.split(" ")[0], dose: +dose.toFixed(2) }));
    })(),
    measurementHistory: ["Mon","Tue","Wed","Thu","Fri"].map((day, i) => ({
      day, scans: Math.max(0, measurements.filter((m: any) => m.measurementType === "scan").length - (4 - i) * 3),
      smears: Math.max(0, measurements.filter((m: any) => m.measurementType === "smear").length - (4 - i)),
    })),
  };

  const nodeMetrics: Partial<Record<NodeId, string>> = {
    hub: "WCOC Elk Creek", termination: "Project endpoint", ics: "4 floors mapped",
    remediation: "Active decon", waste: "10 CFR 61", regulatory: "NUREG-1575",
    isotopes: "C-14 · H-3", xer: "5 phases", alara: `${liveData.collectiveDose.toFixed(1)} mr`,
    boq: `${liveData.claimCount} claims`, ncr: liveData.ncrCount ? `${liveData.ncrCount} events` : "0 events",
    buildings: "Explore ↓ 4 floors", units: `${liveData.unitCount} units`, instruments: "MDC < DCGL÷3",
    background: "BRA readings", measurements: `${liveData.measurementCount} readings`,
    stats: "WRS + Sign", documents: "Explore ↓ docs", vendors: "supply chain",
  };

  // ── Universe graph builder ────────────────────────────────────────────────
  const buildUniverseGraph = useCallback(() => {
    const svg = d3.select(svgRef.current!);
    svg.selectAll("*").remove();
    const { w, h } = dims;
    const root = svg.append("g").attr("class", "root");

    svg.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.2, 3.5])
      .on("zoom", ev => root.attr("transform", ev.transform)));

    const defs = svg.append("defs");
    NODES.forEach(n => {
      const g = defs.append("radialGradient").attr("id", `glow-${n.id}`).attr("cx","50%").attr("cy","50%").attr("r","50%");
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
          const s = (d.source as GraphNode).id, t = (d.target as GraphNode).id;
          return (["hub","termination","remediation","ics"].includes(s) || ["hub","termination","remediation","ics"].includes(t)) ? 220 : 170;
        }).strength(0.45))
      .force("charge", d3.forceManyBody().strength(-620))
      .force("center", d3.forceCenter(w / 2, h / 2))
      .force("collide", d3.forceCollide<GraphNode>(n => n.radius + 28));
    simRef.current = sim;

    const haloSel = root.append("g").attr("class","halos").selectAll<SVGCircleElement, GraphNode>("circle")
      .data(nodes).enter().append("circle")
      .attr("r", n => n.radius + 24).attr("fill", n => `url(#glow-${n.id})`).attr("opacity", 0.45);
    haloCircleRef.current = haloSel;

    const linkG = root.append("g").attr("class","links");
    const lineEls = linkG.selectAll<SVGLineElement, GraphEdge>("line").data(edges).enter().append("line")
      .attr("stroke","#ffffff12").attr("stroke-width", 0.9)
      .attr("stroke-dasharray", d => d.dashed ? "5 4" : "none").attr("marker-end","url(#arrow-dim)");
    linesRef.current = lineEls;

    const labelEls = linkG.selectAll<SVGTextElement, GraphEdge>("text").data(edges).enter().append("text")
      .attr("fill","#00000000").attr("font-size", 9).attr("font-family","monospace")
      .attr("text-anchor","middle").attr("dominant-baseline","middle").attr("pointer-events","none")
      .text(d => d.label);
    labelsRef.current = labelEls;

    const nodeG = root.append("g").attr("class","nodes")
      .selectAll<SVGGElement, GraphNode>("g").data(nodes).enter().append("g")
      .style("cursor","pointer")
      .call(d3.drag<SVGGElement, GraphNode>()
        .on("start", (ev, d) => { if (!ev.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on("drag",  (ev, d) => { d.fx = ev.x; d.fy = ev.y; })
        .on("end",   (ev, d) => { if (!ev.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }))
      .on("click", (_, d) => setSelectedNode(prev => prev?.id === d.id ? null : d));
    nodeGroupRef.current = nodeG;

    const ringSel = nodeG.append("circle").attr("r", n => n.radius + 16).attr("fill","none")
      .attr("stroke", n => n.color).attr("stroke-width", 0.5).attr("opacity", 0.25);
    ringCircleRef.current = ringSel;

    // Drillable nodes get an extra dashed outer ring
    nodeG.filter(n => !!n.drillTarget).append("circle")
      .attr("r", n => n.radius + 26).attr("fill","none")
      .attr("stroke", n => n.color).attr("stroke-width", 0.7)
      .attr("stroke-dasharray","4 3").attr("opacity", 0.45);

    const coreSel = nodeG.append("circle").attr("r", n => n.radius)
      .attr("fill", n => `${n.color}15`).attr("stroke", n => n.color).attr("stroke-width", 1.5);
    coreCircleRef.current = coreSel;

    nodeG.append("circle").attr("r", 5).attr("fill", n => n.color);

    nodeG.append("text").attr("y", n => n.radius + 15).attr("text-anchor","middle")
      .attr("fill","#e8eaf0").attr("font-size", 11).attr("font-weight","600")
      .attr("font-family","'DM Sans', sans-serif").attr("pointer-events","none")
      .text(n => n.label);

    nodeG.append("text").attr("y", n => n.radius + 26).attr("text-anchor","middle")
      .attr("fill", n => n.color).attr("font-size", 8).attr("font-family","monospace")
      .attr("pointer-events","none").text(n => nodeMetrics[n.id as NodeId] ?? "");

    // ZoomIn icon text for drillable
    nodeG.filter(n => !!n.drillTarget).append("text")
      .attr("y", n => -n.radius - 10).attr("text-anchor","middle")
      .attr("fill", n => n.color).attr("font-size", 8).attr("font-family","monospace")
      .attr("pointer-events","none").text("↓ click to zoom");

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
  }, [dims, nodeMetrics]);

  // ── Sub-level graph builder ───────────────────────────────────────────────
  const buildSubLevelGraph = useCallback((fractalNodes: FractalNode[], fractalEdges: FractalEdge[]) => {
    const svg = d3.select(svgRef.current!);
    svg.selectAll("*").remove();
    const { w, h } = dims;
    const cx = w / 2, cy = h / 2;
    const root = svg.append("g").attr("class", "root");

    svg.call(d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.25, 4])
      .on("zoom", ev => root.attr("transform", ev.transform)));

    const hub = fractalNodes.find(n => n.isHub)!;
    const children = fractalNodes.filter(n => !n.isHub);
    const N = children.length;
    const ORBIT_R = Math.min(w, h) * 0.30;

    hub.x = hub.fx = cx;
    hub.y = hub.fy = cy;

    children.forEach((n, i) => {
      const angle = (i / N) * Math.PI * 2 - Math.PI / 2;
      n.x = n.fx = cx + Math.cos(angle) * ORBIT_R;
      n.y = n.fy = cy + Math.sin(angle) * ORBIT_R;
    });

    // Defs
    const defs = svg.append("defs");
    fractalNodes.forEach(n => {
      const g = defs.append("radialGradient").attr("id", `fsub-glow-${n.id}`).attr("cx","50%").attr("cy","50%").attr("r","50%");
      g.append("stop").attr("offset","0%").attr("stop-color", n.color).attr("stop-opacity","0.7");
      g.append("stop").attr("offset","100%").attr("stop-color", n.color).attr("stop-opacity","0");
    });

    // Orbit ring
    root.append("circle").attr("cx", cx).attr("cy", cy).attr("r", ORBIT_R)
      .attr("fill", "none").attr("stroke", "#ffffff07").attr("stroke-dasharray", "4 6").attr("stroke-width", 1);

    // Hub pulse rings
    [1.8, 1.4, 1.0].forEach((scale, i) => {
      root.append("circle").attr("cx", cx).attr("cy", cy).attr("r", hub.radius * scale + 30 - i * 8)
        .attr("fill", "none").attr("stroke", hub.color)
        .attr("stroke-width", 0.4).attr("opacity", 0.1 + i * 0.06)
        .attr("stroke-dasharray", i % 2 === 0 ? "8 5" : "3 4");
    });

    // Halos
    const haloG = root.append("g").attr("class", "halos");
    fractalNodes.forEach(n => {
      haloG.append("circle")
        .attr("cx", n.x!).attr("cy", n.y!)
        .attr("r", n.radius + (n.isHub ? 35 : 22))
        .attr("fill", `url(#fsub-glow-${n.id})`).attr("opacity", n.isHub ? 0.55 : 0.38);
    });

    // Edges
    const edgeG = root.append("g").attr("class", "edges");
    children.forEach(child => {
      // Faint line from hub to child
      const angle = Math.atan2(child.y! - cy, child.x! - cx);
      const x1 = cx + Math.cos(angle) * (hub.radius + 4);
      const y1 = cy + Math.sin(angle) * (hub.radius + 4);
      const x2 = child.x! - Math.cos(angle) * (child.radius + 4);
      const y2 = child.y! - Math.sin(angle) * (child.radius + 4);
      edgeG.append("line")
        .attr("x1", x1).attr("y1", y1).attr("x2", x2).attr("y2", y2)
        .attr("stroke", `${child.color}28`).attr("stroke-width", 1.2)
        .attr("stroke-dasharray", "5 5");
    });
    // Any extra non-hub edges from fractalEdges
    fractalEdges.filter(e => e.source !== hub.id && e.target !== hub.id).forEach(e => {
      const src = fractalNodes.find(n => n.id === e.source);
      const tgt = fractalNodes.find(n => n.id === e.target);
      if (src && tgt) {
        edgeG.append("line")
          .attr("x1", src.x!).attr("y1", src.y!).attr("x2", tgt.x!).attr("y2", tgt.y!)
          .attr("stroke", `${src.color}18`).attr("stroke-width", 0.8).attr("stroke-dasharray", "3 3");
      }
    });

    // Nodes
    const nodeG = root.append("g").attr("class", "nodes");
    fractalNodes.forEach(n => {
      const g = nodeG.append("g")
        .attr("transform", `translate(${n.x},${n.y})`)
        .style("cursor", n.drillTarget ? "zoom-in" : n.link ? "pointer" : "default")
        .on("click", () => {
          if (n.drillTarget) {
            drillInto(n.drillTarget, n.label);
          } else if (n.link) {
            window.location.href = n.link;
          } else {
            setSubSelected(prev => prev?.id === n.id ? null : n);
          }
        });

      // Drillable: dashed outer ring
      if (n.drillTarget) {
        g.append("circle").attr("r", n.radius + 16).attr("fill","none")
          .attr("stroke", n.color).attr("stroke-width", 0.8).attr("stroke-dasharray","4 3").attr("opacity", 0.5);
      }
      // Hub: extra concentric rings
      if (n.isHub) {
        g.append("circle").attr("r", n.radius + 22).attr("fill","none")
          .attr("stroke", n.color).attr("stroke-width", 0.4).attr("stroke-dasharray","8 4").attr("opacity", 0.2);
      }

      // Main body
      g.append("circle").attr("r", n.radius).attr("fill", `${n.color}15`).attr("stroke", n.color)
        .attr("stroke-width", n.isHub ? 2.5 : 1.5);
      // Center dot
      g.append("circle").attr("r", n.isHub ? 6 : 4).attr("fill", n.color);

      // Badge dot (top-right)
      if (n.badge && n.badgeColor) {
        const bg = g.append("g").attr("transform", `translate(${n.radius * 0.7}, ${-n.radius * 0.7})`);
        bg.append("circle").attr("r", 5.5).attr("fill", n.badgeColor);
        bg.append("circle").attr("r", 5.5).attr("fill","none").attr("stroke","#07111f").attr("stroke-width",1.5);
      }

      // Label
      g.append("text").attr("y", n.radius + 14).attr("text-anchor","middle")
        .attr("fill","#e8eaf0").attr("font-size", n.isHub ? 13 : 10).attr("font-weight","700")
        .attr("font-family","'DM Sans', sans-serif").attr("pointer-events","none").text(n.label);

      // Sublabel
      if (n.sublabel) {
        g.append("text").attr("y", n.radius + 24).attr("text-anchor","middle")
          .attr("fill", n.color).attr("font-size", 7.5).attr("font-family","monospace")
          .attr("pointer-events","none").text(n.sublabel);
      }

      // "zoom in" hint for drillable
      if (n.drillTarget) {
        g.append("text").attr("y", -n.radius - 10).attr("text-anchor","middle")
          .attr("fill", n.color).attr("font-size", 7).attr("font-family","monospace")
          .attr("opacity", 0.7).attr("pointer-events","none").text("zoom in ↓");
      }
    });

    // Minimal collision sim (no visible animation)
    const sim = d3.forceSimulation(fractalNodes)
      .force("collision", d3.forceCollide((n: any) => n.radius + 10))
      .alpha(0.05).alphaDecay(0.1)
      .on("tick", () => {
        // only move non-fixed nodes slightly
        fractalNodes.filter(n => !n.isHub && !n.fx).forEach(n => {
          nodeG.select(`g[data-id="${n.id}"]`).attr("transform", `translate(${n.x},${n.y})`);
        });
      });
    simRef.current = sim;

    setReady(true);
  }, [dims]);

  // ── Build / rebuild graph when level or dims change ───────────────────────
  useEffect(() => {
    if (!svgRef.current || dims.w === 0) return;
    simRef.current?.stop();
    nodeGroupRef.current  = null;
    coreCircleRef.current = null;
    haloCircleRef.current = null;
    ringCircleRef.current = null;
    linesRef.current      = null;
    labelsRef.current     = null;
    setReady(false);

    if (isUniverse) {
      buildUniverseGraph();
    } else {
      const { nodes, edges } = getFractalLevel(drillStack);
      buildSubLevelGraph(nodes, edges);
    }
    return () => { simRef.current?.stop(); };
  }, [drillStack, dims, buildUniverseGraph, buildSubLevelGraph, isUniverse]);

  // ── Universe focus transitions ────────────────────────────────────────────
  useEffect(() => {
    if (!isUniverse || !nodeGroupRef.current) return;
    const focusId = selectedNode?.id ?? null;

    if (!focusId) {
      nodeGroupRef.current.transition().duration(400).style("opacity", 1);
      coreCircleRef.current?.transition().duration(400).attr("r", n => n.radius).attr("stroke-width", 1.5).attr("fill", n => `${n.color}15`);
      ringCircleRef.current?.transition().duration(400).attr("opacity", 0.25).attr("r", n => n.radius + 16);
      haloCircleRef.current?.transition().duration(400).attr("opacity", 0.45).attr("r", n => n.radius + 24);
      linesRef.current?.transition().duration(400).attr("stroke","#ffffff12").attr("stroke-width", 0.9).attr("marker-end","url(#arrow-dim)");
      labelsRef.current?.transition().duration(300).attr("fill","#00000000").attr("font-size", 9);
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
    linesRef.current?.transition().duration(400)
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
    labelsRef.current?.transition().duration(400)
      .attr("fill", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        if (sId === focusId) return C.gold;
        if (tId === focusId) return C.teal;
        return "#00000000";
      })
      .attr("font-size", d => {
        const sId = typeof d.source === "string" ? d.source : (d.source as GraphNode).id;
        const tId = typeof d.target === "string" ? d.target : (d.target as GraphNode).id;
        return (sId === focusId || tId === focusId) ? 9 : 0;
      });
  }, [selectedNode, isUniverse]);

  // ── Current level info ────────────────────────────────────────────────────
  const levelInfo = isUniverse ? null : getFractalLevel(drillStack);

  return (
    <div className="flex flex-col h-screen bg-[#07111f] overflow-hidden">
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 px-5 py-3 border-b border-white/8 bg-[#07111f]/80 backdrop-blur-md z-20 flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gold/10 border border-gold/25 flex items-center justify-center">
            <Network className="w-4 h-4 text-[#d4a843]" />
          </div>
          <div>
            <p className="font-display font-bold text-foreground text-sm leading-none">
              Domain Ontology <span className="text-muted-foreground font-normal">· Knowledge Graph</span>
            </p>
            <p className="text-[10px] text-muted-foreground font-mono mt-0.5 leading-none">
              {isUniverse ? "19 typed concepts · 56 typed relations · drillable to live measurements" : levelInfo?.title ?? ""}
            </p>
          </div>
        </div>

        <div className="h-5 w-px bg-white/10" />

        {/* Breadcrumb */}
        <Breadcrumb stack={drillStack} onNavigate={drillTo} />

        <div className="ml-auto flex items-center gap-2">
          {!isUniverse && (
            <button
              onClick={() => drillTo(drillStack.length - 2)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-foreground/60 hover:text-foreground hover:bg-white/10 transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          )}
          <Link
            href="/intelligence"
            className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono bg-gold/8 border border-gold/30 text-gold hover:bg-gold/15 transition-all"
            style={{ color: "#d4a843", borderColor: "#d4a84355", background: "#d4a8430f" }}
          >
            <Network className="w-3.5 h-3.5" />
            <span>SHACL · PROV-O · Merkle layer</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
            <Layers className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[11px] font-mono text-muted-foreground">
              Depth {drillStack.length}
            </span>
          </div>
        </div>
      </div>

      {/* ── Canvas area ─────────────────────────────────────────────────── */}
      <div className="flex-1 relative overflow-hidden" ref={containerRef}>
        {/* Starfield */}
        <Starfield w={dims.w} h={dims.h} />

        {/* Graph SVG */}
        <div
          className="absolute inset-0 z-10 transition-opacity duration-[350ms]"
          style={{ opacity: transitioning ? 0 : 1 }}
        >
          <svg ref={svgRef} style={{ width: "100%", height: "100%" }} />
        </div>

        {/* Level legend (sub-level only) */}
        {!isUniverse && ready && (
          <div className="absolute top-4 left-4 z-20 rounded-xl border border-white/10 bg-[#07111fcc] px-4 py-3 backdrop-blur-md max-w-[200px]">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-2">Legend</p>
            <div className="space-y-1.5">
              {[
                { color: C.crimson, label: "Exceeds EMC" },
                { color: C.red,     label: "Exceeds DCGL" },
                { color: C.orange,  label: "Elevated" },
                { color: C.amber,   label: "Moderate" },
                { color: C.yellow,  label: "Acceptable" },
                { color: C.lgreen,  label: "Cleared" },
              ].map(l => (
                <div key={l.label} className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full shrink-0" style={{ background: l.color }} />
                  <span className="text-[10px] text-muted-foreground">{l.label}</span>
                </div>
              ))}
              <div className="border-t border-white/8 pt-1.5 mt-1.5">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full border border-white/30 shrink-0" style={{ borderStyle: "dashed" }} />
                  <span className="text-[10px] text-muted-foreground">Drillable node</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Universe quick-start tip */}
        {isUniverse && ready && !selectedNode && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
            <div className="px-4 py-2 rounded-xl border backdrop-blur-md max-w-[640px] text-center"
                 style={{ borderColor: "#ffffff14", background: "#07111fcc" }}>
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] mb-1" style={{ color: C.teal }}>
                What you're looking at
              </p>
              <p className="text-[12px] leading-snug" style={{ color: "#cfd6e0" }}>
                The typed nuclear D&amp;D model the platform reasons over — concepts, relations, and the
                paths each measurement walks before it can be cited. Every constraint shape on{" "}
                <Link href="/intelligence" style={{ color: C.gold, textDecoration: "underline", textDecorationStyle: "dotted" }}>
                  /intelligence
                </Link>{" "}
                is grounded in this typed ontology.
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
              <ZoomIn className="w-3.5 h-3.5 text-muted-foreground" />
              <p className="text-[11px] text-muted-foreground font-mono">
                Click <span style={{ color: C.lblue }}>Site Map</span> or <span style={{ color: C.yellow }}>Documents</span> to drill into a sub-graph
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Universe node detail panel ───────────────────────────────────── */}
      {isUniverse && selectedNode && (
        <NodeDetailPanel
          node={selectedNode}
          liveData={liveData}
          onClose={() => setSelectedNode(null)}
          onDrill={drillInto}
        />
      )}

      {/* ── Sub-level node card ──────────────────────────────────────────── */}
      {!isUniverse && subSelected && (
        <SubLevelCard
          node={subSelected}
          onClose={() => setSubSelected(null)}
          onDrill={drillInto}
        />
      )}
    </div>
  );
}
