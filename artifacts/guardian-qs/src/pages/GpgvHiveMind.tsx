/**
 * FAM-GPGV — GP Governor × Hive Mind
 * GP-#870–#879 · GPHM-CR · GPMC-CR · GPSD-CR
 *
 * 12-agent orbital diagram + Gov^rnd Live Loop panel. Depicts the
 * Governor Hive Mind architecture: parallel agent execution orbits,
 * consensus aggregation, and sovereign dispatch receipt generation.
 *
 * Receipts: GPHM-CR (Hive Mind) · GPMC-CR (Multi-agent Consensus)
 *           GPSD-CR (Sovereign Dispatch)
 */

import { useState } from "react";
import { Link } from "wouter";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

// ── Agent definitions ─────────────────────────────────────────────────────────

const AGENTS = [
  { id: "GPGV-01", label: "Intake", code: "ILC-CR",  color: "#7c3aed", angle: 0,   desc: "ILC intake correlation — ingests decision context from all sovereignty layers" },
  { id: "GPGV-02", label: "Signal", code: "PSW-CR",  color: "#6d28d9", angle: 30,  desc: "PSW sovereign weighting — assigns priority weight per sovereignty layer signal" },
  { id: "GPGV-03", label: "Threat",  code: "STA-BR", color: "#9333ea", angle: 60,  desc: "STA bridge reader — pulls live governance signals from FAM-STA threat analytics" },
  { id: "GPGV-04", label: "Vuln",    code: "SVC-BR", color: "#a855f7", angle: 90,  desc: "SVC bridge reader — reads open vulnerability posture from FAM-SVC" },
  { id: "GPGV-05", label: "Config",  code: "SCM-BR", color: "#c026d3", angle: 120, desc: "SCM bridge reader — reads config drift events from FAM-SCM" },
  { id: "GPGV-06", label: "Verify",  code: "GGAV",   color: "#db2777", angle: 150, desc: "GGAV peer vetting — cross-verifies agent verdicts for consensus integrity" },
  { id: "GPGV-07", label: "Memory",  code: "GGAM",   color: "#e11d48", angle: 180, desc: "GGAM memory integrity — validates consistency across council epochs" },
  { id: "GPGV-08", label: "Watch",   code: "GGAW",   color: "#dc2626", angle: 210, desc: "GGAW watchdog — detects outlier agent behavior and flags for escalation" },
  { id: "GPGV-09", label: "Council", code: "GGAC",   color: "#ea580c", angle: 240, desc: "GGAC council verdict — issues binding governance decision with CRTA seal" },
  { id: "GPGV-10", label: "Platform",code: "GGAP",   color: "#d97706", angle: 270, desc: "GGAP platform attestation — seals platform SW+HW hash into verdict chain" },
  { id: "GPGV-11", label: "Handoff", code: "GGAH",   color: "#65a30d", angle: 300, desc: "GGAH handoff receipt — passes sealed verdict to FAM-GPCR relay" },
  { id: "GPGV-12", label: "Declare", code: "GGASD",  color: "#16a34a", angle: 330, desc: "GGASD service declaration — generates constitutional governance service receipt" },
];

const RECEIPTS = [
  { code: "GPHM-CR",  label: "Hive Mind Receipt",      desc: "Master receipt sealing all 12-agent orbital outputs into a single Merkle root under ML-DSA-65." },
  { code: "GPMC-CR",  label: "Multi-Agent Consensus",  desc: "Consensus receipt: ≥7/12 agent agreement threshold required. Dissenting votes are individually hashed." },
  { code: "GPSD-CR",  label: "Sovereign Dispatch",     desc: "Dispatch receipt: GPHM-CR root broadcast to Pi fleet via FAM-GPCR FCC command. Verifiable offline." },
  { code: "ILC-CR",   label: "Intake Correlation",     desc: "Per-epoch intake log binding layer signals (STA/SVC/SCM) to the agent orbital context." },
];

const ORBITAL_R = 160;
const CX = 200;
const CY = 200;

function toXY(angleDeg: number, r: number) {
  const rad = (angleDeg - 90) * (Math.PI / 180);
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}

export default function GpgvHiveMind() {
  const [selected, setSelected] = useState<typeof AGENTS[0] | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<typeof RECEIPTS[0] | null>(null);

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Governor Hive Mind"
        getData={() => [
          { title: "Governor Hive Mind Summary", rows: [
            { label: "Selected Agent", value: (selected as any)?.id ?? "none" },
            { label: "Active Receipt", value: (activeReceipt as any)?.code ?? "none" },
          ]},
        ]}
      />

      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="h-2 w-2 rounded-full bg-purple-500 animate-pulse" />
          <span className="text-xs font-mono text-purple-500/80 tracking-widest uppercase">
            FAM-GPGV · GP-#870–#879 · Gov^rnd Governor × Hive Mind
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Governor Hive Mind</h1>
        <p className="text-sm text-slate-500 max-w-2xl">
          12-agent orbital architecture executing in parallel orbits. ILC intake pulls live signals
          from all three sovereignty layers (STA/SVC/SCM), the Hive Mind aggregates into a
          GPMC-CR consensus receipt, and GGASD issues the constitutional service declaration.
        </p>
        <div className="flex gap-3 mt-3">
          <Link href="/govrnd-council"
            className="text-xs font-mono px-3 py-1.5 rounded-lg bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-colors">
            ← Council Hub
          </Link>
          <Link href="/gov-agent-chain"
            className="text-xs font-mono px-3 py-1.5 rounded-lg bg-[#161620] border border-[#2a2a3a] text-slate-400 hover:text-slate-300 transition-colors">
            GGA Agent Chain →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Orbital diagram */}
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-2xl p-4 flex flex-col items-center">
          <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-4">12-Agent Orbital — click an agent for detail</div>
          <svg viewBox="0 0 400 400" className="w-full max-w-sm">
            {/* Orbit rings */}
            <circle cx={CX} cy={CY} r={ORBITAL_R} fill="none" stroke="#1e1e2e" strokeWidth="1" strokeDasharray="4 4" />
            <circle cx={CX} cy={CY} r={ORBITAL_R * 0.6} fill="none" stroke="#1e1e2e" strokeWidth="0.5" />

            {/* Gov^rnd center core */}
            <circle cx={CX} cy={CY} r={36} fill="#0e0e18" stroke="#7c3aed" strokeWidth="1.5" />
            <text x={CX} y={CY - 6} textAnchor="middle" fill="#a78bfa" fontSize="8" fontFamily="monospace" fontWeight="bold">GOV^RND</text>
            <text x={CX} y={CY + 7} textAnchor="middle" fill="#6d28d9" fontSize="7" fontFamily="monospace">GPHM-CR</text>
            <text x={CX} y={CY + 18} textAnchor="middle" fill="#4c1d95" fontSize="6" fontFamily="monospace">Merkle Root</text>

            {/* Connection lines */}
            {AGENTS.map(a => {
              const pos = toXY(a.angle, ORBITAL_R);
              return (
                <line key={`line-${a.id}`}
                  x1={CX} y1={CY} x2={pos.x} y2={pos.y}
                  stroke={a.color} strokeWidth="0.4" strokeOpacity="0.25" />
              );
            })}

            {/* Agent nodes */}
            {AGENTS.map(a => {
              const pos = toXY(a.angle, ORBITAL_R);
              const isSelected = selected?.id === a.id;
              return (
                <g key={a.id} onClick={() => setSelected(isSelected ? null : a)} className="cursor-pointer">
                  <circle cx={pos.x} cy={pos.y} r={isSelected ? 18 : 14}
                    fill="#0e0e18" stroke={a.color}
                    strokeWidth={isSelected ? 2 : 1}
                    strokeOpacity={isSelected ? 1 : 0.6} />
                  <text x={pos.x} y={pos.y - 3} textAnchor="middle"
                    fill={a.color} fontSize="6" fontFamily="monospace" fontWeight="bold">
                    {a.code.slice(0, 6)}
                  </text>
                  <text x={pos.x} y={pos.y + 7} textAnchor="middle"
                    fill="#64748b" fontSize="5" fontFamily="monospace">
                    {a.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Selected agent detail */}
          {selected && (
            <div className="mt-4 w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-xl p-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-sm font-bold" style={{ color: selected.color }}>{selected.code}</span>
                <span className="text-xs text-slate-600">—</span>
                <span className="text-xs text-slate-400">{selected.label}</span>
              </div>
              <p className="text-xs text-slate-500">{selected.desc}</p>
            </div>
          )}
        </div>

        {/* Receipts + live loop */}
        <div className="space-y-4">

          {/* Receipts */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Gov^rnd Receipts</div>
            <div className="space-y-2">
              {RECEIPTS.map(r => (
                <button key={r.code} onClick={() => setActiveReceipt(activeReceipt?.code === r.code ? null : r)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors
                    ${activeReceipt?.code === r.code
                      ? "bg-purple-500/10 border-purple-500/30"
                      : "bg-[#0e0e18] border-[#2a2a3a] hover:border-[#3a3a4a]"}`}>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono font-bold text-purple-400">{r.code}</span>
                    <span className="text-xs text-slate-400">{r.label}</span>
                    <span className="ml-auto text-slate-400 text-xs">{activeReceipt?.code === r.code ? "▲" : "▼"}</span>
                  </div>
                  {activeReceipt?.code === r.code && (
                    <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">{r.desc}</p>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Gov^rnd Live Loop */}
          <div className="bg-[#161620] border border-purple-500/20 rounded-xl p-4">
            <div className="text-xs font-mono text-purple-400/80 uppercase tracking-widest mb-3">Gov^rnd Live Loop</div>
            <div className="space-y-2 text-xs font-mono">
              {[
                { step: "1", label: "ILC-CR intake",   desc: "All sovereignty layer signals ingested" },
                { step: "2", label: "PSW weighting",   desc: "Per-signal sovereign weight assigned" },
                { step: "3", label: "Bridge read",     desc: "STA · SVC · SCM posture polled" },
                { step: "4", label: "Orbital exec",    desc: "12 agents execute in parallel orbits" },
                { step: "5", label: "GPMC consensus",  desc: "≥7/12 threshold → consensus receipt" },
                { step: "6", label: "GGAC verdict",    desc: "Binding council decision + CRTA seal" },
                { step: "7", label: "GGASD declare",   desc: "Constitutional service declaration" },
                { step: "8", label: "GPCR relay",      desc: "GPCRR registers → GPCRD dispatches to fleet" },
              ].map(s => (
                <div key={s.step} className="flex items-start gap-3">
                  <span className="text-purple-600 w-4 shrink-0">{s.step}.</span>
                  <span className="text-purple-400 w-28 shrink-0">{s.label}</span>
                  <span className="text-slate-600">{s.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Linked families */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-2">Connected Families</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "FAM-GGA",  path: "/gov-agent-chain",    desc: "#1195–#1202" },
                { label: "FAM-GPCR", path: "/govrnd-council",     desc: "#2190–#2199" },
                { label: "FAM-GPCC", path: "/govrnd-cross-chain", desc: "#880–#884" },
                { label: "FAM-STA",  path: "/sovereign-threat",   desc: "STAG bridge" },
                { label: "FAM-SVC",  path: "/sovereign-vulnerability", desc: "SVC bridge" },
                { label: "FAM-SCM",  path: "/sovereign-config",   desc: "SCM bridge" },
              ].map(f => (
                <Link key={f.label} href={f.path}
                  className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-2 py-2 hover:border-purple-500/30 transition-colors block">
                  <div className="text-[10px] font-mono text-purple-400">{f.label}</div>
                  <div className="text-[9px] text-slate-600">{f.desc}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
