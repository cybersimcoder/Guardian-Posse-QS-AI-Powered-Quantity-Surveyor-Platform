// VcrDataCenterModal.tsx — FAM-VCR · Data Center Deployment Tier
// Rack-scale sovereign video encoding: DCVE-CR, PVGR-CR, VCCB-CR, RTVAD-CR

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, Server, Zap, BarChart3, ShieldCheck, GitMerge, Activity, Eye } from "lucide-react";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function HeroDcVideoSvg() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 110);
    return () => clearInterval(t);
  }, []);

  const RACKS = [12, 24, 36, 48, 60, 72, 84];
  const streamActive = (rack: number) => djb2(`sv-${rack}-${Math.floor(tick / 15)}`) % 3 !== 0;
  const pue = (1.21 + Math.sin(tick * 0.04) * 0.02).toFixed(2);
  const fps = 60 + (djb2(`fps-${Math.floor(tick / 10)}`) % 20);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 100 60" preserveAspectRatio="none">
        {[20, 40, 60, 80].map(x => <line key={`x${x}`} x1={x} y1="5" x2={x} y2="55" stroke="#00E5FF" strokeWidth="0.08" opacity="0.2" />)}
        {RACKS.map(rx => (
          <g key={rx}>
            <rect x={rx} y={15} width={8} height={30} rx="0.4" fill="#00E5FF" fillOpacity="0.04" stroke="#00E5FF" strokeWidth="0.3" />
            {[0,1,2,3,4,5].map(row => (
              <rect key={row} x={rx+1} y={16.5+row*4.2} width={2.5} height={2.5} rx="0.2"
                fill={djb2(`led-${rx}-${row}-${Math.floor(tick/8)}`) % 8 === 0 ? "#EF4444" : "#10B981"} fillOpacity="0.9" />
            ))}
            {streamActive(rx) && (
              <motion.rect x={rx+4.5} y={16} width={2.5} height={28} rx="0.2"
                fill="#00E5FF" fillOpacity={0.15 + Math.sin(tick * 0.08 + rx * 0.3) * 0.1} />
            )}
            <text x={rx+4} y="48" textAnchor="middle" fontSize="1.6" fill="#00E5FF" opacity="0.4" fontFamily="monospace">V</text>
          </g>
        ))}
        {/* PUE meter */}
        <rect x="2" y="10" width="6" height="38" rx="0.4" fill="#F59E0B" fillOpacity="0.05" stroke="#F59E0B" strokeWidth="0.25" />
        <rect x="2" y={48 - 28} width="6" height={28} rx="0.3" fill="#F59E0B" fillOpacity="0.3" />
        <text x="5" y="8" textAnchor="middle" fontSize="2" fill="#F59E0B" opacity="0.8">PUE</text>
        <text x="5" y="53" textAnchor="middle" fontSize="2.2" fill="#F59E0B" opacity="0.9" fontWeight="bold">{pue}</text>
        {/* FPS counter */}
        <text x="94" y="8" textAnchor="middle" fontSize="2" fill="#10B981" opacity="0.7">FPS</text>
        <text x="94" y="14" textAnchor="middle" fontSize="2.5" fill="#10B981" opacity="0.9" fontWeight="bold">{fps}</text>
        <text x="50" y="58" textAnchor="middle" fontSize="2" fill="#00E5FF" opacity="0.4" fontFamily="monospace">DCVE-CR · PVGR-CR · RTVAD-CR · VCCB-CR</text>
      </svg>
      {[0,1,2].map(n => (
        <motion.div key={n} className="absolute rounded-full"
          style={{ top: "45%", left: "50%", transform: "translate(-50%,-50%)", border: "1px solid rgba(0,229,255,0.1)" }}
          animate={{ width: ["20px","700px"], height: ["20px","700px"], opacity: [0.4,0] }}
          transition={{ duration: 5, repeat: Infinity, delay: n * 1.67, ease: "linear" }} />
      ))}
    </div>
  );
}

const DC_INVENTIONS = [
  { code: "DCVE-CR", gp: "GP-#1728", title: "Data Center Video Encoding",
    desc: "Rack-scale sovereign video encoding with per-GOP governance receipt. PUE-linked codec telemetry: compression_ratio → server_load_delta → PUE_delta, all chained. Energy savings from codec efficiency are chain-provable, not projected.",
    standard: "ASHRAE 90.4 · Green Grid PUE · ENERGY STAR DC · ISO 50001" },
  { code: "PVGR-CR", gp: "GP-#1733", title: "PCM Video Governance Receipt",
    desc: "PCM^RTOS governance kernel stamps every encoded GOP before transmission. Binds the PCM compression state machine to the video codec output. Every GOP is governed — not just encoded — before leaving the node.",
    standard: "PCM^RTOS Spec GP-NP-03 · NIST SP 800-53 SI-7 · DO-178C" },
  { code: "RTVAD-CR", gp: "GP-#1736", title: "Real-Time Video Anomaly Detector",
    desc: "RTOS-scheduled per-frame codebook deviation scoring. anomaly_score = ‖frame_vector − nearest_codeword‖ / threshold. Exceeding threshold triggers receipt + governance escalation. Anomaly detection is cryptographically tied to the codebook — not heuristic.",
    standard: "NIST AI 100-1 · IEC 62443-3-3 · ISO 21434 · DO-178C" },
  { code: "VCCB-CR", gp: "GP-#1739", title: "Video Codec Compliance Bridge",
    desc: "Auto-generates regulatory audit packages per encoded session. compliance_package = {session_root, applicable_standards[], receipts[]}. Compliance evidence is machine-generated and chain-provable, not manually assembled after the fact.",
    standard: "CMMC L2 AU.3.045 · ISO/IEC 15408 · SEC 17a-4 · 21 CFR Part 11" },
];

const STATS = [
  { value: "40–65%", label: "Server count reduction via Nucleus compression", color: "#00E5FF" },
  { value: "∼1.2×", label: "Target PUE — near theoretical minimum, sealed DCVE-CR per epoch", color: "#F59E0B" },
  { value: "4 chains", label: "DCVE + PVGR + RTVAD + VCCB cover encode, govern, detect, comply", color: "#10B981" },
  { value: "0 gaps", label: "Every GOP is attested before leaving the rack — no ungoverned frames", color: "#8B5CF6" },
];

interface Props { onClose: () => void; }

export default function VcrDataCenterModal({ onClose }: Props) {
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

        {/* Hero */}
        <div className="relative flex-shrink-0 overflow-hidden" style={{ minHeight: 300 }}>
          <HeroDcVideoSvg />
          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground transition-colors backdrop-blur-sm">
            <X className="w-4 h-4" />
          </button>
          <div className="relative z-10 flex flex-col items-center text-center px-6 pt-12 pb-8">
            <div className="inline-flex items-center gap-2 mb-4 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: "#00E5FF44", background: "#00E5FF0A", color: "#00E5FF" }}>
              <Server className="w-3.5 h-3.5 animate-pulse" />
              Data Center · FAM-VCR Deployment Tier
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-3">
              <span style={{ color: "#00E5FF" }}>Rack-Scale</span>{" "}
              <span className="text-foreground">Sovereign Video</span>
            </h1>
            <p className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground mb-4">
              Every GOP Governed · Chain-Provable PUE · Anomaly Detection at Kernel Speed
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {["DCVE-CR · GP-#1728", "PVGR-CR · GP-#1733", "RTVAD-CR · GP-#1736", "VCCB-CR · GP-#1739"].map(p => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: "#00E5FF", borderColor: "#00E5FF35", background: "#00E5FF09" }}>
                  <ShieldCheck className="w-3 h-3" />{p}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-sm border-b border-border/30 flex px-4">
            {(["mission", "inventions"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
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
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/4 p-5 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-cyan-500/10 text-cyan-400"><Server className="w-4 h-4" /></div>
                    <div className="text-sm font-bold text-cyan-400">The Challenge</div>
                  </div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">Hyperscale data centers generate petabytes of video from security cameras, AI inference pipelines, and operational telemetry — none of it governed at the frame level. PUE, water, and carbon claims are dashboard estimates. Audit evidence is assembled manually weeks after the fact.</p>
                </div>
                <div className="rounded-2xl border border-green-500/20 bg-green-500/4 p-5 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-green-500/10 text-green-400"><ShieldCheck className="w-4 h-4" /></div>
                    <div className="text-sm font-bold text-green-400">The Solution</div>
                  </div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">FAM-VCR data center tier: DCVE-CR links Nucleus compression efficiency to PUE chain receipts. PVGR-CR stamps PCM^RTOS governance on every GOP. RTVAD-CR detects anomalies at kernel speed. VCCB-CR auto-assembles audit packages. Every claim is a receipt.</p>
                </div>
              </div>

              <div className="rounded-xl border border-border/30 bg-black/20 overflow-hidden">
                <div className="px-4 py-2 border-b border-border/20 flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                  <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-400">DC Video Governance Chain · Simulated</span>
                </div>
                <div className="divide-y divide-border/15">
                  {[
                    { label: "Encode latency (per frame)", raw: "12–48 ms (OS-scheduled)", pcm: "< 1 ms (WCET-bounded RTOS)", receipt: "RVSE-CR" },
                    { label: "Compression ratio", raw: "Vendor claim", pcm: "4.2× — sealed NVCE-CR", receipt: "NVCE-CR" },
                    { label: "PUE improvement", raw: "Projected dashboard", pcm: "Chain-provable DCVE-CR delta", receipt: "DCVE-CR" },
                    { label: "Anomaly detection", raw: "Post-hoc log analysis", pcm: "Per-frame RTOS receipt RTVAD-CR", receipt: "RTVAD-CR" },
                    { label: "Audit package generation", raw: "Manual — days/weeks", pcm: "Auto at encode time — VCCB-CR", receipt: "VCCB-CR" },
                  ].map(r => (
                    <div key={r.label} className="grid grid-cols-12 px-4 py-3 items-center gap-2">
                      <span className="col-span-3 text-xs text-muted-foreground">{r.label}</span>
                      <span className="col-span-4 text-xs font-mono text-foreground/40 line-through">{r.raw}</span>
                      <span className="col-span-3 text-xs font-mono font-bold text-cyan-400">{r.pcm}</span>
                      <span className="col-span-2 text-right text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border text-green-400 border-green-500/30">{r.receipt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-4">
              {DC_INVENTIONS.map(inv => (
                <div key={inv.code} className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-5">
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <span className="text-sm font-mono font-bold text-cyan-400">{inv.code}</span>
                    <span className="text-[13px] font-mono border border-cyan-500/30 rounded px-1.5 py-0.5 text-cyan-400 bg-cyan-500/5">{inv.gp}</span>
                    <span className="text-[11px] font-mono border border-green-500/20 rounded px-1.5 py-0.5 text-green-400 bg-green-500/5 ml-auto">SUBMITTED · 2026-08-03</span>
                  </div>
                  <div className="text-sm font-bold text-foreground mb-2">{inv.title}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{inv.desc}</p>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3 h-3 text-cyan-400/60 shrink-0" />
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
