import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Camera, MessageSquare, LineChart, FileText, Settings,
  ShieldCheck, HardHat, FileSpreadsheet, Shield, Scale, FileCode2, Mail,
  BookOpen, Users, Brain, Zap, LogOut, CreditCard, UserCircle2, Network,
  Atom, Lock, CalendarDays, Radiation, BarChart3, Hash, CheckSquare, Trash2,
  Timer, FlaskConical, Ruler, Activity, Grid3x3, Flame, Database,
  ExternalLink, Wind, Sigma, Droplets, CalendarClock, Gauge, Thermometer,
  BatteryCharging, Server, DollarSign, Cable, TrendingDown, Layers, Cpu,
  ShieldAlert, TrendingUp, ChevronDown, ChevronRight, Waves, Building2,
  Binary, Clock, BarChart2, Tag, Cog, ListChecks, FactoryIcon,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useState } from "react";

interface SidebarProps {
  projectId?: string;
}

const CALC_CATEGORIES = [
  {
    key: "nuclear",
    label: "Nuclear D&D",
    tools: [
      { name: "NuDat Live Database",       path: "/kojie-tools/nudat-lookup",                      icon: Atom },
      { name: "Point & Line Source",       path: "/kojie-tools/source-geometry-calculator",        icon: Radiation },
      { name: "DAC Calculator",           path: "/kojie-tools/dac-calculator",                   icon: Wind },
      { name: "Air Sample Report",         path: "/kojie-tools/air-sample-calculator",             icon: FlaskConical },
      { name: "Smear Analysis",            path: "/kojie-tools/smear-analysis-calculator",         icon: FlaskConical },
      { name: "Dose Rate & Stay Time",     path: "/kojie-tools/dose-rate-stay-time",               icon: Activity },
      { name: "Sum of Fractions",          path: "/kojie-tools/sum-of-fractions",                 icon: Sigma },
      { name: "DCGL Calculator",           path: "/kojie-tools/dcgl-calculator",                  icon: Radiation },
      { name: "WRS Test Calculator",       path: "/kojie-tools/wrs-calculator",                   icon: BarChart3 },
      { name: "Sample Size Calculator",    path: "/kojie-tools/sample-size-calculator",           icon: Hash },
      { name: "Sign Test Calculator",      path: "/kojie-tools/sign-test-calculator",             icon: CheckSquare },
      { name: "Waste Classification",      path: "/kojie-tools/waste-classification",             icon: Trash2 },
      { name: "Radioactive Storage",       path: "/kojie-tools/decay-storage",                    icon: Timer },
      { name: "Smear → Waste Class",       path: "/kojie-tools/smear-converter",                  icon: FlaskConical },
      { name: "Volume Estimator",          path: "/kojie-tools/volume-estimator",                 icon: Ruler },
      { name: "Shielding Calculator",      path: "/kojie-tools/shielding-calculator",             icon: ShieldCheck },
      { name: "ALARA Estimator",           path: "/kojie-tools/alara-calculator",                 icon: Activity },
      { name: "Scan Grid Planner",         path: "/kojie-tools/scan-planner",                     icon: Grid3x3 },
      { name: "Hot Spot Evaluator",        path: "/kojie-tools/hotspot-evaluator",                icon: Flame },
      { name: "Data Normalizer",           path: "/kojie-tools/data-normalizer",                  icon: Database },
      { name: "Decon Method Selector",     path: "/kojie-tools/decon-method-selector",            icon: Droplets },
      { name: "MDA Calculator",            path: "/kojie-tools/mda-calculator",                   icon: Activity },
      { name: "Decay Calculator",          path: "/kojie-tools/radioactive-decay-calculator",     icon: Radiation },
      { name: "Radiation Units",           path: "/kojie-tools/radiation-unit-converter",         icon: Zap },
      { name: "Radiation Shielding",       path: "/kojie-tools/radiation-shielding-calculator",   icon: ShieldCheck },
      { name: "Specific Activity",         path: "/kojie-tools/specific-activity-calculator",     icon: Radiation },
    ],
  },
  {
    key: "electrical",
    label: "Electrical & I&C",
    tools: [
      { name: "Arc Flash (NFPA 70E)",     path: "/kojie-tools/arc-flash-calculator",             icon: Zap },
      { name: "Fault Current Calc",        path: "/kojie-tools/fault-current-calculator",         icon: Cable },
      { name: "Wire Sizing (NEC)",         path: "/kojie-tools/wire-sizing-calculator",           icon: Cable },
      { name: "Voltage Drop",              path: "/kojie-tools/voltage-drop-calculator",          icon: TrendingDown },
      { name: "Conduit Fill (NEC)",        path: "/kojie-tools/conduit-fill-calculator",          icon: Layers },
      { name: "4-20mA Loop Budget",        path: "/kojie-tools/loop-power-budget",                icon: Cpu },
      { name: "RTD Calculator",            path: "/kojie-tools/rtd-calculator",                   icon: Thermometer },
      { name: "Thermocouple Calc",         path: "/kojie-tools/thermocouple-calculator",          icon: Thermometer },
      { name: "Loop Scaling",              path: "/kojie-tools/loop-scaling-calculator",          icon: Activity },
      { name: "DP Flow Calculator",        path: "/kojie-tools/dp-flow-calculator",               icon: Droplets },
    ],
  },
  {
    key: "datacenter",
    label: "Data Center",
    tools: [
      { name: "PUE Calculator",            path: "/kojie-tools/pue-calculator",                   icon: Gauge },
      { name: "Cooling Load Calc",         path: "/kojie-tools/dc-cooling-calculator",            icon: Thermometer },
      { name: "UPS Runtime Calc",          path: "/kojie-tools/ups-runtime-calculator",           icon: BatteryCharging },
      { name: "Generator Sizing",          path: "/kojie-tools/generator-sizing-calculator",      icon: Zap },
      { name: "Rack Capacity Planner",     path: "/kojie-tools/rack-capacity-planner",            icon: Server },
      { name: "DC TCO Calculator",         path: "/kojie-tools/data-center-tco",                 icon: DollarSign },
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
      { name: "Timeline Estimator",        path: "/kojie-tools/timeline-estimator",               icon: CalendarClock },
      { name: "Labor Rate / Burden",       path: "/kojie-tools/labor-rate-calculator",            icon: DollarSign },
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
    ],
  },
  {
    key: "civil",
    label: "Civil & Structural",
    tools: [
      { name: "ASCE 7 Seismic Hazard",    path: "/kojie-tools/seismic-hazard",                   icon: Activity },
      { name: "Soil Profile — SSURGO",    path: "/kojie-tools/soil-profile",                     icon: Layers },
      { name: "Concrete Mix Design",       path: "/kojie-tools/concrete-mix-design",              icon: Building2 },
      { name: "Beam Load & Deflection",    path: "/kojie-tools/beam-calculator",                  icon: Building2 },
      { name: "Retaining Wall Stability",  path: "/kojie-tools/retaining-wall",                   icon: Building2 },
      { name: "Soil Bearing Capacity",     path: "/kojie-tools/soil-bearing-capacity",            icon: Layers },
      { name: "Earthwork Cut & Fill",      path: "/kojie-tools/earthwork-volume",                 icon: Layers },
      { name: "Manning's Flow Equation",   path: "/kojie-tools/mannings-equation",                icon: Droplets },
      { name: "Hazen-Williams Pipe Size",  path: "/kojie-tools/hazen-williams",                   icon: Droplets },
      { name: "Steel Section Properties",  path: "/kojie-tools/steel-section-properties",         icon: Activity },
    ],
  },
  {
    key: "mechanical",
    label: "Mechanical Engineering",
    tools: [
      { name: "Fluid Properties — NIST",  path: "/kojie-tools/fluid-properties",                 icon: Thermometer },
      { name: "Gear & Belt Drive",         path: "/kojie-tools/gear-drive-calculator",            icon: Settings },
      { name: "Bearing Life (L10)",        path: "/kojie-tools/bearing-life-calculator",          icon: Activity },
      { name: "Shaft Torsion & Key",       path: "/kojie-tools/shaft-key-calculator",             icon: Settings },
      { name: "Hydraulic Cylinder",        path: "/kojie-tools/hydraulic-cylinder-calculator",    icon: Droplets },
      { name: "Spring Design",             path: "/kojie-tools/spring-design-calculator",         icon: Activity },
      { name: "Thermal Expansion",         path: "/kojie-tools/thermal-expansion-calculator",     icon: Thermometer },
      { name: "LMTD Heat Exchanger",       path: "/kojie-tools/heat-exchanger-lmtd",              icon: Thermometer },
      { name: "Fastener Torque & Preload", path: "/kojie-tools/fastener-torque-calculator",       icon: Settings },
    ],
  },
  {
    key: "computer",
    label: "Computer & Electronics",
    tools: [
      { name: "IP Subnet / CIDR",          path: "/kojie-tools/subnet-calculator",                icon: Network },
      { name: "Binary / Hex / Decimal",    path: "/kojie-tools/base-converter",                   icon: Binary },
      { name: "Data Transfer Time",        path: "/kojie-tools/data-transfer-time",               icon: Activity },
      { name: "RAID Calculator",           path: "/kojie-tools/raid-calculator",                  icon: Server },
      { name: "Resistor Color Code",       path: "/kojie-tools/resistor-color-code",              icon: Cpu },
      { name: "RC Time Constant",          path: "/kojie-tools/rc-time-constant",                 icon: Activity },
      { name: "Op-Amp Gain",               path: "/kojie-tools/op-amp-gain",                      icon: Cpu },
      { name: "Voltage Divider",           path: "/kojie-tools/voltage-divider",                  icon: Zap },
    ],
  },
  {
    key: "automation",
    label: "Automation & Drives",
    tools: [
      { name: "VFD / Drive Sizer",         path: "/autospec/vfd-sizer",                           icon: Zap },
      { name: "Motor & Load Calc",         path: "/autospec/motor-load",                          icon: Activity },
      { name: "Inertia / Servo Match",     path: "/autospec/inertia",                             icon: Cpu },
      { name: "Braking Resistor",          path: "/autospec/braking-resistor",                    icon: Flame },
      { name: "Soft-Starter vs VFD",       path: "/autospec/starter-selector",                    icon: Layers },
      { name: "Power Factor Correction",   path: "/autospec/power-factor",                        icon: TrendingUp },
      { name: "Robot Joint Torque",        path: "/autospec/robot-joint",                         icon: Activity },
      { name: "Motion Profile",            path: "/autospec/motion-profile",                      icon: LineChart },
      { name: "Accel / Decel Time",        path: "/autospec/accel-time",                          icon: TrendingUp },
      { name: "Harmonic THD / IEEE 519",   path: "/autospec/harmonic-thd",                        icon: Zap },
      { name: "Panel Heat Dissipation",    path: "/autospec/panel-heat",                          icon: Thermometer },
    ],
  },
];

export function Sidebar({ projectId }: SidebarProps) {
  const [location] = useLocation();
  const { userEmail, signOut, openBillingPortal } = useAuth();
  const [expandedCalc, setExpandedCalc] = useState<string | null>(null);

  const isAdminUser = userEmail === "kojie@kojie.works";

  const globalNav = [
    { name: "All Projects",           path: "/",                     icon: LayoutDashboard },
    { name: "System Reports",         path: "/reports",              icon: FileText },
    { name: "Project Calendar",       path: "/calendar",             icon: CalendarDays,   highlight: "teal" },
    { name: "Document Intelligence",  path: "/documents",            icon: FileCode2 },
    { name: "Site Intelligence Brief",path: "/site-intelligence",    icon: Brain,           highlight: "teal" },
    { name: "Knowledge Graph",        path: "/knowledge-graph",      icon: Network,         highlight: "teal" },
    { name: "Database Intelligence",  path: "/database-intelligence",icon: Database,        highlight: "teal" },
    { name: "Blog",                   path: "/blogs",                icon: BookOpen },
    { name: "Community Hub",          path: "/community",            icon: Users },
    ...(isAdminUser ? [
      { name: "Lead Capture",  path: "/leads", icon: Mail },
      { name: "Admin Panel",   path: "/admin", icon: Lock, highlight: "teal" },
    ] : []),
    { name: "Settings",               path: "/settings",             icon: Settings },
    { name: "Legal & Compliance",     path: "/legal",                icon: Scale },
  ];

  const projectNav = projectId ? [
    { name: "Project Overview",        path: `/projects/${projectId}`,             icon: HardHat },
    { name: "Photo Library",           path: `/projects/${projectId}/photos`,      icon: Camera },
    { name: "Ask Agent Focus Group",   path: `/projects/${projectId}/ask`,         icon: MessageSquare },
    { name: "Measurement & BOQ",       path: `/projects/${projectId}/measurements`,icon: LineChart },
    { name: "Progress Claims",         path: `/projects/${projectId}/claims`,      icon: FileSpreadsheet },
    { name: "MARSSIM Surveys",         path: `/projects/${projectId}/marssim`,     icon: Shield,     highlight: "orange" },
    { name: "ALARA Dose Tracking",     path: `/projects/${projectId}/alara`,       icon: Zap,        highlight: "orange" },
    { name: "Project Timeline",        path: `/projects/${projectId}/timeline`,    icon: CalendarDays,highlight: "teal" },
    { name: "Risk Register",           path: `/projects/${projectId}/risk`,        icon: ShieldAlert, highlight: "orange" },
    { name: "Loop Datasheets",         path: `/projects/${projectId}/loop-datasheets`, icon: FileCode2,  highlight: "teal" },
    { name: "SCADA Tag Register",      path: `/projects/${projectId}/tag-register`,    icon: Tag,        highlight: "teal" },
    { name: "Loop Performance Log",    path: `/projects/${projectId}/loop-performance`,icon: Activity,   highlight: "teal" },
    { name: "Motor & Drive Assets",    path: `/projects/${projectId}/asset-register`,  icon: Cog,        highlight: "teal" },
    { name: "OEE Dashboard",           path: `/projects/${projectId}/oee-dashboard`,   icon: BarChart2,  highlight: "teal" },
  ] : [];

  const toggleCalc = (key: string) =>
    setExpandedCalc(prev => prev === key ? null : key);

  const isToolActive = (path: string) => location.startsWith(path);

  const activeCatKey = CALC_CATEGORIES.find(cat =>
    cat.tools.some(t => isToolActive(t.path))
  )?.key ?? null;

  return (
    <aside className="w-64 bg-card border-r border-border h-screen sticky top-0 flex flex-col hidden md:flex">
      {/* Logo */}
      <div className="p-5 flex items-center gap-3 border-b border-border/40">
        <div className="w-10 h-10 rounded-lg overflow-hidden bg-white flex items-center justify-center shrink-0">
          <img src="/kojie-logo.jpg" alt="Kojie" className="w-10 h-10 object-contain" />
        </div>
        <div>
          <h1 className="font-display font-black text-foreground leading-none tracking-wider text-lg">
            KOJIE<span className="text-primary">.</span>WORKS
          </h1>
          <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="text-[9px] text-muted-foreground uppercase tracking-widest font-mono leading-tight mt-0.5 hover:text-primary transition-colors">
            powered by Guardian Posse ↗
          </a>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-6">

        {/* Project Tools */}
        {projectId && (
          <div>
            <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-2 px-2">
              Project Tools
            </h2>
            <nav className="space-y-0.5">
              {projectNav.map((item) => {
                const isActive = location === item.path ||
                  (item.path !== `/projects/${projectId}` && location.startsWith(item.path));
                const isOrange = item.highlight === "orange";
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                      isActive && isOrange
                        ? "bg-orange-500/10 text-orange-400 border border-orange-500/20"
                        : isActive
                        ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_rgba(0,255,200,0.05)]"
                        : isOrange
                        ? "text-orange-400/60 hover:bg-orange-500/5 hover:text-orange-400"
                        : "text-primary hover:bg-primary/10 hover:text-white"
                    )}
                  >
                    <item.icon className={cn(
                      "w-4 h-4",
                      isActive && isOrange ? "text-orange-400"
                      : isActive ? "text-primary"
                      : isOrange ? "text-orange-400/60 group-hover:text-orange-400"
                      : "text-primary group-hover:text-white"
                    )} />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        {/* Global Nav */}
        <div>
          <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-2 px-2">
            Global
          </h2>
          <nav className="space-y-0.5">
            {globalNav.map((item) => {
              const isActive = location === item.path;
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                    isActive
                      ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_rgba(0,255,200,0.05)]"
                      : "text-primary hover:bg-primary/10 hover:text-white"
                  )}
                >
                  <item.icon className={cn(
                    "w-4 h-4",
                    isActive ? "text-primary" : "text-primary group-hover:text-white"
                  )} />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Categorized Calculators */}
        <div>
          <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-2 px-2">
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
                        ? "text-primary bg-primary/10"
                        : "text-primary hover:text-white hover:bg-primary/10"
                    )}
                  >
                    <span>{cat.label}</span>
                    <div className="flex items-center gap-1.5">
                      <span className={cn(
                        "text-[9px] font-normal normal-case tracking-normal",
                        isCatActive ? "text-primary/60" : "text-primary/40"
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
                                ? "bg-primary/10 text-primary"
                                : "text-primary hover:bg-primary/10 hover:text-white"
                            )}
                          >
                            <tool.icon className={cn(
                              "w-3.5 h-3.5 shrink-0",
                              isActive ? "text-primary" : "text-primary group-hover:text-white"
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
            title="Sign out"
            className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-background border border-border/60 text-xs text-muted-foreground hover:text-red-400 hover:border-red-400/30 transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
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
