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
  FolderOpen, Star, CalendarCheck, Briefcase, NotebookPen, ArrowRightLeft,
  ClipboardList, Search, AlertTriangle, Wrench,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ThemeToggle } from "@/components/ThemeToggle";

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

const PRO_TOOLS = [
  { name: "Compliance Checker",   path: "/kojie-tools/compliance-checker",  icon: ShieldCheck, desc: "NEC · NFPA 70E · API 520 · IEC 61508" },
  { name: "Report Builder",       path: "/kojie-tools/report-builder",       icon: FileText,    desc: "Multi-calc PDF engineering report" },
  { name: "Scenario Comparator",  path: "/kojie-tools/scenario-comparator",  icon: BarChart3,   desc: "2–4 side-by-side design scenarios" },
  { name: "Project Workspace",    path: "/kojie-tools/project-workspace",    icon: FolderOpen,  desc: "Save calc runs · organize by project" },
  { name: "PLC I/O Sizing & BOM", path: "/kojie-tools/plc-io-sizing",        icon: Cpu,         desc: "Rack count · card BOM · PS sizing" },
];

const CALC_CATEGORIES = [
  {
    key: "nuclear",
    label: "Nuclear D&D",
    tools: [
      { name: "DCGL Calculator",           path: "/kojie-tools/dcgl-calculator",                  icon: Radiation },
      { name: "WRS / Sign Test",           path: "/kojie-tools/wrs-calculator",                   icon: BarChart3 },
      { name: "Sample Size Calc",          path: "/kojie-tools/sample-size-calculator",           icon: Hash },
      { name: "MDA / MDC Calculator",      path: "/kojie-tools/mda-calculator",                   icon: Activity },
      { name: "ALARA Dose Estimator",      path: "/kojie-tools/alara-calculator",                 icon: Activity },
      { name: "DAC Calculator",            path: "/kojie-tools/dac-calculator",                   icon: Wind },
      { name: "Air Sample Report",         path: "/kojie-tools/air-sample-calculator",             icon: FlaskConical },
      { name: "Smear Analysis",            path: "/kojie-tools/smear-analysis-calculator",         icon: FlaskConical },
      { name: "Smear → Waste Class",       path: "/kojie-tools/smear-converter",                  icon: FlaskConical },
      { name: "Dose Rate & Stay Time",     path: "/kojie-tools/dose-rate-stay-time",               icon: Activity },
      { name: "Sum of Fractions",          path: "/kojie-tools/sum-of-fractions",                 icon: Sigma },
      { name: "Waste Classification",      path: "/kojie-tools/waste-classification",             icon: Trash2 },
      { name: "Point & Line Source",       path: "/kojie-tools/source-geometry-calculator",        icon: Radiation },
      { name: "NuDat Live Database",       path: "/kojie-tools/nudat-lookup",                      icon: Atom },
      { name: "Radioactive Decay",         path: "/kojie-tools/radioactive-decay-calculator",     icon: Radiation },
      { name: "Radiation Unit Converter",  path: "/kojie-tools/radiation-unit-converter",         icon: Zap },
      { name: "Specific Activity",         path: "/kojie-tools/specific-activity-calculator",     icon: Radiation },
      { name: "Shielding Calculator",      path: "/kojie-tools/shielding-calculator",             icon: ShieldCheck },
      { name: "Radiation Shielding",       path: "/kojie-tools/radiation-shielding-calculator",   icon: ShieldCheck },
      { name: "Hot Spot Evaluator",        path: "/kojie-tools/hotspot-evaluator",                icon: Flame },
      { name: "Scan Grid Planner",         path: "/kojie-tools/scan-planner",                     icon: Grid3x3 },
      { name: "Radioactive Storage",       path: "/kojie-tools/decay-storage",                    icon: Timer },
      { name: "Data Normalizer",           path: "/kojie-tools/data-normalizer",                  icon: Database },
      { name: "Decon Method Selector",     path: "/kojie-tools/decon-method-selector",            icon: Droplets },
      { name: "Groundwater Dose Model",    path: "/kojie-tools/groundwater-dose-model",           icon: Droplets },
      { name: "Decom Cost Estimate",       path: "/kojie-tools/decom-cost-estimate",              icon: DollarSign },
    ],
  },
  {
    key: "datacenter",
    label: "Data Center",
    tools: [
      { name: "Wellhead Gas to Power",     path: "/kojie-tools/wellhead-gas-to-power",            icon: Flame },
      { name: "Containerized DC Balance",  path: "/kojie-tools/containerized-dc-power-balance",   icon: Server },
      { name: "Gas Gen Fleet Topology",    path: "/kojie-tools/gas-generator-fleet-topology",     icon: Network },
      { name: "Grid Feasibility Suite",    path: "/kojie-tools/dc-grid-feasibility",              icon: Zap },
      { name: "BESS Sizing",               path: "/kojie-tools/bess-sizing",               icon: Zap },
      { name: "Direct Liquid Cooling",     path: "/kojie-tools/direct-liquid-cooling",      icon: Thermometer },
      { name: "On-Site Generation",        path: "/kojie-tools/on-site-generation",          icon: Zap },
      { name: "Water Consumption & Rights",path: "/kojie-tools/water-consumption-estimator", icon: Gauge },
      { name: "WBGT / Heat Stress",        path: "/kojie-tools/wbgt-heat-stress",            icon: Activity },
      { name: "Chilled Water System",      path: "/kojie-tools/chilled-water-system",             icon: Thermometer },
      { name: "Cooling Tower Sizing",      path: "/kojie-tools/cooling-tower-sizing",             icon: Thermometer },
      { name: "Economizer / Free Cooling", path: "/kojie-tools/economizer-analysis",              icon: Gauge },
      { name: "PUE Calculator",            path: "/kojie-tools/pue-calculator",                   icon: Gauge },
      { name: "Cooling Load Calc",         path: "/kojie-tools/dc-cooling-calculator",            icon: Thermometer },
      { name: "UPS Runtime Calc",          path: "/kojie-tools/ups-runtime-calculator",           icon: BatteryCharging },
      { name: "Generator Sizing",          path: "/kojie-tools/generator-sizing-calculator",      icon: Zap },
      { name: "Rack Capacity Planner",     path: "/kojie-tools/rack-capacity-planner",            icon: Server },
      { name: "Data Center TCO",           path: "/kojie-tools/data-center-tco",                 icon: DollarSign },
      { name: "Tier Classifier",           path: "/kojie-tools/dc-tier-classifier",               icon: Server },
      { name: "Load Bank Sizing",          path: "/kojie-tools/dc-load-bank-sizing",              icon: Zap },
      { name: "UPS Transfer & Ride-Through",path: "/kojie-tools/ups-transfer-time",              icon: BatteryCharging },
      { name: "Commissioning Planner",     path: "/kojie-tools/dc-commissioning-planner",         icon: Activity },
      { name: "Redundancy Sizing (N+1/2N)", path: "/kojie-tools/dc-redundancy-sizing",            icon: Server },
      { name: "Availability & MTBF",       path: "/kojie-tools/dc-availability-mtbf",             icon: BarChart2 },
    ],
  },
  {
    key: "project-controls",
    label: "Project Controls",
    tools: [
      { name: "EVM Dashboard",             path: "/kojie-tools/evm-dashboard",                    icon: BarChart2 },
      { name: "Unit Rate & Productivity",  path: "/kojie-tools/unit-rate-calculator",              icon: TrendingUp },
      { name: "EVM Calculator",            path: "/kojie-tools/evm-calculator",                   icon: TrendingUp },
      { name: "TCPI Calculator",           path: "/kojie-tools/tcpi-calculator",                  icon: TrendingUp },
      { name: "EAC Method Selector",       path: "/kojie-tools/eac-calculator",                   icon: BarChart2 },
      { name: "Float Burn Rate",           path: "/kojie-tools/float-burn-rate",                  icon: Clock },
      { name: "Schedule Compression",      path: "/kojie-tools/schedule-compression",             icon: Zap },
      { name: "S-Curve Generator",         path: "/kojie-tools/s-curve-generator",                icon: Activity },
      { name: "Labor Rate / Burden",       path: "/kojie-tools/labor-rate-calculator",            icon: DollarSign },
      { name: "Timeline Estimator",        path: "/kojie-tools/timeline-estimator",               icon: CalendarClock },
      { name: "Construction Feasibility",  path: "/kojie-tools/construction-feasibility",         icon: Building2 },
      { name: "Risk Register",             path: "/kojie-tools/risk-register",                    icon: AlertTriangle },
      { name: "Project Status Report",     path: "/kojie-tools/project-status-report",            icon: BarChart2 },
      { name: "Three-Point Estimate",      path: "/kojie-tools/three-point-estimate",             icon: Activity },
      { name: "Change Control Register",   path: "/kojie-tools/change-control",                   icon: ClipboardList },
      { name: "Config Management Register",path: "/kojie-tools/config-management",                icon: ListChecks },
    ],
  },
  {
    key: "ogp",
    label: "Oil, Gas & Process",
    tools: [
      { name: "Pipeline Pressure Drop",    path: "/kojie-tools/pipeline-pressure-drop",           icon: Waves },
      { name: "Pump BHP / Motor HP",       path: "/kojie-tools/pump-calculator",                  icon: Activity },
      { name: "Compressor Power",          path: "/kojie-tools/compressor-calculator",            icon: Wind },
      { name: "ASME B31.3 Wall Thickness", path: "/kojie-tools/pipe-wall-thickness",              icon: Layers },
      { name: "DP Flow Calculator",        path: "/kojie-tools/dp-flow-calculator",               icon: Droplets },
      { name: "H₂S Safety Zones",         path: "/kojie-tools/h2s-safety-calculator",            icon: Wind },
      { name: "PSV Sizing — API 520",      path: "/kojie-tools/psv-sizing",                       icon: Gauge },
      { name: "API Gravity & Density",     path: "/kojie-tools/api-gravity-converter",            icon: Droplets },
      { name: "Gas Z-Factor (Hall-Y)",     path: "/kojie-tools/gas-z-factor",                     icon: Droplets },
    ],
  },
  {
    key: "civil",
    label: "Civil, Structural & Electrical",
    tools: [
      { name: "ASCE 7 Seismic Hazard",    path: "/kojie-tools/seismic-hazard",                   icon: Activity },
      { name: "Soil Profile — SSURGO",    path: "/kojie-tools/soil-profile",                     icon: Layers },
      { name: "Concrete Mix Design",       path: "/kojie-tools/concrete-mix-design",              icon: Building2 },
      { name: "Beam Load & Deflection",    path: "/kojie-tools/beam-calculator",                  icon: Building2 },
      { name: "Soil Bearing Capacity",     path: "/kojie-tools/soil-bearing-capacity",            icon: Layers },
      { name: "Earthwork Cut & Fill",      path: "/kojie-tools/earthwork-volume",                 icon: Layers },
      { name: "Retaining Wall Stability",  path: "/kojie-tools/retaining-wall",                   icon: Building2 },
      { name: "Manning's Flow Equation",   path: "/kojie-tools/mannings-equation",                icon: Droplets },
      { name: "Hazen-Williams Pipe Size",  path: "/kojie-tools/hazen-williams",                   icon: Droplets },
      { name: "Steel Section Properties",  path: "/kojie-tools/steel-section-properties",         icon: Activity },
      { name: "Precipitation IDF — NOAA", path: "/kojie-tools/precipitation-idf",                icon: Droplets },
      { name: "Arc Flash Calculator",      path: "/kojie-tools/arc-flash-calculator",             icon: Zap },
      { name: "Fault Current Calc",        path: "/kojie-tools/fault-current-calculator",         icon: Cable },
      { name: "Wire Sizing (NEC 310)",     path: "/kojie-tools/wire-sizing-calculator",           icon: Cable },
      { name: "Voltage Drop Calc",         path: "/kojie-tools/voltage-drop-calculator",          icon: TrendingDown },
      { name: "Conduit Fill (NEC Ch. 9)", path: "/kojie-tools/conduit-fill-calculator",          icon: Layers },
      { name: "Motor Circuit (NEC 430)",   path: "/kojie-tools/motor-circuit-calculator",         icon: Activity },
      { name: "Power Factor Correction",   path: "/kojie-tools/power-factor-correction",          icon: TrendingUp },
      { name: "Transformer Sizing",        path: "/kojie-tools/transformer-sizing",               icon: Zap },
      { name: "Panel Schedule Builder",    path: "/kojie-tools/panel-schedule-builder",           icon: Zap },
      { name: "Grounding System Design",   path: "/kojie-tools/grounding-system-design",          icon: Zap },
      { name: "Motor Starting Analysis",   path: "/kojie-tools/motor-starting-analysis",          icon: Activity },
    ],
  },
  {
    key: "mechanical",
    label: "Mechanical & Machine Shop",
    tools: [
      { name: "Fluid Properties — NIST",  path: "/kojie-tools/fluid-properties",                 icon: Thermometer },
      { name: "Gear & Belt Drive",         path: "/kojie-tools/gear-drive-calculator",            icon: Settings },
      { name: "Bearing Life (L10)",        path: "/kojie-tools/bearing-life-calculator",          icon: Activity },
      { name: "Shaft Torsion & Key",       path: "/kojie-tools/shaft-key-calculator",             icon: Settings },
      { name: "Hydraulic Cylinder",        path: "/kojie-tools/hydraulic-cylinder-calculator",    icon: Droplets },
      { name: "Spring Design",             path: "/kojie-tools/spring-design-calculator",         icon: Activity },
      { name: "Thermal Expansion",         path: "/kojie-tools/thermal-expansion-calculator",     icon: Thermometer },
      { name: "LMTD Heat Exchanger",       path: "/kojie-tools/heat-exchanger-lmtd",              icon: Thermometer },
      { name: "Bolt Torque Calculator",    path: "/kojie-tools/fastener-torque-calculator",       icon: Settings },
      { name: "ASME VIII Pressure Vessel", path: "/kojie-tools/pressure-vessel-design",           icon: Layers },
      { name: "Fan & Blower Sizing",       path: "/kojie-tools/fan-sizing",                       icon: Wind },
      { name: "Psychrometric Calculator",  path: "/kojie-tools/psychrometric-calculator",         icon: Thermometer },
    ],
  },
  {
    key: "computer",
    label: "Computer, Electronics & Software",
    tools: [
      { name: "IP Subnet / CIDR",          path: "/kojie-tools/subnet-calculator",                icon: Network },
      { name: "Binary / Hex / Decimal",    path: "/kojie-tools/base-converter",                   icon: Binary },
      { name: "Data Transfer Time",        path: "/kojie-tools/data-transfer-time",               icon: Activity },
      { name: "RAID Calculator",           path: "/kojie-tools/raid-calculator",                  icon: Server },
      { name: "Resistor Color Code",       path: "/kojie-tools/resistor-color-code",              icon: Cpu },
      { name: "RC Time Constant",          path: "/kojie-tools/rc-time-constant",                 icon: Activity },
      { name: "Op-Amp Gain",               path: "/kojie-tools/op-amp-gain",                      icon: Cpu },
      { name: "Voltage Divider",           path: "/kojie-tools/voltage-divider",                  icon: Zap },
      { name: "555 Timer Calculator",      path: "/kojie-tools/timer-555-calculator",             icon: Timer },
      { name: "RLC Resonance Calculator",  path: "/kojie-tools/rlc-resonance",                    icon: Activity },
      { name: "PCB Trace Width (IPC-2221)",path: "/kojie-tools/pcb-trace-width",                  icon: Cpu },
      { name: "DORA Metrics Calculator",   path: "/kojie-tools/dora-metrics",                     icon: BarChart2 },
      { name: "Semantic Version Calc",     path: "/kojie-tools/semver-calculator",                icon: Tag },
      { name: "CI/CD Pipeline Analyzer",  path: "/kojie-tools/ci-pipeline",                      icon: Layers },
      { name: "Jenkins Capacity Planner",  path: "/kojie-tools/jenkins-capacity",                 icon: Server },
      { name: "Git Command Builder",       path: "/kojie-tools/git-command-builder",              icon: Code2 },
      { name: "Jenkinsfile Generator",     path: "/kojie-tools/jenkinsfile-generator",            icon: FileCode2 },
      { name: "SLA & Uptime Calculator",   path: "/kojie-tools/sla-uptime",                       icon: Clock },
      { name: "Cron Expression Builder",   path: "/kojie-tools/cron-builder",                     icon: CalendarClock },
      { name: "K8s Resource Planner",      path: "/kojie-tools/k8s-resource-planner",             icon: Cpu },
      { name: "Load Test Calculator",      path: "/kojie-tools/load-test-calculator",             icon: Activity },
      { name: "API Retry & Backoff",       path: "/kojie-tools/api-retry-backoff",                icon: RefreshCw },
      { name: "Sprint Velocity Planner",   path: "/kojie-tools/sprint-planner",                   icon: TrendingUp },
    ],
  },
  {
    key: "industrial-eng",
    label: "Industrial Eng.",
    tools: [
      { name: "OEE Calculator",            path: "/kojie-tools/oee-calculator",                   icon: FactoryIcon },
      { name: "Takt Time & Cycle Time",    path: "/kojie-tools/takt-time-calculator",             icon: Clock },
      { name: "Process Capability",        path: "/kojie-tools/process-capability",               icon: Activity },
      { name: "NIOSH Lifting Equation",    path: "/kojie-tools/niosh-lifting-equation",           icon: Activity },
      { name: "MTBF / MTTR / Availability",path: "/kojie-tools/mtbf-calculator",                  icon: Clock },
      { name: "EOQ / Reorder Point",       path: "/kojie-tools/eoq-calculator",                   icon: Database },
      { name: "Queuing Theory (M/M/1,c)", path: "/kojie-tools/queuing-calculator",               icon: BarChart2 },
      { name: "Line Balancing",            path: "/kojie-tools/line-balancing",                   icon: Layers },
    ],
  },
  {
    key: "scada-ctrl",
    label: "SCADA & Ctrl.",
    tools: [
      { name: "PID Tuning Calculator",     path: "/kojie-tools/pid-tuning",                       icon: Settings },
      { name: "Modbus RTU Timing",         path: "/kojie-tools/modbus-rtu-timing",                icon: Network },
      { name: "RS-485 Bus Design",         path: "/kojie-tools/rs485-bus-design",                 icon: Network },
      { name: "Fiber Optic Link Budget",   path: "/kojie-tools/fiber-link-budget",                icon: Zap },
      { name: "PoE Switch Budget",         path: "/kojie-tools/poe-budget",                       icon: Server },
      { name: "Control Loop Response",     path: "/kojie-tools/control-loop-response",            icon: Activity },
      { name: "SCADA Tag Bandwidth",       path: "/kojie-tools/scada-tag-bandwidth",              icon: Database },
      { name: "Industrial Ethernet Calc",  path: "/kojie-tools/industrial-ethernet",              icon: Network },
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
      { name: "PLC I/O Sizing & BOM",     path: "/kojie-tools/plc-io-sizing",                    icon: ListChecks },
      { name: "DP Flow Calculator",        path: "/kojie-tools/dp-flow-calculator",               icon: Droplets },
      { name: "4-20 mA Loop Budget",       path: "/kojie-tools/loop-power-budget",                icon: Cpu },
      { name: "RTD Calculator",            path: "/kojie-tools/rtd-calculator",                   icon: Thermometer },
      { name: "Thermocouple Calculator",   path: "/kojie-tools/thermocouple-calculator",          icon: Thermometer },
      { name: "Loop Scaling Calculator",   path: "/kojie-tools/loop-scaling-calculator",          icon: Activity },
    ],
  },
  {
    key: "cybersecurity",
    label: "Cybersecurity",
    tools: [
      { name: "CVSS v3.1 Calculator",      path: "/kojie-tools/cvss-calculator",                  icon: Shield },
      { name: "Password Entropy",          path: "/kojie-tools/password-entropy",                 icon: ShieldCheck },
      { name: "NIST 800-171 Tracker",     path: "/kojie-tools/nist-800-171",                     icon: ShieldAlert },
      { name: "JWT Decoder",               path: "/kojie-tools/jwt-decoder",                      icon: Code2 },
      { name: "Hash Generator (SHA)",      path: "/kojie-tools/hash-generator",                   icon: Hash },
      { name: "HTTP Security Headers",     path: "/kojie-tools/http-security-headers",            icon: Layers },
      { name: "IP Address Classifier",     path: "/kojie-tools/ip-classifier",                    icon: Network },
      { name: "Port Risk Reference",       path: "/kojie-tools/port-risk",                        icon: Database },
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

  const ADMIN_EMAILS = new Set(["kojie@kojie.works", "andrew@guardian-qs.local", "cpweaeo@gmail.com"]);
  const isAdminUser = !!userEmail && ADMIN_EMAILS.has(userEmail);

  type NavItem = { name: string; path: string; icon: React.ElementType };
  type GroupColor = "default" | "sky" | "orange" | "amber" | "emerald";
  type NavGroup = { label: string; color?: GroupColor; items: NavItem[] };

  const GROUP_STYLES: Record<GroupColor, {
    dot: string; label: string;
    text: string; hover: string;
    active: string; icon: string; iconHover: string; iconActive: string;
  }> = {
    default: {
      dot: "bg-muted-foreground/60",      label: "text-emerald-500 dark:text-emerald-400/80",
      text: "text-foreground/80",   hover: "hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-200",
      active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 dark:border-emerald-500/20",
      icon: "text-muted-foreground",   iconHover: "group-hover:text-emerald-600 dark:group-hover:text-emerald-300", iconActive: "text-emerald-600 dark:text-emerald-400",
    },
    sky: {
      dot: "bg-sky-500",       label: "text-sky-400/80",
      text: "text-sky-300/80", hover: "hover:bg-sky-500/10 hover:text-sky-200",
      active: "bg-sky-500/10 text-sky-300 border border-sky-500/20",
      icon: "text-sky-400/60", iconHover: "group-hover:text-sky-300", iconActive: "text-sky-400",
    },
    orange: {
      dot: "bg-orange-500",       label: "text-orange-400/80",
      text: "text-orange-300/80", hover: "hover:bg-orange-500/10 hover:text-orange-200",
      active: "bg-orange-500/10 text-orange-300 border border-orange-500/20",
      icon: "text-orange-400/60", iconHover: "group-hover:text-orange-300", iconActive: "text-orange-400",
    },
    amber: {
      dot: "bg-amber-400",       label: "text-amber-400/80",
      text: "text-amber-300/80", hover: "hover:bg-amber-500/10 hover:text-amber-200",
      active: "bg-amber-500/10 text-amber-300 border border-amber-500/20",
      icon: "text-amber-400/60", iconHover: "group-hover:text-amber-300", iconActive: "text-amber-400",
    },
    emerald: {
      dot: "bg-emerald-500",       label: "text-emerald-400/80",
      text: "text-emerald-300/80", hover: "hover:bg-emerald-500/10 hover:text-emerald-200",
      active: "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20",
      icon: "text-emerald-400/60", iconHover: "group-hover:text-emerald-300", iconActive: "text-emerald-400",
    },
  };

  const globalNavGroups: NavGroup[] = [
    {
      label: "Platform",
      color: "default",
      items: [
        { name: "How It Works",   path: "/intelligence", icon: Sparkles },
        { name: "All Projects",   path: "/",            icon: LayoutDashboard },
        { name: "System Reports", path: "/reports",     icon: FileText },
        { name: "Project Calendar", path: "/calendar",  icon: CalendarDays },
        { name: "Command Log",    path: "/command-log", icon: NotebookPen },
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
        { name: "Blog",           path: "/blogs",     icon: BookOpen },
        { name: "Community Hub",  path: "/community", icon: Users },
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
        { name: "Project Overview", path: `/projects/${projectId}`, icon: HardHat },
      ],
    },
    {
      label: "AI & Intelligence",
      color: "sky",
      items: [
        { name: "Intelligence Notebook", path: `/projects/${projectId}/intel-notes`, icon: NotebookPen },
        { name: "Ask Agent",             path: `/projects/${projectId}/ask`,          icon: MessageSquare },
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
        { name: "Cybersecurity",        path: `/projects/${projectId}/cybersecurity`,    icon: ShieldCheck },
        { name: "Risk Register",        path: `/projects/${projectId}/risk`,             icon: ShieldAlert },
        { name: "Issue Log",            path: `/projects/${projectId}/issue-log`,        icon: AlertTriangle },
        { name: "Risk Report",          path: `/projects/${projectId}/risk-report`,      icon: FileText },
        { name: "Project Timeline",     path: `/projects/${projectId}/timeline`,         icon: CalendarDays },
        { name: "Monte Carlo Analysis", path: `/projects/${projectId}/monte-carlo`,      icon: TrendingUp },
        { name: "Supply Chain Intel",   path: `/projects/${projectId}/supply-chain`,     icon: Network },
        { name: "Baseline Management",  path: `/projects/${projectId}/baselines`,        icon: Layers },
        { name: "Baseline Comparison",  path: `/projects/${projectId}/baseline-compare`, icon: ArrowRightLeft },
        { name: "CMII Vault",           path: `/projects/${projectId}/cm-vault`,         icon: Layers },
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
      {/* Logo */}
      <div className="p-5 flex items-center gap-3 border-b border-border/40">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
          <Atom className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="font-display font-black leading-none tracking-wider text-base">
            <span className="text-emerald-400">KOJIE</span><span className="text-foreground">.WORKS</span>
          </h1>
          <a
            href="https://gpcybersecurity.com"
            onClick={e => { e.preventDefault(); window.open("https://gpcybersecurity.com", "_blank", "noopener,noreferrer"); }}
            className="text-[9px] font-bold tracking-widest uppercase leading-none hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap"
            style={{ color: "#d4a843" }}
          >
            A Verified AI Systems Product ↗
          </a>
        </div>
        {mobileOpen && onMobileClose && (
          <button
            onClick={onMobileClose}
            className="p-1.5 rounded-lg border border-border/60 text-muted-foreground hover:text-foreground transition-colors shrink-0"
            aria-label="Close navigation"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-6">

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

        {/* Pro Tools */}
        <div>
          <h2 className="text-[10px] font-mono font-bold text-emerald-400/80 uppercase tracking-widest mb-2 px-2 flex items-center gap-1.5">
            <Star className="w-3 h-3 text-emerald-400" />
            Pro Tools
          </h2>
          <nav className="space-y-0.5">
            {GQS_PRO_FEATURES.map((item) => {
              const isActive = location === item.path;
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 group",
                    isActive
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      : "text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200"
                  )}
                  title={item.desc}
                >
                  <item.icon className={cn("w-3.5 h-3.5 shrink-0", isActive ? "text-emerald-400" : "text-emerald-400/70 group-hover:text-emerald-300")} />
                  <span className="flex-1 truncate">{item.name}</span>
                </Link>
              );
            })}
            <div className="border-t border-border/40 my-1.5" />
            {PRO_TOOLS.map((item) => (
              <a
                key={item.path}
                href={item.path}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 group text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200"
                title={item.desc}
              >
                <item.icon className="w-3.5 h-3.5 shrink-0 text-emerald-400/60 group-hover:text-emerald-300" />
                <span className="flex-1 truncate">{item.name}</span>
                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity shrink-0" />
              </a>
            ))}
          </nav>
        </div>

        {/* Categorized Calculators */}
        <div>
          <h2 className="text-[10px] font-mono font-bold text-emerald-400/80 uppercase tracking-widest mb-2 px-2">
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
                        ? "text-emerald-400 bg-emerald-500/10"
                        : "text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-500/5"
                    )}
                  >
                    <span>{tCat(cat.key, cat.label)}</span>
                    <div className="flex items-center gap-1.5">
                      <span className={cn(
                        "text-[9px] font-normal normal-case tracking-normal",
                        isCatActive ? "text-emerald-400/80" : "text-emerald-400/60"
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
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "text-foreground/80 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-200"
                            )}
                          >
                            <tool.icon className={cn(
                              "w-3.5 h-3.5 shrink-0",
                              isActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground group-hover:text-emerald-600 dark:group-hover:text-emerald-300"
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
              <p className="text-xs text-foreground/80 truncate flex-1 font-mono">{userEmail}</p>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          {openBillingPortal && (
            <button
              onClick={openBillingPortal}
              title="Manage billing"
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-background border border-border/60 text-xs text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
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

        {/* Theme + Language — desktop sidebar controls. Mobile header has its
            own copies in AppLayout.tsx. Keeping them paired here means a user
            who lives in the sidebar never has to hunt for them. */}
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <ThemeToggle />
        </div>

        <div className="flex items-center gap-2 px-1">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
          <p className="text-[10px] text-muted-foreground/50 font-mono">Relay Node · Connected</p>
        </div>
      </div>
    </aside>
  );
}
