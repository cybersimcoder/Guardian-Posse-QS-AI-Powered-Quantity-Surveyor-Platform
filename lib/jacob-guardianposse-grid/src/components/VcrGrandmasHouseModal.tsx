// VcrGrandmasHouseModal.tsx — FAM-VCR · Grandma's House Deployment Tier
// Residential sovereignty: GHVC-CR, VKRV-CR, VCSN-CR, MTDO-CR

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, Home, ShieldCheck, Wifi, Lock } from "lucide-react";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function HeroHomeSvg() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 120);
    return () => clearInterval(t);
  }, []);

  const wifiR = [8, 14, 20];
  const bw = (85 + Math.floor(Math.sin(tick * 0.06) * 8)).toFixed(0);
  const devices = [
    { x: 20, y: 38, label: "TV" },
    { x: 50, y: 42, label: "Pi" },
    { x: 78, y: 38, label: "📱" },
    { x: 35, y: 44, label: "💻" },
  ];

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 100 60" preserveAspectRatio="none">
        {/* House silhouette */}
        <polygon points="50,8 18,28 82,28" fill="#F59E0B" fillOpacity="0.06" stroke="#F59E0B" strokeWidth="0.4" />
        <rect x="20" y="28" width="60" height="22" rx="0.5" fill="#F59E0B" fillOpacity="0.04" stroke="#F59E0B" strokeWidth="0.3" />
        {/* Door */}
        <rect x="44" y="36" width="12" height="14" rx="0.5" fill="#F59E0B" fillOpacity="0.08" stroke="#F59E0B" strokeWidth="0.3" />
        {/* Windows */}
        <rect x="23" y="32" width="10" height="8" rx="0.3" fill="#F59E0B" fillOpacity="0.08" stroke="#F59E0B" strokeWidth="0.25" />
        <rect x="67" y="32" width="10" height="8" rx="0.3" fill="#F59E0B" fillOpacity="0.08" stroke="#F59E0B" strokeWidth="0.25" />

        {/* Router / Pi node at roof peak */}
        <circle cx="50" cy="20" r="3.5" fill="#F59E0B" fillOpacity="0.15" stroke="#F59E0B" strokeWidth="0.5" />
        <text x="50" y="21" textAnchor="middle" fontSize="2.2" fill="#F59E0B" opacity="0.9" fontWeight="bold">Pi</text>
        {/* Wifi arcs */}
        {wifiR.map(r => (
          <path key={r} d={`M ${50 - r * 0.7} ${20 - r * 0.7} A ${r} ${r} 0 0 1 ${50 + r * 0.7} ${20 - r * 0.7}`}
            stroke="#F59E0B" strokeWidth="0.5" fill="none"
            opacity={0.5 - r * 0.015 + Math.sin(tick * 0.1 + r) * 0.1} />
        ))}

        {/* Devices */}
        {devices.map(d => (
          <g key={d.label}>
            <rect x={d.x - 3} y={d.y - 2} width="6" height="4" rx="0.4" fill="#F59E0B" fillOpacity="0.08" stroke="#F59E0B" strokeWidth="0.25" />
            <text x={d.x} y={d.y + 0.8} textAnchor="middle" fontSize="1.7" fill="#F59E0B" opacity="0.7" fontFamily="monospace">{d.label}</text>
            {/* Link line to Pi */}
            <line x1={d.x} y1={d.y - 2} x2="50" y2="23"
              stroke="#F59E0B" strokeWidth="0.2" opacity={0.2 + Math.sin(tick * 0.07 + d.x) * 0.1} strokeDasharray="1,2" />
          </g>
        ))}

        {/* BW compression indicator */}
        <rect x="3" y="12" width="12" height="6" rx="0.5" fill="#10B981" fillOpacity="0.06" stroke="#10B981" strokeWidth="0.3" />
        <text x="9" y="14.5" textAnchor="middle" fontSize="1.6" fill="#10B981" opacity="0.7" fontFamily="monospace">BW↓</text>
        <text x="9" y="17.2" textAnchor="middle" fontSize="2" fill="#10B981" opacity="0.9" fontWeight="bold" fontFamily="monospace">{bw}%</text>

        {/* Lock icon area */}
        <rect x="84" y="12" width="12" height="6" rx="0.5" fill="#00E5FF" fillOpacity="0.06" stroke="#00E5FF" strokeWidth="0.25" />
        <text x="90" y="15.8" textAnchor="middle" fontSize="1.7" fill="#00E5FF" opacity="0.8" fontFamily="monospace">🔒 CR</text>

        <text x="50" y="57" textAnchor="middle" fontSize="1.8" fill="#F59E0B" opacity="0.35" fontFamily="monospace">GHVC-CR · VKRV-CR · VCSN-CR · MTDO-CR</text>
      </svg>
      {[0, 1].map(n => (
        <motion.div key={n} className="absolute rounded-full"
          style={{ top: "38%", left: "50%", transform: "translate(-50%,-50%)", border: "1px solid rgba(245,158,11,0.12)" }}
          animate={{ width: ["10px", "600px"], height: ["10px", "600px"], opacity: [0.4, 0] }}
          transition={{ duration: 5, repeat: Infinity, delay: n * 2.5, ease: "linear" }} />
      ))}
    </div>
  );
}

const HOME_INVENTIONS = [
  { code: "GHVC-CR", gp: "GP-#1727", title: "Grandma's House Video Codec",
    desc: "Pi-resident sovereign encoder for residential / home-network deployment. Nucleus compression reduces bandwidth ≥80% at residential bitrates while maintaining PSNR ≥ 38 dB. No cloud relay required; the full governance chain is computed and verified locally on the Pi.",
    standard: "IEEE 802.11ax · ITU-T H.265/HEVC · FCC Part 15 · NIST SP 800-193" },
  { code: "VKRV-CR", gp: "GP-#1741", title: "Video Key Rotation Vault",
    desc: "Hardware-sealed codec key rotation at RTOS interrupt speed. Per-session ephemeral keys; rotation receipt chains to the master vault sealed on the Pi's hardware root. Key rotation is a chain event — no silent re-keying outside the receipt.",
    standard: "FIPS 140-3 Level 3 · NIST SP 800-57 · KMIP 2.0 · DO-326A" },
  { code: "VCSN-CR", gp: "GP-#1735", title: "Video Codec Sovereignty Node",
    desc: "Mesh-connected sovereign codec node enabling P2P video without any cloud relay. Peer discovery and codec negotiation are chain-evidenced. Mesh video governance root chains to VeriGate relay for external audit when available; remains sovereign when not.",
    standard: "WebRTC · IETF RFC 8825 · NIST SP 800-193 · CMMC L2 SC.3.177" },
  { code: "MTDO-CR", gp: "GP-#1738", title: "Multi-Tier Deployment Orchestrator",
    desc: "Unified codec deployment manager spanning data center → Pi/edge → residential → space. Tier migration is receipted: prev_tier_root → new_tier_root with a signed policy assertion. Single governance root spans the full cross-tier deployment lifecycle.",
    standard: "ETSI GS MEC 003 · 3GPP TR 23.700-60 · NIST SP 800-82 Rev 3" },
];

const STATS = [
  { value: "≥ 80%",  label: "Bandwidth reduction at residential bitrates via Nucleus compression", color: "#F59E0B" },
  { value: "0 cloud", label: "Zero cloud relay required — full sovereignty on the Pi", color: "#10B981" },
  { value: "PSNR ≥ 38 dB", label: "Quality floor guaranteed and chain-provable via NVCE-CR", color: "#00E5FF" },
  { value: "$35",    label: "Raspberry Pi — the sovereign video governance node for every home", color: "#8B5CF6" },
];

interface Props { onClose: () => void; }

export default function VcrGrandmasHouseModal({ onClose }: Props) {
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
          <HeroHomeSvg />
          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground transition-colors backdrop-blur-sm">
            <X className="w-4 h-4" />
          </button>
          <div className="relative z-10 flex flex-col items-center text-center px-6 pt-12 pb-8">
            <div className="inline-flex items-center gap-2 mb-4 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: "#F59E0B44", background: "#F59E0B0A", color: "#F59E0B" }}>
              <Home className="w-3.5 h-3.5 animate-pulse" />
              Grandma's House · FAM-VCR Deployment Tier
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-3">
              <span style={{ color: "#F59E0B" }}>Residential</span>{" "}
              <span className="text-foreground">Video</span>{" "}
              <span style={{ color: "#10B981" }}>Sovereignty</span>
            </h1>
            <p className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground mb-4">
              ≥ 80% Bandwidth Reduction · No Cloud · Full Governance on Pi
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {["GHVC-CR · GP-#1727", "VKRV-CR · GP-#1741", "VCSN-CR · GP-#1735", "MTDO-CR · GP-#1738"].map(p => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: "#F59E0B", borderColor: "#F59E0B35", background: "#F59E0B09" }}>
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
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-amber-400 text-amber-400" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                {t === "mission" ? "Mission" : "4 Inventions"}
              </button>
            ))}
          </div>

          {tab === "mission" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {STATS.map(s => (
                  <div key={s.value} className="rounded-xl border border-border/30 bg-card/30 p-4 text-center">
                    <div className="text-2xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[11px] text-muted-foreground leading-snug">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/4 p-5 space-y-3">
                  <div className="text-sm font-bold text-amber-400">The Problem</div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">Residential video — security cameras, smart TVs, home AI assistants — all streams to the cloud for encoding, storage, and "governance." The homeowner has no sovereignty over their own video. Every frame is in a vendor's hands. Bandwidth is consumed by uncompressed or poorly-compressed streams. Privacy is a dashboard toggle, not a chain receipt.</p>
                </div>
                <div className="rounded-2xl border border-green-500/20 bg-green-500/4 p-5 space-y-3">
                  <div className="text-sm font-bold text-green-400">The Solution</div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">GHVC-CR runs on a $35 Raspberry Pi. Nucleus codebook compresses video locally — ≥80% bandwidth reduction before any data leaves the home. VKRV-CR rotates codec keys in hardware at RTOS speed. VCSN-CR enables sovereign P2P video sharing without cloud relay. MTDO-CR orchestrates the tier — from home Pi to any external node.</p>
                </div>
              </div>
              <div className="rounded-xl border border-amber-500/20 bg-black/20 overflow-hidden">
                <div className="px-4 py-2 border-b border-border/20">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-amber-400">Before vs. After — Home Network Video</span>
                </div>
                <div className="divide-y divide-border/15">
                  {[
                    { label: "Encoding location", raw: "Vendor cloud", pcm: "Pi — local, sovereign" },
                    { label: "Bandwidth per camera", raw: "4–8 Mbps H.264", pcm: "0.8–1.5 Mbps GHVC-CR" },
                    { label: "Privacy guarantee", raw: "ToS agreement", pcm: "VKRV-CR hardware receipt" },
                    { label: "Cloud dependency", raw: "Required always", pcm: "Zero — VCSN-CR mesh" },
                    { label: "Frame attestation", raw: "None", pcm: "VFAK-CR every frame" },
                  ].map(r => (
                    <div key={r.label} className="grid grid-cols-3 px-4 py-3 items-center gap-2">
                      <span className="text-xs text-muted-foreground">{r.label}</span>
                      <span className="text-xs font-mono text-foreground/40 line-through">{r.raw}</span>
                      <span className="text-xs font-mono font-bold text-amber-400">{r.pcm}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-4">
              {HOME_INVENTIONS.map(inv => (
                <div key={inv.code} className="rounded-xl border border-amber-500/20 bg-amber-500/4 p-5">
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <span className="text-sm font-mono font-bold text-amber-400">{inv.code}</span>
                    <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1.5 py-0.5 text-amber-400 bg-amber-500/5">{inv.gp}</span>
                    <span className="text-[11px] font-mono border border-green-500/20 rounded px-1.5 py-0.5 text-green-400 bg-green-500/5 ml-auto">SUBMITTED · 2026-08-03</span>
                  </div>
                  <div className="text-sm font-bold text-foreground mb-2">{inv.title}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{inv.desc}</p>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3 h-3 text-amber-400/60 shrink-0" />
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
