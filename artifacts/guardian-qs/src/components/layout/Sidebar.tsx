import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Camera, MessageSquare, LineChart, FileText, Settings,
  ShieldCheck, HardHat, FileSpreadsheet, Shield, Scale, FileCode2, Mail,
  BookOpen, Users, Brain, Zap, LogOut, CreditCard, UserCircle2, Network, Sparkles,
  Atom, Lock, CalendarDays, Radiation, BarChart3, Hash, CheckSquare, Trash2,
  Timer, FlaskConical, Ruler, Activity, Grid3x3, Flame, Database,
  ExternalLink, Wind, Sigma, Droplets, CalendarClock, Gauge, Thermometer,
  BatteryCharging, Server, DollarSign, Cable, TrendingDown, Layers, Cpu,
  ShieldAlert, TrendingUp, ChevronDown, ChevronRight, Waves, Building2,
  Binary, Clock, BarChart2, Tag, Cog, ListChecks, FactoryIcon, RefreshCw, Code2,
  CalendarCheck, Briefcase, NotebookPen, ArrowRightLeft,
  ClipboardList, Search, AlertTriangle, Wrench, Hammer, Download, Info,
  GitMerge, Package, Radio, Swords, Navigation, Heart, Globe, Crosshair,
  Star, Pill, EyeOff, FileCheck2,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { isAdminEmail } from "@workspace/admin-emails";

interface SidebarProps {
  projectId?: string;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

const GQS_PRO_FEATURES = [
  { name: "Program Dashboard",      path: "/program",            icon: Briefcase,    desc: "Cross-project EVM · schedule · risk" },
  { name: "Schedule Snapshot",      path: "/schedule-snapshot",  icon: CalendarCheck,desc: "Baseline vs. actual schedule view" },
  { name: "Site Intelligence Brief",path: "/site-intelligence",  icon: Brain,        desc: "AI-generated site condition summary" },
];

const CALC_CATEGORIES = [
  {
    key: "nuclear",
    label: "Nuclear D&D",
    tools: [
      { name: "DCGL Calculator",           path: "/calc/dcgl-calculator",                  icon: Radiation },
      { name: "WRS / Sign Test",           path: "/calc/wrs-calculator",                   icon: BarChart3 },
      { name: "Sample Size Calc",          path: "/calc/sample-size-calculator",           icon: Hash },
      { name: "MDA / MDC Calculator",      path: "/calc/mda-calculator",                   icon: Activity },
      { name: "ALARA Dose Estimator",      path: "/calc/alara-calculator",                 icon: Activity },
      { name: "DAC Calculator",            path: "/calc/dac-calculator",                   icon: Wind },
      { name: "Air Sample Report",         path: "/calc/air-sample-calculator",             icon: FlaskConical },
      { name: "Smear Analysis",            path: "/calc/smear-analysis-calculator",         icon: FlaskConical },
      { name: "Smear → Waste Class",       path: "/calc/smear-converter",                  icon: FlaskConical },
      { name: "Dose Rate & Stay Time",     path: "/calc/dose-rate-stay-time",               icon: Activity },
      { name: "Sum of Fractions",          path: "/calc/sum-of-fractions",                 icon: Sigma },
      { name: "Waste Classification",      path: "/calc/waste-classification",             icon: Trash2 },
      { name: "Point & Line Source",       path: "/calc/source-geometry-calculator",        icon: Radiation },
      { name: "NuDat Live Database",       path: "/calc/nudat-lookup",                      icon: Atom },
      { name: "Radioactive Decay",         path: "/calc/radioactive-decay-calculator",     icon: Radiation },
      { name: "Radiation Unit Converter",  path: "/calc/radiation-unit-converter",         icon: Zap },
      { name: "Specific Activity",         path: "/calc/specific-activity-calculator",     icon: Radiation },
      { name: "Shielding Calculator",      path: "/calc/shielding-calculator",             icon: ShieldCheck },
      { name: "Radiation Shielding",       path: "/calc/radiation-shielding-calculator",   icon: ShieldCheck },
      { name: "Hot Spot Evaluator",        path: "/calc/hotspot-evaluator",                icon: Flame },
      { name: "Scan Grid Planner",         path: "/calc/scan-planner",                     icon: Grid3x3 },
      { name: "Radioactive Storage",       path: "/calc/decay-storage",                    icon: Timer },
      { name: "Data Normalizer",           path: "/calc/data-normalizer",                  icon: Database },
      { name: "Decon Method Selector",     path: "/calc/decon-method-selector",            icon: Droplets },
      { name: "Groundwater Dose Model",    path: "/calc/groundwater-dose-model",           icon: Droplets },
      { name: "Decom Cost Estimate",       path: "/calc/decom-cost-estimate",              icon: DollarSign },
      { name: "Hot Cell Decommissioning",  path: "/calc/hot-cell-decommissioning",         icon: Radiation },
      { name: "Lead-on-Pipe Calculator",   path: "/calc/lead-on-pipe-calculator",          icon: ShieldCheck },
      { name: "NDA Report Builder",        path: "/calc/nda-report",                       icon: FileText },
      { name: "Smear Swipe Rollup",        path: "/calc/smear-rollup",                     icon: FlaskConical },
      { name: "Contamination Area Mapper", path: "/calc/contamination-mapper",             icon: Grid3x3 },
      { name: "ALARA Dose Budget",         path: "/calc/alara-dose-budget",                icon: Activity },
      { name: "RWP Builder",               path: "/calc/rwp-builder",                      icon: ClipboardList },
    ],
  },
  {
    key: "datacenter",
    label: "Data Center",
    tools: [
      { name: "Wellhead Gas to Power",     path: "/calc/wellhead-gas-to-power",            icon: Flame },
      { name: "Containerized DC Balance",  path: "/calc/containerized-dc-power-balance",   icon: Server },
      { name: "Gas Gen Fleet Topology",    path: "/calc/gas-generator-fleet-topology",     icon: Network },
      { name: "Grid Feasibility Suite",    path: "/calc/dc-grid-feasibility",              icon: Zap },
      { name: "BESS Sizing",               path: "/calc/bess-sizing",               icon: Zap },
      { name: "Direct Liquid Cooling",     path: "/calc/direct-liquid-cooling",      icon: Thermometer },
      { name: "On-Site Generation",        path: "/calc/on-site-generation",          icon: Zap },
      { name: "Water Consumption & Rights",path: "/calc/water-consumption-estimator", icon: Gauge },
      { name: "WBGT / Heat Stress",        path: "/calc/wbgt-heat-stress",            icon: Activity },
      { name: "Chilled Water System",      path: "/calc/chilled-water-system",             icon: Thermometer },
      { name: "Cooling Tower Sizing",      path: "/calc/cooling-tower-sizing",             icon: Thermometer },
      { name: "Economizer / Free Cooling", path: "/calc/economizer-analysis",              icon: Gauge },
      { name: "PUE Calculator",            path: "/calc/pue-calculator",                   icon: Gauge },
      { name: "Cooling Load Calc",         path: "/calc/dc-cooling-calculator",            icon: Thermometer },
      { name: "UPS Runtime Calc",          path: "/calc/ups-runtime-calculator",           icon: BatteryCharging },
      { name: "Generator Sizing",          path: "/calc/generator-sizing-calculator",      icon: Zap },
      { name: "Rack Capacity Planner",     path: "/calc/rack-capacity-planner",            icon: Server },
      { name: "Data Center TCO",           path: "/calc/data-center-tco",                 icon: DollarSign },
      { name: "Tier Classifier",           path: "/calc/dc-tier-classifier",               icon: Server },
      { name: "Load Bank Sizing",          path: "/calc/dc-load-bank-sizing",              icon: Zap },
      { name: "UPS Transfer & Ride-Through",path: "/calc/ups-transfer-time",              icon: BatteryCharging },
      { name: "Commissioning Planner",     path: "/calc/dc-commissioning-planner",         icon: Activity },
      { name: "Redundancy Sizing (N+1/2N)", path: "/calc/dc-redundancy-sizing",            icon: Server },
      { name: "Availability & MTBF",       path: "/calc/dc-availability-mtbf",             icon: BarChart2 },
    ],
  },
  {
    key: "project-controls",
    label: "Project Controls",
    tools: [
      { name: "EVM Dashboard",             path: "/calc/evm-dashboard",                    icon: BarChart2 },
      { name: "Unit Rate & Productivity",  path: "/calc/unit-rate-calculator",              icon: TrendingUp },
      { name: "EVM Calculator",            path: "/calc/evm-calculator",                   icon: TrendingUp },
      { name: "TCPI Calculator",           path: "/calc/tcpi-calculator",                  icon: TrendingUp },
      { name: "EAC Method Selector",       path: "/calc/eac-calculator",                   icon: BarChart2 },
      { name: "Float Burn Rate",           path: "/calc/float-burn-rate",                  icon: Clock },
      { name: "Schedule Compression",      path: "/calc/schedule-compression",             icon: Zap },
      { name: "S-Curve Generator",         path: "/calc/s-curve-generator",                icon: Activity },
      { name: "Labor Rate / Burden",       path: "/calc/labor-rate-calculator",            icon: DollarSign },
      { name: "Timeline Estimator",        path: "/calc/timeline-estimator",               icon: CalendarClock },
      { name: "Construction Feasibility",  path: "/calc/construction-feasibility",         icon: Building2 },
      { name: "Risk Register",             path: "/calc/risk-register",                    icon: AlertTriangle },
      { name: "Project Status Report",     path: "/calc/project-status-report",            icon: BarChart2 },
      { name: "Three-Point Estimate",      path: "/calc/three-point-estimate",             icon: Activity },
      { name: "Change Control Register",   path: "/calc/change-control",                   icon: ClipboardList },
      { name: "Config Management Register",path: "/calc/config-management",                icon: ListChecks },
    ],
  },
  {
    key: "ogp",
    label: "Oil, Gas & Process",
    tools: [
      { name: "Pipeline Pressure Drop",    path: "/calc/pipeline-pressure-drop",           icon: Waves },
      { name: "Pump BHP / Motor HP",       path: "/calc/pump-calculator",                  icon: Activity },
      { name: "Compressor Power",          path: "/calc/compressor-calculator",            icon: Wind },
      { name: "ASME B31.3 Wall Thickness", path: "/calc/pipe-wall-thickness",              icon: Layers },
      { name: "DP Flow Calculator",        path: "/calc/dp-flow-calculator",               icon: Droplets },
      { name: "H₂S Safety Zones",         path: "/calc/h2s-safety-calculator",            icon: Wind },
      { name: "PSV Sizing — API 520",      path: "/calc/psv-sizing",                       icon: Gauge },
      { name: "API Gravity & Density",     path: "/calc/api-gravity-converter",            icon: Droplets },
      { name: "Gas Z-Factor (Hall-Y)",     path: "/calc/gas-z-factor",                     icon: Droplets },
    ],
  },
  {
    key: "civil",
    label: "Civil, Structural & Electrical",
    tools: [
      { name: "ASCE 7 Seismic Hazard",    path: "/calc/seismic-hazard",                   icon: Activity },
      { name: "Soil Profile — SSURGO",    path: "/calc/soil-profile",                     icon: Layers },
      { name: "Concrete Mix Design",       path: "/calc/concrete-mix-design",              icon: Building2 },
      { name: "Beam Load & Deflection",    path: "/calc/beam-calculator",                  icon: Building2 },
      { name: "Soil Bearing Capacity",     path: "/calc/soil-bearing-capacity",            icon: Layers },
      { name: "Earthwork Cut & Fill",      path: "/calc/earthwork-volume",                 icon: Layers },
      { name: "Retaining Wall Stability",  path: "/calc/retaining-wall",                   icon: Building2 },
      { name: "Manning's Flow Equation",   path: "/calc/mannings-equation",                icon: Droplets },
      { name: "Hazen-Williams Pipe Size",  path: "/calc/hazen-williams",                   icon: Droplets },
      { name: "Steel Section Properties",  path: "/calc/steel-section-properties",         icon: Activity },
      { name: "Precipitation IDF — NOAA", path: "/calc/precipitation-idf",                icon: Droplets },
      { name: "Arc Flash Calculator",      path: "/calc/arc-flash-calculator",             icon: Zap },
      { name: "Fault Current Calc",        path: "/calc/fault-current-calculator",         icon: Cable },
      { name: "Wire Sizing (NEC 310)",     path: "/calc/wire-sizing-calculator",           icon: Cable },
      { name: "Voltage Drop Calc",         path: "/calc/voltage-drop-calculator",          icon: TrendingDown },
      { name: "Conduit Fill (NEC Ch. 9)", path: "/calc/conduit-fill-calculator",          icon: Layers },
      { name: "Motor Circuit (NEC 430)",   path: "/calc/motor-circuit-calculator",         icon: Activity },
      { name: "Power Factor Correction",   path: "/calc/power-factor-correction",          icon: TrendingUp },
      { name: "Transformer Sizing",        path: "/calc/transformer-sizing",               icon: Zap },
      { name: "Panel Schedule Builder",    path: "/calc/panel-schedule-builder",           icon: Zap },
      { name: "Grounding System Design",   path: "/calc/grounding-system-design",          icon: Zap },
      { name: "Motor Starting Analysis",   path: "/calc/motor-starting-analysis",          icon: Activity },
    ],
  },
  {
    key: "mechanical",
    label: "Mechanical & Machine Shop",
    tools: [
      { name: "Fluid Properties — NIST",  path: "/calc/fluid-properties",                 icon: Thermometer },
      { name: "Gear & Belt Drive",         path: "/calc/gear-drive-calculator",            icon: Settings },
      { name: "Bearing Life (L10)",        path: "/calc/bearing-life-calculator",          icon: Activity },
      { name: "Shaft Torsion & Key",       path: "/calc/shaft-key-calculator",             icon: Settings },
      { name: "Hydraulic Cylinder",        path: "/calc/hydraulic-cylinder-calculator",    icon: Droplets },
      { name: "Spring Design",             path: "/calc/spring-design-calculator",         icon: Activity },
      { name: "Thermal Expansion",         path: "/calc/thermal-expansion-calculator",     icon: Thermometer },
      { name: "LMTD Heat Exchanger",       path: "/calc/heat-exchanger-lmtd",              icon: Thermometer },
      { name: "Bolt Torque Calculator",    path: "/calc/fastener-torque-calculator",       icon: Settings },
      { name: "ASME VIII Pressure Vessel", path: "/calc/pressure-vessel-design",           icon: Layers },
      { name: "Fan & Blower Sizing",       path: "/calc/fan-sizing",                       icon: Wind },
      { name: "Psychrometric Calculator",  path: "/calc/psychrometric-calculator",         icon: Thermometer },
    ],
  },
  {
    key: "computer",
    label: "Computer, Electronics & Software",
    tools: [
      { name: "IP Subnet / CIDR",          path: "/calc/subnet-calculator",                icon: Network },
      { name: "Binary / Hex / Decimal",    path: "/calc/base-converter",                   icon: Binary },
      { name: "Data Transfer Time",        path: "/calc/data-transfer-time",               icon: Activity },
      { name: "RAID Calculator",           path: "/calc/raid-calculator",                  icon: Server },
      { name: "Resistor Color Code",       path: "/calc/resistor-color-code",              icon: Cpu },
      { name: "RC Time Constant",          path: "/calc/rc-time-constant",                 icon: Activity },
      { name: "Op-Amp Gain",               path: "/calc/op-amp-gain",                      icon: Cpu },
      { name: "Voltage Divider",           path: "/calc/voltage-divider",                  icon: Zap },
      { name: "555 Timer Calculator",      path: "/calc/timer-555-calculator",             icon: Timer },
      { name: "RLC Resonance Calculator",  path: "/calc/rlc-resonance",                    icon: Activity },
      { name: "PCB Trace Width (IPC-2221)",path: "/calc/pcb-trace-width",                  icon: Cpu },
      { name: "DORA Metrics Calculator",   path: "/calc/dora-metrics",                     icon: BarChart2 },
      { name: "Semantic Version Calc",     path: "/calc/semver-calculator",                icon: Tag },
      { name: "CI/CD Pipeline Analyzer",  path: "/calc/ci-pipeline",                      icon: Layers },
      { name: "Jenkins Capacity Planner",  path: "/calc/jenkins-capacity",                 icon: Server },
      { name: "Git Command Builder",       path: "/calc/git-command-builder",              icon: Code2 },
      { name: "Jenkinsfile Generator",     path: "/calc/jenkinsfile-generator",            icon: FileCode2 },
      { name: "SLA & Uptime Calculator",   path: "/calc/sla-uptime",                       icon: Clock },
      { name: "Cron Expression Builder",   path: "/calc/cron-builder",                     icon: CalendarClock },
      { name: "K8s Resource Planner",      path: "/calc/k8s-resource-planner",             icon: Cpu },
      { name: "Load Test Calculator",      path: "/calc/load-test-calculator",             icon: Activity },
      { name: "API Retry & Backoff",       path: "/calc/api-retry-backoff",                icon: RefreshCw },
      { name: "Sprint Velocity Planner",   path: "/calc/sprint-planner",                   icon: TrendingUp },
    ],
  },
  {
    key: "industrial-eng",
    label: "Industrial Eng.",
    tools: [
      { name: "OEE Calculator",            path: "/calc/oee-calculator",                   icon: FactoryIcon },
      { name: "Takt Time & Cycle Time",    path: "/calc/takt-time-calculator",             icon: Clock },
      { name: "Process Capability",        path: "/calc/process-capability",               icon: Activity },
      { name: "NIOSH Lifting Equation",    path: "/calc/niosh-lifting-equation",           icon: Activity },
      { name: "MTBF / MTTR / Availability",path: "/calc/mtbf-calculator",                  icon: Clock },
      { name: "EOQ / Reorder Point",       path: "/calc/eoq-calculator",                   icon: Database },
      { name: "Queuing Theory (M/M/1,c)", path: "/calc/queuing-calculator",               icon: BarChart2 },
      { name: "Line Balancing",            path: "/calc/line-balancing",                   icon: Layers },
    ],
  },
  {
    key: "scada-ctrl",
    label: "SCADA & Ctrl.",
    tools: [
      { name: "PID Tuning Calculator",     path: "/calc/pid-tuning",                       icon: Settings },
      { name: "Modbus RTU Timing",         path: "/calc/modbus-rtu-timing",                icon: Network },
      { name: "RS-485 Bus Design",         path: "/calc/rs485-bus-design",                 icon: Network },
      { name: "Fiber Optic Link Budget",   path: "/calc/fiber-link-budget",                icon: Zap },
      { name: "PoE Switch Budget",         path: "/calc/poe-budget",                       icon: Server },
      { name: "Control Loop Response",     path: "/calc/control-loop-response",            icon: Activity },
      { name: "SCADA Tag Bandwidth",       path: "/calc/scada-tag-bandwidth",              icon: Database },
      { name: "Industrial Ethernet Calc",  path: "/calc/industrial-ethernet",              icon: Network },
    ],
  },
  {
    key: "automation",
    label: "Drives & Auto.",
    tools: [
      { name: "VFD / Drive Sizer",         path: "/autospec/vfd-sizer",                           icon: Zap },
      { name: "Motor & Load Calc",         path: "/autospec/motor-load",                          icon: Activity },
      { name: "Servo Inertia Ratio",       path: "/autospec/inertia",                             icon: Cpu },
      { name: "Braking Resistor",          path: "/autospec/braking-resistor",                    icon: Flame },
      { name: "Soft Starter Selector",     path: "/autospec/starter-selector",                    icon: Layers },
      { name: "Power Factor Correction",   path: "/autospec/power-factor",                        icon: TrendingUp },
      { name: "Robot Joint Torque",        path: "/autospec/robot-joint",                         icon: Activity },
      { name: "Motion Profile Builder",    path: "/autospec/motion-profile",                      icon: LineChart },
      { name: "Harmonic THD (IEEE 519)",   path: "/autospec/harmonic-thd",                        icon: Zap },
      { name: "Acceleration Time",         path: "/autospec/accel-time",                          icon: TrendingUp },
      { name: "Panel Heat Dissipation",    path: "/autospec/panel-heat",                          icon: Thermometer },
      { name: "PLC I/O Sizing & BOM",     path: "/calc/plc-io-sizing",                    icon: ListChecks },
      { name: "DP Flow Calculator",        path: "/calc/dp-flow-calculator",               icon: Droplets },
      { name: "4-20 mA Loop Budget",       path: "/calc/loop-power-budget",                icon: Cpu },
      { name: "RTD Calculator",            path: "/calc/rtd-calculator",                   icon: Thermometer },
      { name: "Thermocouple Calculator",   path: "/calc/thermocouple-calculator",          icon: Thermometer },
      { name: "Loop Scaling Calculator",   path: "/calc/loop-scaling-calculator",          icon: Activity },
    ],
  },
  {
    key: "cybersecurity",
    label: "Cybersecurity",
    tools: [
      { name: "CISA KEV Catalog",          path: "/kev-catalog",                           icon: Radio },
      { name: "Evidence Relay Bridge",     path: "/evidence-relay",                        icon: Radio },
      { name: "SpiderClaw Platform Hub",      path: "/zeroclaw-platforms",                    icon: Radio },
      { name: "SpiderClaw Compliance",       path: "/zeroclaw-compliance",                   icon: ShieldAlert },
      { name: "CMMC L2 Evidence Hub",      path: "/cmmc-evidence",                         icon: ShieldCheck },
      { name: "CMMC Posture Monitor",      path: "/cmmc-monitor",                          icon: Activity },
      { name: "SIEM Receipt Bridge",       path: "/siem-bridge",                           icon: Zap },
      { name: "Cross-Platform SDK",        path: "/sdk-console",                           icon: Package },
      { name: "CVSS v3.1 Calculator",      path: "/calc/cvss-calculator",                  icon: Shield },
      { name: "Password Entropy",          path: "/calc/password-entropy",                 icon: ShieldCheck },
      { name: "NIST 800-171 Tracker",     path: "/calc/nist-800-171",                     icon: ShieldAlert },
      { name: "JWT Decoder",               path: "/calc/jwt-decoder",                      icon: Code2 },
      { name: "Hash Generator (SHA)",      path: "/calc/hash-generator",                   icon: Hash },
      { name: "HTTP Security Headers",     path: "/calc/http-security-headers",            icon: Layers },
      { name: "IP Address Classifier",     path: "/calc/ip-classifier",                    icon: Network },
      { name: "Port Risk Reference",       path: "/calc/port-risk",                        icon: Database },
      { name: "PQC Inventory Scanner",     path: "/calc/pqc-inventory",                    icon: Lock },
      { name: "PQC Migration Roadmap",     path: "/calc/pqc-migration-roadmap",            icon: ArrowRightLeft },
      { name: "PQC Bandwidth Estimator",   path: "/calc/pqc-bandwidth",                    icon: Gauge },
      { name: "Crypto-Agility Scorecard",  path: "/calc/crypto-agility-scorecard",         icon: ShieldCheck },
      { name: "PQC Suite Recommender",     path: "/calc/pqc-suite-recommender",            icon: Sparkles },
      { name: "HNDL Adversary Cost",       path: "/calc/hndl-adversary-cost",              icon: AlertTriangle },
      { name: "KAT Verifier (PQC)",        path: "/calc/kat-verifier",                     icon: CheckSquare },
    ],
  },
];

export function Sidebar({ projectId, mobileOpen, onMobileClose }: SidebarProps) {
  const [location] = useLocation();
  const { userEmail, signOut, openBillingPortal } = useAuth();
  const [expandedCalc, setExpandedCalc] = useState<string | null>(null);
  const { t } = useTranslation();
  // Translate calculator-category labels by their stable `key`. The English
  // label in CALC_CATEGORIES is the fallback shown when no translation exists.
  const tCat = (key: string, fallback: string) => t(`guardianQs.sidebar.cat.${key}`, fallback);

  // Auto-close mobile nav when the user navigates to a new route
  const prevLocationRef = useRef(location);
  useEffect(() => {
    if (mobileOpen && onMobileClose && prevLocationRef.current !== location) {
      onMobileClose();
    }
    prevLocationRef.current = location;
  }, [location, mobileOpen, onMobileClose]);

  const isAdminUser = isAdminEmail(userEmail);

  type NavItem = { name: string; path: string; icon: React.ElementType };
  type GroupColor = "default" | "sky" | "orange" | "amber" | "emerald" | "cyan" | "teal" | "rose";
  type NavGroup = { label: string; color?: GroupColor; items: NavItem[] };

  // ── Sidebar palette ──────────────────────────────────────────────────────────
  // Use full-opacity brand tokens so text pops on the near-black card bg.
  //   • label / dots  → text-primary (#00E5FF Neon Cyan) — bright, on-brand
  //   • nav labels    → text-white/90 — crisp white, easy to scan
  //   • icons idle    → text-slate-400 — neutral mid-gray (no dark-teal wash)
  //   • icons active  → text-primary   — cyan highlight
  //   • active row    → bg-primary/15 + border-primary/40
  const GROUP_STYLES: Record<GroupColor, {
    dot: string; label: string;
    text: string; hover: string;
    active: string; icon: string; iconHover: string; iconActive: string;
  }> = {
    default: {
      dot: "bg-primary",        label: "text-primary",
      text: "text-white/90",    hover: "hover:bg-primary/10 hover:text-white",
      active: "bg-primary/15 text-white border border-primary/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-primary", iconActive: "text-primary",
    },
    sky: {
      dot: "bg-primary",        label: "text-primary",
      text: "text-white/90",    hover: "hover:bg-primary/10 hover:text-white",
      active: "bg-primary/15 text-white border border-primary/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-primary", iconActive: "text-primary",
    },
    orange: {
      dot: "bg-orange-400",     label: "text-orange-400",
      text: "text-white/90",    hover: "hover:bg-orange-500/10 hover:text-white",
      active: "bg-orange-500/15 text-white border border-orange-500/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-orange-400", iconActive: "text-orange-400",
    },
    amber: {
      dot: "bg-primary",        label: "text-primary",
      text: "text-white/90",    hover: "hover:bg-primary/10 hover:text-white",
      active: "bg-primary/15 text-white border border-primary/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-primary", iconActive: "text-primary",
    },
    emerald: {
      dot: "bg-primary",        label: "text-primary",
      text: "text-white/90",    hover: "hover:bg-primary/10 hover:text-white",
      active: "bg-primary/15 text-white border border-primary/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-primary", iconActive: "text-primary",
    },
    cyan: {
      dot: "bg-cyan-400",       label: "text-cyan-400",
      text: "text-white/90",    hover: "hover:bg-cyan-500/10 hover:text-white",
      active: "bg-cyan-500/15 text-white border border-cyan-500/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-cyan-400", iconActive: "text-cyan-400",
    },
    teal: {
      dot: "bg-teal-400",       label: "text-teal-400",
      text: "text-white/90",    hover: "hover:bg-teal-500/10 hover:text-white",
      active: "bg-teal-500/15 text-white border border-teal-500/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-teal-400", iconActive: "text-teal-400",
    },
    rose: {
      dot: "bg-rose-400",       label: "text-rose-400",
      text: "text-white/90",    hover: "hover:bg-rose-500/10 hover:text-white",
      active: "bg-rose-500/15 text-white border border-rose-500/40",
      icon: "text-slate-400",   iconHover: "group-hover:text-rose-400", iconActive: "text-rose-400",
    },
  };

  const globalNavGroups: NavGroup[] = [
    ...(["cpweaeo@gmail.com","kojie@kojie.works","kojie@guardianposse.com"].includes((userEmail ?? "").toLowerCase()) ? [{
      label: "⌘ Kojie Command",
      color: "amber" as GroupColor,
      items: [
        { name: "Site Command Center",    path: "/site-command-center",        icon: Crosshair },
        { name: "Kojie Hub",              path: "/kojie",                      icon: Star },
        { name: "PCM Testbed",            path: "/guardianposse-grid/pcm-testbed", icon: FlaskConical },
        { name: "SpiderClaw V2",          path: "/spiderclaw-v2",              icon: Shield },
        { name: "Pi Telemetry Mesh",      path: "/pi-telemetry",               icon: Cpu },
        { name: "Compliance Command",     path: "/spiderclaw-compliance-portal", icon: ShieldCheck },
        { name: "Sovereign Messenger",    path: "/sovereign-messenger-service", icon: Lock },
        { name: "Automations",            path: "/automations",                icon: Zap },
      ],
    }] : []),
    {
      // Schedules are the primary source-of-truth document for every project.
      // Keep these tools surfaced above everything else in the outer menu.
      label: "Schedules & Intelligence",
      color: "emerald",
      items: [
        { name: "Upload Schedule",         path: "/schedule-snapshot", icon: FileSpreadsheet },
        { name: "Program Dashboard",       path: "/program",           icon: Briefcase },
        { name: "Site Intelligence Brief", path: "/site-intelligence", icon: Brain },
      ],
    },
    {
      label: "Platform",
      color: "default",
      items: [
        { name: "How It Works",         path: "/intelligence", icon: Sparkles },
        { name: "Field Mode",           path: "/field-mode",   icon: Hammer },
        { name: "AI Console (Spark)",   path: "/ai-console",   icon: Cpu },
        { name: "Download for Windows", path: "/downloads",    icon: Download },
        { name: "System Reports",       path: "/reports",      icon: FileText },
        { name: "Project Calendar",     path: "/calendar",     icon: CalendarDays },
        { name: "Command Log",          path: "/command-log",  icon: NotebookPen },
      ],
    },
    {
      label: "AI Governer",
      color: "sky",
      items: [
        { name: "AI Governor Hub",         path: "/ai-governer",      icon: Brain },
        { name: "Gov^rnd Agent Chain",     path: "/gov-agent-chain",  icon: Network },
        { name: "CTF Alignment Chain",     path: "/ctf-alignment",    icon: Heart },
        { name: "AI Risk Register",        path: "/ai-risk-register", icon: ShieldAlert },
        { name: "AI Console (Spark)",      path: "/ai-console",       icon: Cpu },
      ],
    },
    {
      label: "Autonomous Drones",
      color: "cyan",
      items: [
        { name: "Drone Command Hub",       path: "/drone-command",    icon: Navigation },
        { name: "FAM-DAC Comms Chain",     path: "/fam-dac",          icon: Radio },
      ],
    },
    {
      label: "Medical Device Security",
      color: "rose",
      items: [
        { name: "FAM-CIED · Pacemaker Chain",    path: "/cied-chain", icon: Heart },
        { name: "FAM-CGM · Closed-Loop Glucose", path: "/cgm-chain",  icon: Activity },
        { name: "FAM-BCI · Neural Implants",     path: "/bci-chain",  icon: Cpu },
        { name: "FAM-PSY · Psychology Codes",    path: "/psy-chain",  icon: Brain },
      ],
    },
    {
      label: "Clinical Intelligence",
      color: "orange",
      items: [
        { name: "Medical Breakthroughs Hub",      path: "/medical-breakthroughs", icon: Star },
        { name: "FAM-SFX · Sensor Fusion",        path: "/sfx-chain",  icon: GitMerge },
        { name: "FAM-EHR · EHR Integrity Chain",  path: "/ehr-chain",  icon: FileText },
        { name: "FAM-RX · Prescription Safety",   path: "/rx-chain",   icon: Pill },
      ],
    },
    {
      label: "MINT · Networking",
      color: "teal",
      items: [
        { name: "MINT Networking",         path: "/mint-networking",  icon: Network },
      ],
    },
    {
      label: "PCM^FRIEND Chain",
      color: "rose",
      items: [
        { name: "FRIEND Chain Hub",        path: "/pcm-friend-chain", icon: Heart },
      ],
    },
    {
      label: "FAM-CRM · GP CRM Chain",
      color: "amber",
      items: [
        { name: "CRM Patent Chain",        path: "/crm-patent-chain", icon: Database },
      ],
    },
    {
      label: "GP Sales AI",
      color: "orange",
      items: [
        { name: "Sales AI · CMMC L1",      path: "/sales-ai",         icon: DollarSign },
      ],
    },
    {
      label: "Nuclear Cyberstack",
      color: "amber",
      items: [
        { name: "Evidence Collection Center", path: "/evidence-collection-center", icon: FileCheck2 },
        { name: "SpiderClaw Platform Hub",  path: "/zeroclaw-platforms",       icon: Radio },
        { name: "SpiderClaw Compliance",    path: "/zeroclaw-compliance",      icon: ShieldAlert },
        { name: "CMMC L2 Evidence Hub",   path: "/cmmc-evidence",            icon: ShieldCheck },
        { name: "CMMC Posture Monitor",   path: "/cmmc-monitor",             icon: Activity },
        { name: "SIEM Receipt Bridge",    path: "/siem-bridge",              icon: Zap },
        { name: "KEV Catalog",            path: "/kev-catalog",              icon: Database },
        { name: "Evidence Relay",         path: "/evidence-relay",           icon: Radio },
        { name: "Chain Builder",          path: "/chain-builder",            icon: GitMerge },
        { name: "Cyber Doc Upload",       path: "/cyber-doc-upload",         icon: FileCode2 },
      ],
    },
    {
      label: "AI Governance through Alignment",
      color: "emerald",
      items: [
        { name: "RAG — Doc Q&A",           path: "/spiderclaw-rag",            icon: BookOpen },
        { name: "Model Shootout",          path: "/spiderclaw-shootout",       icon: Swords },
        { name: "Scheduled AI Jobs",       path: "/spiderclaw-jobs",           icon: Clock },
        { name: "Relay Chat",              path: "/spiderclaw-relay",          icon: MessageSquare },
        { name: "Context Window Meter",    path: "/spiderclaw-context-meter",  icon: Gauge },
        { name: "Agent Hub (GOA)",         path: "/spiderclaw-agent-hub",      icon: Cpu },
        { name: "CMMC L1 Coach",           path: "/spiderclaw-cmmc-coach",     icon: ShieldCheck },
        { name: "Skill Packs",             path: "/spiderclaw-skill-packs",    icon: Cpu },
        { name: "Compliance Portal",       path: "/spiderclaw-compliance-portal", icon: ShieldCheck },
        { name: "Posture Repository",      path: "/spiderclaw-compliance-repo",   icon: ShieldCheck },
        { name: "CMMC L2 Coach",           path: "/spiderclaw-cmmc-l2",        icon: ShieldCheck },
        { name: "Pi Deployment",           path: "/spiderclaw-pi-deploy",      icon: Cpu },
        { name: "Offline Business Ops",    path: "/spiderclaw-offline-ops",    icon: Cpu },
        { name: "SpiderClaw™ V2",          path: "/spiderclaw-v2",             icon: Globe },
        { name: "VCG Trade Governance",    path: "/vcg-trade-governance",      icon: TrendingUp },
        { name: "Pi Cubed™ Telemetry",     path: "/pi-telemetry",              icon: Activity },
        { name: "ARCS™ Certification",     path: "/arc-certification",         icon: ShieldCheck },
        { name: "Sovereign Visibility",    path: "/sovereign-visibility",      icon: EyeOff },
      ],
    },
    {
      label: "AI Intelligence",
      color: "sky",
      items: [
        { name: "Project Data Hub",        path: "/project-data-hub",      icon: Database },
        { name: "Document Intelligence",   path: "/documents",             icon: FileCode2 },
        { name: "Knowledge Graph",         path: "/knowledge-graph",       icon: Network },
        { name: "Database Intelligence",   path: "/database-intelligence", icon: Database },
        { name: "Regulatory Intelligence", path: "/reg-assist",            icon: Sparkles },
        { name: "ADAMS Document Search",   path: "/adams-search",          icon: Search },
        { name: "NRC Compliance Review",   path: "/nrc-compliance-review", icon: ShieldCheck },
        { name: "Contractor Forensics",    path: "/contractor-forensics",  icon: DollarSign },
        { name: "AI Risk Register",        path: "/ai-risk-register",      icon: ShieldAlert },
      ],
    },
    {
      label: "NRC Document Builders",
      color: "orange",
      items: [
        { name: "PSDAR Builder",           path: "/psdar-builder",              icon: BookOpen },
        { name: "LTP Builder",             path: "/ltp-builder",                icon: FileText },
        { name: "Funding Plan Report",     path: "/funding-plan",               icon: DollarSign },
        { name: "LT Readiness Checklist",  path: "/lt-checklist",               icon: CheckSquare },
        { name: "50.82 Certifications",    path: "/certifications-5082",        icon: FileCode2 },
        { name: "License Termination Rpt", path: "/license-termination-report", icon: CheckSquare },
        { name: "License Amendment (LAR)", path: "/license-amendment-request",  icon: FileText },
        { name: "PSDAR Annual Update",     path: "/psdar-annual-update",        icon: RefreshCw },
      ],
    },
    {
      label: "ALARA & Dose Compliance",
      color: "orange",
      items: [
        { name: "Occupational Dose / ALARA", path: "/occupational-dose", icon: Radiation },
      ],
    },
    {
      label: "Community",
      color: "default",
      items: [
        { name: "Products",           path: "/products",  icon: Package },
        { name: "Services & Pricing", path: "/services",  icon: Zap },
        { name: "Blog",           path: "/blogs",     icon: BookOpen },
        { name: "Community Hub",  path: "/community", icon: Users },
        { name: "Family",         path: "/family",    icon: Heart },
        { name: "Team",           path: "/team",      icon: Users },
        { name: "About",          path: "/about",     icon: Info },
        ...(isAdminUser ? [
          { name: "Lead Capture",          path: "/leads",                  icon: Mail },
          { name: "Recruiting Moderation", path: "/recruiting-moderation", icon: Briefcase },
          { name: "Admin Panel",           path: "/admin",                  icon: Lock },
        ] : []),
        { name: "Settings",           path: "/settings", icon: Settings },
        { name: "Legal & Compliance", path: "/legal",    icon: Scale },
      ],
    },
  ];

  const projectNavGroups: NavGroup[] = projectId ? [
    {
      label: `Project #${projectId}`,
      color: "default",
      items: [
        { name: "CMII Vault",       path: `/projects/${projectId}/cm-vault`, icon: Layers },
        { name: "Project Overview", path: `/projects/${projectId}`,          icon: HardHat },
      ],
    },
    {
      label: "AI & Intelligence",
      color: "sky",
      items: [
        { name: "Predictive Signals",    path: `/projects/${projectId}/predictive-signals`, icon: TrendingUp },
        { name: "Intelligence Notebook", path: `/projects/${projectId}/intel-notes`,        icon: NotebookPen },
        { name: "Ask Agent",             path: `/projects/${projectId}/ask`,                icon: MessageSquare },
      ],
    },
    {
      label: "Field Operations",
      color: "emerald",
      items: [
        { name: "Photo Library",     path: `/projects/${projectId}/photos`,       icon: Camera },
        { name: "Measurement & BOQ", path: `/projects/${projectId}/measurements`, icon: LineChart },
        { name: "Progress Claims",   path: `/projects/${projectId}/claims`,       icon: FileSpreadsheet },
      ],
    },
    {
      label: "Radiation & NRC Compliance",
      color: "orange",
      items: [
        { name: "Historical Site Assessment",   path: `/projects/${projectId}/hsa`,                  icon: BookOpen },
        { name: "MARSSIM Surveys",              path: `/projects/${projectId}/marssim`,              icon: Shield },
        { name: "ALARA Dose Tracking",          path: `/projects/${projectId}/alara`,                icon: Zap },
        { name: "Radiation Work Permits",       path: `/projects/${projectId}/rwp`,                  icon: ShieldCheck },
        { name: "Survey Unit Classes",          path: `/projects/${projectId}/survey-units`,         icon: Grid3x3 },
        { name: "Survey Plan & DQO",            path: `/projects/${projectId}/survey-plan`,          icon: ClipboardList },
        { name: "D&D Work Plan (DWP)",          path: `/projects/${projectId}/dwp`,                  icon: HardHat },
        { name: "Char Survey Report",           path: `/projects/${projectId}/char-survey`,          icon: FlaskConical },
        { name: "Waste Char Report",            path: `/projects/${projectId}/waste-char`,           icon: Trash2 },
        { name: "Remediation Verification",     path: `/projects/${projectId}/remediation-verify`,   icon: CheckSquare },
        { name: "Final Status Survey Rpt",      path: `/projects/${projectId}/fssr`,                 icon: FileText },
        { name: "Contingency Plan",             path: `/projects/${projectId}/contingency-plan`,     icon: ShieldAlert },
        { name: "RP Annual Report",             path: `/projects/${projectId}/rp-annual-report`,     icon: Activity },
        { name: "Restricted Release (20.1403)", path: `/projects/${projectId}/restricted-release`,   icon: Shield },
        { name: "LLRW Shipping Manifest",       path: `/projects/${projectId}/llrw-manifest`,        icon: FileSpreadsheet },
      ],
    },
    {
      label: "Reliability & Asset Mgmt (CMMS)",
      color: "emerald",
      items: [
        { name: "Asset Register",       path: `/projects/${projectId}/asset-register`,    icon: Cog },
        { name: "Work Orders",          path: `/projects/${projectId}/work-orders`,       icon: Wrench },
        { name: "PM Schedules",         path: `/projects/${projectId}/pm-schedules`,      icon: CalendarClock },
        { name: "Parts Inventory",      path: `/projects/${projectId}/parts-inventory`,   icon: Database },
        { name: "Compliance Audit Trail", path: `/projects/${projectId}/compliance-trail`, icon: ShieldCheck },
      ],
    },
    {
      label: "Risk & Project Controls",
      color: "amber",
      items: [
        { name: "PCM ↔ CMII Bridge",    path: `/projects/${projectId}/pcm-cmii`,        icon: GitMerge },
        { name: "Cybersecurity",        path: `/projects/${projectId}/cybersecurity`,    icon: ShieldCheck },
        { name: "Risk Register",        path: `/projects/${projectId}/risk`,             icon: ShieldAlert },
        { name: "Issue Log",            path: `/projects/${projectId}/issue-log`,        icon: AlertTriangle },
        { name: "Risk Report",          path: `/projects/${projectId}/risk-report`,      icon: FileText },
        { name: "Project Timeline",     path: `/projects/${projectId}/timeline`,         icon: CalendarDays },
        { name: "Monte Carlo Analysis", path: `/projects/${projectId}/monte-carlo`,      icon: TrendingUp },
        { name: "Supply Chain Intel",   path: `/projects/${projectId}/supply-chain`,     icon: Network },
        { name: "Baseline Management",  path: `/projects/${projectId}/baselines`,        icon: Layers },
        { name: "Baseline Comparison",  path: `/projects/${projectId}/baseline-compare`, icon: ArrowRightLeft },
        { name: "Calculation Report",   path: `/projects/${projectId}/report`,           icon: FileText },
      ],
    },
  ] : [];


  const toggleCalc = (key: string) =>
    setExpandedCalc(prev => prev === key ? null : key);

  const isToolActive = (path: string) => location.startsWith(path);

  const activeCatKey = CALC_CATEGORIES.find(cat =>
    cat.tools.some(t => isToolActive(t.path))
  )?.key ?? null;

  return (
    <aside className={mobileOpen
      ? "w-full bg-card border-r border-border h-full flex flex-col"
      : "w-64 bg-card border-r border-border h-screen sticky top-0 flex flex-col hidden md:flex"
    }>
      {/* Logo — links back home */}
      <div className="p-5 flex items-center gap-3 border-b border-border/40">
        <a
          href="https://guardianposse.com"
          className="flex items-center gap-3 flex-1 min-w-0 hover:opacity-85 transition-opacity"
          title="Back to Guardian Posse hub"
          aria-label="Back to Guardian Posse hub"
        >
          <img
            src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
            alt="Guardian Posse"
            className="w-9 h-9 object-contain shrink-0"
          />
          <div className="flex-1 min-w-0">
            <h1 className="font-display font-black leading-none tracking-wider text-base">
              <span className="text-primary">GUARDIAN</span><span className="text-white"> POSSE™</span>
            </h1>
          </div>
        </a>
        <div className="flex-1 min-w-0">
          <a
            href="https://gpcybersecurity.com"
            onClick={e => { e.preventDefault(); window.open("https://gpcybersecurity.com", "_blank", "noopener,noreferrer"); }}
            className="text-[9px] font-bold tracking-widest uppercase leading-none hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap block"
            style={{ color: "#F2A900" }}
          >
            gpcybersecurity.com ↗
          </a>
        </div>
        {mobileOpen && onMobileClose && (
          <button
            onClick={onMobileClose}
            className="p-1.5 rounded-lg border border-border/60 text-muted-foreground hover:text-white transition-colors shrink-0"
            aria-label="Close navigation"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-6">

        {/* ── Pinned: All Projects ──────────────────────────────────────── */}
        <div className="pt-1">
          <Link
            href="/dashboard"
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-semibold transition-all duration-200 group",
              location === "/dashboard"
                ? "bg-primary/15 border-primary/40 text-white"
                : "bg-primary/5 border-primary/20 text-white/80 hover:bg-primary/12 hover:border-primary/35 hover:text-white"
            )}
          >
            <LayoutDashboard className={cn(
              "w-4 h-4 shrink-0",
              location === "/dashboard" ? "text-primary" : "text-slate-400 group-hover:text-primary"
            )} />
            <div className="flex-1 min-w-0">
              <div>All Projects</div>
              <div className="text-xs font-normal text-slate-400 group-hover:text-slate-200 mt-0.5">
                Start here — create or open a project
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary shrink-0" />
          </Link>
        </div>

        {/* ── Pinned: Start here — MARSSIM & MARSAME quick access ──────────
            Always visible regardless of which page/project is active, so
            these two survey tools are reachable from anywhere in the app. */}
        <div>
          <h2 className="text-[10px] font-mono font-bold uppercase tracking-widest mb-2 px-2 flex items-center gap-1.5 text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
            Start here
          </h2>
          <nav className="space-y-0.5">
            <Link
              href={projectId ? `/projects/${projectId}/marssim` : "/dashboard"}
              title={projectId ? "MARSSIM Final Status Survey" : "Open or create a project to start a MARSSIM survey"}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                projectId && location === `/projects/${projectId}/marssim`
                  ? "bg-primary/15 text-white border border-primary/40"
                  : "text-white/90 hover:bg-primary/10 hover:text-white"
              )}
            >
              <Shield className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-primary" />
              <div className="flex-1 min-w-0">
                <div>MARSSIM Surveys</div>
                {!projectId && (
                  <div className="text-[11px] font-normal text-slate-400 group-hover:text-slate-300 mt-0.5">
                    Pick a project first
                  </div>
                )}
              </div>
            </Link>
            <Link
              href={projectId ? `/projects/${projectId}/marssim?tab=marsame` : "/dashboard"}
              title={projectId ? "MARSAME Equipment / Materials Release Planner" : "Open or create a project to start a MARSAME plan"}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group text-white/90 hover:bg-primary/10 hover:text-white"
            >
              <ClipboardList className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-primary" />
              <div className="flex-1 min-w-0">
                <div>MARSAME Planner</div>
                {!projectId && (
                  <div className="text-[11px] font-normal text-slate-400 group-hover:text-slate-300 mt-0.5">
                    Pick a project first
                  </div>
                )}
              </div>
            </Link>
          </nav>
        </div>

        {/* Project Nav — grouped */}
        {projectId && projectNavGroups.map((group) => {
          const s = GROUP_STYLES[group.color ?? "default"];
          return (
            <div key={group.label}>
              <h2 className={cn("text-[10px] font-mono font-bold uppercase tracking-widest mb-2 px-2 flex items-center gap-1.5", s.label)}>
                <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", s.dot)} />
                {group.label}
              </h2>
              <nav className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = location === item.path ||
                    (item.path !== `/projects/${projectId}` && location.startsWith(item.path));
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                        isActive ? s.active : cn(s.text, s.hover)
                      )}
                    >
                      <item.icon className={cn(
                        "w-4 h-4 shrink-0",
                        isActive ? s.iconActive : cn(s.icon, s.iconHover)
                      )} />
                      {item.name}
                    </Link>
                  );
                })}
              </nav>
            </div>
          );
        })}

        {/* Global Nav — grouped */}
        {globalNavGroups.map((group) => {
          const s = GROUP_STYLES[group.color ?? "default"];
          return (
            <div key={group.label}>
              <h2 className={cn("text-[10px] font-mono font-bold uppercase tracking-widest mb-2 px-2 flex items-center gap-1.5", s.label)}>
                <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", s.dot)} />
                {group.label}
              </h2>
              <nav className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = location === item.path;
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                        isActive ? s.active : cn(s.text, s.hover)
                      )}
                    >
                      <item.icon className={cn(
                        "w-4 h-4 shrink-0",
                        isActive ? s.iconActive : cn(s.icon, s.iconHover)
                      )} />
                      {item.name}
                    </Link>
                  );
                })}
              </nav>
            </div>
          );
        })}

        {/* Categorized Calculators */}
        <div>
          <h2 className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest mb-2 px-2">
            Calculators
          </h2>
          <div className="space-y-1">
            {CALC_CATEGORIES.map(cat => {
              const isOpen = expandedCalc === cat.key;
              const isCatActive = activeCatKey === cat.key;

              return (
                <div key={cat.key}>
                  {/* Category toggle button */}
                  <button
                    onClick={() => toggleCalc(cat.key)}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase tracking-wider transition-all",
                      isCatActive
                        ? "text-primary bg-primary/15"
                        : "text-slate-300 hover:text-white hover:bg-primary/8"
                    )}
                  >
                    <span>{tCat(cat.key, cat.label)}</span>
                    <div className="flex items-center gap-1.5">
                      <span className={cn(
                        "text-[9px] font-normal normal-case tracking-normal",
                        isCatActive ? "text-primary/70" : "text-slate-500"
                      )}>
                        {cat.tools.length}
                      </span>
                      {isOpen
                        ? <ChevronDown className="w-3 h-3" />
                        : <ChevronRight className="w-3 h-3" />
                      }
                    </div>
                  </button>

                  {/* Tools list */}
                  {isOpen && (
                    <div className="pl-2 mt-0.5 space-y-0.5">
                      {cat.tools.map(tool => {
                        const isActive = isToolActive(tool.path);
                        return (
                          <a
                            key={tool.path}
                            href={tool.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                              "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 group",
                              isActive
                                ? "bg-primary/15 text-primary"
                                : "text-white/90 hover:bg-primary/10 hover:text-white"
                            )}
                          >
                            <tool.icon className={cn(
                              "w-3.5 h-3.5 shrink-0",
                              isActive ? "text-primary" : "text-slate-400 group-hover:text-primary"
                            )} />
                            <span className="flex-1 truncate">{tool.name}</span>
                            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity shrink-0" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* Bottom user card */}
      <div className="p-4 border-t border-border/50 space-y-2">
        {userEmail && (
          <div className="bg-background rounded-lg px-3 py-2.5 border border-border/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-xs text-foreground/95 truncate flex-1 font-mono">{userEmail}</p>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          {openBillingPortal && (
            <button
              onClick={openBillingPortal}
              title="Manage billing"
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-background border border-border/60 text-xs text-muted-foreground hover:text-white hover:border-primary/30 transition-all"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Billing</span>
            </button>
          )}
          <button
            onClick={signOut}
            title={t("common.signOut", "Sign out")}
            className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-background border border-border/60 text-xs text-muted-foreground hover:text-primary hover:border-primary/30 transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t("common.signOut", "Sign out")}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 px-1">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
          <p className="text-[10px] text-muted-foreground/50 font-mono">Relay Node · Connected</p>
        </div>
      </div>
    </aside>
  );
}
