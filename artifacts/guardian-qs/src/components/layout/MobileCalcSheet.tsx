/**
 * MobileCalcSheet — bottom sheet that gives mobile users access to all
 * 274+ calculators that are otherwise only reachable via the desktop TopNav.
 *
 * Opens from a "Calculators" button added to the mobile top bar.
 * Categories accordion, with a live search filter across all tool names.
 */

import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  X, Search, ChevronDown, ExternalLink,
  Radiation, BarChart3, Hash, Activity, Wind, FlaskConical, Sigma, Trash2,
  Flame, Grid3x3, Timer, Database, Droplets, DollarSign, FileText, Atom,
  Zap, ShieldCheck, ClipboardList, RefreshCw,
  Server, Network, Thermometer, Gauge, BatteryCharging, CheckSquare,
  TrendingDown, Layers, Cpu, Cable,
  Waves, Building2, Lock, ArrowRightLeft, Code2, ShieldAlert,
  BarChart2, CalendarClock, TrendingUp, ListChecks, FactoryIcon,
  Cog, Wrench, Package, BookOpen, Binary, Clock, Tag, Settings,
  LineChart,
} from "lucide-react";

interface Tool { name: string; path: string; icon: React.ElementType }
interface Category { key: string; label: string; emoji: string; tools: Tool[] }

/** Canonical list — mirrors TopNav CATEGORIES + Sidebar CALC_CATEGORIES extras */
const ALL_CATEGORIES: Category[] = [
  {
    key: "nuclear",
    label: "Nuclear D&D",
    emoji: "☢",
    tools: [
      { name: "DCGL Calculator",           path: "/calc/dcgl-calculator",              icon: Radiation },
      { name: "WRS / Sign Test",           path: "/calc/wrs-calculator",               icon: BarChart3 },
      { name: "Sample Size Calc",          path: "/calc/sample-size-calculator",       icon: Hash },
      { name: "MDA / MDC Calculator",      path: "/calc/mda-calculator",               icon: Activity },
      { name: "ALARA Dose Estimator",      path: "/calc/alara-calculator",             icon: Activity },
      { name: "DAC Calculator",            path: "/calc/dac-calculator",               icon: Wind },
      { name: "Air Sample Report",         path: "/calc/air-sample-calculator",        icon: FlaskConical },
      { name: "Smear Analysis",            path: "/calc/smear-analysis-calculator",    icon: FlaskConical },
      { name: "Smear → Waste Class",       path: "/calc/smear-converter",              icon: FlaskConical },
      { name: "Dose Rate & Stay Time",     path: "/calc/dose-rate-stay-time",          icon: Activity },
      { name: "Sum of Fractions",          path: "/calc/sum-of-fractions",             icon: Sigma },
      { name: "Waste Classification",      path: "/calc/waste-classification",         icon: Trash2 },
      { name: "Point & Line Source",       path: "/calc/source-geometry-calculator",   icon: Radiation },
      { name: "NuDat Live Database",       path: "/calc/nudat-lookup",                 icon: Atom },
      { name: "Radioactive Decay",         path: "/calc/radioactive-decay-calculator", icon: Radiation },
      { name: "Radiation Unit Converter",  path: "/calc/radiation-unit-converter",     icon: Zap },
      { name: "Specific Activity",         path: "/calc/specific-activity-calculator", icon: Radiation },
      { name: "Shielding Calculator",      path: "/calc/shielding-calculator",         icon: ShieldCheck },
      { name: "Radiation Shielding",       path: "/calc/radiation-shielding-calculator", icon: ShieldCheck },
      { name: "Hot Spot Evaluator",        path: "/calc/hotspot-evaluator",            icon: Flame },
      { name: "Scan Grid Planner",         path: "/calc/scan-planner",                 icon: Grid3x3 },
      { name: "Radioactive Storage",       path: "/calc/decay-storage",                icon: Timer },
      { name: "Data Normalizer",           path: "/calc/data-normalizer",              icon: Database },
      { name: "Decon Method Selector",     path: "/calc/decon-method-selector",        icon: Droplets },
      { name: "Groundwater Dose Model",    path: "/calc/groundwater-dose-model",       icon: Droplets },
      { name: "Decom Cost Estimate",       path: "/calc/decom-cost-estimate",          icon: DollarSign },
      { name: "Hot Cell Decommissioning",  path: "/calc/hot-cell-decommissioning",     icon: Radiation },
      { name: "Lead-on-Pipe Calculator",   path: "/calc/lead-on-pipe-calculator",      icon: ShieldCheck },
      { name: "NDA Report Builder",        path: "/calc/nda-report",                   icon: FileText },
      { name: "Smear Swipe Rollup",        path: "/calc/smear-rollup",                 icon: FlaskConical },
      { name: "Contamination Area Mapper", path: "/calc/contamination-mapper",         icon: Grid3x3 },
      { name: "ALARA Dose Budget",         path: "/calc/alara-dose-budget",            icon: Activity },
      { name: "RWP Builder",               path: "/calc/rwp-builder",                  icon: ClipboardList },
      // NRC Documents
      { name: "PSDAR Builder",             path: "/psdar-builder",                     icon: BookOpen },
      { name: "LTP Builder",               path: "/ltp-builder",                       icon: FileText },
      { name: "Funding Plan Report",       path: "/funding-plan",                      icon: DollarSign },
      { name: "LT Readiness Checklist",    path: "/lt-checklist",                      icon: CheckSquare },
      { name: "50.82 Certifications",      path: "/certifications-5082",               icon: FileText },
      { name: "License Termination Rpt",   path: "/license-termination-report",        icon: CheckSquare },
      { name: "License Amendment (LAR)",   path: "/license-amendment-request",         icon: FileText },
      { name: "PSDAR Annual Update",       path: "/psdar-annual-update",               icon: RefreshCw },
      { name: "Occupational Dose / ALARA", path: "/occupational-dose",                 icon: Radiation },
    ],
  },
  {
    key: "project",
    label: "Project Controls",
    emoji: "📊",
    tools: [
      { name: "EVM Dashboard",             path: "/calc/evm-dashboard",                icon: BarChart2 },
      { name: "Unit Rate & Productivity",  path: "/calc/unit-rate-calculator",         icon: TrendingUp },
      { name: "BCWS / BCWP / ACWP",        path: "/calc/evm-calculator",               icon: BarChart2 },
      { name: "TCPI Calculator",           path: "/calc/tcpi-calculator",              icon: TrendingUp },
      { name: "EAC Method Selector",       path: "/calc/eac-calculator",               icon: BarChart2 },
      { name: "CPI / SPI",                 path: "/calc/cpi-spi-calculator",           icon: TrendingUp },
      { name: "EAC / ETC",                 path: "/calc/eac-etc-calculator",           icon: TrendingDown },
      { name: "Critical Path (CPM)",       path: "/calc/cpm-calculator",               icon: Activity },
      { name: "Float / TF / FF",           path: "/calc/float-burn-rate",              icon: Timer },
      { name: "Schedule Compression",      path: "/calc/schedule-compression",         icon: Zap },
      { name: "S-Curve Generator",         path: "/calc/s-curve-generator",            icon: Activity },
      { name: "Labor Rate / Burden",       path: "/calc/labor-rate-calculator",        icon: DollarSign },
      { name: "Timeline Estimator",        path: "/calc/timeline-estimator",           icon: CalendarClock },
      { name: "Construction Feasibility",  path: "/calc/construction-feasibility",     icon: Building2 },
      { name: "Risk Register",             path: "/calc/risk-register",                icon: ShieldAlert },
      { name: "Project Status Report",     path: "/calc/project-status-report",        icon: BarChart2 },
      { name: "Three-Point Estimate",      path: "/calc/three-point-estimate",         icon: Activity },
      { name: "Change Control Register",   path: "/calc/change-control",               icon: ClipboardList },
      { name: "Config Management Register",path: "/calc/config-management",            icon: ListChecks },
    ],
  },
  {
    key: "datacenter",
    label: "Data Center",
    emoji: "🖥",
    tools: [
      { name: "Wellhead Gas to Power",         path: "/calc/wellhead-gas-to-power",            icon: Flame },
      { name: "Containerized DC Balance",       path: "/calc/containerized-dc-power-balance",   icon: Server },
      { name: "Gas Gen Fleet Topology",         path: "/calc/gas-generator-fleet-topology",     icon: Network },
      { name: "Grid Feasibility Suite",         path: "/calc/dc-grid-feasibility",              icon: Zap },
      { name: "BESS Sizing",                    path: "/calc/bess-sizing",                      icon: Zap },
      { name: "Direct Liquid Cooling",          path: "/calc/direct-liquid-cooling",            icon: Thermometer },
      { name: "On-Site Generation",             path: "/calc/on-site-generation",               icon: Zap },
      { name: "Water Consumption",              path: "/calc/water-consumption-estimator",       icon: Gauge },
      { name: "WBGT / Heat Stress",             path: "/calc/wbgt-heat-stress",                 icon: Activity },
      { name: "Chilled Water System",           path: "/calc/chilled-water-system",             icon: Thermometer },
      { name: "Cooling Tower Sizing",           path: "/calc/cooling-tower-sizing",             icon: Thermometer },
      { name: "Economizer Analysis",            path: "/calc/economizer-analysis",              icon: Gauge },
      { name: "PUE Calculator",                 path: "/calc/pue-calculator",                   icon: Gauge },
      { name: "Cooling Load Calc",              path: "/calc/dc-cooling-calculator",            icon: Thermometer },
      { name: "UPS Runtime Calc",               path: "/calc/ups-runtime-calculator",           icon: BatteryCharging },
      { name: "Generator Sizing",               path: "/calc/generator-sizing-calculator",      icon: Zap },
      { name: "Rack Capacity Planner",          path: "/calc/rack-capacity-planner",            icon: Server },
      { name: "Data Center TCO",                path: "/calc/data-center-tco",                  icon: DollarSign },
      { name: "Tier Classifier",                path: "/calc/dc-tier-classifier",               icon: Server },
      { name: "Load Bank Sizing",               path: "/calc/dc-load-bank-sizing",              icon: Zap },
      { name: "UPS Transfer & Ride-Through",    path: "/calc/ups-transfer-time",                icon: BatteryCharging },
      { name: "Commissioning Planner",          path: "/calc/dc-commissioning-planner",         icon: Activity },
      { name: "Redundancy Sizing (N+1/2N)",     path: "/calc/dc-redundancy-sizing",             icon: Server },
      { name: "Availability & MTBF",            path: "/calc/dc-availability-mtbf",             icon: BarChart2 },
    ],
  },
  {
    key: "process",
    label: "Oil, Gas & Process",
    emoji: "⚙",
    tools: [
      { name: "Pipeline Pressure Drop",    path: "/calc/pipeline-pressure-drop",       icon: Waves },
      { name: "Pump BHP / Motor HP",       path: "/calc/pump-calculator",              icon: Activity },
      { name: "Compressor Power",          path: "/calc/compressor-calculator",        icon: Wind },
      { name: "ASME B31.3 Wall Thickness", path: "/calc/pipe-wall-thickness",          icon: Layers },
      { name: "DP Flow Calculator",        path: "/calc/dp-flow-calculator",           icon: Droplets },
      { name: "H₂S Safety Zones",         path: "/calc/h2s-safety-calculator",        icon: Wind },
      { name: "PSV Sizing — API 520",      path: "/calc/psv-sizing",                   icon: Gauge },
      { name: "API Gravity & Density",     path: "/calc/api-gravity-converter",        icon: Droplets },
      { name: "Gas Z-Factor (Hall-Y)",     path: "/calc/gas-z-factor",                 icon: Droplets },
    ],
  },
  {
    key: "civil",
    label: "Civil, Structural & Electrical",
    emoji: "🏗",
    tools: [
      { name: "ASCE 7 Seismic Hazard",    path: "/calc/seismic-hazard",               icon: Activity },
      { name: "Soil Profile — SSURGO",    path: "/calc/soil-profile",                 icon: Layers },
      { name: "Concrete Mix Design",       path: "/calc/concrete-mix-design",          icon: Building2 },
      { name: "Beam Load & Deflection",    path: "/calc/beam-calculator",              icon: Building2 },
      { name: "Soil Bearing Capacity",     path: "/calc/soil-bearing-capacity",        icon: Layers },
      { name: "Earthwork Cut & Fill",      path: "/calc/earthwork-volume",             icon: Layers },
      { name: "Retaining Wall Stability",  path: "/calc/retaining-wall",               icon: Building2 },
      { name: "Manning's Flow Equation",   path: "/calc/mannings-equation",            icon: Droplets },
      { name: "Hazen-Williams Pipe Size",  path: "/calc/hazen-williams",               icon: Droplets },
      { name: "Steel Section Properties",  path: "/calc/steel-section-properties",     icon: Activity },
      { name: "Precipitation IDF — NOAA", path: "/calc/precipitation-idf",            icon: Droplets },
      { name: "Arc Flash Calculator",      path: "/calc/arc-flash-calculator",         icon: Zap },
      { name: "Fault Current Calc",        path: "/calc/fault-current-calculator",     icon: Cable },
      { name: "Wire Sizing (NEC 310)",     path: "/calc/wire-sizing-calculator",       icon: Cable },
      { name: "Voltage Drop Calc",         path: "/calc/voltage-drop-calculator",      icon: TrendingDown },
      { name: "Conduit Fill (NEC Ch. 9)",  path: "/calc/conduit-fill-calculator",      icon: Layers },
      { name: "Motor Circuit (NEC 430)",   path: "/calc/motor-circuit-calculator",     icon: Activity },
      { name: "Power Factor Correction",   path: "/calc/power-factor-correction",      icon: TrendingUp },
      { name: "Transformer Sizing",        path: "/calc/transformer-sizing",           icon: Zap },
      { name: "Panel Schedule Builder",    path: "/calc/panel-schedule-builder",       icon: Zap },
      { name: "Grounding System Design",   path: "/calc/grounding-system-design",      icon: Zap },
      { name: "Motor Starting Analysis",   path: "/calc/motor-starting-analysis",      icon: Activity },
    ],
  },
  {
    key: "mechanical",
    label: "Mechanical & Machine Shop",
    emoji: "🔧",
    tools: [
      { name: "Fluid Properties — NIST",  path: "/calc/fluid-properties",             icon: Thermometer },
      { name: "Gear & Belt Drive",         path: "/calc/gear-drive-calculator",        icon: Settings },
      { name: "Bearing Life (L10)",        path: "/calc/bearing-life-calculator",      icon: Activity },
      { name: "Shaft Torsion & Key",       path: "/calc/shaft-key-calculator",         icon: Settings },
      { name: "Hydraulic Cylinder",        path: "/calc/hydraulic-cylinder-calculator",icon: Droplets },
      { name: "Spring Design",             path: "/calc/spring-design-calculator",     icon: Activity },
      { name: "Thermal Expansion",         path: "/calc/thermal-expansion-calculator", icon: Thermometer },
      { name: "LMTD Heat Exchanger",       path: "/calc/heat-exchanger-lmtd",          icon: Thermometer },
      { name: "Bolt Torque Calculator",    path: "/calc/fastener-torque-calculator",   icon: Settings },
      { name: "ASME VIII Pressure Vessel", path: "/calc/pressure-vessel-design",       icon: Layers },
      { name: "Fan & Blower Sizing",       path: "/calc/fan-sizing",                   icon: Wind },
      { name: "Psychrometric Calculator",  path: "/calc/psychrometric-calculator",     icon: Thermometer },
      { name: "Shaft Power",               path: "/calc/shaft-power-calculator",       icon: Cog },
      { name: "Gear Ratio",                path: "/calc/gear-ratio-calculator",        icon: Cog },
      { name: "Torque & Power",            path: "/calc/torque-power-calculator",      icon: Activity },
      { name: "Conveyor Capacity",         path: "/calc/conveyor-calculator",          icon: Layers },
      { name: "Press Fit / Interference",  path: "/calc/press-fit-calculator",         icon: Wrench },
    ],
  },
  {
    key: "computer",
    label: "Computer, Electronics & Software",
    emoji: "💻",
    tools: [
      { name: "IP Subnet / CIDR",          path: "/calc/subnet-calculator",            icon: Network },
      { name: "Binary / Hex / Decimal",    path: "/calc/base-converter",               icon: Binary },
      { name: "Data Transfer Time",        path: "/calc/data-transfer-time",           icon: Activity },
      { name: "RAID Calculator",           path: "/calc/raid-calculator",              icon: Server },
      { name: "Resistor Color Code",       path: "/calc/resistor-color-code",          icon: Cpu },
      { name: "RC Time Constant",          path: "/calc/rc-time-constant",             icon: Activity },
      { name: "Op-Amp Gain",               path: "/calc/op-amp-gain",                  icon: Cpu },
      { name: "Voltage Divider",           path: "/calc/voltage-divider",              icon: Zap },
      { name: "555 Timer Calculator",      path: "/calc/timer-555-calculator",         icon: Timer },
      { name: "RLC Resonance Calculator",  path: "/calc/rlc-resonance",                icon: Activity },
      { name: "PCB Trace Width (IPC-2221)",path: "/calc/pcb-trace-width",              icon: Cpu },
      { name: "DORA Metrics Calculator",   path: "/calc/dora-metrics",                 icon: BarChart2 },
      { name: "Semantic Version Calc",     path: "/calc/semver-calculator",            icon: Tag },
      { name: "CI/CD Pipeline Analyzer",  path: "/calc/ci-pipeline",                  icon: Layers },
      { name: "Jenkins Capacity Planner",  path: "/calc/jenkins-capacity",             icon: Server },
      { name: "Git Command Builder",       path: "/calc/git-command-builder",          icon: Code2 },
      { name: "Jenkinsfile Generator",     path: "/calc/jenkinsfile-generator",        icon: FileText },
      { name: "SLA & Uptime Calculator",   path: "/calc/sla-uptime",                   icon: Clock },
      { name: "Cron Expression Builder",   path: "/calc/cron-builder",                 icon: CalendarClock },
      { name: "K8s Resource Planner",      path: "/calc/k8s-resource-planner",         icon: Cpu },
      { name: "Load Test Calculator",      path: "/calc/load-test-calculator",         icon: Activity },
      { name: "API Retry & Backoff",       path: "/calc/api-retry-backoff",            icon: RefreshCw },
      { name: "Sprint Velocity Planner",   path: "/calc/sprint-planner",               icon: TrendingUp },
    ],
  },
  {
    key: "industrial-eng",
    label: "Industrial Engineering",
    emoji: "🏭",
    tools: [
      { name: "OEE Calculator",            path: "/calc/oee-calculator",               icon: FactoryIcon },
      { name: "Takt Time & Cycle Time",    path: "/calc/takt-time-calculator",         icon: Clock },
      { name: "Process Capability",        path: "/calc/process-capability",           icon: Activity },
      { name: "NIOSH Lifting Equation",    path: "/calc/niosh-lifting-equation",       icon: Activity },
      { name: "MTBF / MTTR / Availability",path: "/calc/mtbf-calculator",              icon: Clock },
      { name: "EOQ / Reorder Point",       path: "/calc/eoq-calculator",               icon: Database },
      { name: "Queuing Theory (M/M/1,c)", path: "/calc/queuing-calculator",           icon: BarChart2 },
      { name: "Line Balancing",            path: "/calc/line-balancing",               icon: Layers },
      { name: "Throughput & WIP",          path: "/calc/throughput-wip",               icon: TrendingUp },
      { name: "Statistical Process Control",path: "/calc/spc-calculator",             icon: BarChart3 },
    ],
  },
  {
    key: "scada",
    label: "SCADA & Controls",
    emoji: "🎛",
    tools: [
      { name: "PID Tuning Calculator",     path: "/calc/pid-tuning",                   icon: Settings },
      { name: "Modbus RTU Timing",         path: "/calc/modbus-rtu-timing",            icon: Network },
      { name: "RS-485 Bus Design",         path: "/calc/rs485-bus-design",             icon: Network },
      { name: "Fiber Optic Link Budget",   path: "/calc/fiber-link-budget",            icon: Zap },
      { name: "PoE Switch Budget",         path: "/calc/poe-budget",                   icon: Server },
      { name: "Control Loop Response",     path: "/calc/control-loop-response",        icon: Activity },
      { name: "SCADA Tag Bandwidth",       path: "/calc/scada-tag-bandwidth",          icon: Database },
      { name: "Industrial Ethernet Calc",  path: "/calc/industrial-ethernet",          icon: Network },
      { name: "PLC Scan Time",             path: "/calc/plc-scan-time",                icon: Cpu },
      { name: "P&ID Loop Count",           path: "/calc/pid-loop-count",               icon: Activity },
      { name: "4–20 mA Signal",            path: "/calc/ma-signal-calculator",         icon: Activity },
      { name: "RTD Resistance (PT100)",    path: "/calc/rtd-calculator",               icon: Thermometer },
      { name: "Motor Starter",             path: "/calc/motor-starter-calculator",     icon: Zap },
      { name: "VFD Sizing",                path: "/calc/vfd-sizing-calculator",        icon: Zap },
    ],
  },
  {
    key: "automation",
    label: "Drives & Automation",
    emoji: "⚡",
    tools: [
      { name: "VFD / Drive Sizer",         path: "/autospec/vfd-sizer",               icon: Zap },
      { name: "Motor & Load Calc",         path: "/autospec/motor-load",              icon: Activity },
      { name: "Servo Inertia Ratio",       path: "/autospec/inertia",                 icon: Cpu },
      { name: "Braking Resistor",          path: "/autospec/braking-resistor",        icon: Flame },
      { name: "Soft Starter Selector",     path: "/autospec/starter-selector",        icon: Layers },
      { name: "Power Factor Correction",   path: "/autospec/power-factor",            icon: TrendingUp },
      { name: "Robot Joint Torque",        path: "/autospec/robot-joint",             icon: Activity },
      { name: "Motion Profile Builder",    path: "/autospec/motion-profile",          icon: LineChart },
      { name: "Harmonic THD (IEEE 519)",   path: "/autospec/harmonic-thd",            icon: Zap },
      { name: "Acceleration Time",         path: "/autospec/accel-time",              icon: TrendingUp },
      { name: "Panel Heat Dissipation",    path: "/autospec/panel-heat",              icon: Thermometer },
      { name: "PLC I/O Sizing & BOM",     path: "/calc/plc-io-sizing",               icon: ListChecks },
      { name: "4-20 mA Loop Budget",       path: "/calc/loop-power-budget",           icon: Cpu },
      { name: "Thermocouple Calculator",   path: "/calc/thermocouple-calculator",     icon: Thermometer },
      { name: "Loop Scaling Calculator",   path: "/calc/loop-scaling-calculator",     icon: Activity },
    ],
  },
  {
    key: "cyber",
    label: "Cybersecurity",
    emoji: "🔒",
    tools: [
      { name: "CVSS v3.1 Calculator",      path: "/calc/cvss-calculator",             icon: ShieldAlert },
      { name: "Password Entropy",          path: "/calc/password-entropy",            icon: ShieldCheck },
      { name: "NIST 800-171 Tracker",      path: "/calc/nist-800-171",                icon: ShieldAlert },
      { name: "JWT Decoder",               path: "/calc/jwt-decoder",                 icon: Code2 },
      { name: "Hash Generator (SHA)",      path: "/calc/hash-generator",              icon: Hash },
      { name: "HTTP Security Headers",     path: "/calc/http-security-headers",       icon: Layers },
      { name: "IP Address Classifier",     path: "/calc/ip-classifier",               icon: Network },
      { name: "Port Risk Reference",       path: "/calc/port-risk",                   icon: Database },
      { name: "PQC Inventory Scanner",     path: "/calc/pqc-inventory",               icon: Lock },
      { name: "PQC Migration Roadmap",     path: "/calc/pqc-migration-roadmap",       icon: ArrowRightLeft },
      { name: "PQC Suite Recommender",     path: "/calc/pqc-suite-recommender",       icon: ShieldCheck },
      { name: "Crypto-Agility Scorecard",  path: "/calc/crypto-agility-scorecard",    icon: ShieldCheck },
      { name: "PQC Bandwidth Estimator",   path: "/calc/pqc-bandwidth",               icon: Gauge },
      { name: "HNDL Adversary Cost",       path: "/calc/hndl-adversary-cost",         icon: ShieldAlert },
      { name: "KAT Verifier (PQC)",        path: "/calc/kat-verifier",                icon: CheckSquare },
    ],
  },
];

const TOTAL_TOOLS = ALL_CATEGORIES.reduce((n, cat) => n + cat.tools.length, 0);

interface Props {
  open: boolean;
  onClose: () => void;
}

export function MobileCalcSheet({ open, onClose }: Props) {
  const [location] = useLocation();
  const [query, setQuery] = useState("");
  const [openCats, setOpenCats] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  // Auto-focus search when sheet opens
  useEffect(() => {
    if (open) {
      setTimeout(() => searchRef.current?.focus(), 150);
    } else {
      setQuery("");
    }
  }, [open]);

  // Close on navigation
  useEffect(() => { onClose(); }, [location]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lock body scroll while open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const q = query.trim().toLowerCase();

  // When searching, flatten across all categories
  const isSearching = q.length > 0;
  const filteredCats = ALL_CATEGORIES.map(cat => ({
    ...cat,
    tools: cat.tools.filter(t => t.name.toLowerCase().includes(q)),
  })).filter(cat => isSearching
    ? cat.tools.length > 0
    : true
  );

  const toggleCat = (key: string) => {
    setOpenCats(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col md:hidden" aria-modal="true" role="dialog" aria-label="Calculator menu">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Sheet — slides up from bottom, takes ~90% of viewport */}
      <div className="relative z-10 mt-auto w-full h-[92dvh] flex flex-col rounded-t-2xl bg-card border-t border-border/60 shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-border/40 shrink-0">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-foreground">Calculators</div>
            <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mt-0.5">
              {TOTAL_TOOLS} tools across {ALL_CATEGORIES.length} categories
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg border border-border/60 text-muted-foreground hover:text-foreground transition-colors shrink-0"
            aria-label="Close calculator menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-border/30 shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search calculators…"
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-background border border-border/60 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50"
            />
          </div>
        </div>

        {/* Category list */}
        <div className="flex-1 overflow-y-auto">
          {filteredCats.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center gap-2 text-muted-foreground">
              <Search className="w-8 h-8 opacity-30" />
              <p className="text-sm">No calculators match "{query}"</p>
            </div>
          )}

          {filteredCats.map(cat => {
            const isCatOpen = isSearching || openCats.has(cat.key);
            const hasActive = cat.tools.some(t => location.startsWith(t.path));

            return (
              <div key={cat.key} className="border-b border-border/20 last:border-0">
                {/* Category header */}
                <button
                  onClick={() => !isSearching && toggleCat(cat.key)}
                  className={cn(
                    "w-full flex items-center gap-3 px-4 py-3 text-left transition-colors",
                    isSearching ? "cursor-default" : "hover:bg-muted/30",
                    hasActive ? "text-primary" : "text-foreground"
                  )}
                  aria-expanded={isCatOpen}
                >
                  <span className="text-base leading-none shrink-0">{cat.emoji}</span>
                  <span className="flex-1 text-sm font-medium">{cat.label}</span>
                  <span className="text-[10px] font-mono text-muted-foreground shrink-0 mr-1">
                    {isSearching ? cat.tools.length : cat.tools.length}
                  </span>
                  {!isSearching && (
                    <ChevronDown className={cn(
                      "w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150",
                      isCatOpen ? "rotate-180" : ""
                    )} />
                  )}
                </button>

                {/* Tools list */}
                {isCatOpen && (
                  <div className="pb-1">
                    {cat.tools.map(tool => {
                      const isActive = location.startsWith(tool.path);
                      const Icon = tool.icon;
                      const isExternal = !tool.path.startsWith("/projects");
                      return (
                        <a
                          key={tool.path}
                          href={tool.path}
                          {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                          className={cn(
                            "flex items-center gap-3 px-5 py-2.5 text-sm transition-colors group",
                            isActive
                              ? "text-primary bg-primary/10"
                              : "text-foreground/80 hover:bg-muted/40 hover:text-foreground"
                          )}
                        >
                          <Icon className={cn(
                            "w-4 h-4 shrink-0",
                            isActive ? "text-primary" : "text-muted-foreground"
                          )} />
                          <span className="flex-1 truncate">{tool.name}</span>
                          {isExternal && (
                            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity shrink-0" />
                          )}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Bottom safe-area padding */}
          <div className="h-6" />
        </div>
      </div>
    </div>
  );
}
