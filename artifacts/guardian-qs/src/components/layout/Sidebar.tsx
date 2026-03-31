import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { LayoutDashboard, Camera, MessageSquare, LineChart, FileText, Settings, ShieldCheck, HardHat, FileSpreadsheet, Shield, Scale, FileCode2, Mail, BookOpen, Users, Brain, Zap, LogOut, CreditCard, UserCircle2, Network, Lock, CalendarDays, Radiation, BarChart3, Hash, CheckSquare, Trash2, Timer, FlaskConical, Ruler, Activity, Grid3x3, Flame, Database, ExternalLink, Wind, Sigma, Droplets, CalendarClock, Gauge, Thermometer, BatteryCharging, Server, DollarSign, Cable, TrendingDown, Layers, Cpu, ShieldAlert, TrendingUp } from "lucide-react";
import { useAuth } from "@/lib/authContext";

interface SidebarProps {
  projectId?: string;
}

export function Sidebar({ projectId }: SidebarProps) {
  const [location] = useLocation();
  const { userEmail, signOut, openBillingPortal } = useAuth();

  const isAdminUser = userEmail === "kojie@kojie.works";

  const globalNav = [
    { name: "All Projects",          path: "/",                 icon: LayoutDashboard },
    { name: "System Reports",        path: "/reports",          icon: FileText },
    { name: "Project Calendar",      path: "/calendar",         icon: CalendarDays, highlight: "teal" },
    { name: "Document Intelligence", path: "/documents",        icon: FileCode2 },
    { name: "Site Intelligence Brief",path: "/site-intelligence",icon: Brain,   highlight: "teal" },
    { name: "Knowledge Graph",       path: "/knowledge-graph",  icon: Network, highlight: "teal" },
    { name: "Database Intelligence", path: "/database-intelligence", icon: Database, highlight: "teal" },
    { name: "Blog",                  path: "/blogs",            icon: BookOpen },
    { name: "Community Hub",         path: "/community",        icon: Users },
    ...(isAdminUser ? [
      { name: "Lead Capture",  path: "/leads", icon: Mail },
      { name: "Admin Panel",   path: "/admin", icon: Lock, highlight: "teal" },
    ] : []),
    { name: "Settings",              path: "/settings",         icon: Settings },
    { name: "Legal & Compliance",    path: "/legal",            icon: Scale },
  ];

  const calculatorNav = [
    { name: "DAC Calculator",           path: "/kojie-tools/dac-calculator",          icon: Wind },
    { name: "Sum of Fractions",         path: "/kojie-tools/sum-of-fractions",        icon: Sigma },
    { name: "DCGL Calculator",         path: "/kojie-tools/dcgl-calculator",        icon: Radiation },
    { name: "WRS Test Calculator",     path: "/kojie-tools/wrs-calculator",          icon: BarChart3 },
    { name: "Sample Size Calculator",  path: "/kojie-tools/sample-size-calculator",  icon: Hash },
    { name: "Sign Test Calculator",    path: "/kojie-tools/sign-test-calculator",    icon: CheckSquare },
    { name: "Waste Classification",    path: "/kojie-tools/waste-classification",    icon: Trash2 },
    { name: "Radioactive Storage",      path: "/kojie-tools/decay-storage",           icon: Timer },
    { name: "Smear Converter",         path: "/kojie-tools/smear-converter",         icon: FlaskConical },
    { name: "Volume Estimator",        path: "/kojie-tools/volume-estimator",        icon: Ruler },
    { name: "Shielding Calculator",    path: "/kojie-tools/shielding-calculator",    icon: ShieldCheck },
    { name: "ALARA Estimator",         path: "/kojie-tools/alara-calculator",        icon: Activity },
    { name: "Scan Grid Planner",       path: "/kojie-tools/scan-planner",            icon: Grid3x3 },
    { name: "Hot Spot Evaluator",      path: "/kojie-tools/hotspot-evaluator",       icon: Flame },
    { name: "Data Normalizer",         path: "/kojie-tools/data-normalizer",         icon: Database },
    { name: "Decon Method Selector",   path: "/kojie-tools/decon-method-selector",   icon: Droplets },
    { name: "Timeline Estimator",      path: "/kojie-tools/timeline-estimator",      icon: CalendarClock },
    { name: "PUE Calculator",          path: "/kojie-tools/pue-calculator",          icon: Gauge },
    { name: "Cooling Load Calc",       path: "/kojie-tools/dc-cooling-calculator",   icon: Thermometer },
    { name: "UPS Runtime Calc",        path: "/kojie-tools/ups-runtime-calculator",  icon: BatteryCharging },
    { name: "Generator Sizing",        path: "/kojie-tools/generator-sizing-calculator", icon: Zap },
    { name: "Rack Capacity Planner",   path: "/kojie-tools/rack-capacity-planner",   icon: Server },
    { name: "DC TCO Calculator",       path: "/kojie-tools/data-center-tco",         icon: DollarSign },
    { name: "Wire Sizing (NEC)",       path: "/kojie-tools/wire-sizing-calculator",   icon: Cable },
    { name: "Voltage Drop",            path: "/kojie-tools/voltage-drop-calculator",  icon: TrendingDown },
    { name: "Labor Rate Burden",       path: "/kojie-tools/labor-rate-calculator",    icon: DollarSign },
    { name: "Radiation Shielding",     path: "/kojie-tools/radiation-shielding-calculator", icon: ShieldCheck },
    { name: "MDA Calculator",          path: "/kojie-tools/mda-calculator",           icon: Activity },
    { name: "4-20mA Loop Budget",      path: "/kojie-tools/loop-power-budget",        icon: Cpu },
    { name: "Conduit Fill (NEC)",      path: "/kojie-tools/conduit-fill-calculator",  icon: Layers },
    { name: "RTD Calculator",          path: "/kojie-tools/rtd-calculator",           icon: Thermometer },
    { name: "Loop Scaling",            path: "/kojie-tools/loop-scaling-calculator",  icon: Activity },
    { name: "Decay Calculator",        path: "/kojie-tools/radioactive-decay-calculator", icon: Radiation },
    { name: "Radiation Units",         path: "/kojie-tools/radiation-unit-converter", icon: Zap },
    { name: "EVM Calculator",          path: "/kojie-tools/evm-calculator",            icon: TrendingUp },
    { name: "Thermocouple Calc",       path: "/kojie-tools/thermocouple-calculator",   icon: Thermometer },
    { name: "Arc Flash (NFPA 70E)",   path: "/kojie-tools/arc-flash-calculator",      icon: Zap },
    { name: "DP Flow Calculator",      path: "/kojie-tools/dp-flow-calculator",        icon: Droplets },
    { name: "Fault Current Calc",      path: "/kojie-tools/fault-current-calculator",  icon: Cable },
    { name: "Specific Activity",       path: "/kojie-tools/specific-activity-calculator", icon: Radiation },
    { name: "S-Curve Generator",       path: "/kojie-tools/s-curve-generator",         icon: Activity },
  ];

  const projectNav = projectId ? [
    { name: "Project Overview", path: `/projects/${projectId}`, icon: HardHat },
    { name: "Photo Library", path: `/projects/${projectId}/photos`, icon: Camera },
    { name: "Ask Agent Focus Group", path: `/projects/${projectId}/ask`, icon: MessageSquare },
    { name: "Measurement & BOQ", path: `/projects/${projectId}/measurements`, icon: LineChart },
    { name: "Progress Claims", path: `/projects/${projectId}/claims`, icon: FileSpreadsheet },
    { name: "MARSSIM Surveys", path: `/projects/${projectId}/marssim`, icon: Shield, highlight: "orange" },
    { name: "ALARA Dose Tracking", path: `/projects/${projectId}/alara`, icon: Zap, highlight: "orange" },
    { name: "Project Timeline", path: `/projects/${projectId}/timeline`, icon: CalendarDays, highlight: "teal" },
    { name: "Risk Register",   path: `/projects/${projectId}/risk`,     icon: ShieldAlert, highlight: "orange" },
  ] : [];

  return (
    <aside className="w-64 bg-card border-r border-border h-screen sticky top-0 flex flex-col hidden md:flex">
      <div className="p-5 flex items-center gap-3 border-b border-border/40">
        <div className="w-10 h-10 rounded-lg overflow-hidden bg-white flex items-center justify-center shrink-0">
          <img src="/kojie-logo.jpg" alt="Kojie" className="w-10 h-10 object-contain" />
        </div>
        <div>
          <h1 className="font-display font-black text-foreground leading-none tracking-wider text-lg">KOJIE<span className="text-primary">.</span>WORKS</h1>
          <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-mono leading-tight mt-0.5">powered by Guardian Posse</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-8">
        {projectId && (
          <div>
            <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-3 px-2">Project Tools</h2>
            <nav className="space-y-1">
              {projectNav.map((item) => {
                const isActive = location === item.path || (item.path !== `/projects/${projectId}` && location.startsWith(item.path));
                const isOrange = item.highlight === "orange";
                return (
                  <Link key={item.path} href={item.path} className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                    isActive && isOrange
                      ? "bg-orange-500/10 text-orange-400 border border-orange-500/20 shadow-[0_0_10px_rgba(255,120,0,0.05)]"
                      : isActive
                      ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_rgba(0,255,200,0.05)]"
                      : isOrange
                      ? "text-orange-400/60 hover:bg-orange-500/5 hover:text-orange-400"
                      : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                  )}>
                    <item.icon className={cn(
                      "w-4 h-4",
                      isActive && isOrange ? "text-orange-400"
                      : isActive ? "text-primary"
                      : isOrange ? "text-orange-400/60 group-hover:text-orange-400"
                      : "text-muted-foreground group-hover:text-foreground"
                    )} />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        <div>
          <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-3 px-2">Global</h2>
          <nav className="space-y-1">
            {globalNav.map((item) => {
              const isActive = location === item.path;
              return (
                <Link key={item.path} href={item.path} className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                  isActive
                    ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_rgba(0,255,200,0.05)]"
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                )}>
                  <item.icon className={cn("w-4 h-4", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <h2 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-3 px-2">Calculators</h2>
          <nav className="space-y-1">
            {calculatorNav.map((item) => (
              <a
                key={item.path}
                href={item.path}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group text-muted-foreground hover:bg-white/5 hover:text-foreground"
              >
                <item.icon className="w-4 h-4 text-muted-foreground group-hover:text-foreground shrink-0" />
                <span className="flex-1 truncate">{item.name}</span>
                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity shrink-0" />
              </a>
            ))}
          </nav>
        </div>
      </div>

      <div className="p-4 border-t border-border/50 space-y-2">
        {/* Logged-in user card */}
        {userEmail && (
          <div className="bg-background rounded-lg px-3 py-2.5 border border-border/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-xs text-foreground/80 truncate flex-1 font-mono">{userEmail}</p>
            </div>
          </div>
        )}

        {/* Action buttons */}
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

        {/* Relay status */}
        <div className="flex items-center gap-2 px-1">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
          <p className="text-[10px] text-muted-foreground/50 font-mono">Relay Node · Connected</p>
        </div>
      </div>
    </aside>
  );
}
