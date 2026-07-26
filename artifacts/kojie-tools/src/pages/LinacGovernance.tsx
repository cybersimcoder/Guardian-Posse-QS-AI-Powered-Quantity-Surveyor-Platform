import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Radio, ShieldCheck, Activity, Eye, Link2, X, GitMerge,
  Lock, Waves, Scan, BarChart3, Target, Cpu, ArrowRight,
  CheckCircle2, AlertCircle, Fingerprint, Network, Layers, Radiation,
} from "lucide-react";
import LinacPsaModal from "../components/LinacPsaModal";

// ─── Types ────────────────────────────────────────────────────────────────────

interface PulseRecord {
  id: string;
  mu: number;
  energy: string;
  gantry: number;
  rate: number;
  hash: string;
  ts: string;
  status: "verified" | "sealed";
}

interface ChainEntry {
  id: string;
  acronym: string;
  name: string;
  color: string;
  desc: string;
  standard: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BEAM_ENERGIES = ["6 MV", "10 MV", "15 MV", "6 MV FFF", "10 MV FFF"];

const ZC_CHAINS: ChainEntry[] = [
  { id: "c2p", acronym: "C2P-CR", name: "Command & Control Provenance", color: "#00E5FF", desc: "Every beam-enable command sealed before it reaches the MLC controller. No unauthorized treatment delivery.", standard: "IEC 60601-2-1 §201.14" },
  { id: "zta", acronym: "ZTA-SR", name: "Zero Trust Architecture", color: "#00C8A0", desc: "Continuous identity verification on the treatment control network — every TCS session receipted.", standard: "NIST SP 800-207" },
  { id: "gpc", acronym: "GPC-CR", name: "Guardian Posse Compliance", color: "#00C8A0", desc: "Cross-chain spine bridging SpiderClaw + VeriGate + LINAC dosimetry governance into one unified receipt.", standard: "FAM-ZC · FAM-PH" },
];

const LASER_CHAINS: ChainEntry[] = [
  { id: "phe", acronym: "PHE-CR", name: "Photonic Eigenspace Governance", color: "#E879F9", desc: "Laser alignment eigenvector IS the PCM receipt — beam axis deviation triggers instant tamper flag.", standard: "GP-#509 · FAM-PH" },
  { id: "ccs", acronym: "CCS-CR", name: "Causal Constellation Chain", color: "#E879F9", desc: "Laser-to-isocenter path is a causal chain — any geometric deviation breaks the orbital mechanics proof.", standard: "GP-#513 · FAM-PH" },
  { id: "oca", acronym: "OCA-CR", name: "Optical Channel Attestation", color: "#A78BFA", desc: "Laser SNR and beam quality folded directly into the PCM receipt — channel health IS the attestation.", standard: "GP-#515 · FAM-PH" },
];

const PCM_CHAINS: ChainEntry[] = [
  { id: "bpg", acronym: "BPG-CR", name: "Beam Pulse Governance", color: "#F59E0B", desc: "Every monitor unit delivered stamped with a PCM receipt: MU, dose rate, gantry angle, energy, MLC state.", standard: "AAPM TG-51 · IAEA TRS-398" },
  { id: "dvm", acronym: "DVM-CR", name: "Dose-Volume Monitor Receipt", color: "#F59E0B", desc: "DVH calculated per fraction — each histogram sealed into the chain. Overdose detection is cryptographically provable.", standard: "ICRU 83 · AAPM TG-263" },
  { id: "iqa", acronym: "IQA-CR", name: "Image Quality Attestation", color: "#00E5FF", desc: "Portal image and CBCT acquisition quality sealed before image is used for treatment positioning. No unverified images enter the delivery pathway.", standard: "IEC 62304 · FDA 510(k)" },
];

const STANDARDS = [
  { label: "IEC 60601-2-1", desc: "LINAC safety — beam-on command authority" },
  { label: "AAPM TG-51", desc: "Absorbed dose calibration protocol" },
  { label: "IAEA TRS-398", desc: "Reference dosimetry for photon beams" },
  { label: "IEC 62304", desc: "Medical device software lifecycle" },
  { label: "ICRU 83", desc: "Intensity-modulated radiation therapy" },
  { label: "NIST Traceability", desc: "Primary dosimetry standard chain" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

let _pulseCounter = 0;

function fakeHash() {
  return Array.from({ length: 12 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join("");
}

function fakePulse(): PulseRecord {
  const now = new Date();
  return {
    id: `p-${++_pulseCounter}`,
    mu: parseFloat((Math.random() * 30 + 10).toFixed(1)),
    energy: BEAM_ENERGIES[Math.floor(Math.random() * BEAM_ENERGIES.length)],
    gantry: Math.floor(Math.random() * 360),
    rate: [300, 400, 600, 1400][Math.floor(Math.random() * 4)],
    hash: fakeHash(),
    ts: `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}:${now.getSeconds().toString().padStart(2, "0")}.${Math.floor(Math.random() * 999).toString().padStart(3, "0")}`,
    status: Math.random() > 0.05 ? "verified" : "sealed",
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ChainRow({ c, delay = 0 }: { c: ChainEntry; delay?: number }) {
  const [tag, setTag] = useState(fakeHash());
  useEffect(() => {
    const t = setInterval(() => setTag(fakeHash()), 8000 + Math.random() * 4000);
    return () => clearInterval(t);
  }, []);
  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="flex items-center gap-3 px-4 py-3 border-b border-border/25 last:border-0"
    >
      <span className="h-2 w-2 shrink-0 rounded-full animate-pulse" style={{ background: c.color, boxShadow: `0 0 6px ${c.color}` }} />
      <code className="text-[10px] font-mono font-bold w-16 shrink-0" style={{ color: c.color }}>{c.acronym}</code>
      <span className="text-sm text-foreground/80 flex-1 min-w-0 truncate">{c.name}</span>
      <code className="text-[9px] font-mono text-foreground/35 w-24 text-right shrink-0">{tag}</code>
      <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full border shrink-0" style={{ color: c.color, borderColor: `${c.color}40` }}>ACTIVE</span>
    </motion.div>
  );
}

// ─── HD Imagery Telemetry Modal ────────────────────────────────────────────────

function BeamProfileSvg() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-full">
      <defs>
        <linearGradient id="beam-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#00C8A0" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <rect width="200" height="120" fill="#07192c" />
      {/* Axis lines */}
      <line x1="10" y1="100" x2="190" y2="100" stroke="#ffffff20" strokeWidth="0.5" />
      <line x1="10" y1="10" x2="10" y2="100" stroke="#ffffff20" strokeWidth="0.5" />
      {/* 50% reference */}
      <line x1="10" y1="55" x2="190" y2="55" stroke="#F59E0B40" strokeWidth="0.5" strokeDasharray="4 3" />
      <text x="13" y="53" fill="#F59E0B80" fontSize="5">50%</text>
      {/* 80% reference */}
      <line x1="10" y1="28" x2="190" y2="28" stroke="#F59E0B30" strokeWidth="0.5" strokeDasharray="4 3" />
      <text x="13" y="26" fill="#F59E0B60" fontSize="5">80%</text>
      {/* Beam profile curve */}
      <path
        d="M 10,99 L 40,98 L 55,95 L 68,80 L 78,30 L 85,14 L 90,11 L 100,10 L 110,11 L 115,14 L 122,30 L 132,80 L 145,95 L 158,98 L 190,99"
        fill="url(#beam-grad)"
        fillOpacity="0.3"
        stroke="#00E5FF"
        strokeWidth="1.5"
      />
      {/* Penumbra markers */}
      <circle cx="78" cy="30" r="2" fill="#F59E0B" />
      <circle cx="122" cy="30" r="2" fill="#F59E0B" />
      <text x="70" y="25" fill="#F59E0B" fontSize="4.5">80%</text>
      <text x="118" y="25" fill="#F59E0B" fontSize="4.5">80%</text>
      {/* Field width label */}
      <line x1="68" y1="107" x2="132" y2="107" stroke="#00C8A080" strokeWidth="0.8" />
      <text x="85" y="115" fill="#00C8A0" fontSize="5">10×10 cm field</text>
      {/* Labels */}
      <text x="80" y="7" fill="#ffffff60" fontSize="5">Crossplane Profile · 6 MV · d=5cm</text>
    </svg>
  );
}

function FluenceMapSvg() {
  const grid = Array.from({ length: 10 }, (_, row) =>
    Array.from({ length: 10 }, (_, col) => {
      const cx = (col - 4.5) / 4.5;
      const cy = (row - 4.5) / 4.5;
      const d = Math.sqrt(cx * cx + cy * cy);
      return Math.max(0, 1 - d * 0.85 + (Math.random() - 0.5) * 0.08);
    })
  );
  const colors = ["#050a14", "#0a1628", "#0d2040", "#0e3060", "#0a4080", "#0050a0", "#0070c0", "#00a8d8", "#00C8A0", "#00E5FF"];
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <rect width="100" height="100" fill="#07192c" />
      {grid.map((row, ri) =>
        row.map((val, ci) => {
          const idx = Math.min(9, Math.floor(val * 10));
          return (
            <rect
              key={`${ri}-${ci}`}
              x={ci * 10} y={ri * 10}
              width={10} height={10}
              fill={colors[idx]}
              opacity={0.85 + val * 0.15}
            />
          );
        })
      )}
      {/* Isodose contours (simplified ellipses) */}
      <ellipse cx="50" cy="50" rx="12" ry="12" fill="none" stroke="#00E5FF" strokeWidth="0.6" strokeDasharray="2 1" opacity="0.6" />
      <ellipse cx="50" cy="50" rx="22" ry="22" fill="none" stroke="#00C8A0" strokeWidth="0.5" strokeDasharray="2 1" opacity="0.5" />
      <ellipse cx="50" cy="50" rx="35" ry="35" fill="none" stroke="#F59E0B" strokeWidth="0.5" strokeDasharray="2 1" opacity="0.4" />
      <text x="50" y="5" textAnchor="middle" fill="#ffffff50" fontSize="4">Fluence Map · IMRT · 7-field</text>
      <text x="3" y="98" fill="#00E5FF80" fontSize="3.5">95% isodose</text>
    </svg>
  );
}

function DoseMapSvg() {
  return (
    <svg viewBox="0 0 200 160" className="w-full h-full">
      <defs>
        <radialGradient id="dose-grad" cx="50%" cy="50%">
          <stop offset="0%" stopColor="#FF4444" stopOpacity="0.9" />
          <stop offset="30%" stopColor="#FF8800" stopOpacity="0.8" />
          <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.6" />
          <stop offset="85%" stopColor="#00C8A0" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#07192c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="160" fill="#07192c" />
      {/* Patient outline (simplified ellipse) */}
      <ellipse cx="100" cy="80" rx="75" ry="60" fill="none" stroke="#ffffff15" strokeWidth="1" />
      {/* Dose wash */}
      <ellipse cx="100" cy="80" rx="35" ry="30" fill="url(#dose-grad)" />
      {/* Target (GTV) */}
      <ellipse cx="100" cy="80" rx="12" ry="10" fill="none" stroke="#FF4444" strokeWidth="1" strokeDasharray="3 2" />
      {/* Isodose lines */}
      <ellipse cx="100" cy="80" rx="20" ry="17" fill="none" stroke="#FF8800" strokeWidth="0.7" strokeDasharray="2 2" opacity="0.7" />
      <ellipse cx="100" cy="80" rx="32" ry="27" fill="none" stroke="#F59E0B" strokeWidth="0.6" strokeDasharray="3 2" opacity="0.6" />
      <ellipse cx="100" cy="80" rx="48" ry="40" fill="none" stroke="#00C8A0" strokeWidth="0.5" strokeDasharray="3 3" opacity="0.4" />
      {/* Beam arrows */}
      {[0, 51, 103, 154, 206, 257, 309].map((deg, i) => {
        const rad = (deg - 90) * Math.PI / 180;
        const x1 = 100 + 80 * Math.cos(rad);
        const y1 = 80 + 65 * Math.sin(rad);
        const x2 = 100 + 55 * Math.cos(rad);
        const y2 = 80 + 45 * Math.sin(rad);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#00E5FF" strokeWidth="0.8" strokeOpacity="0.4" markerEnd="url(#arr)" />;
      })}
      {/* Colorbar */}
      <defs>
        <linearGradient id="cb" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF4444" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#00C8A0" />
        </linearGradient>
      </defs>
      <rect x="182" y="30" width="8" height="100" fill="url(#cb)" rx="2" />
      <text x="181" y="27" fill="#ffffff60" fontSize="4" textAnchor="end">100%</text>
      <text x="181" y="133" fill="#ffffff60" fontSize="4" textAnchor="end">0%</text>
      <text x="100" y="8" textAnchor="middle" fill="#ffffff50" fontSize="4.5">3D Dose Distribution · Axial · Fx 1/30</text>
      {/* GTV label */}
      <text x="100" y="76" textAnchor="middle" fill="#FF4444" fontSize="4" fontWeight="bold">GTV</text>
    </svg>
  );
}

function HdImageryModal({ onClose }: { onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<"profile" | "fluence" | "dose" | "chain">("profile");

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  const tabs = [
    { id: "profile" as const, label: "Beam Profile", icon: Waves },
    { id: "fluence" as const, label: "Fluence Map", icon: Layers },
    { id: "dose" as const, label: "3D Dose Map", icon: Target },
    { id: "chain" as const, label: "IQA Receipt", icon: Fingerprint },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="relative z-10 w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-cyan-400/20 bg-[#07192c] shadow-[0_40px_120px_-20px_rgba(0,229,255,0.2)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-border/40">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-cyan-400">
                IQA-CR · GP · HD IMAGERY TELEMETRY
              </span>
            </div>
            <h2 className="text-xl font-bold text-foreground">High-Definition Beam Imagery</h2>
            <p className="text-xs text-foreground/55 mt-0.5">Every image sealed by IQA-CR before entering the delivery pathway</p>
          </div>
          <button onClick={onClose} className="shrink-0 rounded-lg border border-border/50 p-2 text-foreground/50 hover:text-foreground transition-all">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-6 pt-4">
          {tabs.map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                  activeTab === t.id
                    ? "bg-cyan-400/15 text-cyan-400 border border-cyan-400/30"
                    : "text-foreground/45 hover:text-foreground/70 border border-transparent"
                }`}
              >
                <Icon className="h-3 w-3" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="px-6 py-5 space-y-5">
          <AnimatePresence mode="wait">
            {activeTab === "profile" && (
              <motion.div key="profile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="rounded-xl border border-cyan-400/15 bg-black/30 overflow-hidden" style={{ height: 240 }}>
                  <BeamProfileSvg />
                </div>
                <div className="grid grid-cols-3 gap-3 mt-4">
                  {[
                    { label: "Field Size", value: "10 × 10 cm", color: "#00E5FF" },
                    { label: "Flatness", value: "1.2%", color: "#00C8A0" },
                    { label: "Symmetry", value: "0.8%", color: "#00C8A0" },
                    { label: "Penumbra", value: "3.4 mm", color: "#F59E0B" },
                    { label: "Energy", value: "6 MV", color: "#F59E0B" },
                    { label: "Depth", value: "5 cm", color: "#00E5FF" },
                  ].map(m => (
                    <div key={m.label} className="rounded-lg border border-border/30 bg-white/2 p-3 text-center">
                      <div className="text-[10px] text-foreground/45 mb-1">{m.label}</div>
                      <div className="text-sm font-mono font-bold" style={{ color: m.color }}>{m.value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  IQA-CR receipt bound · flatness within ±2% tolerance · SHA-256: {fakeHash()}…
                </div>
              </motion.div>
            )}
            {activeTab === "fluence" && (
              <motion.div key="fluence" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="rounded-xl border border-violet-400/15 bg-black/30 overflow-hidden" style={{ height: 260 }}>
                  <FluenceMapSvg />
                </div>
                <div className="grid grid-cols-4 gap-3 mt-4">
                  {[
                    { label: "Fields", value: "7 IMRT", color: "#A78BFA" },
                    { label: "Segments", value: "63", color: "#A78BFA" },
                    { label: "Monitor Units", value: "842 MU", color: "#F59E0B" },
                    { label: "Conformity", value: "CI = 1.04", color: "#00C8A0" },
                  ].map(m => (
                    <div key={m.label} className="rounded-lg border border-border/30 bg-white/2 p-3 text-center">
                      <div className="text-[10px] text-foreground/45 mb-1">{m.label}</div>
                      <div className="text-sm font-mono font-bold" style={{ color: m.color }}>{m.value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  IQA-CR sealed · MLC leaf positions verified · fluence map SHA-256: {fakeHash()}…
                </div>
              </motion.div>
            )}
            {activeTab === "dose" && (
              <motion.div key="dose" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="rounded-xl border border-orange-400/15 bg-black/30 overflow-hidden" style={{ height: 260 }}>
                  <DoseMapSvg />
                </div>
                <div className="grid grid-cols-3 gap-3 mt-4">
                  {[
                    { label: "GTV D95", value: "59.8 Gy", color: "#FF4444" },
                    { label: "PTV D95", value: "56.1 Gy", color: "#FF8800" },
                    { label: "Cord Max", value: "43.2 Gy", color: "#F59E0B" },
                    { label: "Lung V20", value: "18%", color: "#00C8A0" },
                    { label: "Fractions", value: "30 Fx", color: "#00E5FF" },
                    { label: "Technique", value: "VMAT", color: "#A78BFA" },
                  ].map(m => (
                    <div key={m.label} className="rounded-lg border border-border/30 bg-white/2 p-3 text-center">
                      <div className="text-[10px] text-foreground/45 mb-1">{m.label}</div>
                      <div className="text-sm font-mono font-bold" style={{ color: m.color }}>{m.value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  DVM-CR receipt · dose constraints satisfied · DVH SHA-256: {fakeHash()}…
                </div>
              </motion.div>
            )}
            {activeTab === "chain" && (
              <motion.div key="chain" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                <div className="rounded-xl border border-border/40 bg-white/2 overflow-hidden">
                  {[
                    { step: "01", label: "Image acquired — portal imager", hash: fakeHash(), color: "#00E5FF" },
                    { step: "02", label: "Gamma analysis completed (γ < 1.0)", hash: fakeHash(), color: "#00E5FF" },
                    { step: "03", label: "IQA-CR receipt generated", hash: fakeHash(), color: "#00C8A0" },
                    { step: "04", label: "Receipt bound to BPG-CR chain", hash: fakeHash(), color: "#00C8A0" },
                    { step: "05", label: "Beam delivery authorized", hash: fakeHash(), color: "#F59E0B" },
                    { step: "06", label: "DVM-CR dose confirmation sealed", hash: fakeHash(), color: "#F59E0B" },
                  ].map(s => (
                    <div key={s.step} className="flex items-center gap-3 px-4 py-3 border-b border-border/25 last:border-0">
                      <code className="text-[9px] font-mono text-foreground/30 w-5 shrink-0">{s.step}</code>
                      <span className="text-xs text-foreground/75 flex-1">{s.label}</span>
                      <code className="text-[9px] font-mono text-foreground/30">{s.hash}…</code>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: s.color }} />
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-foreground/45 font-mono leading-relaxed">
                  Every image that enters the treatment delivery pathway is cryptographically sealed by IQA-CR before the beam-enable command is issued. No image can be substituted, replayed, or tampered with after sealing.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Connect to Governance Layer Modal ────────────────────────────────────────

function ConnectModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ org: "", model: "", energy: "", contact: "" });
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSent(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="relative z-10 w-full max-w-xl rounded-2xl border border-emerald-400/20 bg-[#07192c] shadow-[0_40px_120px_-20px_rgba(0,200,160,0.2)]"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-border/40">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-emerald-400">
                GOVERNANCE LAYER · CONNECT
              </span>
            </div>
            <h2 className="text-xl font-bold text-foreground">Connect Your LINAC</h2>
            <p className="text-xs text-foreground/55 mt-0.5">Guardian Posse governance chains activate on your treatment network</p>
          </div>
          <button onClick={onClose} className="shrink-0 rounded-lg border border-border/50 p-2 text-foreground/50 hover:text-foreground transition-all">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-6">
          {!sent ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-foreground/50 mb-1.5">Organization</label>
                  <input
                    type="text"
                    placeholder="Cancer Center / Hospital"
                    value={form.org}
                    onChange={e => setForm(f => ({ ...f, org: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border/50 bg-white/4 text-sm text-foreground placeholder:text-foreground/25 focus:outline-none focus:border-emerald-400/50 transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-foreground/50 mb-1.5">LINAC Model</label>
                  <input
                    type="text"
                    placeholder="Varian TrueBeam / Elekta Versa"
                    value={form.model}
                    onChange={e => setForm(f => ({ ...f, model: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border/50 bg-white/4 text-sm text-foreground placeholder:text-foreground/25 focus:outline-none focus:border-emerald-400/50 transition-colors"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-foreground/50 mb-1.5">Beam Energies</label>
                <input
                  type="text"
                  placeholder="6 MV, 10 MV, 6 MV FFF, Electron beams…"
                  value={form.energy}
                  onChange={e => setForm(f => ({ ...f, energy: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-border/50 bg-white/4 text-sm text-foreground placeholder:text-foreground/25 focus:outline-none focus:border-emerald-400/50 transition-colors"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-foreground/50 mb-1.5">Contact Email</label>
                <input
                  type="email"
                  placeholder="physicist@hospital.org"
                  value={form.contact}
                  onChange={e => setForm(f => ({ ...f, contact: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-border/50 bg-white/4 text-sm text-foreground placeholder:text-foreground/25 focus:outline-none focus:border-emerald-400/50 transition-colors"
                  required
                />
              </div>

              {/* What connects */}
              <div className="rounded-xl border border-border/35 bg-white/2 p-4 space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-widest text-foreground/40 mb-2">What activates on connect</div>
                {[
                  { icon: ShieldCheck, label: "SpiderClaw C2P-CR + ZTA-SR on your control network", color: "#00E5FF" },
                  { icon: Waves, label: "PHE-CR + CCS-CR laser alignment governance (FAM-PH)", color: "#E879F9" },
                  { icon: Activity, label: "BPG-CR per-pulse receipt chain (every MU sealed)", color: "#F59E0B" },
                  { icon: Scan, label: "IQA-CR before every image enters the delivery pathway", color: "#00C8A0" },
                  { icon: BarChart3, label: "DVM-CR dose-volume monitoring receipts per fraction", color: "#F59E0B" },
                ].map(item => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex items-center gap-2">
                      <Icon className="h-3 w-3 shrink-0" style={{ color: item.color }} />
                      <span className="text-xs text-foreground/65">{item.label}</span>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold text-[#07192c] transition-all hover:opacity-90 hover:-translate-y-0.5"
                style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
              >
                <Link2 className="h-4 w-4" />
                Request Governance Connection
                <ArrowRight className="h-4 w-4" />
              </button>
              <p className="text-center text-[10px] text-foreground/30 font-mono">
                SpiderClaw chains activate on your LINAC control network · PCM receipts issued per pulse
              </p>
            </form>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-8 space-y-4"
            >
              <div className="flex justify-center">
                <div className="h-16 w-16 rounded-full border-2 border-emerald-400/40 bg-emerald-400/10 flex items-center justify-center">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">Connection Request Received</h3>
                <p className="text-sm text-foreground/55 mt-2 leading-relaxed max-w-xs mx-auto">
                  The Guardian Posse governance team will provision your SpiderClaw chains and schedule a governance onboarding session.
                </p>
              </div>
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-left space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Next steps</div>
                {[
                  "SpiderClaw chain provisioning for your control network",
                  "PCM SDK installation on treatment management system",
                  "Laser alignment PHE-CR calibration session",
                  "IQA-CR integration with your image guidance system",
                  "Go-live governance receipt test & verification",
                ].map((s, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-foreground/65">
                    <span className="font-mono text-emerald-400 shrink-0">{i + 1}.</span>
                    {s}
                  </div>
                ))}
              </div>
              <button
                onClick={onClose}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-emerald-400/30 text-emerald-400 text-sm font-mono hover:bg-emerald-400/10 transition-all"
              >
                Close
              </button>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function LinacGovernance() {
  const [pulses, setPulses] = useState<PulseRecord[]>(() =>
    Array.from({ length: 6 }, () => fakePulse())
  );
  const [totalPulses, setTotalPulses] = useState(14_283);
  const [showImagery, setShowImagery] = useState(false);
  const [showConnect, setShowConnect] = useState(false);
  const [showPsa, setShowPsa] = useState(false);
  const [beamOn, setBeamOn] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const tick = useCallback(() => {
    const p = fakePulse();
    setPulses(prev => [p, ...prev.slice(0, 7)]);
    setTotalPulses(t => t + 1);
  }, []);

  useEffect(() => {
    intervalRef.current = setInterval(tick, 2400);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [tick]);

  useEffect(() => {
    if (beamOn) {
      intervalRef.current = setInterval(tick, 2400);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [beamOn, tick]);

  const reveal = {
    initial: { opacity: 0, y: 20 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.5, ease: "easeOut" },
  } as const;

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-16 px-4">

      {/* Hero */}
      <motion.div {...reveal} className="space-y-5 pt-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
            LINAC GOVERNANCE · FAM-PH + FAM-ZC
          </span>
          <span className="text-foreground/20">·</span>
          <span className="text-[10px] font-mono text-foreground/40">IEC 60601-2-1 · AAPM TG-51 · IAEA TRS-398 · IEC 62304</span>
        </div>

        <div>
          <h1 className="text-4xl font-black tracking-tight leading-tight">
            LINAC Governance{" "}
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(90deg, #00E5FF, #00C8A0)" }}>
              Hub
            </span>
          </h1>
          <p className="text-foreground/70 max-w-2xl leading-relaxed mt-3 text-base">
            Every photon pulse receipted. Every laser alignment sealed. Every image verified before
            the beam enable fires. Guardian Posse™ brings PCM governance, SpiderClaw network compliance,
            and FAM-PH photonics attestation to your linear accelerator — the only cryptographic
            receipt chain built for radiation therapy delivery.
          </p>
        </div>

        {/* PSA broadcast button */}
        <motion.button
          onClick={() => setShowPsa(true)}
          className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl border text-sm font-bold transition-all hover:scale-105 active:scale-100"
          style={{
            background: "linear-gradient(135deg, rgba(232,121,249,0.12) 0%, rgba(0,229,255,0.10) 100%)",
            borderColor: "rgba(232,121,249,0.35)",
            color: "#E879F9",
            boxShadow: "0 0 20px rgba(232,121,249,0.15)",
          }}
          whileHover={{ boxShadow: "0 0 32px rgba(232,121,249,0.25)" }}
        >
          <Radiation className="h-4 w-4 animate-pulse" />
          Medical Mission PSA — Every Photon Sealed
          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 ml-1">
            BROADCAST
          </span>
        </motion.button>

        {/* Live beam status */}
        <div className="flex items-center gap-4 flex-wrap">
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-mono font-bold cursor-pointer transition-all select-none ${
              beamOn
                ? "bg-cyan-400/10 border-cyan-400/30 text-cyan-400 hover:bg-cyan-400/15"
                : "bg-border/10 border-border/30 text-foreground/40 hover:bg-border/15"
            }`}
            onClick={() => setBeamOn(b => !b)}
          >
            <Zap className={`h-4 w-4 ${beamOn ? "animate-pulse" : ""}`} />
            BEAM {beamOn ? "ON" : "OFF"}
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 text-sm font-mono text-emerald-400">
            <Activity className="h-4 w-4" />
            {totalPulses.toLocaleString()} pulses sealed
          </div>
          <button
            onClick={() => setShowImagery(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-violet-400/30 bg-violet-400/8 text-sm font-mono font-bold text-violet-300 hover:bg-violet-400/15 transition-all"
          >
            <Eye className="h-4 w-4" />
            HD Imagery Telemetry
          </button>
          <button
            onClick={() => setShowConnect(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-mono font-bold text-[#07192c] transition-all hover:opacity-90"
            style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
          >
            <Link2 className="h-4 w-4" />
            Connect to Governance Layer
          </button>
        </div>
      </motion.div>

      {/* Live Pulse Feed */}
      <motion.section {...reveal} transition={{ duration: 0.5, delay: 0.05 }}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h2 className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/55">
              Live Beam Pulse — BPG-CR Receipt Chain
            </h2>
          </div>
          <span className="text-[9px] font-mono text-foreground/30">Rotating every 60 s · NIST traceable</span>
        </div>
        <div className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
          <div className="grid grid-cols-6 gap-0 px-4 py-2 border-b border-border/30 text-[9px] font-mono uppercase tracking-widest text-foreground/30">
            <span>Energy</span><span>MU</span><span>Dose Rate</span><span>Gantry</span><span>BPG-CR Hash</span><span className="text-right">Status</span>
          </div>
          <AnimatePresence initial={false}>
            {pulses.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: -16, backgroundColor: "rgba(0,229,255,0.08)" }}
                animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 0.35 }}
                className="grid grid-cols-6 gap-0 px-4 py-2.5 border-b border-border/20 last:border-0 items-center"
              >
                <span className="text-xs font-mono font-bold text-cyan-400">{p.energy}</span>
                <span className="text-xs font-mono text-foreground/70">{p.mu} MU</span>
                <span className="text-xs font-mono text-foreground/70">{p.rate} MU/min</span>
                <span className="text-xs font-mono text-foreground/55">{p.gantry}°</span>
                <code className="text-[9px] font-mono text-foreground/35 truncate">{p.hash}…</code>
                <span className="text-right">
                  <span
                    className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full border"
                    style={{
                      color: p.status === "verified" ? "#00C8A0" : "#00E5FF",
                      borderColor: p.status === "verified" ? "#00C8A040" : "#00E5FF40",
                    }}
                  >
                    {p.status.toUpperCase()}
                  </span>
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </motion.section>

      {/* SpiderClaw Network Gate */}
      <motion.section {...reveal} transition={{ duration: 0.5, delay: 0.08 }}>
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="h-4 w-4 text-cyan-400" />
          <h2 className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/55">
            SpiderClaw™ Network Compliance Gate · Control Network
          </h2>
        </div>
        <div className="rounded-xl border border-cyan-400/15 bg-card/30 divide-y divide-border/25 overflow-hidden">
          {ZC_CHAINS.map((c, i) => <ChainRow key={c.id} c={c} delay={i * 0.07} />)}
        </div>
        <p className="text-[10px] text-foreground/35 font-mono mt-2 leading-relaxed">
          SpiderClaw monitors the LINAC treatment control system (TCS) network — every beam-enable command sealed by C2P-CR, every session receipted by ZTA-SR, full compliance spine via GPC-CR.
        </p>
      </motion.section>

      {/* Laser Alignment Governance */}
      <motion.section {...reveal} transition={{ duration: 0.5, delay: 0.1 }}>
        <div className="flex items-center gap-2 mb-3">
          <Waves className="h-4 w-4" style={{ color: "#E879F9" }} />
          <h2 className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/55">
            Laser Alignment Governance · FAM-PH · GP-#509–#515
          </h2>
        </div>
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: "#E879F920" }}>
          <div className="px-4 py-3 border-b text-[10px] font-mono text-foreground/45 leading-relaxed" style={{ borderColor: "#E879F920", background: "#E879F908" }}>
            The LINAC isocenter laser system (room laser crosshairs) is the physical reference for every treatment.
            FAM-PH chains bind each laser axis vector into a PCM receipt — geometric drift IS the tamper signal.
          </div>
          <div className="divide-y divide-border/25">
            {LASER_CHAINS.map((c, i) => <ChainRow key={c.id} c={c} delay={0.1 + i * 0.07} />)}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 mt-3">
          {[
            { label: "Lateral Isocenter", value: "0.3 mm", status: "ok" },
            { label: "Longitudinal Iso.", value: "0.2 mm", status: "ok" },
            { label: "Vertical Iso.", value: "0.4 mm", status: "ok" },
          ].map(m => (
            <div key={m.label} className="rounded-lg border border-border/30 bg-white/2 p-3">
              <div className="text-[9px] text-foreground/40 mb-1">{m.label}</div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono font-bold" style={{ color: "#E879F9" }}>{m.value}</span>
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
              </div>
              <div className="text-[9px] font-mono text-emerald-400 mt-0.5">within ±1 mm · PHE-CR sealed</div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* PCM Governance Chains */}
      <motion.section {...reveal} transition={{ duration: 0.5, delay: 0.12 }}>
        <div className="flex items-center gap-2 mb-3">
          <Cpu className="h-4 w-4 text-amber-400" />
          <h2 className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/55">
            PCM Governance Chains · Beam · Dose · Image
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PCM_CHAINS.map((c, i) => {
            const icons = [Activity, BarChart3, Scan];
            const Icon = icons[i];
            return (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08, duration: 0.45 }}
                className="rounded-xl border border-border/40 bg-card/40 p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${c.color}15`, border: `1px solid ${c.color}30` }}>
                    <Icon className="w-4 h-4" style={{ color: c.color }} />
                  </div>
                  <div>
                    <code className="text-[9px] font-mono font-bold uppercase" style={{ color: c.color }}>{c.acronym}</code>
                    <div className="text-sm font-semibold leading-tight">{c.name}</div>
                  </div>
                </div>
                <p className="text-[11px] text-foreground/60 leading-relaxed">{c.desc}</p>
                <div className="text-[9px] font-mono px-2 py-1 rounded border inline-block" style={{ color: c.color, borderColor: `${c.color}30` }}>
                  {c.standard}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.section>

      {/* Standards */}
      <motion.section {...reveal} transition={{ duration: 0.5, delay: 0.14 }}>
        <div className="flex items-center gap-2 mb-3">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <h2 className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/55">
            Regulatory & Standards Coverage
          </h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {STANDARDS.map(s => (
            <div key={s.label} className="flex items-start gap-3 rounded-lg border border-border/30 bg-white/2 px-3 py-2.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-mono font-bold text-foreground/80">{s.label}</div>
                <div className="text-[10px] text-foreground/40 leading-snug">{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* Bottom CTA */}
      <motion.section {...reveal} transition={{ duration: 0.5, delay: 0.16 }}>
        <div
          className="rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center gap-6"
          style={{
            background: "linear-gradient(135deg, rgba(0,229,255,0.06) 0%, rgba(0,200,160,0.06) 50%, rgba(232,121,249,0.04) 100%)",
            border: "1px solid rgba(0,200,160,0.2)",
          }}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <Network className="h-4 w-4 text-emerald-400" />
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400">
                Ready to Connect
              </span>
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">
              Bring your LINAC into the governance chain
            </h3>
            <p className="text-sm text-foreground/60 leading-relaxed max-w-lg">
              SpiderClaw watches your control network. PHE-CR seals your laser alignment. BPG-CR receipts every MU.
              IQA-CR gates every image. Your compliance evidence is cryptographically provable — not reported, re-derived.
            </p>
          </div>
          <div className="flex flex-col gap-3 shrink-0">
            <button
              onClick={() => setShowConnect(true)}
              className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-[#07192c] transition-all hover:opacity-90 hover:-translate-y-0.5"
              style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
            >
              <Link2 className="h-4 w-4" />
              Connect Your LINAC
            </button>
            <button
              onClick={() => setShowImagery(true)}
              className="flex items-center gap-2 px-6 py-3 rounded-xl border border-violet-400/30 text-sm font-mono font-bold text-violet-300 hover:bg-violet-400/10 transition-all"
            >
              <Eye className="h-4 w-4" />
              View HD Imagery Telemetry
            </button>
          </div>
        </div>
      </motion.section>

      {/* Modals */}
      <AnimatePresence>
        {showImagery && <HdImageryModal onClose={() => setShowImagery(false)} />}
        {showConnect && <ConnectModal onClose={() => setShowConnect(false)} />}
        {showPsa && <LinacPsaModal onClose={() => setShowPsa(false)} />}
      </AnimatePresence>
    </div>
  );
}
