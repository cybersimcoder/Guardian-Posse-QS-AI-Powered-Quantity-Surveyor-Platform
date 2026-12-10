/**
 * TopNav — horizontal calculator category menu
 *
 * Replaces the old collapsible calculator accordion in the sidebar.
 * Each top-level menu item opens a dropdown panel with a grid of tool links.
 * Sticky at the top of the main content column.
 */

import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  Radiation, BarChart3, Hash, Activity, Wind, FlaskConical, Sigma, Trash2,
  Flame, Grid3x3, Timer, Database, Droplets, DollarSign, FileText, Atom,
  Zap, ShieldCheck, ClipboardList, RefreshCw,
  Server, Network, Thermometer, Gauge, BatteryCharging, CheckSquare,
  TrendingDown, Layers, Cpu, Cable,
  Waves, Building2, Lock, ArrowRightLeft, Code2, ShieldAlert,
  BarChart2, CalendarClock, TrendingUp, ListChecks, FactoryIcon,
  Binary, Cog, Wrench, Package, BookOpen,
  ChevronDown, ExternalLink,
} from "lucide-react";

interface Tool { name: string; path: string; icon: React.ElementType }
interface Category { key: string; label: string; emoji: string; tools: Tool[] }

const CATEGORIES: Category[] = [
  {
    key: "nuclear",
    label: "Nuclear D&D",
    emoji: "☢",
    tools: [
      { name: "DCGL Calculator",           path: "/calc/dcgl-calculator",             icon: Radiation },
      { name: "WRS / Sign Test",           path: "/calc/wrs-calculator",              icon: BarChart3 },
      { name: "Sample Size Calc",          path: "/calc/sample-size-calculator",      icon: Hash },
      { name: "MDA / MDC Calculator",      path: "/calc/mda-calculator",              icon: Activity },
      { name: "ALARA Dose Estimator",      path: "/calc/alara-calculator",            icon: Activity },
      { name: "DAC Calculator",            path: "/calc/dac-calculator",              icon: Wind },
      { name: "Air Sample Report",         path: "/calc/air-sample-calculator",       icon: FlaskConical },
      { name: "Smear Analysis",            path: "/calc/smear-analysis-calculator",   icon: FlaskConical },
      { name: "Smear → Waste Class",       path: "/calc/smear-converter",             icon: FlaskConical },
      { name: "Dose Rate & Stay Time",     path: "/calc/dose-rate-stay-time",         icon: Activity },
      { name: "Sum of Fractions",          path: "/calc/sum-of-fractions",            icon: Sigma },
      { name: "Waste Classification",      path: "/calc/waste-classification",        icon: Trash2 },
      { name: "Point & Line Source",       path: "/calc/source-geometry-calculator",  icon: Radiation },
      { name: "NuDat Live Database",       path: "/calc/nudat-lookup",                icon: Atom },
      { name: "Radioactive Decay",         path: "/calc/radioactive-decay-calculator",icon: Radiation },
      { name: "Radiation Unit Converter",  path: "/calc/radiation-unit-converter",    icon: Zap },
      { name: "Specific Activity",         path: "/calc/specific-activity-calculator",icon: Radiation },
      { name: "Shielding Calculator",      path: "/calc/shielding-calculator",        icon: ShieldCheck },
      { name: "Radiation Shielding",       path: "/calc/radiation-shielding-calculator", icon: ShieldCheck },
      { name: "Hot Spot Evaluator",        path: "/calc/hotspot-evaluator",           icon: Flame },
      { name: "Scan Grid Planner",         path: "/calc/scan-planner",                icon: Grid3x3 },
      { name: "Radioactive Storage",       path: "/calc/decay-storage",               icon: Timer },
      { name: "Data Normalizer",           path: "/calc/data-normalizer",             icon: Database },
      { name: "Decon Method Selector",     path: "/calc/decon-method-selector",       icon: Droplets },
      { name: "Groundwater Dose Model",    path: "/calc/groundwater-dose-model",      icon: Droplets },
      { name: "Decom Cost Estimate",       path: "/calc/decom-cost-estimate",         icon: DollarSign },
      { name: "Hot Cell Decommissioning",  path: "/calc/hot-cell-decommissioning",    icon: Radiation },
      { name: "Lead-on-Pipe Calculator",   path: "/calc/lead-on-pipe-calculator",     icon: ShieldCheck },
      { name: "NDA Report Builder",        path: "/calc/nda-report",                  icon: FileText },
      { name: "Smear Swipe Rollup",        path: "/calc/smear-rollup",                icon: FlaskConical },
      { name: "Contamination Area Mapper", path: "/calc/contamination-mapper",        icon: Grid3x3 },
      { name: "ALARA Dose Budget",         path: "/calc/alara-dose-budget",           icon: Activity },
      { name: "RWP Builder",              path: "/calc/rwp-builder",                  icon: ClipboardList },
      // NRC Documents
      { name: "PSDAR Builder",            path: "/psdar-builder",                     icon: BookOpen },
      { name: "LTP Builder",              path: "/ltp-builder",                       icon: FileText },
      { name: "Funding Plan Report",      path: "/funding-plan",                      icon: DollarSign },
      { name: "LT Readiness Checklist",   path: "/lt-checklist",                      icon: CheckSquare },
      { name: "50.82 Certifications",     path: "/certifications-5082",               icon: FileText },
      { name: "License Termination Rpt",  path: "/license-termination-report",        icon: CheckSquare },
      { name: "License Amendment (LAR)",  path: "/license-amendment-request",         icon: FileText },
      { name: "PSDAR Annual Update",      path: "/psdar-annual-update",               icon: RefreshCw },
      { name: "Occupational Dose / ALARA",path: "/occupational-dose",                 icon: Radiation },
    ],
  },
  {
    key: "project",
    label: "Project Controls",
    emoji: "📊",
    tools: [
      { name: "BCWS / BCWP / ACWP",        path: "/calc/evm-calculator",              icon: BarChart2 },
      { name: "CPI / SPI",                  path: "/calc/cpi-spi-calculator",          icon: TrendingUp },
      { name: "EAC / ETC",                  path: "/calc/eac-etc-calculator",          icon: TrendingDown },
      { name: "Critical Path (CPM)",        path: "/calc/cpm-calculator",              icon: Activity },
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
      { name: "Wellhead Gas to Power",     path: "/calc/wellhead-gas-to-power",        icon: Flame },
      { name: "Containerized DC Balance",  path: "/calc/containerized-dc-power-balance",icon: Server },
      { name: "Gas Gen Fleet Topology",    path: "/calc/gas-generator-fleet-topology", icon: Network },
      { name: "Grid Feasibility Suite",    path: "/calc/dc-grid-feasibility",          icon: Zap },
      { name: "BESS Sizing",               path: "/calc/bess-sizing",                  icon: Zap },
      { name: "Direct Liquid Cooling",     path: "/calc/direct-liquid-cooling",        icon: Thermometer },
      { name: "On-Site Generation",        path: "/calc/on-site-generation",           icon: Zap },
      { name: "Water Consumption",         path: "/calc/water-consumption-estimator",  icon: Gauge },
      { name: "WBGT / Heat Stress",        path: "/calc/wbgt-heat-stress",             icon: Activity },
      { name: "Chilled Water System",      path: "/calc/chilled-water-system",         icon: Thermometer },
      { name: "Cooling Tower Sizing",      path: "/calc/cooling-tower-sizing",         icon: Thermometer },
      { name: "Economizer Analysis",       path: "/calc/economizer-analysis",          icon: Gauge },
      { name: "PUE Calculator",            path: "/calc/pue-calculator",               icon: Gauge },
      { name: "Cooling Load Calc",         path: "/calc/dc-cooling-calculator",        icon: Thermometer },
      { name: "UPS Runtime Calc",          path: "/calc/ups-runtime-calculator",       icon: BatteryCharging },
      { name: "Generator Sizing",          path: "/calc/generator-sizing-calculator",  icon: Zap },
      { name: "Rack Capacity Planner",     path: "/calc/rack-capacity-planner",        icon: Server },
      { name: "Data Center TCO",           path: "/calc/data-center-tco",             icon: DollarSign },
      { name: "Tier Classifier",           path: "/calc/dc-tier-classifier",           icon: Server },
      { name: "Load Bank Sizing",          path: "/calc/dc-load-bank-sizing",          icon: Zap },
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
    label: "Civil & Structural",
    emoji: "🏗",
    tools: [
      { name: "ASCE 7 Seismic Hazard",     path: "/calc/seismic-hazard",              icon: Activity },
      { name: "Soil Profile — SSURGO",     path: "/calc/soil-profile",                icon: Layers },
      { name: "Concrete Mix Design",       path: "/calc/concrete-mix-design",         icon: Building2 },
      { name: "Beam Load & Deflection",    path: "/calc/beam-calculator",             icon: Building2 },
      { name: "Soil Bearing Capacity",     path: "/calc/soil-bearing-capacity",       icon: Layers },
      { name: "Earthwork Cut & Fill",      path: "/calc/earthwork-volume",            icon: Layers },
      { name: "Retaining Wall Stability",  path: "/calc/retaining-wall",              icon: Building2 },
      { name: "Manning's Flow Equation",   path: "/calc/mannings-equation",           icon: Droplets },
      { name: "Hazen-Williams Pipe Size",  path: "/calc/hazen-williams",              icon: Droplets },
      { name: "Steel Section Properties",  path: "/calc/steel-section-properties",    icon: Activity },
      { name: "Precipitation IDF — NOAA",  path: "/calc/precipitation-idf",           icon: Droplets },
    ],
  },
  {
    key: "electrical",
    label: "Electrical",
    emoji: "⚡",
    tools: [
      { name: "Arc Flash Calculator",      path: "/calc/arc-flash-calculator",        icon: Zap },
      { name: "Fault Current Calc",        path: "/calc/fault-current-calculator",    icon: Zap },
      { name: "Wire Sizing (NEC 310)",     path: "/calc/wire-sizing-calculator",      icon: Cable },
      { name: "Voltage Drop Calc",         path: "/calc/voltage-drop-calculator",     icon: TrendingDown },
    ],
  },
  {
    key: "mechanical",
    label: "Mechanical",
    emoji: "🔧",
    tools: [
      { name: "Shaft Power",               path: "/calc/shaft-power-calculator",      icon: Cog },
      { name: "Gear Ratio",                path: "/calc/gear-ratio-calculator",       icon: Cog },
      { name: "Bearing Life (L10)",        path: "/calc/bearing-life-calculator",     icon: Cog },
      { name: "Torque & Power",            path: "/calc/torque-power-calculator",     icon: Activity },
      { name: "Conveyor Capacity",         path: "/calc/conveyor-calculator",         icon: Layers },
      { name: "Spring Design",             path: "/calc/spring-design-calculator",    icon: Wrench },
      { name: "Press Fit / Interference",  path: "/calc/press-fit-calculator",        icon: Wrench },
    ],
  },
  {
    key: "engineering",
    label: "SCADA / Industrial",
    emoji: "🏭",
    tools: [
      { name: "PLC Scan Time",             path: "/calc/plc-scan-time",               icon: Cpu },
      { name: "P&ID Loop Count",           path: "/calc/pid-loop-count",              icon: Activity },
      { name: "4–20 mA Signal",            path: "/calc/ma-signal-calculator",        icon: Activity },
      { name: "RTD Resistance (PT100)",    path: "/calc/rtd-calculator",              icon: Thermometer },
      { name: "Motor Starter",             path: "/calc/motor-starter-calculator",    icon: Zap },
      { name: "VFD Sizing",                path: "/calc/vfd-sizing-calculator",       icon: Zap },
      { name: "OEE Calculator",            path: "/calc/oee-calculator",              icon: FactoryIcon },
      { name: "Throughput & WIP",          path: "/calc/throughput-wip",              icon: TrendingUp },
      { name: "Line Balancing",            path: "/calc/line-balancing",              icon: Activity },
      { name: "Statistical Process Control",path: "/calc/spc-calculator",             icon: BarChart3 },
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
    ],
  },
];

/** Fixed position for the open dropdown panel, computed from the trigger button's DOMRect. */
interface DropdownAnchor { top: number; left: number }

export function TopNav() {
  const [location] = useLocation();
  const [open, setOpen] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<DropdownAnchor | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Close on outside click — checks both the nav bar and the portal-like fixed panel
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpen(null);
        setAnchor(null);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Close on navigation (covers sidebar link clicks that change wouter location)
  useEffect(() => {
    setOpen(null);
    setAnchor(null);
  }, [location]);

  // Close on resize so the stored anchor coords don't go stale
  useEffect(() => {
    function handler() {
      setOpen(null);
      setAnchor(null);
    }
    window.addEventListener("resize", handler, { passive: true });
    return () => window.removeEventListener("resize", handler);
  }, []);

  function handleToggle(key: string, e: React.MouseEvent<HTMLButtonElement>) {
    if (open === key) {
      setOpen(null);
      setAnchor(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      // Clamp left so the 288px-wide panel (w-72) never overflows the viewport
      const left = Math.min(rect.left, window.innerWidth - 292);
      setAnchor({ top: rect.bottom + 4, left });
      setOpen(key);
    }
  }

  // Only highlight a category when the current route actually belongs to a calc/NRC tool.
  // Project sub-pages (/projects/:id/...) must never trigger a highlight.
  const activeCategory = location.startsWith("/projects/")
    ? null
    : CATEGORIES.find(cat =>
        cat.tools.some(t => location.startsWith(t.path))
      )?.key ?? null;

  return (
    <nav
      ref={navRef}
      className="gp-navigation hidden md:flex items-center gap-0.5 px-3 py-1.5 bg-card border-b border-border/60 sticky top-0 z-30 overflow-x-auto shrink-0"
    >
      {CATEGORIES.map(cat => {
        const isActive = activeCategory === cat.key;
        const isOpen   = open === cat.key;

        return (
          <div key={cat.key} className="shrink-0">
            <button
              onClick={(e) => handleToggle(cat.key, e)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 select-none",
                isActive || isOpen
                  ? "text-primary bg-primary/15"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              <span className="text-[13px] leading-none">{cat.emoji}</span>
              <span>{cat.label}</span>
              <ChevronDown className={cn(
                "w-3 h-3 transition-transform duration-150",
                isOpen ? "rotate-180" : ""
              )} />
            </button>

            {/* Render as fixed so the overflow-hidden on the parent flex column never clips it */}
            {isOpen && anchor && (
              <div
                style={{ position: "fixed", top: anchor.top, left: anchor.left }}
                className="gp-navigation z-50 w-72 max-h-[70vh] overflow-y-auto rounded-xl border border-border/70 bg-card shadow-2xl shadow-black/40"
              >
                <div className="p-1">
                  <div className="px-2 py-1.5 mb-1 border-b border-border/40">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">
                      {cat.emoji} {cat.label} — {cat.tools.length} tools
                    </span>
                  </div>
                  {cat.tools.map(tool => {
                    const isToolActive = location.startsWith(tool.path);
                    const Icon = tool.icon;
                    const isExternal = tool.path.startsWith("/calc/") || tool.path.startsWith("/psdar") || tool.path.startsWith("/ltp") || tool.path.startsWith("/funding") || tool.path.startsWith("/lt-") || tool.path.startsWith("/certif") || tool.path.startsWith("/license") || tool.path.startsWith("/occupational");
                    return (
                      <a
                        key={tool.path}
                        href={tool.path}
                        {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        onClick={() => { setOpen(null); setAnchor(null); }}
                        className={cn(
                          "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-all group",
                          isToolActive
                            ? "bg-primary/15 text-primary"
                            : "text-foreground/80 hover:bg-muted/60 hover:text-foreground"
                        )}
                      >
                        <Icon className={cn(
                          "w-3.5 h-3.5 shrink-0",
                          isToolActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                        )} />
                        <span className="flex-1 truncate">{tool.name}</span>
                        {isExternal && (
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
