// VcrEdgePiModal.tsx — FAM-VCR · Pi / Edge Deployment Tier
// RTOS field deployment: RVSE-CR, ZCVP-CR, AVCS-CR, VFAK-CR

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, Cpu, ShieldCheck, Activity, Zap } from "lucide-react";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function HeroEdgeSvg() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 100);
    return () => clearInterval(t);
  }, []);

  const tasks = [
    { label: "P1:RVSE-CR (encode)", color: "#10B981" },
    { label: "P2:VFAK-CR (attest)", color: "#00E5FF" },
    { label: "P3:ZCVP-CR (dma-tx)", color: "#F59E0B" },
    { label: "P4:AVCS-CR (adapt)",  color: "#8B5CF6" },
  ];
  const wcet_us = 620 + Math.floor(Math.sin(tick * 0.07) * 80);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 100 60" preserveAspectRatio="none">
        {/* Pi board outline */}
        <rect x="20" y="12" width="60" height="36" rx="1.5" fill="#10B981" fillOpacity="0.04" stroke="#10B981" strokeWidth="0.5" />
        {/* GPIO pins left */}
        {[0,1,2,3,4,5,6,7].map(i => <rect key={i} x="16" y={15+i*3.8} width="3" height="2" rx="0.3" fill="#10B981" fillOpacity="0.5" />)}
        {/* GPIO pins right */}
        {[0,1,2,3].map(i => <rect key={i} x="81" y={20+i*5} width="3" height="2" rx="0.3" fill="#10B981" fillOpacity="0.4" />)}
        {/* CPU core */}
        <rect x="35" y="20" width="18" height="18" rx="1" fill="#10B981" fillOpacity="0.07" stroke="#10B981" strokeWidth="0.5" />
        <text x="44" y="29.5" textAnchor="middle" fontSize="2.8" fill="#10B981" opacity="0.9" fontWeight="bold">Pi</text>
        <text x="44" y="34" textAnchor="middle" fontSize="1.8" fill="#10B981" opacity="0.55" fontFamily="monospace">RTOS</text>
        {/* WCET indicator */}
        <rect x="58" y="20" width="16" height="8" rx="0.5" fill="#F59E0B" fillOpacity="0.06" stroke="#F59E0B" strokeWidth="0.3" />
        <text x="66" y="24.5" textAnchor="middle" fontSize="2" fill="#F59E0B" opacity="0.8" fontFamily="monospace">WCET</text>
        <text x="66" y="28" textAnchor="middle" fontSize="2.2" fill="#F59E0B" opacity="0.9" fontWeight="bold" fontFamily="monospace">{wcet_us}μs</text>
        {/* Video stream bar */}
        <rect x="58" y="30" width="16" height="4" rx="0.3" fill="#00E5FF" fillOpacity="0.04" stroke="#00E5FF" strokeWidth="0.25" />
        <rect x="58" y="30" width={4 + (djb2(`vs-${Math.floor(tick/5)}`) % 10)} height="4" rx="0.3" fill="#00E5FF" fillOpacity="0.3" />
        <text x="66" y="32.8" textAnchor="middle" fontSize="1.6" fill="#00E5FF" opacity="0.7" fontFamily="monospace">VID</text>
        {/* RTOS task bars */}
        {tasks.map((t, i) => {
          const active = djb2(`ta-${i}-${Math.floor(tick/10)}`) % 4 === 0;
          const pct = 20 + (djb2(`tp-${i}-${Math.floor(tick/7)}`) % 60);
          return (
            <g key={i}>
              <rect x="20" y={49+i*2.6} width="60" height="2" rx="0.2" fill={t.color} fillOpacity="0.05" />
              <rect x="20" y={49+i*2.6} width={pct * 0.6} height="2" rx="0.2" fill={t.color} fillOpacity={active ? 0.5 : 0.15} />
              {active && <circle cx="82" cy={50+i*2.6} r="0.7" fill={t.color} opacity="0.9" />}
            </g>
          );
        })}
        <text x="50" y="48" textAnchor="middle" fontSize="1.8" fill="#10B981" opacity="0.35" fontFamily="monospace">RTOS TASK SCHEDULER</text>
      </svg>
      {[0,1].map(n => (
        <motion.div key={n} className="absolute rounded-full"
          style={{ top: "40%", left: "50%", transform: "translate(-50%,-50%)", border: "1px solid rgba(16,185,129,0.12)" }}
          animate={{ width: ["10px","600px"], height: ["10px","600px"], opacity: [0.5,0] }}
          transition={{ duration: 4.5, repeat: Infinity, delay: n * 2.25, ease: "linear" }} />
      ))}
    </div>
  );
}

const EDGE_INVENTIONS = [
  { code: "RVSE-CR", gp: "GP-#1723", title: "RTOS Video Sovereignty Encoder",
    desc: "Video frames committed within WCET-bounded RTOS kernel tasks at sub-millisecond latency. Deadline miss triggers encode-abort receipt — missed frames are chain-evidenced, not silently dropped. Eliminates OS scheduling jitter from the encode path.",
    standard: "ARINC 653 · DO-178C Level A · ISO 26262 ASIL-D · MIL-STD-882" },
  { code: "ZCVP-CR", gp: "GP-#1731", title: "Zero-Copy Video Pipeline",
    desc: "DMA-direct frame encoding with no kernel memcpy in the encode hot path. copy_count_assert_zero is a machine-checked invariant — any inadvertent copy is detectable at audit time. RTOS task priority queue enforces encode-before-transmit ordering.",
    standard: "POSIX AIO · RTCA DO-254 · ARINC 653 Part 1 · MISRA C:2023" },
  { code: "AVCS-CR", gp: "GP-#1734", title: "Adaptive Video Codec Sovereignty",
    desc: "Deployment-tier-aware codec auto-negotiates bitrate and attestation depth. tier ∈ {datacenter, edge, residential, space} drives profile selection — profile selection is itself a receipt. No silent profile downgrade.",
    standard: "3GPP TR 26.928 · IETF RFC 6184 · ETSI GS MEC 003" },
  { code: "VFAK-CR", gp: "GP-#1725", title: "Video Frame Attestation Kernel",
    desc: "Per-frame SHA-256 receipt stamped at encode time before any TX or storage. VFAK-CR = sha256(raw_frame_hash ∥ encoded_frame_hash ∥ encode_timestamp_ns ∥ sensor_id ∥ session_id ∥ seq_no). Bit flip between capture and archive is detectable.",
    standard: "FIPS 180-4 · MISRA C:2023 · IEC 61508 SIL-3 · DO-254" },
];

const STATS = [
  { value: "< 1 ms",  label: "Per-frame WCET on Pi RTOS — deterministic, receipted", color: "#10B981" },
  { value: "0 copies", label: "Zero kernel memcpy in encode path via DMA-direct ZCVP-CR", color: "#00E5FF" },
  { value: "4 tasks",  label: "RTOS priority queue: encode → attest → DMA-TX → adapt", color: "#F59E0B" },
  { value: "field",    label: "Fully sovereign field deployment — no cloud required", color: "#8B5CF6" },
];

interface Props { onClose: () => void; }

export default function VcrEdgePiModal({ onClose }: Props) {
  const [tab, setTab] = useState<"mission" | "inventions">("mission");

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <motion.div className="fixed inset-0 z-[100] flex flex-col overflow-hidden"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      <div className="absolute inset-0 bg-background/96 backdrop-blur-xl" onClick={onClose} />

      <motion.div className="relative z-10 flex flex-col w-full h-full overflow-hidden"
        initial={{ scale: 0.97, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 20 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>

        <div className="relative flex-shrink-0 overflow-hidden" style={{ minHeight: 300 }}>
          <HeroEdgeSvg />
          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground transition-colors backdrop-blur-sm">
            <X className="w-4 h-4" />
          </button>
          <div className="relative z-10 flex flex-col items-center text-center px-6 pt-12 pb-8">
            <div className="inline-flex items-center gap-2 mb-4 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: "#10B98144", background: "#10B9810A", color: "#10B981" }}>
              <Cpu className="w-3.5 h-3.5 animate-pulse" />
              Pi / Edge · FAM-VCR Deployment Tier
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-3">
              <span style={{ color: "#10B981" }}>RTOS</span>{" "}
              <span className="text-foreground">Field</span>{" "}
              <span style={{ color: "#00E5FF" }}>Deployment</span>
            </h1>
            <p className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground mb-4">
              Sub-ms WCET · Zero-Copy Pipeline · Deterministic Deadline Governance
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {["RVSE-CR · GP-#1723", "ZCVP-CR · GP-#1731", "AVCS-CR · GP-#1734", "VFAK-CR · GP-#1725"].map(p => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: "#10B981", borderColor: "#10B98135", background: "#10B98109" }}>
                  <ShieldCheck className="w-3 h-3" />{p}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-sm border-b border-border/30 flex px-4">
            {(["mission", "inventions"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-emerald-400 text-emerald-400" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                {t === "mission" ? "Mission" : "4 Inventions"}
              </button>
            ))}
          </div>

          {tab === "mission" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {STATS.map(s => (
                  <div key={s.value} className="rounded-xl border border-border/30 bg-card/30 p-4 text-center">
                    <div className="text-3xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[11px] text-muted-foreground leading-snug">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/4 p-5 space-y-3">
                  <div className="text-sm font-bold text-emerald-400">The Problem</div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">Field-deployed video encoders running Linux or bare-metal firmware have no deterministic latency guarantees. A missed encode deadline causes a silent frame drop. OS scheduling jitter reaches 48 ms — completely unacceptable for ISR, industrial, or safety-critical video pipelines.</p>
                </div>
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/4 p-5 space-y-3">
                  <div className="text-sm font-bold text-cyan-400">The Solution</div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">RVSE-CR binds every frame to a WCET receipt at kernel priority. ZCVP-CR eliminates memcpy latency via DMA-direct encoding — zero copies, proven by invariant. AVCS-CR auto-tunes bitrate per deployment tier. VFAK-CR stamps every frame before TX. Full sovereignty on a $35 Pi.</p>
                </div>
              </div>
              <div className="rounded-xl border border-emerald-500/20 bg-black/20 p-5">
                <div className="text-xs font-mono font-bold uppercase tracking-widest text-emerald-400 mb-4">RTOS Task Priority Chain — Pi Encoder</div>
                <div className="space-y-3">
                  {[
                    { priority: "P1", task: "RVSE-CR encode", wcet: "≤ 0.8 ms", color: "#10B981" },
                    { priority: "P2", task: "VFAK-CR attest", wcet: "≤ 0.12 ms", color: "#00E5FF" },
                    { priority: "P3", task: "ZCVP-CR DMA-TX", wcet: "≤ 0.05 ms", color: "#F59E0B" },
                    { priority: "P4", task: "AVCS-CR adapt",  wcet: "≤ 0.04 ms", color: "#8B5CF6" },
                  ].map(t => (
                    <div key={t.priority} className="flex items-center gap-3">
                      <span className="text-[11px] font-mono font-bold w-5 shrink-0" style={{ color: t.color }}>{t.priority}</span>
                      <div className="flex-1 h-5 rounded bg-border/10 overflow-hidden">
                        <motion.div className="h-full rounded" style={{ background: t.color, opacity: 0.3 }}
                          animate={{ width: ["0%", "85%", "85%"] }} transition={{ duration: 1.5, repeat: Infinity, delay: parseInt(t.priority.slice(1)) * 0.3 }} />
                      </div>
                      <span className="text-xs font-mono text-foreground/70 w-24 shrink-0">{t.task}</span>
                      <span className="text-[11px] font-mono font-bold w-16 shrink-0 text-right" style={{ color: t.color }}>{t.wcet}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-4">
              {EDGE_INVENTIONS.map(inv => (
                <div key={inv.code} className="rounded-xl border border-emerald-500/20 bg-emerald-500/4 p-5">
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <span className="text-sm font-mono font-bold text-emerald-400">{inv.code}</span>
                    <span className="text-[13px] font-mono border border-emerald-500/30 rounded px-1.5 py-0.5 text-emerald-400 bg-emerald-500/5">{inv.gp}</span>
                    <span className="text-[11px] font-mono border border-green-500/20 rounded px-1.5 py-0.5 text-green-400 bg-green-500/5 ml-auto">SUBMITTED · 2026-08-03</span>
                  </div>
                  <div className="text-sm font-bold text-foreground mb-2">{inv.title}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{inv.desc}</p>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3 h-3 text-emerald-400/60 shrink-0" />
                    <span className="text-[11px] font-mono text-muted-foreground/60">{inv.standard}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
