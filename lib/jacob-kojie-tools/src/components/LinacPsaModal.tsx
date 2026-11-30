// LinacPsaModal.tsx
// PSA: LINAC + Laser Governance — the cryptographic heart of medical breakthroughs
// Same technology stack as DroneSwarm: PCM^RTOS · SpiderClaw · VeriGate · FAM chains

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Zap, Waves, ShieldCheck, Activity, GitMerge, Cpu,
  Radio, Target, Eye, Lock, ArrowRight, Link2, Radiation,
} from "lucide-react";

// ── Helpers ──────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d), h2 = djb2(d + "|lc");
  return h.toString(16).padStart(8, "0") + djb2(d + "ch").toString(16).padStart(4, "0") + "…" + h2.toString(16).slice(-4);
}

function PcmRtos() {
  return (
    <span>
      PCM<sup className="font-mono text-cyan-400 text-[0.55em] tracking-wider align-super">rtos</sup>
    </span>
  );
}

// ── Hero SVG: gantry arc + laser isocenter ────────────────────────────────────

function HeroLinacSvg() {
  const [gantryAngle, setGantryAngle] = useState(0);
  const [laserPulse, setLaserPulse] = useState(false);
  const [photons, setPhotons] = useState<{ id: number; angle: number; progress: number }[]>([]);
  const photonId = useRef(0);

  useEffect(() => {
    const gantryId = setInterval(() => {
      setGantryAngle(a => (a + 0.4) % 360);
    }, 25);
    const pulseId = setInterval(() => {
      setLaserPulse(v => !v);
      const angle = Math.random() * 360;
      const id = ++photonId.current;
      setPhotons(prev => [...prev, { id, angle, progress: 0 }]);
    }, 900);
    return () => { clearInterval(gantryId); clearInterval(pulseId); };
  }, []);

  useEffect(() => {
    const animId = setInterval(() => {
      setPhotons(prev =>
        prev
          .map(p => ({ ...p, progress: p.progress + 0.06 }))
          .filter(p => p.progress < 1)
      );
    }, 30);
    return () => clearInterval(animId);
  }, []);

  const cx = 50, cy = 50, r = 38;
  const gantryRad = (gantryAngle - 90) * Math.PI / 180;
  const gantryX = cx + r * Math.cos(gantryRad);
  const gantryY = cy + r * Math.sin(gantryRad);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-25" viewBox="0 0 100 100" preserveAspectRatio="none">
        {/* Gantry rings */}
        {[38, 28, 18].map(radius => (
          <circle key={radius} cx={cx} cy={cy} r={radius} fill="none" stroke="rgb(0,229,255)" strokeWidth="0.25" opacity={0.3} />
        ))}
        {/* Gantry arm */}
        <line x1={cx} y1={cy} x2={gantryX} y2={gantryY} stroke="rgb(0,229,255)" strokeWidth="0.8" opacity="0.6" />
        <circle cx={gantryX} cy={gantryY} r="2" fill="rgb(0,229,255)" opacity="0.8" />
        {/* Laser crosshairs (4 fixed beams) */}
        {[0, 90, 180, 270].map(deg => {
          const rad = (deg - 90) * Math.PI / 180;
          return (
            <line key={deg}
              x1={cx + 32 * Math.cos(rad)} y1={cy + 32 * Math.sin(rad)}
              x2={cx + 5 * Math.cos(rad)} y2={cy + 5 * Math.sin(rad)}
              stroke="rgb(232,121,249)" strokeWidth="0.3" opacity="0.5"
            />
          );
        })}
        {/* Isocenter crosshair */}
        <line x1={cx - 5} y1={cy} x2={cx + 5} y2={cy} stroke="rgb(232,121,249)" strokeWidth="0.5" />
        <line x1={cx} y1={cy - 5} x2={cx} y2={cy + 5} stroke="rgb(232,121,249)" strokeWidth="0.5" />
        <circle cx={cx} cy={cy} r="1.5" fill="none" stroke="rgb(232,121,249)" strokeWidth="0.4" />
        <circle cx={cx} cy={cy} r="0.6" fill="rgb(232,121,249)" opacity="0.9" />
        {/* Photon bursts */}
        {photons.map(p => {
          const rad = (p.angle - 90) * Math.PI / 180;
          const dist = p.progress * 30;
          const x = cx + Math.cos(rad) * dist;
          const y = cy + Math.sin(rad) * dist;
          return (
            <circle key={p.id} cx={x} cy={y} r="0.8" fill="rgb(0,229,255)"
              opacity={Math.max(0, 0.9 - p.progress)} />
          );
        })}
        {/* Beam axis labels */}
        <text x="50" y="7" textAnchor="middle" fontSize="2.5" fill="rgb(232,121,249)" opacity="0.6">LATERAL</text>
        <text x="50" y="96" textAnchor="middle" fontSize="2.5" fill="rgb(232,121,249)" opacity="0.6">MEDIAL</text>
        <text x="4" y="51" textAnchor="middle" fontSize="2.5" fill="rgb(232,121,249)" opacity="0.6">ANT</text>
        <text x="96" y="51" textAnchor="middle" fontSize="2.5" fill="rgb(232,121,249)" opacity="0.6">POST</text>
      </svg>
      {/* Pulse rings */}
      <div className="absolute inset-0">
        {[0, 1, 2, 3].map(n => (
          <motion.div key={n} className="absolute rounded-full border border-cyan-500/20"
            style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}
            animate={{ width: ["20px", "500px"], height: ["20px", "500px"], opacity: [0.5, 0] }}
            transition={{ duration: 4, repeat: Infinity, delay: n * 1, ease: "linear" }}
          />
        ))}
      </div>
    </div>
  );
}

// ── Inventions data ───────────────────────────────────────────────────────────

const LINAC_INVENTIONS = [
  {
    id: "GP-#1171", code: "LCBC", family: "FAM-LCC",
    title: "LINAC Beam Control Communications",
    standard: "IEC 60601-2-1 §201.14 · AAPM TG-51",
    desc: "Beam-enable command sealed with PCM^RTOS before it reaches the MLC controller. Every beam-on decision is cryptographically receipted — unauthorized delivery cannot be hidden from the audit chain.",
    ext: "Extends SpiderClaw C2P-CR (GP-#138) into clinical delivery",
    color: "text-cyan-400", border: "border-cyan-500/30", bg: "bg-cyan-500/6",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    id: "GP-#1172", code: "LCDI", family: "FAM-LCC",
    title: "LINAC Dosimetry Integrity Receipt",
    standard: "IAEA TRS-398 · NIST Traceability",
    desc: "Monitor unit (MU) delivered is sealed as a PCM receipt per pulse epoch — dose rate, gantry angle, energy, and MLC state folded into a single BPG-CR hash. Overdose detection is not a report; it is a cryptographic proof.",
    ext: "Bridges BPG-CR dose chain with AAPM TG-51 calibration record",
    color: "text-amber-400", border: "border-amber-500/30", bg: "bg-amber-500/6",
    icon: <Target className="w-5 h-5" />,
  },
  {
    id: "GP-#1173", code: "LCIL", family: "FAM-LCC",
    title: "LINAC Interlock Governance Layer",
    standard: "IEC 60601-2-1 · FDA 21 CFR Part 11",
    desc: "Hardware interlock state machine receipted at every safety transition. No interlock bypass can be silently applied — each bypass event generates a PCM-sealed interlock override receipt that cannot be removed from the audit trail.",
    ext: "Extends SpiderClaw ZTA-SR zero-trust gate into hardware interlocks",
    color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/6",
    icon: <Lock className="w-5 h-5" />,
  },
  {
    id: "GP-#1174", code: "LCSF", family: "FAM-LCC",
    title: "LINAC Safety-Critical Software Receipt",
    standard: "IEC 62304 Class C · FDA 510(k)",
    desc: "Treatment control system (TCS) software version sealed at boot — every software update generates a new chain epoch. No silent rollback, no unverified version running treatment delivery.",
    ext: "Bridges IEC 62304 software lifecycle to VeriGate frame chain",
    color: "text-sky-400", border: "border-sky-500/30", bg: "bg-sky-500/6",
    icon: <Cpu className="w-5 h-5" />,
  },
  {
    id: "GP-#509", code: "PHE-CR", family: "FAM-PH",
    title: "Photonic Eigenspace Governance",
    standard: "GP-#509 · FAM-PH · ISO/IEC 11146",
    desc: "Laser alignment eigenvector IS the PCM receipt. The beam axis deviation triggers instant tamper flag — geometric drift is not a maintenance event, it is a cryptographic breach. The laser becomes its own chain anchor.",
    ext: "FAM-PH photonic governance chain — first laser-as-receipt invention",
    color: "text-fuchsia-400", border: "border-fuchsia-500/30", bg: "bg-fuchsia-500/6",
    icon: <Waves className="w-5 h-5" />,
  },
  {
    id: "GP-#513", code: "CCS-CR", family: "FAM-PH",
    title: "Causal Constellation Chain",
    standard: "GP-#513 · FAM-PH · AAPM TG-142",
    desc: "Laser-to-isocenter path is a causal chain of sealed receipts — any geometric deviation breaks the orbital mechanics proof. The 3D spatial relationship between lasers and beam isocenter is mathematically attested every session.",
    ext: "Bridges photonic eigenspace to isocenter calibration record",
    color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/6",
    icon: <Radio className="w-5 h-5" />,
  },
  {
    id: "GP-#515", code: "OCA-CR", family: "FAM-PH",
    title: "Optical Channel Attestation",
    standard: "GP-#515 · FAM-PH · IEC 60825-1",
    desc: "Laser SNR and beam quality metrics folded directly into the PCM receipt — channel health IS the attestation. A degraded laser does not just fail QA; it breaks the chain, triggering automatic governance escalation.",
    ext: "Laser health closes the optical sovereignty loop",
    color: "text-purple-400", border: "border-purple-500/30", bg: "bg-purple-500/6",
    icon: <Eye className="w-5 h-5" />,
  },
  {
    id: "GP-#1177", code: "LCQV", family: "FAM-LCC",
    title: "LINAC QA Verification Receipt",
    standard: "AAPM TG-142 · TG-51 · IAEA TRS-398",
    desc: "Daily, monthly, and annual QA results sealed into a PCM receipt chain — machine output, flatness, symmetry, and penumbra all chain-evidenced. No QA result can be back-dated or altered after the beam session.",
    ext: "Closes AAPM TG-142 periodic QA into governance chain",
    color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/6",
    icon: <ShieldCheck className="w-5 h-5" />,
  },
  {
    id: "GP-#1178", code: "LCSD-CR", family: "FAM-LCC",
    title: "LINAC Chain Sovereign Domain Receipt",
    standard: "FAM-LCC · IEC 60601-2-1 · AAPM TG-263",
    desc: "Bridges all FAM-LCC receipts (LCBC + LCDI + LCIL + LCSF + LCPF + LCQV + LCMT) and FAM-PH laser receipts (PHE-CR + CCS-CR + OCA-CR) into one sovereign domain receipt per epoch. bridgeHash = sha256(lcRoot ∥ phRoot ∥ wearEpoch). One audit root covers beam, laser, imaging, and interlock.",
    ext: "Full LINAC chain fusion — the sovereign delivery proof",
    color: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/6",
    icon: <GitMerge className="w-5 h-5" />,
  },
];

// ── Compliance ticker ─────────────────────────────────────────────────────────

const TICKER_ITEMS = [
  { std: "IEC 60601-2-1", receipt: "LCBC-CR", color: "text-cyan-400" },
  { std: "AAPM TG-51 Dosimetry", receipt: "BPG-CR", color: "text-amber-400" },
  { std: "IAEA TRS-398", receipt: "LCDI-CR", color: "text-amber-400" },
  { std: "ISO/IEC 11146 Laser", receipt: "PHE-CR", color: "text-fuchsia-400" },
  { std: "AAPM TG-142 QA", receipt: "LCQV-CR", color: "text-emerald-400" },
  { std: "IEC 62304 Software", receipt: "LCSF-CR", color: "text-sky-400" },
  { std: "FDA 510(k) Clearance", receipt: "LCSF-CR", color: "text-sky-400" },
  { std: "ICRU 83 IMRT", receipt: "DVM-CR", color: "text-amber-400" },
  { std: "IEC 60825-1 Laser Safety", receipt: "OCA-CR", color: "text-purple-400" },
  { std: "NIST Dosimetry Trace", receipt: "LCDI-CR", color: "text-amber-400" },
  { std: "NIST SP 800-207 ZTA", receipt: "LCIL-CR", color: "text-red-400" },
  { std: "FDA 21 CFR Part 11", receipt: "LCIL-CR", color: "text-red-400" },
];

function ComplianceTicker() {
  const all = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-2.5 relative flex-shrink-0">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 35, repeat: Infinity, ease: "linear" }}>
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[12px] uppercase tracking-widest ${item.color}`}>{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[12px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Live pulse feed ───────────────────────────────────────────────────────────

const BEAM_ENERGIES = ["6 MV", "10 MV", "15 MV", "6 MV FFF", "10 MV FFF"];

function LivePulseMini() {
  const [pulses, setPulses] = useState<{ id: number; energy: string; mu: number; hash: string; ts: number }[]>([]);
  const counter = useRef(0);

  useEffect(() => {
    const id = setInterval(() => {
      const n = ++counter.current;
      const h = djb2(`lc-pulse-${n}`);
      const h2 = djb2(`lc-pulse-${n}|b`);
      setPulses(prev => [{
        id: n,
        energy: BEAM_ENERGIES[djb2(`en-${n}`) % BEAM_ENERGIES.length],
        mu: Math.round(10 + (djb2(`mu-${n}`) % 300) / 10),
        hash: mockTag(`BPG-${n}`),
        ts: Date.now(),
      }, ...prev].slice(0, 5));
    }, 2000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-black/30 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/25 bg-cyan-500/5">
        <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
        <span className="text-[11px] font-mono font-bold text-cyan-400 uppercase tracking-widest">BPG-CR Receipt Chain · Live</span>
        <span className="ml-auto text-[10px] font-mono text-muted-foreground/50">browser-simulated</span>
      </div>
      <div className="divide-y divide-border/20">
        <AnimatePresence initial={false}>
          {pulses.map(p => (
            <motion.div key={p.id}
              initial={{ opacity: 0, y: -10, backgroundColor: "rgba(0,229,255,0.1)" }}
              animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-4 gap-0 px-4 py-2 items-center"
            >
              <span className="text-xs font-mono font-bold text-cyan-400">{p.energy}</span>
              <span className="text-xs font-mono text-foreground/70">{p.mu} MU</span>
              <code className="text-[10px] font-mono text-foreground/35 truncate">{p.hash}</code>
              <span className="text-right">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border border-emerald-500/40 text-emerald-400 bg-emerald-500/8">SEALED</span>
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
        {pulses.length === 0 && (
          <div className="px-4 py-3 text-[11px] font-mono text-muted-foreground/40">Awaiting first pulse…</div>
        )}
      </div>
    </div>
  );
}

// ── Main PSA Modal ────────────────────────────────────────────────────────────

interface LinacPsaModalProps {
  onClose: () => void;
}

export default function LinacPsaModal({ onClose }: LinacPsaModalProps) {
  const [tab, setTab] = useState<"mission" | "inventions" | "standards">("mission");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-background/95 backdrop-blur-xl" onClick={onClose} />

      {/* Modal content */}
      <motion.div
        className="relative z-10 flex flex-col w-full h-full overflow-hidden"
        initial={{ scale: 0.97, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 20 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* ── Hero ────────────────────────────────────────────────────────────── */}
        <div className="relative flex-shrink-0 overflow-hidden" style={{ minHeight: 340 }}>
          <HeroLinacSvg />

          {/* Close button */}
          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors backdrop-blur-sm"
          >
            <X className="w-4 h-4" />
          </button>

          {/* PSA badge */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 pt-14 pb-10">
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="inline-flex items-center gap-2 mb-4 rounded-full border border-fuchsia-500/40 bg-fuchsia-500/8 px-4 py-1.5 text-[11px] font-mono font-bold text-fuchsia-400 uppercase tracking-widest"
            >
              <Radiation className="w-3.5 h-3.5 animate-pulse" />
              Public Service Announcement · Guardian Posse™
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="text-4xl sm:text-6xl font-black tracking-tight leading-tight mb-4"
            >
              Every{" "}
              <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(90deg, #00E5FF, #E879F9)" }}>
                Photon
              </span>{" "}
              Sealed.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-3"
            >
              The LINAC is the heart of radiation therapy. Every dose, every laser alignment, every beam-enable
              command — cryptographically receipted by <PcmRtos />, SpiderClaw, and FAM-PH photonics chains.
              This is where Guardian Posse™ meets the medical breakthrough mission.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.26 }}
              className="flex flex-wrap items-center justify-center gap-2"
            >
              {["FAM-LCC · 8 Inventions", "FAM-PH · Laser Governance", "SpiderClaw Network Gate", "BPG-CR Per Pulse", "IEC 60601-2-1", "AAPM TG-51 · IAEA TRS-398"].map(label => (
                <span key={label}
                  className="inline-flex items-center gap-1.5 border border-cyan-500/30 rounded-full px-3 py-1 text-[11px] font-mono text-cyan-400 bg-cyan-500/6"
                >
                  <ShieldCheck className="w-3 h-3" />{label}
                </span>
              ))}
            </motion.div>
          </div>
        </div>

        {/* ── Ticker ──────────────────────────────────────────────────────────── */}
        <ComplianceTicker />

        {/* ── Tabs + body ─────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto">
          {/* Tab bar */}
          <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-sm border-b border-border/30 flex items-center gap-0 px-4">
            {(["mission", "inventions", "standards"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${
                  tab === t
                    ? "border-cyan-400 text-cyan-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t === "mission" ? "Mission" : t === "inventions" ? "9 Inventions" : "Standards"}
              </button>
            ))}
          </div>

          {/* ── MISSION TAB ─────────────────────────────────────────────────── */}
          {tab === "mission" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
              {/* Impact stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { value: "18M+", label: "Cancer patients/year receive radiation therapy globally", color: "#00E5FF" },
                  { value: "9 chains", label: "FAM-LCC + FAM-PH inventions covering beam · laser · interlock · imaging", color: "#E879F9" },
                  { value: "< 0.5 mm", label: "Isocenter accuracy — every laser crosshair receipted by OCA-CR", color: "#00C8A0" },
                  { value: "100%", label: "Audit coverage — every MU sealed, no silent overdoses", color: "#F59E0B" },
                ].map(s => (
                  <div key={s.value} className="rounded-xl border border-border/30 bg-card/30 p-4 text-center">
                    <div className="text-3xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[11px] text-muted-foreground leading-snug">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Why LINAC is the root */}
              <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/4 p-6">
                <div className="flex items-center gap-2 mb-3">
                  <Radiation className="w-5 h-5 text-cyan-400" />
                  <h2 className="text-base font-bold text-cyan-400">Why LINAC is the root of the mission</h2>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                  A linear accelerator delivers the most common form of curative cancer treatment. It fires photon
                  beams with sub-millimeter precision to destroy tumors while sparing healthy tissue. But today, the
                  governance layer is reports and signatures — not cryptographic proof. A dose can be administered
                  incorrectly and the audit trail can be edited.
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                  Guardian Posse™ changes the root. Every beam-enable command sealed by <strong className="text-foreground/80">LCBC-CR</strong> before
                  it reaches the MLC. Every monitor unit sealed by <strong className="text-foreground/80">BPG-CR</strong> as it is delivered.
                  Every laser alignment sealed by <strong className="text-foreground/80">PHE-CR</strong> as the isocenter is set. Every image
                  verified by <strong className="text-foreground/80">IQA-CR</strong> before patient positioning is approved. The chain is not a
                  wrapper on the workflow — it IS the workflow.
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  This is the medical breakthrough at the root level: the first LINAC governance chain where the
                  physics IS the receipt. Dose errors, laser drift, unauthorized software updates — all become
                  cryptographically impossible to hide.
                </p>
              </div>

              {/* Technology stack */}
              <div>
                <h2 className="text-sm font-bold font-mono uppercase tracking-widest text-foreground/50 mb-4">
                  Same Technology Stack as Drone Swarm — Applied to Radiation Therapy
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    {
                      title: "PCM^RTOS Compression",
                      icon: <Cpu className="w-5 h-5" />,
                      color: "#00E5FF",
                      desc: "Guardian Posse Nucleus PCM codec compresses beam telemetry in real-time. The same RTOS-grade compression proving CNSA 2.0 compliance on satellites and drones now seals every photon pulse.",
                    },
                    {
                      title: "SpiderClaw Network Gate",
                      icon: <ShieldCheck className="w-5 h-5" />,
                      color: "#00C8A0",
                      desc: "The treatment control system (TCS) network monitored by SpiderClaw C2P-CR and ZTA-SR — the same chain protecting military C2 networks now governs beam-enable authority at the LINAC.",
                    },
                    {
                      title: "VeriGate Imaging Chain",
                      icon: <Eye className="w-5 h-5" />,
                      color: "#E879F9",
                      desc: "Portal images and CBCT scans sealed by IQA-CR before patient positioning is approved — the same frame-integrity chain proving video chain of custody in legal AI now seals medical imaging.",
                    },
                  ].map(t => (
                    <div key={t.title} className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3"
                      style={{ borderColor: `${t.color}22` }}>
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center"
                        style={{ background: `${t.color}14`, color: t.color }}>
                        {t.icon}
                      </div>
                      <div className="text-sm font-bold" style={{ color: t.color }}>{t.title}</div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{t.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live pulse demo */}
              <div>
                <h2 className="text-sm font-bold font-mono uppercase tracking-widest text-foreground/50 mb-3">
                  Live Beam Pulse Receipt Feed
                </h2>
                <LivePulseMini />
              </div>

              {/* Chain bridge */}
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/4 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <GitMerge className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-bold text-indigo-400">LCSD-CR · Sovereign Domain Bridge</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-[12px] font-mono text-muted-foreground/70 mb-3">
                  <span className="text-cyan-400">LCBC</span>
                  <span>+</span>
                  <span className="text-amber-400">LCDI</span>
                  <span>+</span>
                  <span className="text-red-400">LCIL</span>
                  <span>+</span>
                  <span className="text-fuchsia-400">PHE-CR</span>
                  <span>+</span>
                  <span className="text-violet-400">CCS-CR</span>
                  <span>+</span>
                  <span className="text-purple-400">OCA-CR</span>
                  <span>+</span>
                  <span className="text-emerald-400">LCQV</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-indigo-400 font-bold">LCSD-CR</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  bridgeHash = sha256(lcbcRoot ∥ lcdiRoot ∥ lcilRoot ∥ pheRoot ∥ ccsRoot ∥ ocaRoot ∥ lcqvRoot ∥ wearEpoch).
                  One cryptographic root for the complete LINAC session — beam delivery, laser alignment, interlock state,
                  and imaging — per wear epoch. This is the sovereign domain receipt for radiation therapy governance.
                </p>
              </div>
            </div>
          )}

          {/* ── INVENTIONS TAB ──────────────────────────────────────────────── */}
          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-3">
                  <Zap className="w-3.5 h-3.5" />FAM-LCC + FAM-PH — 9 LINAC &amp; Laser Governance Inventions
                </div>
                <h2 className="text-2xl font-bold">
                  <PcmRtos /> LINAC + Laser Chain Inventions
                </h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-xl mx-auto">
                  GP-#1171–#1178 (FAM-LCC) + GP-#509 · GP-#513 · GP-#515 (FAM-PH)
                </p>
              </div>
              <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                variants={{ show: { transition: { staggerChildren: 0.06 } } }}
                initial="hidden"
                animate="show"
              >
                {LINAC_INVENTIONS.map(inv => (
                  <motion.div
                    key={inv.id}
                    variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } }}
                    className={`rounded-2xl border p-5 space-y-3 hover:bg-muted/8 transition-colors ${inv.border} ${inv.bg}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                      <div className="flex flex-col items-end gap-1">
                        <span className={`text-[12px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.id}</span>
                        <span className="text-[11px] font-mono text-muted-foreground/50">{inv.family}</span>
                      </div>
                    </div>
                    <div>
                      <span className={`text-[12px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                      <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                      <p className="text-[11px] font-mono text-muted-foreground/60 mt-1">{inv.standard}</p>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
                    <p className={`text-[11px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
                  </motion.div>
                ))}
              </motion.div>
            </div>
          )}

          {/* ── STANDARDS TAB ───────────────────────────────────────────────── */}
          {tab === "standards" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-bold">Regulatory &amp; Standards Mapping</h2>
                <p className="text-sm text-muted-foreground mt-2">Every standard receipted — not reported.</p>
              </div>
              <div className="rounded-xl border border-border/40 overflow-hidden">
                <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[11px] font-mono uppercase tracking-widest text-muted-foreground/60">
                  <span className="col-span-4">Standard</span>
                  <span className="col-span-4">Clause / Requirement</span>
                  <span className="col-span-2">Receipt</span>
                  <span className="col-span-2 text-right">Patent</span>
                </div>
                {[
                  { std: "IEC 60601-2-1", clause: "Beam-enable command authority §201.14", receipt: "LCBC-CR", id: "GP-#1171", color: "text-cyan-400" },
                  { std: "AAPM TG-51", clause: "Absorbed dose calibration reference", receipt: "LCDI-CR", id: "GP-#1172", color: "text-amber-400" },
                  { std: "IAEA TRS-398", clause: "Reference dosimetry for photon beams", receipt: "LCDI-CR", id: "GP-#1172", color: "text-amber-400" },
                  { std: "IEC 62304 Class C", clause: "Safety-critical software lifecycle", receipt: "LCSF-CR", id: "GP-#1174", color: "text-sky-400" },
                  { std: "FDA 21 CFR Part 11", clause: "Electronic records — interlock events", receipt: "LCIL-CR", id: "GP-#1173", color: "text-red-400" },
                  { std: "FDA 510(k)", clause: "Medical device software clearance", receipt: "LCSF-CR", id: "GP-#1174", color: "text-sky-400" },
                  { std: "ISO/IEC 11146", clause: "Laser beam quality measurement", receipt: "PHE-CR", id: "GP-#509", color: "text-fuchsia-400" },
                  { std: "IEC 60825-1", clause: "Laser safety — optical channel integrity", receipt: "OCA-CR", id: "GP-#515", color: "text-purple-400" },
                  { std: "AAPM TG-142", clause: "QA for medical linear accelerators", receipt: "LCQV-CR", id: "GP-#1177", color: "text-emerald-400" },
                  { std: "ICRU 83", clause: "IMRT dose prescription & reporting", receipt: "DVM-CR", id: "GP-#1172", color: "text-amber-400" },
                  { std: "NIST Traceability", clause: "Primary dosimetry standard chain", receipt: "LCDI-CR", id: "GP-#1172", color: "text-amber-400" },
                  { std: "NIST SP 800-207", clause: "Zero trust — TCS session receipts", receipt: "ZTA-SR", id: "GP-#140", color: "text-emerald-400" },
                  { std: "AAPM TG-263", clause: "Standardized nomenclature — DVH chain", receipt: "DVM-CR", id: "GP-#1172", color: "text-amber-400" },
                  { std: "FAM-LCC · FAM-PH", clause: "Sovereign domain bridge — all chains fused", receipt: "LCSD-CR", id: "GP-#1178", color: "text-indigo-400" },
                ].map((r, i) => (
                  <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[12px] border-b border-border/20 last:border-0 ${i % 2 === 0 ? "bg-muted/3" : ""}`}>
                    <span className="col-span-4 font-mono text-foreground/70">{r.std}</span>
                    <span className="col-span-4 text-muted-foreground">{r.clause}</span>
                    <span className={`col-span-2 font-mono font-bold ${r.color}`}>{r.receipt}</span>
                    <span className={`col-span-2 text-right font-mono ${r.color}`}>{r.id}</span>
                  </div>
                ))}
              </div>

              {/* Honesty note */}
              <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
                <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <span className="font-semibold text-foreground/70">Honesty tier. </span>
                  Live pulse feed is browser-simulated — no real LINAC telemetry flows through this page.
                  FAM-LCC inventions GP-#1171–#1178 are in <span className="font-mono text-cyan-400">submitted</span> stage.
                  FAM-PH PHE-CR / CCS-CR / OCA-CR are in <span className="font-mono text-fuchsia-400">submitted</span> stage.
                  Production deployment requires server-side Nucleus integration with the LINAC TCS data pipeline.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Footer CTA ──────────────────────────────────────────────────────── */}
        <div className="flex-shrink-0 border-t border-border/30 bg-background/95 backdrop-blur-sm px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-xs font-mono text-muted-foreground/60">
              FAM-LCC GP-#1171–#1178 · FAM-PH GP-#509 · GP-#513 · GP-#515 · <span className="text-cyan-400">submitted</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border/40 text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors"
            >
              Close
            </button>
            <button onClick={onClose}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold text-[#07192c] transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
            >
              <Link2 className="w-4 h-4" />
              Connect Your LINAC
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
