// VcrSpaceLaserModal.tsx — FAM-VCR · Space / Laser Deployment Tier
// Orbital & FSO sovereignty: SVSS-CR, LCVC-CR, OCVR-CR, TACV-CR

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, Satellite, ShieldCheck, Zap, Activity } from "lucide-react";

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function HeroSpaceSvg() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 80);
    return () => clearInterval(t);
  }, []);

  // Orbital arc parameters
  const orbitAngle = (tick * 1.2) % 360;
  const satX = 50 + Math.cos((orbitAngle * Math.PI) / 180) * 28;
  const satY = 24 + Math.sin((orbitAngle * Math.PI) / 180) * 10;

  // Ground station
  const gsX = 15, gsY = 48;
  // Second satellite relay
  const sat2X = 50 + Math.cos(((orbitAngle + 120) * Math.PI) / 180) * 28;
  const sat2Y = 24 + Math.sin(((orbitAngle + 120) * Math.PI) / 180) * 10;

  // Laser pulse along beam (0..1)
  const laserT = ((tick * 0.025) % 1);
  const lx = gsX + (satX - gsX) * laserT;
  const ly = gsY + (satY - gsY) * laserT;
  const l2T = ((tick * 0.025 + 0.5) % 1);
  const l2x = satX + (sat2X - satX) * l2T;
  const l2y = satY + (sat2Y - satY) * l2T;

  const seu = djb2(`seu-${Math.floor(tick / 80)}`) % 40 === 0;
  const fps = 30 + (djb2(`fps-${Math.floor(tick / 12)}`) % 15);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 100 60" preserveAspectRatio="none">
        {/* Stars */}
        {[0,1,2,3,4,5,6,7,8,9,10,11,12].map(i => (
          <circle key={i} cx={10 + (djb2(`s${i}`) % 80)} cy={3 + (djb2(`sy${i}`) % 30)}
            r="0.4" fill="white" opacity={0.3 + Math.sin(tick * 0.05 + i) * 0.2} />
        ))}

        {/* Orbital ellipse */}
        <ellipse cx="50" cy="24" rx="28" ry="10" fill="none" stroke="#8B5CF6" strokeWidth="0.25" opacity="0.25" strokeDasharray="2,3" />

        {/* Earth */}
        <circle cx="50" cy="24" r="6" fill="#1e3a5f" stroke="#3B82F6" strokeWidth="0.5" opacity="0.7" />
        <circle cx="50" cy="24" r="6" fill="none" stroke="#00E5FF" strokeWidth="0.3" opacity="0.3" strokeDasharray="1,1.5" />

        {/* Ground station */}
        <polygon points={`${gsX},${gsY} ${gsX-3},${gsY+6} ${gsX+3},${gsY+6}`} fill="#8B5CF6" fillOpacity="0.3" stroke="#8B5CF6" strokeWidth="0.4" />
        <line x1={gsX} y1={gsY} x2={gsX} y2={gsY-4} stroke="#8B5CF6" strokeWidth="0.5" opacity="0.6" />
        <text x={gsX} y={gsY+9} textAnchor="middle" fontSize="1.8" fill="#8B5CF6" opacity="0.7" fontFamily="monospace">GS</text>

        {/* Satellite 1 */}
        <rect x={satX - 2.5} y={satY - 1.5} width="5" height="3" rx="0.3" fill="#8B5CF6" fillOpacity="0.2" stroke="#8B5CF6" strokeWidth="0.4" />
        <line x1={satX - 4.5} y1={satY} x2={satX - 2.5} y2={satY} stroke="#F59E0B" strokeWidth="0.6" opacity="0.7" />
        <line x1={satX + 2.5} y1={satY} x2={satX + 4.5} y2={satY} stroke="#F59E0B" strokeWidth="0.6" opacity="0.7" />
        {seu && <circle cx={satX} cy={satY} r="1.5" fill="#EF4444" fillOpacity="0.4" />}
        <text x={satX} y={satY + 5} textAnchor="middle" fontSize="1.5" fill="#8B5CF6" opacity="0.7" fontFamily="monospace">SAT1</text>

        {/* Satellite 2 (relay) */}
        <rect x={sat2X - 2} y={sat2Y - 1.2} width="4" height="2.4" rx="0.3" fill="#8B5CF6" fillOpacity="0.15" stroke="#8B5CF6" strokeWidth="0.3" />
        <line x1={sat2X - 3.5} y1={sat2Y} x2={sat2X - 2} y2={sat2Y} stroke="#F59E0B" strokeWidth="0.5" opacity="0.5" />
        <line x1={sat2X + 2} y1={sat2Y} x2={sat2X + 3.5} y2={sat2Y} stroke="#F59E0B" strokeWidth="0.5" opacity="0.5" />
        <text x={sat2X} y={sat2Y + 4.5} textAnchor="middle" fontSize="1.3" fill="#8B5CF6" opacity="0.5" fontFamily="monospace">SAT2</text>

        {/* Laser beam: ground → sat1 */}
        <line x1={gsX} y1={gsY} x2={satX} y2={satY} stroke="#8B5CF6" strokeWidth="0.3" opacity="0.2" strokeDasharray="1,2" />
        <circle cx={lx} cy={ly} r="1" fill="#8B5CF6" opacity="0.8" />

        {/* Inter-sat laser relay */}
        <line x1={satX} y1={satY} x2={sat2X} y2={sat2Y} stroke="#EF4444" strokeWidth="0.25" opacity="0.2" strokeDasharray="0.8,1.8" />
        <circle cx={l2x} cy={l2y} r="0.7" fill="#EF4444" opacity="0.7" />

        {/* FPS / chain info */}
        <rect x="78" y="10" width="18" height="8" rx="0.5" fill="#8B5CF6" fillOpacity="0.05" stroke="#8B5CF6" strokeWidth="0.25" />
        <text x="87" y="13.8" textAnchor="middle" fontSize="1.7" fill="#8B5CF6" opacity="0.7" fontFamily="monospace">OCVR-CR</text>
        <text x="87" y="17" textAnchor="middle" fontSize="1.6" fill="#8B5CF6" opacity="0.5" fontFamily="monospace">{fps} fps</text>

        {seu && (
          <text x="50" y="40" textAnchor="middle" fontSize="2.5" fill="#EF4444" opacity="0.9" fontWeight="bold" fontFamily="monospace">SEU DETECTED — SVSS-CR RECEIPT</text>
        )}
        <text x="50" y="57" textAnchor="middle" fontSize="1.8" fill="#8B5CF6" opacity="0.35" fontFamily="monospace">SVSS-CR · LCVC-CR · OCVR-CR · TACV-CR</text>
      </svg>
      {[0, 1, 2].map(n => (
        <motion.div key={n} className="absolute rounded-full"
          style={{ top: "38%", left: "50%", transform: "translate(-50%,-50%)", border: "1px solid rgba(139,92,246,0.1)" }}
          animate={{ width: ["10px", "700px"], height: ["10px", "700px"], opacity: [0.4, 0] }}
          transition={{ duration: 6, repeat: Infinity, delay: n * 2, ease: "linear" }} />
      ))}
    </div>
  );
}

const SPACE_INVENTIONS = [
  { code: "SVSS-CR", gp: "GP-#1730", title: "Space Video Sovereignty Stack",
    desc: "SEU-tolerant RTOS video codec for orbital/satellite deployment. Watchdog detects single-event upsets mid-frame; partial encode is aborted and SVSS-CR records the SEU event and GOP boundary. Merkle chain survives a bit-flip in any single GOP without re-encoding.",
    standard: "ECSS-E-ST-40C · NASA-STD-8739.8 · MIL-STD-461G · CCSDS 131.0-B" },
  { code: "LCVC-CR", gp: "GP-#1729", title: "Laser Channel Video Codec",
    desc: "Adaptive codec for free-space optical (FSO) and fiber-laser links. Block size and compression depth dynamically tune to atmospheric turbulence index (Cn²). Turbulence measure → codec_profile receipt. No silent quality tradeoff on laser links.",
    standard: "ITU-T G.sup66 · MIL-STD-810H · CCSDS 135.0-B · ITU-R P.1814" },
  { code: "OCVR-CR", gp: "GP-#1737", title: "Orbital Codec Video Relay",
    desc: "Inter-satellite laser relay codec with delay-tolerant sovereignty. Partial-receive codec: any received GOP is independently verifiable without the full stream. Store-and-forward with per-segment receipt chains to ground-station verification.",
    standard: "CCSDS 131.0-B-5 · DTN RFC 4838 · NASA-HDBK-8739.18 · ECSS-E-ST-50" },
  { code: "TACV-CR", gp: "GP-#1732", title: "Temporal Attestation Chain Video",
    desc: "GOP-level Merkle chain enabling temporal stream re-derivation. Any GOP is independently auditable without re-decoding the prior stream. temporal_root = Merkle({VFAK(GOP_0), ..., VFAK(GOP_N)}). Provides court-admissible temporal proof of video stream continuity even across orbital blackout periods.",
    standard: "SMPTE ST 2110 · ISO/IEC 13818-1 · NIST SP 800-53 AU-9" },
];

const STATS = [
  { value: "SEU-proof", label: "Single-event upset recovery — SVSS-CR per GOP boundary receipt", color: "#8B5CF6" },
  { value: "DTN-ready",  label: "Delay-tolerant sovereignty via OCVR-CR store-and-forward", color: "#EF4444" },
  { value: "FSO-tuned", label: "Laser codec adapts to atmospheric Cn² turbulence — LCVC-CR", color: "#3B82F6" },
  { value: "∞ hops",    label: "Inter-satellite relay chain — every hop receipted OCVR-CR", color: "#F59E0B" },
];

interface Props { onClose: () => void; }

export default function VcrSpaceLaserModal({ onClose }: Props) {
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
          <HeroSpaceSvg />
          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground transition-colors backdrop-blur-sm">
            <X className="w-4 h-4" />
          </button>
          <div className="relative z-10 flex flex-col items-center text-center px-6 pt-12 pb-8">
            <div className="inline-flex items-center gap-2 mb-4 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: "#8B5CF644", background: "#8B5CF60A", color: "#8B5CF6" }}>
              <Satellite className="w-3.5 h-3.5 animate-pulse" />
              Space / Laser · FAM-VCR Deployment Tier
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-3">
              <span style={{ color: "#8B5CF6" }}>Orbital</span>{" "}
              <span className="text-foreground">&</span>{" "}
              <span style={{ color: "#EF4444" }}>Laser</span>{" "}
              <span className="text-foreground">Sovereignty</span>
            </h1>
            <p className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground mb-4">
              SEU-Tolerant · FSO-Adaptive · Delay-Tolerant Codec Chain
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {["SVSS-CR · GP-#1730", "LCVC-CR · GP-#1729", "OCVR-CR · GP-#1737", "TACV-CR · GP-#1732"].map(p => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: "#8B5CF6", borderColor: "#8B5CF635", background: "#8B5CF609" }}>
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
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-violet-400 text-violet-400" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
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
                <div className="rounded-2xl border border-violet-500/20 bg-violet-500/4 p-5 space-y-3">
                  <div className="text-sm font-bold text-violet-400">The Challenge</div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">Space video encoding faces threats that don't exist on Earth: cosmic radiation causes single-event upsets mid-frame, atmospheric turbulence degrades laser link quality unpredictably, and orbital blackout periods create multi-minute gaps in relay chains. Legacy codecs have no governance receipts and no recovery model for any of these.</p>
                </div>
                <div className="rounded-2xl border border-red-500/20 bg-red-500/4 p-5 space-y-3">
                  <div className="text-sm font-bold text-red-400">The Solution</div>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">SVSS-CR detects SEUs mid-frame and issues a recovery receipt — no silent corruption. LCVC-CR adapts codec parameters to real-time FSO turbulence with a receipted profile switch. OCVR-CR relays video store-and-forward across orbital hops, each segment independently verifiable. TACV-CR ties the full temporal stream into one Merkle root.</p>
                </div>
              </div>

              {/* Orbital chain diagram */}
              <div className="rounded-xl border border-violet-500/20 bg-black/20 overflow-hidden">
                <div className="px-4 py-2 border-b border-border/20">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-violet-400">Orbital Video Governance Chain</span>
                </div>
                <div className="divide-y divide-border/15">
                  {[
                    { step: "1. Capture",   detail: "Sensor → VFAK-CR per frame",         receipt: "VFAK-CR" },
                    { step: "2. Encode",    detail: "SVSS-CR WCET-bounded on-orbit RTOS",  receipt: "SVSS-CR" },
                    { step: "3. Compress",  detail: "NVCE-CR Nucleus codebook on orbit",   receipt: "NVCE-CR" },
                    { step: "4. Laser TX",  detail: "LCVC-CR FSO-adaptive to ground/sat",  receipt: "LCVC-CR" },
                    { step: "5. Relay hop", detail: "OCVR-CR store-fwd inter-satellite",   receipt: "OCVR-CR" },
                    { step: "6. Ground rx", detail: "TACV-CR Merkle root verification",    receipt: "TACV-CR" },
                    { step: "7. Archive",   detail: "VCRSD-CR sovereign declaration root", receipt: "VCRSD-CR" },
                  ].map(r => (
                    <div key={r.step} className="grid grid-cols-12 px-4 py-2.5 items-center gap-2">
                      <span className="col-span-3 text-xs font-mono font-bold text-violet-400/70">{r.step}</span>
                      <span className="col-span-7 text-xs text-muted-foreground">{r.detail}</span>
                      <span className="col-span-2 text-right text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border text-violet-400 border-violet-500/30">{r.receipt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-4">
              {SPACE_INVENTIONS.map(inv => (
                <div key={inv.code} className="rounded-xl border border-violet-500/20 bg-violet-500/4 p-5">
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <span className="text-sm font-mono font-bold text-violet-400">{inv.code}</span>
                    <span className="text-[13px] font-mono border border-violet-500/30 rounded px-1.5 py-0.5 text-violet-400 bg-violet-500/5">{inv.gp}</span>
                    <span className="text-[11px] font-mono border border-green-500/20 rounded px-1.5 py-0.5 text-green-400 bg-green-500/5 ml-auto">SUBMITTED · 2026-08-03</span>
                  </div>
                  <div className="text-sm font-bold text-foreground mb-2">{inv.title}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{inv.desc}</p>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3 h-3 text-violet-400/60 shrink-0" />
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
