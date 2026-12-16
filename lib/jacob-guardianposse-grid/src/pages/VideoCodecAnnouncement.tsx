// VideoCodecAnnouncement.tsx
// Special Announcement: FAM-VCR — Video Codec RTOS
// GP-#1723–#1742 · 20 inventions · Filed 2026-08-03

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio, Cpu, Home, Server, GitMerge, ShieldCheck,
  Activity, ArrowRight, Film, Zap, Layers, Wifi,
  Satellite, Lock, BarChart3,
} from "lucide-react";
import {
  PATENT_1723, PATENT_1724, PATENT_1725, PATENT_1726, PATENT_1727,
  PATENT_1728, PATENT_1729, PATENT_1730, PATENT_1731, PATENT_1732,
  PATENT_1733, PATENT_1734, PATENT_1735, PATENT_1736, PATENT_1737,
  PATENT_1738, PATENT_1739, PATENT_1740, PATENT_1741, PATENT_1742,
} from "@/lib/patent";
import { InnovationModal, type InnovationItem } from "@/components/InnovationModal";
import { ScrollReveal } from "@/components/ScrollReveal";
import { PageMeta } from "@/components/PageMeta";
import VcrDataCenterModal from "@/components/VcrDataCenterModal";
import VcrEdgePiModal from "@/components/VcrEdgePiModal";
import VcrGrandmasHouseModal from "@/components/VcrGrandmasHouseModal";
import VcrSpaceLaserModal from "@/components/VcrSpaceLaserModal";

// ── Helpers ───────────────────────────────────────────────────────────────────
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

// ── Hero Encoder Viz ──────────────────────────────────────────────────────────
function HeroEncoderViz() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 90);
    return () => clearInterval(t);
  }, []);

  const frameColors = ["#00E5FF", "#10B981", "#F59E0B", "#8B5CF6", "#EF4444", "#3B82F6"];
  const frames = [0, 1, 2, 3].map(i => {
    const phase = ((tick * 0.6 + i * 22) % 100);
    return { x: 4 + phase * 0.28, color: frameColors[djb2(`fc-${i}-${Math.floor(tick / 22)}`) % 6]!, opacity: phase < 40 ? phase / 40 : phase > 85 ? (100 - phase) / 15 : 1 };
  });

  const receipts = [0, 1, 2].map(i => {
    const phase = ((tick * 0.5 + i * 30) % 100);
    return { x: 66 + phase * 0.3, opacity: phase < 20 ? phase / 20 : phase > 85 ? (100 - phase) / 15 : 0.9 };
  });

  const rtosTasks = ["P1:ENCODE", "P2:ATTEST", "P3:RELAY"].map((label, i) => ({
    label,
    active: djb2(`rt-${i}-${Math.floor(tick / 12)}`) % 3 === 0,
    pct: 30 + (djb2(`rp-${i}-${Math.floor(tick / 8)}`) % 50),
  }));

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-35" viewBox="0 0 100 65" preserveAspectRatio="none">
        {/* Grid */}
        {[20, 40, 60, 80].map(x => <line key={`x${x}`} x1={x} y1="5" x2={x} y2="60" stroke="#00E5FF" strokeWidth="0.08" opacity="0.2" />)}
        {[20, 40].map(y => <line key={`y${y}`} x1="2" y1={y} x2="98" y2={y} stroke="#00E5FF" strokeWidth="0.08" opacity="0.2" />)}

        {/* Raw frame blocks entering */}
        {frames.map((f, i) => (
          <g key={i} opacity={f.opacity}>
            <rect x={f.x} y={18} width={8} height={12} rx="0.5" fill={f.color} fillOpacity="0.12" stroke={f.color} strokeWidth="0.3" />
            {[0, 1, 2].map(row => (
              <rect key={row} x={f.x + 1} y={19.5 + row * 3.5} width={djb2(`fp-${i}-${row}`) % 5 + 2} height={2} rx="0.2" fill={f.color} fillOpacity="0.5" />
            ))}
          </g>
        ))}

        {/* Nucleus encoder core */}
        <circle cx="50" cy="24" r="9" fill="none" stroke="#00E5FF" strokeWidth="0.4" opacity="0.2" />
        <circle cx="50" cy="24" r="6" fill="none" stroke="#00E5FF" strokeWidth="0.6" opacity="0.3" />
        <circle cx="50" cy="24" r="3" fill="#00E5FF" fillOpacity="0.15" stroke="#00E5FF" strokeWidth="0.8" opacity="0.7" />
        {/* Spinning outer ring segments */}
        {[0, 60, 120, 180, 240, 300].map((deg, i) => {
          const rad = (deg + tick * 1.8) * Math.PI / 180;
          const x = 50 + Math.cos(rad) * 7.5;
          const y = 24 + Math.sin(rad) * 7.5;
          return <circle key={i} cx={x} cy={y} r="0.7" fill="#00E5FF" opacity={0.4 + (i % 3) * 0.15} />;
        })}
        <text x="50" y="24.8" textAnchor="middle" fontSize="2.5" fill="#00E5FF" opacity="0.9" fontWeight="bold">Nᵥ</text>
        <text x="50" y="34.5" textAnchor="middle" fontSize="1.8" fill="#00E5FF" opacity="0.5" fontFamily="monospace">NUCLEUS·RTOS</text>

        {/* Receipts emerging */}
        {receipts.map((r, i) => (
          <g key={i} opacity={r.opacity}>
            <rect x={r.x} y={20} width={6} height={8} rx="0.5" fill="#10B981" fillOpacity="0.08" stroke="#10B981" strokeWidth="0.3" />
            <text x={r.x + 3} y="24.5" textAnchor="middle" fontSize="1.6" fill="#10B981" opacity="0.9" fontFamily="monospace">CR</text>
            <text x={r.x + 3} y="27" textAnchor="middle" fontSize="1.3" fill="#10B981" opacity="0.5" fontFamily="monospace">{(djb2(`rh-${i}-${tick}`)).toString(16).slice(0, 6)}</text>
          </g>
        ))}

        {/* Arrows */}
        <path d="M 36 24 L 40 24" stroke="#00E5FF" strokeWidth="0.5" markerEnd="url(#arr)" opacity="0.5" />
        <path d="M 61 24 L 65 24" stroke="#10B981" strokeWidth="0.5" opacity="0.5" />

        {/* RTOS scheduler */}
        {rtosTasks.map((t, i) => (
          <g key={i}>
            <rect x={4} y={49 + i * 4} width={92} height={2.5} rx="0.3" fill="#00E5FF" fillOpacity="0.04" stroke="#00E5FF" strokeWidth="0.12" opacity="0.3" />
            <rect x={4} y={49 + i * 4} width={t.pct * 0.92} height={2.5} rx="0.3" fill={t.active ? "#00E5FF" : "#334155"} fillOpacity={t.active ? 0.35 : 0.15} />
            <text x={5.5} y={51 + i * 4} fontSize="1.8" fill="#00E5FF" opacity={t.active ? 0.9 : 0.35} fontFamily="monospace">{t.label}</text>
            {t.active && <circle cx={99} cy={50.25 + i * 4} r="0.8" fill="#10B981" opacity="0.9" />}
          </g>
        ))}
        <text x="50" y="64" textAnchor="middle" fontSize="2" fill="#00E5FF" opacity="0.35" fontFamily="monospace">RTOS TASK SCHEDULER · PCM^RTOS</text>
      </svg>

      {/* Pulse rings */}
      {[0, 1, 2].map(n => (
        <motion.div key={n} className="absolute rounded-full"
          style={{ top: "35%", left: "50%", transform: "translate(-50%,-50%)", border: "1px solid rgba(0,229,255,0.12)" }}
          animate={{ width: ["20px", "700px"], height: ["20px", "700px"], opacity: [0.5, 0] }}
          transition={{ duration: 5, repeat: Infinity, delay: n * 1.67, ease: "linear" }}
        />
      ))}
    </div>
  );
}

// ── Deployment tiers ──────────────────────────────────────────────────────────
type TierKey = "dc" | "edge" | "home" | "space";
const TIERS: { key: TierKey; label: string; sub: string; color: string; Icon: React.FC<{ className?: string }>; metric: string; receipts: string[] }[] = [
  { key: "dc",    label: "Data Center",     sub: "Rack-Scale Sovereign Video",  color: "#00E5FF", Icon: Server,   metric: "40–65% PUE improvement",     receipts: ["DCVE-CR","PVGR-CR","VCCB-CR"] },
  { key: "edge",  label: "Pi / Edge",       sub: "RTOS Field Deployment",       color: "#10B981", Icon: Cpu,     metric: "< 1 ms frame WCET",           receipts: ["RVSE-CR","ZCVP-CR","AVCS-CR"] },
  { key: "home",  label: "Grandma's House", sub: "Residential Sovereignty",     color: "#F59E0B", Icon: Home,    metric: "≥ 80% bandwidth reduction",   receipts: ["GHVC-CR","VKRV-CR","VCSN-CR"] },
  { key: "space", label: "Space / Laser",   sub: "Orbital & FSO Links",         color: "#8B5CF6", Icon: Satellite, metric: "SEU-tolerant Merkle chain", receipts: ["SVSS-CR","LCVC-CR","OCVR-CR"] },
];

// ── FAM-VCR invention list ────────────────────────────────────────────────────
const PATENTS_BY_IDX = [
  PATENT_1723, PATENT_1724, PATENT_1725, PATENT_1726, PATENT_1727,
  PATENT_1728, PATENT_1729, PATENT_1730, PATENT_1731, PATENT_1732,
  PATENT_1733, PATENT_1734, PATENT_1735, PATENT_1736, PATENT_1737,
  PATENT_1738, PATENT_1739, PATENT_1740, PATENT_1741, PATENT_1742,
];

const INV_DATA: { code: string; title: string; standard: string; desc: string; ext: string; color: string; tier: TierKey | "all" }[] = [
  { code:"RVSE-CR", title:"RTOS Video Sovereignty Encoder",     standard:"ARINC 653 · DO-178C · ISO 26262",    color:"text-cyan-400",   tier:"edge",
    desc:"Video frames committed within WCET-bounded RTOS kernel tasks at sub-millisecond latency. Deadline miss triggers encode-abort receipt — missed frames are chain-evidenced, not silently dropped.",
    ext:"First video encoder with per-frame WCET receipt and deterministic deadline governance." },
  { code:"NVCE-CR", title:"Nucleus Video Compression Engine",   standard:"ISO/IEC 14496-10 · MPEG-5 EVC",     color:"text-emerald-400", tier:"all",
    desc:"Nucleus codebook applied to video DCT block coefficients. Each macroblock vector-quantised against the sovereign codebook; residual below floor discarded with provable fidelity bound.",
    ext:"Compression ratio is a chain receipt — not a vendor claim." },
  { code:"VFAK-CR", title:"Video Frame Attestation Kernel",     standard:"FIPS 180-4 · IEC 61508 SIL-3",      color:"text-blue-400",    tier:"all",
    desc:"Per-frame SHA-256 receipt stamped at encode time before any TX or storage. Any bit flip between capture and archive is detectable by re-deriving VFAK-CR.",
    ext:"Provides tamper-evidence at the individual frame level across the full stack." },
  { code:"VCGB-CR", title:"Video Codec Governance Bridge",      standard:"NIST AI RMF · CMMC L2 AU.3.045",    color:"text-violet-400",  tier:"all",
    desc:"Fuses RVSE-CR + NVCE-CR + VFAK-CR into one governance root per session. Single hash answers: on-time? sovereign compression? every frame attested?",
    ext:"Bridges the full codec pipeline to VeriGate V3 in one sovereign hash." },
  { code:"GHVC-CR", title:"Grandma's House Video Codec",        standard:"IEEE 802.11ax · ITU-T H.265",        color:"text-amber-400",   tier:"home",
    desc:"Pi-resident sovereign encoder for residential deployment. Nucleus compression reduces bandwidth ≥80% at residential bitrates while maintaining PSNR ≥ 38 dB. Full governance chain local — no cloud relay required.",
    ext:"First residential video codec with hardware-rooted sovereignty and zero cloud dependency." },
  { code:"DCVE-CR", title:"Data Center Video Encoding",         standard:"ASHRAE 90.4 · Green Grid PUE",       color:"text-cyan-300",    tier:"dc",
    desc:"Rack-scale sovereign video encoding with per-GOP governance receipt. PUE-linked codec telemetry: compression_ratio → server_load_delta → PUE_delta, all chained.",
    ext:"Energy savings from codec efficiency are chain-provable, not projected." },
  { code:"LCVC-CR", title:"Laser Channel Video Codec",          standard:"ITU-T G.sup66 · MIL-STD-810H · CCSDS 135.0-B", color:"text-purple-400", tier:"space",
    desc:"Adaptive codec for free-space optical and fiber-laser links. Block size and compression depth dynamically tune to atmospheric turbulence index. Codec adaptation is receipted — no silent quality tradeoff.",
    ext:"First receipted adaptive video codec for FSO/laser communication channels." },
  { code:"SVSS-CR", title:"Space Video Sovereignty Stack",      standard:"ECSS-E-ST-40C · NASA-STD-8739.8",    color:"text-indigo-400",  tier:"space",
    desc:"SEU-tolerant RTOS video codec for orbital deployment. Watchdog detects single-event upsets mid-frame; partial encode aborted with SVSS-CR receipt. Merkle chain survives bit-flip in any single GOP.",
    ext:"First video codec with per-GOP SEU recovery receipt for orbital operation." },
  { code:"ZCVP-CR", title:"Zero-Copy Video Pipeline",           standard:"POSIX AIO · RTCA DO-254 · ARINC 653", color:"text-green-300",  tier:"edge",
    desc:"DMA-direct frame encoding with no kernel memcpy in the encode hot path. copy_count_assert_zero is a machine-checked invariant — any inadvertent copy is detectable at audit time.",
    ext:"Eliminates buffer-copy latency while making the absence of copies chain-provable." },
  { code:"TACV-CR", title:"Temporal Attestation Chain Video",   standard:"SMPTE ST 2110 · ISO/IEC 13818-1",    color:"text-sky-400",     tier:"all",
    desc:"GOP-level Merkle chain enabling temporal stream re-derivation. Any GOP independently auditable without re-decoding prior stream. Provides court-admissible temporal proof of video stream continuity.",
    ext:"temporal_root = Merkle({VFAK(GOP_0), ..., VFAK(GOP_N)})" },
  { code:"PVGR-CR", title:"PCM Video Governance Receipt",       standard:"PCM^RTOS Spec GP-NP-03 · DO-178C",   color:"text-teal-400",    tier:"dc",
    desc:"PCM^RTOS governance kernel stamps every encoded GOP before transmission. Binds the PCM compression state machine to the video codec output. Every GOP is governed — not just encoded.",
    ext:"Closes the gap between PCM compression receipts and video stream governance." },
  { code:"AVCS-CR", title:"Adaptive Video Codec Sovereignty",   standard:"3GPP TR 26.928 · IETF RFC 6184",     color:"text-lime-400",    tier:"all",
    desc:"Deployment-tier-aware codec auto-negotiates bitrate and attestation depth. tier ∈ {datacenter, edge, residential, space} drives profile selection — profile selection is itself a receipt.",
    ext:"The codec's self-configuration is auditable — no silent profile downgrade." },
  { code:"VCSN-CR", title:"Video Codec Sovereignty Node",       standard:"WebRTC · IETF RFC 8825 · NIST SP 800-193", color:"text-orange-400", tier:"home",
    desc:"Mesh-connected sovereign codec node enabling P2P video without any cloud relay. Peer discovery and codec negotiation are chain-evidenced. Mesh video governance root chains to VeriGate relay for external audit.",
    ext:"First P2P sovereign video node with mesh receipt and VeriGate relay integration." },
  { code:"RTVAD-CR", title:"Real-Time Video Anomaly Detector",  standard:"NIST AI 100-1 · IEC 62443-3-3 · ISO 21434", color:"text-red-400", tier:"dc",
    desc:"RTOS-scheduled per-frame codebook deviation scoring. Exceeding anomaly threshold triggers RTVAD-CR receipt + governance escalation. Anomaly detection is cryptographically tied to the codebook.",
    ext:"anomaly_score = ‖frame_vector − nearest_codeword‖ / distance_threshold" },
  { code:"OCVR-CR", title:"Orbital Codec Video Relay",          standard:"CCSDS 131.0-B-5 · DTN RFC 4838",     color:"text-fuchsia-400", tier:"space",
    desc:"Inter-satellite laser relay codec with delay-tolerant sovereignty. Partial-receive codec: any received GOP independently verifiable without the full stream. Store-and-forward with per-segment receipt.",
    ext:"First sovereignty-preserving orbital codec relay with partial-receive verification." },
  { code:"MTDO-CR", title:"Multi-Tier Deployment Orchestrator", standard:"ETSI GS MEC 003 · 3GPP TR 23.700-60", color:"text-pink-400",   tier:"all",
    desc:"Unified codec deployment manager spanning data center → Pi/edge → residential → space. Tier migration is receipted: prev_tier_root → new_tier_root with signed policy assertion.",
    ext:"Single governance root spans the full cross-tier deployment lifecycle." },
  { code:"VCCB-CR", title:"Video Codec Compliance Bridge",      standard:"CMMC L2 AU.3.045 · ISO/IEC 15408",   color:"text-yellow-400",  tier:"dc",
    desc:"Auto-generates regulatory audit packages per encoded session. compliance_package = {session_root, applicable_standards[], receipts[]}. Compliance evidence is machine-generated and chain-provable.",
    ext:"First video codec that auto-assembles audit packages at encode time." },
  { code:"SVBE-CR", title:"Sovereign Video Broadcast Engine",   standard:"SMPTE ST 2110 · ATSC 3.0 · ITU-R BT.2110", color:"text-rose-400", tier:"all",
    desc:"Hardware-rooted live broadcast with real-time per-frame attestation. Every broadcast frame carries a chain receipt before leaving the encoder. Broadcast provenance is sovereign.",
    ext:"Viewers can independently verify the stream originated from a genuine GP-governed encoder." },
  { code:"VKRV-CR", title:"Video Key Rotation Vault",           standard:"FIPS 140-3 Level 3 · NIST SP 800-57", color:"text-cyan-300",   tier:"home",
    desc:"Hardware-sealed codec key rotation at RTOS interrupt speed. Per-session ephemeral keys; rotation receipt chains to the master vault. Key rotation is a chain event — no silent re-keying.",
    ext:"VKRV-CR = sha256(prev_key_fp ∥ new_key_fp ∥ rotation_epoch ∥ vault_seal_hash)" },
  { code:"VCRSD-CR", title:"VCR Sovereignty Declaration",       standard:"GP-NP-64 · FAM-VCR terminal receipt",  color:"text-white",      tier:"all",
    desc:"Terminal receipt fusing all 19 FAM-VCR receipts into one sovereign root. Entire FAM-VCR deployment auditable from a single hash. Binds RTOS encoding, Nucleus compression, frame attestation, broadcast, and key rotation.",
    ext:"VCRSD-CR = SHA-256(RVSE ∥ NVCE ∥ VFAK ∥ VCGB ∥ GHVC ∥ DCVE ∥ LCVC ∥ ... ∥ VKRV ∥ node_id ∥ epoch)" },
];

const FAM_VCR_INVENTIONS: InnovationItem[] = INV_DATA.map((d, i) => ({
  id: `GP-#${1723 + i}`,
  code: d.code,
  family: "FAM-VCR",
  title: d.title,
  standard: d.standard,
  desc: d.desc,
  ext: d.ext,
  color: d.color,
  border: `border-${d.color.replace("text-", "")}/25`,
  bg: `bg-${d.color.replace("text-", "")}/5`,
  stage: PATENTS_BY_IDX[i]?.stage,
}));

// ── Compliance ticker ─────────────────────────────────────────────────────────
const TICKER_ITEMS = [
  { std: "ARINC 653 RTOS", receipt: "RVSE-CR" }, { std: "DO-178C Level A", receipt: "RVSE-CR" },
  { std: "ISO/IEC 14496-10", receipt: "NVCE-CR" }, { std: "FIPS 180-4", receipt: "VFAK-CR" },
  { std: "IEEE 802.11ax", receipt: "GHVC-CR" }, { std: "ASHRAE 90.4", receipt: "DCVE-CR" },
  { std: "CCSDS 131.0-B-5", receipt: "SVSS-CR" }, { std: "ECSS-E-ST-40C", receipt: "SVSS-CR" },
  { std: "SMPTE ST 2110", receipt: "SVBE-CR" }, { std: "CMMC L2 AU.3.045", receipt: "VCCB-CR" },
  { std: "MIL-STD-810H", receipt: "LCVC-CR" }, { std: "NIST AI 100-1", receipt: "RTVAD-CR" },
  { std: "FIPS 140-3 L3", receipt: "VKRV-CR" }, { std: "Green Grid PUE", receipt: "DCVE-CR" },
  { std: "DTN RFC 4838", receipt: "OCVR-CR" },
];

function ComplianceTicker() {
  const all = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/5 py-2.5 relative flex-shrink-0">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 45, repeat: Infinity, ease: "linear" }}>
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] uppercase tracking-widest text-primary/70">{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[11px] text-foreground/50">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Tier card ─────────────────────────────────────────────────────────────────
function TierCard({ tier, onClick }: { tier: typeof TIERS[0]; onClick: () => void }) {
  return (
    <motion.button
      onClick={onClick}
      className="group relative rounded-2xl border text-left overflow-hidden transition-all hover:scale-[1.02]"
      style={{ borderColor: `${tier.color}30`, background: `${tier.color}06` }}
      whileHover={{ boxShadow: `0 0 32px ${tier.color}20` }}
    >
      <div className="p-5">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ background: `${tier.color}14`, color: tier.color }}>
          <tier.Icon className="w-5 h-5" />
        </div>
        <div className="text-sm font-bold mb-0.5" style={{ color: tier.color }}>{tier.label}</div>
        <div className="text-xs text-muted-foreground mb-3">{tier.sub}</div>
        <div className="text-xs font-mono font-bold mb-3" style={{ color: tier.color }}>{tier.metric}</div>
        <div className="flex flex-wrap gap-1">
          {tier.receipts.map(r => (
            <span key={r} className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border" style={{ color: tier.color, borderColor: `${tier.color}40` }}>{r}</span>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-1 text-[11px] font-mono font-bold" style={{ color: tier.color }}>
          EXPLORE <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </motion.button>
  );
}

// ── Invention card ────────────────────────────────────────────────────────────
function InvCard({ inv, onClick }: { inv: InnovationItem; onClick: () => void }) {
  return (
    <motion.button
      onClick={onClick}
      className={`group rounded-xl border text-left p-3.5 transition-all hover:scale-[1.015] ${inv.border} ${inv.bg}`}
      whileHover={{ boxShadow: "0 0 16px rgba(0,229,255,0.08)" }}
    >
      <div className={`text-[11px] font-mono font-bold mb-1 ${inv.color}`}>{inv.code}</div>
      <div className="text-xs font-semibold text-foreground/90 leading-snug mb-1">{inv.title}</div>
      <div className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full border w-fit ${inv.color} ${inv.border}`}>{inv.id}</div>
    </motion.button>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VideoCodecAnnouncement() {
  const [modal, setModal] = useState<TierKey | null>(null);
  const [selectedInv, setSelectedInv] = useState<InnovationItem | null>(null);

  return (
    <>
      <PageMeta
        title="Video Codec RTOS — Special Announcement · Guardian Posse"
        description="FAM-VCR: 20 new patents for RTOS-speed video encoding and Nucleus compression across every deployment context — data centers, Pi/edge, residential, and orbital laser links."
      />

      <div className="min-h-screen bg-background text-foreground">

        {/* ── HERO ─────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden" style={{ minHeight: 500 }}>
          <HeroEncoderViz />

          <div className="relative z-10 flex flex-col items-center text-center px-6 pt-20 pb-14 max-w-4xl mx-auto">
            <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
              className="inline-flex items-center gap-2 mb-5 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: "#EF444444", background: "#EF44440A", color: "#EF4444" }}>
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              Special Announcement · Guardian Posse™
            </motion.div>

            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
              className="text-4xl sm:text-6xl font-black tracking-tight leading-tight mb-4">
              <span style={{ color: "#00E5FF" }}>RTOS-Speed</span>{" "}
              <span className="text-foreground">Video</span>{" "}
              <span style={{ color: "#10B981" }}>Encoding</span>
            </motion.h1>

            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}
              className="text-base font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">
              Nucleus Compression · Hardware-Rooted · Any Deployment
            </motion.p>

            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.17 }}
              className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-6">
              From data centers to grandma's house to space and lasers —
              one sovereign codec family, every deployment context, zero unattested frames.
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}
              className="flex flex-wrap items-center justify-center gap-2">
              {[
                { label: "FAM-VCR · 20 Inventions", color: "#00E5FF" },
                { label: "GP-NP-64 Filed", color: "#10B981" },
                { label: "Aug 3, 2026", color: "#F59E0B" },
                { label: "GP-#1723–#1742", color: "#8B5CF6" },
                { label: "SUBMITTED", color: "#EF4444" },
              ].map(p => (
                <span key={p.label} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: p.color, borderColor: `${p.color}35`, background: `${p.color}09` }}>
                  <ShieldCheck className="w-3 h-3" />{p.label}
                </span>
              ))}
            </motion.div>
          </div>
        </section>

        <ComplianceTicker />

        {/* ── DEPLOYMENT SPECTRUM ──────────────────────────────────────── */}
        <ScrollReveal>
          <section className="max-w-5xl mx-auto px-4 py-12">
            <div className="text-center mb-8">
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-2">Deployment Spectrum</div>
              <h2 className="text-2xl font-black mb-2">One codec family. Every deployment context.</h2>
              <p className="text-sm text-muted-foreground">Click any tier to explore the inventions, architecture, and compliance standards for that deployment context.</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {TIERS.map(tier => (
                <TierCard key={tier.key} tier={tier} onClick={() => setModal(tier.key)} />
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* ── STATS ────────────────────────────────────────────────────── */}
        <ScrollReveal delay={40}>
          <section className="max-w-5xl mx-auto px-4 pb-10">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { value: "< 1 ms",   label: "Frame WCET on RTOS — deterministic encode deadline, every frame receipted", color: "#00E5FF" },
                { value: "≥ 80%",    label: "Bandwidth reduction at residential bitrates via Nucleus codebook compression", color: "#F59E0B" },
                { value: "20",       label: "FAM-VCR inventions filed GP-#1723–#1742 under GP-NP-64, Aug 3, 2026", color: "#10B981" },
                { value: "∞ tiers",  label: "Data center → Pi/edge → home → orbital — one sovereign codec chain", color: "#8B5CF6" },
              ].map(s => (
                <div key={s.value} className="rounded-xl border border-border/30 bg-card/30 p-4 text-center">
                  <div className="text-3xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
                  <div className="text-[11px] text-muted-foreground leading-snug">{s.label}</div>
                </div>
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* ── 20 INVENTIONS ────────────────────────────────────────────── */}
        <ScrollReveal delay={60}>
          <section className="max-w-5xl mx-auto px-4 pb-12">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-1">FAM-VCR</div>
                <h2 className="text-xl font-black">20 Inventions <span className="text-sm font-normal text-emerald-400 ml-2">· Filed 2026-08-03</span></h2>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground/50">Click any card for detail</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {FAM_VCR_INVENTIONS.map(inv => (
                <InvCard key={inv.id} inv={inv} onClick={() => setSelectedInv(inv)} />
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* ── PATENT SUMMARY ───────────────────────────────────────────── */}
        <ScrollReveal delay={80}>
          <section className="max-w-5xl mx-auto px-4 pb-16">
            <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
              <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-VCR · Complete Patent Record · GP-NP-64</div>
              <div className="grid sm:grid-cols-2 gap-2 mb-5">
                {FAM_VCR_INVENTIONS.map(inv => (
                  <div key={inv.id} className="flex items-center gap-2 text-[13px]">
                    <span className={`font-mono w-20 shrink-0 ${inv.color}`}>{inv.code}</span>
                    <span className="text-foreground/70 truncate">{inv.title}</span>
                    <span className="font-mono text-emerald-400/70 border border-emerald-500/20 bg-emerald-500/5 rounded px-1 py-0.5 text-[11px] shrink-0 ml-auto">SUBMITTED</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-border/20 pt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span><span className="text-foreground/60 font-mono">20 patents</span> — FAM-VCR GP-#1723–#1742</span>
                <span><span className="text-foreground/60 font-mono">Related application:</span> GP-NP-64 (filed 2026-08-03)</span>
                <span><span className="text-foreground/60 font-mono">Next free:</span> GP-#1743</span>
                <span className="ml-auto"><Activity className="w-3 h-3 inline mr-1 text-primary" />TOTAL INVENTIONS: 706</span>
              </div>
            </div>
          </section>
        </ScrollReveal>

      </div>

      {/* ── Tier modals ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {modal === "dc"    && <VcrDataCenterModal    onClose={() => setModal(null)} />}
        {modal === "edge"  && <VcrEdgePiModal        onClose={() => setModal(null)} />}
        {modal === "home"  && <VcrGrandmasHouseModal  onClose={() => setModal(null)} />}
        {modal === "space" && <VcrSpaceLaserModal     onClose={() => setModal(null)} />}
      </AnimatePresence>

      {/* ── Invention detail modal ───────────────────────────────────────── */}
      <InnovationModal item={selectedInv} onClose={() => setSelectedInv(null)} />
    </>
  );
}
