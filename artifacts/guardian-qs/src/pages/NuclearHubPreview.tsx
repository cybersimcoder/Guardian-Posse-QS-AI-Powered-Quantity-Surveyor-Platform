/**
 * Canvas design preview — Nuclear Projects Hub (no auth required)
 * Accessible at:
 *   /preview/nuclear-hub-current   → current palette
 *   /preview/nuclear-hub-sharpened → sharpened / brightened palette
 */

import { Atom, Camera, CheckCircle2, Plus, HardHat, Brain,
         Shield, Zap, Sigma, ArrowRight } from "lucide-react";

// ── Shared mock data ──────────────────────────────────────────────────────────
const PROJECTS = [
  { id: 1, name: "Pilgrim Station D&D",    client: "Holtec International",     status: "active",   photos: 1842, pct: 74 },
  { id: 2, name: "Indian Point Unit 2",    client: "Holtec Decommissioning",   status: "active",   photos: 3214, pct: 58 },
  { id: 3, name: "Vermont Yankee FSS",     client: "NorthStar Group Services", status: "active",   photos: 921,  pct: 91 },
  { id: 4, name: "Zion Station — Unit 1",  client: "EnergySolutions",          status: "active",   photos: 2477, pct: 33 },
];

const STATS = [
  { label: "NRC-Ready Reports",  value: "12",   icon: Shield },
  { label: "AI Consensus Runs",  value: "3.4 k", icon: Brain  },
  { label: "Survey Receipts",    value: "847",   icon: Sigma  },
  { label: "Dose Events Logged", value: "2,190", icon: Zap    },
];

// ── Current palette ───────────────────────────────────────────────────────────
function Current() {
  return (
    <div className="min-h-screen bg-[#0a1628] text-white p-6 space-y-6 font-sans">

      {/* Banner */}
      <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/5 via-transparent to-[hsl(43_74%_56%)]/5 px-6 py-5 cursor-pointer group">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[10px] tracking-[0.2em] text-amber-400 mb-1.5 uppercase">Guardian Posse™ · Nuclear D&D Intelligence Layer</div>
            <div className="text-xl text-white font-semibold">
              Engineering reports you can <em className="text-amber-400 not-italic">prove</em>, not just print.
            </div>
            <div className="text-xs text-white/40 mt-1">4× AI consensus · sha256 receipts · 24/7 reg monitor · 263 calculators · 30+ regulations</div>
          </div>
          <div className="text-sm font-mono text-[hsl(43_74%_56%)] group-hover:translate-x-1 transition-transform">See how it works →</div>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Active Projects</h1>
          <p className="text-white/50 mt-1 text-sm">Kojie command center — nuclear D&D project management and gateway to 263 free engineering calculators.</p>
        </div>
        <button className="inline-flex items-center gap-2 bg-[hsl(43_74%_56%)] text-[#0a1628] font-bold px-5 py-3 rounded-xl text-sm shadow-lg shadow-[hsl(43_74%_56%)]/30 hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> START A PROJECT
        </button>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-4 gap-3">
        {STATS.map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-xl border border-white/8 bg-white/3 px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-[hsl(43_74%_56%)]/10">
                <Icon className="w-4 h-4 text-[hsl(43_74%_56%)]" />
              </div>
              <div>
                <div className="text-lg font-mono font-bold text-white">{s.value}</div>
                <div className="text-[10px] text-white/40 uppercase tracking-wider">{s.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Project cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {PROJECTS.map(p => (
          <div key={p.id} className="relative group rounded-2xl border border-white/10 bg-white/3 backdrop-blur overflow-hidden flex flex-col hover:border-[hsl(43_74%_56%)]/40 hover:-translate-y-0.5 transition-all duration-300 hover:shadow-xl hover:shadow-[hsl(43_74%_56%)]/10">
            {/* Top accent bar */}
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[hsl(43_74%_56%)] to-cyan-500 opacity-50 group-hover:opacity-90 transition-opacity" />
            <div className="p-6 flex flex-col flex-1">
              {/* Card header */}
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-white/6 rounded-xl">
                  <HardHat className="w-5 h-5 text-[hsl(43_74%_56%)]" />
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full bg-[hsl(43_74%_56%)]/10 text-[hsl(43_74%_56%)] border border-[hsl(43_74%_56%)]/20">
                  {p.status}
                </span>
              </div>
              <h3 className="text-lg font-bold text-white mb-0.5 group-hover:text-[hsl(43_74%_56%)] transition-colors">{p.name}</h3>
              <p className="text-sm text-white/40 mb-5 flex-1">{p.client}</p>

              {/* Stats grid */}
              <div className="grid grid-cols-2 gap-3 mb-5 p-3 bg-black/20 rounded-xl border border-white/6">
                <div>
                  <p className="text-[10px] text-white/35 uppercase tracking-wider mb-1 flex items-center gap-1"><Camera className="w-3 h-3" /> Photos</p>
                  <p className="text-base font-mono text-white">{p.photos.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/35 uppercase tracking-wider mb-1 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Progress</p>
                  <p className="text-base font-mono text-white">{p.pct}%</p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-white/40">
                  <span>Overall Completion</span>
                  <span className="font-mono text-[hsl(43_74%_56%)]">{p.pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/8">
                  <div className="h-full rounded-full bg-[hsl(43_74%_56%)]" style={{ width: `${p.pct}%` }} />
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Add new project */}
        <button className="group border-2 border-dashed border-white/12 hover:border-[hsl(43_74%_56%)]/40 rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-all duration-300 hover:bg-[hsl(43_74%_56%)]/5 min-h-[200px]">
          <div className="w-12 h-12 rounded-xl border-2 border-dashed border-white/12 group-hover:border-[hsl(43_74%_56%)]/40 flex items-center justify-center transition-all">
            <Plus className="w-6 h-6 text-white/30 group-hover:text-[hsl(43_74%_56%)] transition-colors" />
          </div>
          <div className="text-center">
            <p className="text-sm font-bold text-white/40 group-hover:text-white transition-colors">Add New Project</p>
            <p className="text-xs text-white/25 mt-0.5">AI-assisted configuration</p>
          </div>
        </button>
      </div>

      {/* Nuclear D&D Vertical workflow strip */}
      <div className="rounded-2xl border border-white/8 bg-white/2 px-6 py-5">
        <div className="flex items-center gap-2 mb-4">
          <Atom className="w-4 h-4 text-[hsl(43_74%_56%)]" />
          <span className="text-xs font-mono uppercase tracking-widest text-white/50">Nuclear D&D Workflow</span>
        </div>
        <div className="flex gap-3 flex-wrap">
          {["Survey Plan", "Dose Assessment", "Characterization", "D&D Execution", "Close-out"].map((stage, i) => (
            <div key={stage} className="flex items-center gap-2">
              <div className="text-[10px] font-mono px-3 py-1.5 rounded-lg bg-[hsl(43_74%_56%)]/8 text-[hsl(43_74%_56%)]/70 border border-[hsl(43_74%_56%)]/15">
                {stage}
              </div>
              {i < 4 && <ArrowRight className="w-3 h-3 text-white/20" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Sharpened palette ─────────────────────────────────────────────────────────
const GOLD = "#FFB800";
const CYAN = "#00E5FF";
const EMERALD = "#00E5A0";
const BG = "#020b16";
const CARD_BG = "rgba(255,184,0,0.03)";

function Sharpened() {
  return (
    <div className="min-h-screen text-white p-6 space-y-6 font-sans" style={{ background: BG }}>

      {/* Banner — vivid gold */}
      <div
        className="rounded-2xl px-6 py-5 cursor-pointer group transition-all duration-300"
        style={{
          border: `1px solid ${GOLD}33`,
          background: `linear-gradient(135deg, ${GOLD}0d 0%, transparent 60%, ${CYAN}08 100%)`,
          boxShadow: `0 0 40px -20px ${GOLD}40`,
        }}
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[10px] tracking-[0.22em] mb-1.5 uppercase font-mono" style={{ color: GOLD }}>
              Guardian Posse™ · Nuclear D&D Intelligence Layer
            </div>
            <div className="text-xl text-white font-bold">
              Engineering reports you can <em style={{ color: GOLD }} className="not-italic">prove</em>, not just print.
            </div>
            <div className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.55)" }}>
              4× AI consensus · sha256 receipts · 24/7 reg monitor · 263 calculators · 30+ regulations
            </div>
          </div>
          <div className="text-sm font-mono group-hover:translate-x-1 transition-transform" style={{ color: GOLD }}>
            See how it works →
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Active Projects</h1>
          <p className="mt-1 text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
            Kojie command center — nuclear D&D project management and gateway to 263 free engineering calculators.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 font-bold px-5 py-3 rounded-xl text-sm transition-all hover:brightness-110"
          style={{
            background: GOLD,
            color: BG,
            boxShadow: `0 4px_24px ${GOLD}55`,
            letterSpacing: "0.05em",
          }}
        >
          <Plus className="w-4 h-4" /> START A PROJECT
        </button>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-4 gap-3">
        {STATS.map(s => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="rounded-xl px-4 py-3 flex items-center gap-3 transition-all"
              style={{ border: `1px solid ${GOLD}22`, background: `${GOLD}07` }}
            >
              <div className="p-2 rounded-lg" style={{ background: `${GOLD}1a` }}>
                <Icon className="w-4 h-4" style={{ color: GOLD }} />
              </div>
              <div>
                <div className="text-lg font-mono font-bold text-white">{s.value}</div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.4)" }}>{s.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Project cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {PROJECTS.map(p => (
          <div
            key={p.id}
            className="relative group rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all duration-300"
            style={{
              border: `1px solid ${GOLD}2e`,
              background: CARD_BG,
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLDivElement).style.border = `1px solid ${GOLD}88`;
              (e.currentTarget as HTMLDivElement).style.boxShadow = `0 20px 60px -15px ${GOLD}44, inset 0 1px 0 ${GOLD}22`;
              (e.currentTarget as HTMLDivElement).style.transform = "translateY(-2px)";
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLDivElement).style.border = `1px solid ${GOLD}2e`;
              (e.currentTarget as HTMLDivElement).style.boxShadow = "none";
              (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)";
            }}
          >
            {/* Top accent bar — always full opacity */}
            <div
              className="absolute top-0 left-0 w-full"
              style={{
                height: "2px",
                background: `linear-gradient(90deg, ${GOLD}, ${CYAN})`,
                opacity: 1,
              }}
            />
            <div className="p-6 flex flex-col flex-1 pt-7">
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 rounded-xl" style={{ background: `${GOLD}18` }}>
                  <HardHat className="w-5 h-5" style={{ color: GOLD }} />
                </div>
                <span
                  className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full"
                  style={{ background: `${EMERALD}18`, color: EMERALD, border: `1px solid ${EMERALD}44` }}
                >
                  {p.status}
                </span>
              </div>

              <h3
                className="text-lg font-bold mb-0.5 transition-colors"
                style={{ color: "white" }}
                onMouseEnter={e => { (e.target as HTMLElement).style.color = GOLD; }}
                onMouseLeave={e => { (e.target as HTMLElement).style.color = "white"; }}
              >
                {p.name}
              </h3>
              <p className="text-sm mb-5 flex-1" style={{ color: "rgba(255,255,255,0.45)" }}>{p.client}</p>

              {/* Stats grid */}
              <div
                className="grid grid-cols-2 gap-3 mb-5 p-3 rounded-xl"
                style={{ background: "rgba(0,0,0,0.3)", border: `1px solid ${GOLD}12` }}
              >
                <div>
                  <p className="text-[10px] uppercase tracking-wider mb-1 flex items-center gap-1" style={{ color: "rgba(255,255,255,0.35)" }}>
                    <Camera className="w-3 h-3" /> Photos
                  </p>
                  <p className="text-base font-mono font-bold text-white">{p.photos.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider mb-1 flex items-center gap-1" style={{ color: "rgba(255,255,255,0.35)" }}>
                    <CheckCircle2 className="w-3 h-3" /> Progress
                  </p>
                  <p className="text-base font-mono font-bold text-white">{p.pct}%</p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px]">
                  <span style={{ color: "rgba(255,255,255,0.4)" }}>Overall Completion</span>
                  <span className="font-mono font-bold" style={{ color: GOLD }}>{p.pct}%</span>
                </div>
                <div className="h-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.07)" }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${p.pct}%`,
                      background: `linear-gradient(90deg, ${GOLD}, ${GOLD}cc)`,
                      boxShadow: `0 0 10px ${GOLD}55`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Add new project */}
        <button
          className="group rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-all duration-300 min-h-[200px]"
          style={{ border: `2px dashed ${GOLD}22` }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.border = `2px dashed ${GOLD}55`;
            (e.currentTarget as HTMLButtonElement).style.background = `${GOLD}07`;
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.border = `2px dashed ${GOLD}22`;
            (e.currentTarget as HTMLButtonElement).style.background = "transparent";
          }}
        >
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center transition-all"
            style={{ border: `2px dashed ${GOLD}22` }}
          >
            <Plus className="w-6 h-6" style={{ color: `${GOLD}55` }} />
          </div>
          <div className="text-center">
            <p className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.45)" }}>Add New Project</p>
            <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.25)" }}>AI-assisted configuration</p>
          </div>
        </button>
      </div>

      {/* Nuclear D&D Workflow strip */}
      <div
        className="rounded-2xl px-6 py-5"
        style={{ border: `1px solid ${GOLD}1a`, background: `${GOLD}05` }}
      >
        <div className="flex items-center gap-2 mb-4">
          <Atom className="w-4 h-4" style={{ color: GOLD }} />
          <span className="text-xs font-mono uppercase tracking-widest" style={{ color: `${GOLD}bb` }}>
            Nuclear D&D Workflow
          </span>
        </div>
        <div className="flex gap-3 flex-wrap">
          {["Survey Plan", "Dose Assessment", "Characterization", "D&D Execution", "Close-out"].map((stage, i) => (
            <div key={stage} className="flex items-center gap-2">
              <div
                className="text-[10px] font-mono px-3 py-1.5 rounded-lg"
                style={{
                  background: `${GOLD}15`,
                  color: GOLD,
                  border: `1px solid ${GOLD}33`,
                  textShadow: `0 0 12px ${GOLD}44`,
                }}
              >
                {stage}
              </div>
              {i < 4 && <ArrowRight className="w-3 h-3" style={{ color: `${CYAN}44` }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Export ────────────────────────────────────────────────────────────────────
export default function NuclearHubPreview({ variant }: { variant: "current" | "sharpened" }) {
  return variant === "sharpened" ? <Sharpened /> : <Current />;
}
