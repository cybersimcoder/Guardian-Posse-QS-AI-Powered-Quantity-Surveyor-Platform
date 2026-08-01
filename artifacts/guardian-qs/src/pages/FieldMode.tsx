/**
 * FieldMode — a dedicated, phone-first nuclear HP tools screen.
 *
 * Designed for health physicists and field workers on site:
 * large tap targets, high contrast, glove-friendly, outdoor-readable.
 *
 * Route: /field
 */

import { useState } from "react";
import { motion } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import {
  Radiation, Activity, Zap, FlaskConical, ClipboardList, Heart,
  Globe, Shield, Crosshair, BookOpen, Calculator, ChevronRight,
  Sun, Moon, Layers, FileCheck2, BarChart3, Hash, AlertTriangle,
  Map, ArrowLeft, ExternalLink,
} from "lucide-react";

// ── Primary tools ─────────────────────────────────────────────────────────────
const PRIMARY_TOOLS = [
  {
    name: "DAC Calculator",
    desc: "Derived Air Concentration",
    reg: "10 CFR 20 Appendix B",
    path: "/calc/dac-calculator",
    icon: Radiation,
    color: "#f59e0b",
    bg: "bg-amber-500/12",
    border: "border-amber-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(245,158,11,0.35)]",
  },
  {
    name: "Air Sample Calc",
    desc: "Flow × Time → DAC fraction",
    reg: "10 CFR 835.209",
    path: "/calc/air-sample-calculator",
    icon: Activity,
    color: "#38bdf8",
    bg: "bg-sky-500/12",
    border: "border-sky-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(56,189,248,0.35)]",
  },
  {
    name: "Dose Rate & Stay Time",
    desc: "ISL · dose-limit stay time",
    reg: "10 CFR 835.901",
    path: "/calc/dose-rate-stay-time",
    icon: Zap,
    color: "#fbbf24",
    bg: "bg-yellow-500/12",
    border: "border-yellow-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(251,191,36,0.35)]",
  },
  {
    name: "Smear Analysis",
    desc: "Gross CPM → dpm/100 cm²",
    reg: "DOE-HDBK-1221-2019",
    path: "/calc/smear-analysis-calculator",
    icon: FlaskConical,
    color: "#a78bfa",
    bg: "bg-violet-500/12",
    border: "border-violet-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(167,139,250,0.35)]",
  },
  {
    name: "RWP Builder",
    desc: "Issue & close Rad Work Permits",
    reg: "10 CFR 835.901",
    path: "/rwp",
    icon: ClipboardList,
    color: "#34d399",
    bg: "bg-emerald-500/12",
    border: "border-emerald-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(52,211,153,0.35)]",
  },
  {
    name: "ALARA Tracking",
    desc: "Dose budget & optimization",
    reg: "10 CFR 20.1101",
    path: "/alara-tracker",
    icon: Heart,
    color: "#fb7185",
    bg: "bg-rose-500/12",
    border: "border-rose-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(251,113,133,0.35)]",
  },
  {
    name: "Contamination Map",
    desc: "2-D readings · hot spots",
    reg: "NUREG-1575 Rev 1",
    path: "/calc/contamination-mapper",
    icon: Globe,
    color: "#22d3ee",
    bg: "bg-cyan-500/12",
    border: "border-cyan-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(34,211,238,0.35)]",
  },
  {
    name: "Respiratory Advisor",
    desc: "DAC fraction → APF → respirator",
    reg: "10 CFR 835.703",
    path: "/calc/respiratory-protection-advisor",
    icon: Shield,
    color: "#818cf8",
    bg: "bg-indigo-500/12",
    border: "border-indigo-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(129,140,248,0.35)]",
  },
  {
    name: "Scan Planner",
    desc: "Grid spacing · scan speed · MDC",
    reg: "MARSSIM §6",
    path: "/calc/scan-planner",
    icon: Crosshair,
    color: "#2dd4bf",
    bg: "bg-teal-500/12",
    border: "border-teal-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(45,212,191,0.35)]",
  },
  {
    name: "Dose Ledger",
    desc: "TLD tracking · 5-yr projection",
    reg: "10 CFR 835.402",
    path: "/calc/occupational-dose-ledger",
    icon: BookOpen,
    color: "#fb923c",
    bg: "bg-orange-500/12",
    border: "border-orange-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(251,146,60,0.35)]",
  },
] as const;

// ── Secondary "More" tools ─────────────────────────────────────────────────────
const MORE_TOOLS = [
  { name: "Sum of Fractions",       path: "/calc/sum-of-fractions",       icon: Layers },
  { name: "MDA Calculator",         path: "/calc/mda-calculator",          icon: Hash },
  { name: "Hotspot Evaluator",      path: "/calc/hotspot-evaluator",       icon: AlertTriangle },
  { name: "Smear / Swipe Rollup",   path: "/calc/smear-rollup",            icon: FileCheck2 },
  { name: "Shielding Calculator",   path: "/calc/shielding-calculator",    icon: Shield },
  { name: "Radioactive Decay",      path: "/calc/radioactive-decay-calculator", icon: Radiation },
  { name: "MARSSIM Survey",         path: "/marssim-survey",              icon: Map },
  { name: "FSSR Report",            path: "/fssr",                         icon: BarChart3 },
  { name: "ALARA Budget",           path: "/calc/alara-calculator",        icon: Heart },
  { name: "Waste Classification",   path: "/calc/waste-classification",    icon: Calculator },
  { name: "Decom Cost Estimate",    path: "/calc/decom-cost-estimate",     icon: Calculator },
  { name: "Occupational Dose",      path: "/occupational-dose",            icon: BookOpen },
] as const;

export default function FieldMode() {
  const [darkMode, setDarkMode] = useState(true);

  return (
    <div className={darkMode ? "min-h-screen bg-[#010c10] text-white" : "min-h-screen bg-gray-50 text-gray-900"}>
      <SiteMeta
        title="Nuclear Field Mode — Guardian QS"
        description="One-tap access to critical HP calculators — DAC, air sampling, dose rate, smear analysis, RWP, ALARA, and more."
      />

      {/* ── Top bar ── */}
      <div className={`sticky top-0 z-20 px-4 py-3 flex items-center justify-between border-b ${darkMode ? "bg-[#010c10]/95 border-amber-500/20 backdrop-blur-sm" : "bg-white/95 border-gray-200 backdrop-blur-sm"}`}>
        <div className="flex items-center gap-3">
          <a href="/hub" className={`p-2 rounded-lg ${darkMode ? "hover:bg-white/8" : "hover:bg-gray-100"} transition-colors`}>
            <ArrowLeft className="h-5 w-5" />
          </a>
          <div className="flex items-center gap-2">
            <Radiation className="h-5 w-5 text-amber-400" />
            <span className="font-display font-bold text-base tracking-tight">Field Mode</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/kojie-tools/"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono ${darkMode ? "border border-amber-500/30 text-amber-300 hover:bg-amber-500/10" : "border border-amber-600/30 text-amber-700 hover:bg-amber-50"} transition-colors`}
          >
            <ExternalLink className="h-3 w-3" />
            Full Library
          </a>
          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`p-2 rounded-lg ${darkMode ? "hover:bg-white/8 text-amber-300" : "hover:bg-gray-100 text-gray-600"} transition-colors`}
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
          </button>
        </div>
      </div>

      {/* ── Regulatory badge strip ── */}
      <div className={`px-4 py-2 border-b ${darkMode ? "border-border/20 bg-white/3" : "border-gray-100 bg-white"} overflow-x-auto`}>
        <div className="flex items-center gap-2 whitespace-nowrap text-[10px] font-mono">
          {["10 CFR 20", "10 CFR 835", "NUREG-1575", "DOE-HDBK-1221", "MARSSIM", "EPA 402-R-97-016"].map(r => (
            <span
              key={r}
              className={`px-2 py-0.5 rounded border ${darkMode ? "border-amber-500/20 text-amber-400/70" : "border-amber-600/20 text-amber-700/70"}`}
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* ── Primary tools grid ── */}
      <div className="px-3 pt-5 pb-3">
        <div className={`text-[10px] font-mono uppercase tracking-widest mb-3 px-1 ${darkMode ? "text-amber-400/60" : "text-amber-700/60"}`}>
          Critical HP Tools — Tap to Open
        </div>
        <div className="grid grid-cols-2 gap-3">
          {PRIMARY_TOOLS.map((tool, i) => {
            const Icon = tool.icon;
            return (
              <motion.a
                key={tool.path}
                href={tool.path}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.04 }}
                className={`flex flex-col gap-2 p-4 rounded-2xl border ${tool.border} ${tool.bg} ${tool.glow} active:scale-95 transition-transform select-none`}
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center"
                  style={{ background: tool.color + "20", border: `1px solid ${tool.color}45` }}
                >
                  <Icon className="h-6 w-6" style={{ color: tool.color }} />
                </div>
                <div>
                  <div className="font-bold text-sm leading-tight mb-0.5" style={{ color: darkMode ? "rgba(255,255,255,0.92)" : "rgba(0,0,0,0.85)" }}>
                    {tool.name}
                  </div>
                  <div className={`text-[10px] leading-tight ${darkMode ? "text-white/55" : "text-gray-500"}`}>
                    {tool.desc}
                  </div>
                  <div className="text-[9px] font-mono mt-1" style={{ color: tool.color + "99" }}>
                    {tool.reg}
                  </div>
                </div>
              </motion.a>
            );
          })}
        </div>
      </div>

      {/* ── More tools ── */}
      <div className="px-3 pt-4 pb-6">
        <div className={`text-[10px] font-mono uppercase tracking-widest mb-3 px-1 ${darkMode ? "text-muted-foreground/50" : "text-gray-400"}`}>
          More Nuclear Tools
        </div>
        <div className={`rounded-2xl border overflow-hidden ${darkMode ? "border-border/30 bg-white/3" : "border-gray-200 bg-white"}`}>
          {MORE_TOOLS.map((tool, i) => {
            const Icon = tool.icon;
            return (
              <a
                key={tool.path}
                href={tool.path}
                className={`flex items-center gap-4 px-4 py-3.5 ${i < MORE_TOOLS.length - 1 ? `border-b ${darkMode ? "border-border/20" : "border-gray-100"}` : ""} ${darkMode ? "hover:bg-white/5" : "hover:bg-gray-50"} transition-colors active:bg-white/8`}
              >
                <Icon className={`h-4.5 w-4.5 shrink-0 ${darkMode ? "text-muted-foreground" : "text-gray-400"}`} />
                <span className={`flex-1 text-sm ${darkMode ? "text-white/80" : "text-gray-700"}`}>{tool.name}</span>
                <ChevronRight className={`h-4 w-4 shrink-0 ${darkMode ? "text-muted-foreground/40" : "text-gray-300"}`} />
              </a>
            );
          })}
        </div>
      </div>

      {/* ── Footer nav ── */}
      <div className={`sticky bottom-0 border-t ${darkMode ? "bg-[#010c10]/95 border-amber-500/20 backdrop-blur-sm" : "bg-white/95 border-gray-100 backdrop-blur-sm"} px-4 py-3`}>
        <div className="flex items-center justify-around max-w-sm mx-auto">
          {[
            { label: "Dashboard", path: "/dashboard", icon: BarChart3 },
            { label: "Projects", path: "/dashboard", icon: Map },
            { label: "NRC Review", path: "/nrc-compliance-review", icon: Shield },
            { label: "All Calcs", path: "/kojie-tools/", icon: Calculator },
          ].map(({ label, path, icon: Icon }) => (
            <a
              key={label}
              href={path}
              className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl ${darkMode ? "text-white/60 hover:text-amber-300" : "text-gray-500 hover:text-amber-600"} transition-colors`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[9px] font-mono">{label}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
