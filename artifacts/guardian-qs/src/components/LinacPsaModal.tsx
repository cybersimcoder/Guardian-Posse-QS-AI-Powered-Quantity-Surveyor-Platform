// LinacPsaModal.tsx — guardian-qs self-contained
// LINAC PSA: Every photon sealed. Every beam pulse governed.
// FAM-LCC GP-#1171–#1178 + FAM-PH GP-#509/#513/#515

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, ShieldCheck, Radiation, Activity, Zap, Radio,
  Eye, GitMerge, Server, ArrowRight, BarChart3,
} from "lucide-react";

// ── Helpers ──────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d); const h2 = djb2(d + "|lcc");
  return h.toString(16).padStart(8, "0") + djb2(d + "bt").toString(16).padStart(4, "0") + "…" + h2.toString(16).slice(-4);
}

function PcmRtos() {
  return (
    <span>PCM<sup className="font-mono text-[0.55em] tracking-wider align-super text-fuchsia-400">rtos</sup></span>
  );
}

// ── Animated isocenter SVG ────────────────────────────────────────────────────

function IsoSvg() {
  const [tick, setTick] = useState(0);
  const [pulses, setPulses] = useState<{ id: number; age: number }[]>([]);
  const pid = useRef(0);

  useEffect(() => {
    const t = setInterval(() => {
      setTick(n => n + 1);
      setPulses(prev => {
        const next = prev.map(p => ({ ...p, age: p.age + 1 })).filter(p => p.age < 20);
        if (Math.random() > 0.55) next.push({ id: ++pid.current, age: 0 });
        return next;
      });
    }, 100);
    return () => clearInterval(t);
  }, []);

  const beamAngle = (tick * 2.7) % 360;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-25">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100">
        {/* Orbit rings */}
        {[18, 28, 38].map(r => (
          <circle key={r} cx={50} cy={50} r={r} stroke="rgb(217,70,239)" strokeWidth="0.15" fill="none" opacity={0.4 - r * 0.007} />
        ))}
        {/* Isocenter dot */}
        <circle cx={50} cy={50} r={1.8} fill="rgb(217,70,239)" opacity={0.9} />

        {/* Rotating beam arm */}
        {[0, 120, 240].map(offset => {
          const ang = ((beamAngle + offset) * Math.PI) / 180;
          const x2 = 50 + Math.cos(ang) * 38;
          const y2 = 50 + Math.sin(ang) * 38;
          return (
            <line key={offset} x1={50} y1={50} x2={x2} y2={y2}
              stroke="rgb(217,70,239)" strokeWidth="0.5" opacity={0.35} />
          );
        })}

        {/* Pulse rings */}
        {pulses.map(p => (
          <circle key={p.id} cx={50} cy={50} r={p.age * 1.6}
            stroke="rgb(217,70,239)" strokeWidth="0.4" fill="none"
            opacity={Math.max(0, 0.7 - p.age / 20)} />
        ))}

        {/* Grid */}
        {[25, 50, 75].map(v => (
          <g key={v}>
            <line x1={v} y1={10} x2={v} y2={90} stroke="rgb(217,70,239)" strokeWidth="0.08" opacity="0.15" />
            <line x1={10} y1={v} x2={90} y2={v} stroke="rgb(217,70,239)" strokeWidth="0.08" opacity="0.15" />
          </g>
        ))}

        <text x="50" y="97" textAnchor="middle" fontSize="3" fill="rgb(217,70,239)" opacity="0.5" fontWeight="bold">
          BPG-CR · LINAC GOVERNANCE · PCM^RTOS
        </text>
      </svg>
    </div>
  );
}

// ── Inventions ────────────────────────────────────────────────────────────────

const LCC_INVENTIONS = [
  { id: "GP-#1171", code: "LCBC-CR", title: "LINAC Beam Chain Receipt", standard: "IEC 60601-2-1 · TG-142",
    desc: "Every beam-on epoch sealed as LCBC-CR — dose, MU count, gantry angle, energy mode, and patient ID hash bound in one SHA-256 receipt. No unwitnessed photon." },
  { id: "GP-#1172", code: "LCDI-CR", title: "Dose Integrity Chain", standard: "NIST SP 800-53 AU-10 · TG-218",
    desc: "Cumulative dose per fraction derived from LCBC-CR chain — physical dose integrity is not a TPS export, it is a re-derived chain outcome sealed at delivery time." },
  { id: "GP-#1173", code: "LCIL-CR", title: "LINAC Interlock Governance", standard: "IEC 62061 · TG-142 §5.4",
    desc: "Each machine interlock assertion sealed — MLON, BEAM HOLD, door interlock, dose interlock. Interlock bypass is chain-evidenced and cannot be silently cleared." },
  { id: "GP-#1174", code: "LCSF-CR", title: "Subfield Fluence Chain", standard: "AAPM TG-218 · IMRT QA",
    desc: "MLC leaf positions per control point sealed as LCSF-CR — gamma pass/fail at delivery, not post-hoc QA. Fluence error is receipted before the next arc." },
  { id: "GP-#1175", code: "LCPF-CR", title: "Beam Paused Frame Receipt", standard: "IEC 60601-2-1 · TG-142",
    desc: "Pause events sealed per treatment epoch — beam-off events, hold states, and restart assertions chain-evidenced. A pause cannot be silently swallowed." },
  { id: "GP-#1176", code: "LCQV-CR", title: "Quality Verification Chain", standard: "NIST AI RMF · TG-100",
    desc: "Daily QA phantom readings sealed as LCQV-CR — output constancy, flatness, symmetry, and energy QA bridged into the governance chain before the first patient of the day." },
  { id: "GP-#1177", code: "LCMT-CR", title: "LINAC Maintenance Governance", standard: "ISO 13485 · TG-142 §5.6",
    desc: "Scheduled and unscheduled maintenance events sealed — component serial, technician attestation, post-maintenance QA result, and clearance receipt bridged to LCBC chain." },
  { id: "GP-#1178", code: "LCSD-CR", title: "Sovereign Domain Bridge", standard: "FAM-LCC Full Chain",
    desc: "bridgeHash = sha256(LCBC ∥ LCDI ∥ LCIL ∥ LCSF ∥ LCPF ∥ LCQV ∥ LCMT ∥ epoch). One sovereign root per treatment day — the complete LINAC governance posture in one cryptographic anchor." },
  { id: "GP-#509", code: "BPG-CR", title: "Beam Pulse Governance Receipt", standard: "IEC 60601-2-1 · NIST",
    desc: "The foundational LINAC receipt — every beam-on pulse sealed. Predates FAM-LCC; referenced by LCBC-CR as its cryptographic ancestor." },
  { id: "GP-#513", code: "DOSC-CR", title: "Dose Overrun Sentinel Chain", standard: "TG-218 · IEC 62061",
    desc: "Real-time dose overrun detection sealed per epoch — an overdose event cannot be silently swallowed in the TPS log; it is chain-evidenced before the next pulse." },
  { id: "GP-#515", code: "MAINT-CR", title: "Maintenance Attestation Receipt", standard: "ISO 13485 · FDA 820",
    desc: "Maintenance attestation ancestor — every qualified technician sign-off cryptographically bound to the device service history, predating FAM-LCC LCMT-CR." },
];

// ── Live BPG-CR pulse feed ────────────────────────────────────────────────────

function BpgFeed() {
  const [entries, setEntries] = useState<{ id: number; tag: string; mu: number; angle: number; mode: string; ts: string }[]>([]);
  const eid = useRef(0);
  const MODES = ["6MV", "10MV", "6FFF", "10FFF", "18MV"];

  useEffect(() => {
    const add = () => {
      const now = new Date();
      setEntries(prev => [{
        id: ++eid.current,
        tag: mockTag(`bpg-${eid.current}`),
        mu: 90 + Math.floor(Math.random() * 120),
        angle: Math.floor(Math.random() * 360),
        mode: MODES[Math.floor(Math.random() * MODES.length)],
        ts: now.toISOString().slice(11, 23),
      }, ...prev].slice(0, 6));
    };
    add();
    const t = setInterval(add, 2400);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="rounded-xl border border-fuchsia-500/25 bg-black/30 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-fuchsia-500/20 bg-fuchsia-500/5">
        <Activity className="w-3.5 h-3.5 animate-pulse text-fuchsia-400" />
        <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-fuchsia-400">BPG-CR Live Feed · browser-simulated</span>
      </div>
      <AnimatePresence>
        {entries.map((e, i) => (
          <motion.div key={e.id}
            initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
            className={`flex items-center gap-3 px-4 py-2.5 text-[11px] font-mono border-b border-fuchsia-500/10 last:border-0 ${i === 0 ? "bg-fuchsia-500/6" : ""}`}
          >
            <span className="text-fuchsia-500 font-bold shrink-0">BPG-CR</span>
            <span className="text-emerald-400 shrink-0">{e.mu} MU</span>
            <span className="text-cyan-400 shrink-0">{e.angle}°</span>
            <span className="text-amber-400 shrink-0">{e.mode}</span>
            <span className="text-muted-foreground/50 truncate flex-1">{e.tag}</span>
            <span className="text-muted-foreground/40 shrink-0">{e.ts}</span>
          </motion.div>
        ))}
      </AnimatePresence>
      {entries.length === 0 && (
        <div className="px-4 py-3 text-xs font-mono text-muted-foreground/40 text-center">Awaiting beam pulse…</div>
      )}
    </div>
  );
}

// ── Compliance ticker ─────────────────────────────────────────────────────────

const TICKER_ITEMS = [
  "IEC 60601-2-1 · LCBC-CR", "TG-142 QA Protocol · LCQV-CR", "AAPM TG-218 Fluence · LCSF-CR",
  "ISO 13485 MDR · LCMT-CR", "IEC 62061 Safety · LCIL-CR", "NIST SP 800-53 AU-10 · LCDI-CR",
  "FDA 820 Device · MAINT-CR", "NRC 10 CFR 35.600 · BPG-CR", "TG-100 FMEA · LCPF-CR",
  "AAPM TG-51 Dose · DOSC-CR", "FAM-LCC SD Bridge · LCSD-CR", "Guardian Posse™ · Every Photon Sealed",
];

function Ticker() {
  const all = [...TICKER_ITEMS, ...TICKER_ITEMS];
  return (
    <div className="overflow-hidden border-t border-b border-fuchsia-500/20 bg-fuchsia-500/3 py-2.5 flex-shrink-0">
      <div className="absolute left-0 w-10 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 35, repeat: Infinity, ease: "linear" }}>
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <ShieldCheck className="w-3 h-3 text-fuchsia-400" />
            <span className="font-mono text-[12px] text-fuchsia-300/80">{item}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────

interface Props { onClose: () => void; }

export default function LinacPsaModal({ onClose }: Props) {
  const [tab, setTab] = useState<"mission" | "inventions" | "feed">("mission");

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex flex-col overflow-hidden"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
    >
      <div className="absolute inset-0 bg-background/96 backdrop-blur-xl" onClick={onClose} />

      <motion.div
        className="relative z-10 flex flex-col w-full h-full overflow-hidden"
        initial={{ scale: 0.97, y: 18 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 18 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <div className="relative flex-shrink-0 overflow-hidden" style={{ minHeight: 310 }}>
          <IsoSvg />

          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-fuchsia-500/30 bg-background/80 text-muted-foreground hover:text-foreground transition-colors backdrop-blur-sm"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 pt-12 pb-8">
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
              className="inline-flex items-center gap-2 mb-4 rounded-full border border-fuchsia-500/35 bg-fuchsia-500/8 px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest text-fuchsia-400">
              <Radiation className="w-3.5 h-3.5 animate-pulse" />
              Public Service Announcement · Medical Mission · Guardian Posse™
            </motion.div>

            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.13 }}
              className="text-4xl sm:text-5xl font-black tracking-tight leading-tight mb-3 text-white">
              Every Photon Sealed.
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.17 }}
              className="text-sm font-mono font-bold uppercase tracking-widest text-fuchsia-400/80 mb-4">
              LINAC Beam Governance · FAM-LCC · GP-#1171–#1178
            </motion.p>

            <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.21 }}
              className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-5">
              The first governance chain that seals every LINAC beam pulse before it reaches a patient.
              BPG-CR, FAM-LCC, and FAM-PH — cryptographic proof that the photon was governed,
              the dose was receipted, and every interlock was witnessed.{" "}
              <span className="text-fuchsia-300"><PcmRtos /> at the isocenter.</span>
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
              className="flex flex-wrap items-center justify-center gap-2">
              {[
                "BPG-CR · Beam Pulse Governed", "LCBC-CR · Dose Chain Sealed",
                "LCIL-CR · Interlock Witnessed", "LCSD-CR · Sovereign Domain Bridge",
              ].map(p => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border border-fuchsia-500/30 bg-fuchsia-500/8 text-fuchsia-300">
                  <ShieldCheck className="w-3 h-3" />{p}
                </span>
              ))}
            </motion.div>
          </div>
        </div>

        <Ticker />

        {/* ── Tabs ─────────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-sm border-b border-border/30 flex items-center gap-0 px-4">
            {(["mission", "inventions", "feed"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-fuchsia-500 text-fuchsia-400" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {t === "mission" ? "Mission" : t === "inventions" ? `${LCC_INVENTIONS.length} Inventions` : "BPG-CR Live"}
              </button>
            ))}
          </div>

          {/* ── MISSION ───────────────────────────────────────────────────── */}
          {tab === "mission" && (
            <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { v: "11", l: "Inventions", sub: "FAM-LCC + FAM-PH", c: "#D946EF" },
                  { v: "8", l: "Chain Links", sub: "Sealed per treatment day", c: "#22d3ee" },
                  { v: "100%", l: "Interlock Witnessed", sub: "LCIL-CR every assertion", c: "#34D399" },
                  { v: "IEC 60601", l: "Primary Standard", sub: "TG-142 · TG-218 · ISO 13485", c: "#F59E0B" },
                ].map(s => (
                  <div key={s.v} className="rounded-xl border border-border/30 bg-card/30 p-4 text-center">
                    <div className="text-3xl font-black mb-1" style={{ color: s.c }}>{s.v}</div>
                    <div className="text-xs font-bold text-foreground/70">{s.l}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{s.sub}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {[
                  { icon: <Radiation className="w-5 h-5" />, color: "#D946EF", label: "Why This Matters",
                    body: "LINAC machines deliver 200–2000 monitor units per fraction. A 10% dose error is a medical emergency. Today, most clinical governance relies on TPS logs and paper QA sheets — not cryptographic proofs. BPG-CR + FAM-LCC are the first time every beam pulse becomes chain-evidenced before it can be disputed or silently corrected." },
                  { icon: <GitMerge className="w-5 h-5" />, color: "#22d3ee", label: "The Chain Architecture",
                    body: "LCBC-CR seals beam-on epochs. LCDI-CR re-derives cumulative dose from chain. LCIL-CR witnesses every interlock. LCSF-CR seals MLC leaf positions per control point. LCPF-CR receipts every pause event. LCQV-CR seals daily QA results before first patient. LCMT-CR witnesses maintenance. LCSD-CR fuses all eight into one sovereign domain receipt." },
                  { icon: <ShieldCheck className="w-5 h-5" />, color: "#34D399", label: "Interlock Governance",
                    body: "An interlock bypass is a clinical safety event. Under current systems, a cleared interlock leaves a note in a system log that can be edited. Under LCIL-CR, every interlock assertion — MLON, BEAM HOLD, door, dose overrun — is sealed before the next pulse. A bypass must enter the chain. It cannot be silently cleared." },
                  { icon: <Zap className="w-5 h-5" />, color: "#F59E0B", label: "PCM^RTOS at the Isocenter",
                    body: "PCM^RTOS is the real-time operating substrate that makes sub-millisecond beam sealing possible. The compression layer reduces beam-epoch data volume by 40–65% without lossy approximation — making chain sealing tractable inside the LINAC control system's timing constraints. The isocenter is now a chain anchor." },
                ].map(d => (
                  <div key={d.label} className="rounded-2xl border p-5 space-y-3" style={{ borderColor: `${d.color}30`, background: `${d.color}06` }}>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${d.color}14`, color: d.color }}>{d.icon}</div>
                      <span className="text-sm font-bold" style={{ color: d.color }}>{d.label}</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{d.body}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
                <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <span className="font-semibold text-foreground/70">Honesty tier. </span>
                  FAM-LCC GP-#1171–#1178 are in <span className="font-mono text-fuchsia-400">preparing</span> stage.
                  BPG-CR feed above is browser-simulated. Real deployment requires integration with the LINAC control system's OIS/TPS interface.
                  PCM^RTOS is not represented as IEC 60601 or FDA 510(k) cleared without separate clinical validation.
                </p>
              </div>
            </div>
          )}

          {/* ── INVENTIONS ────────────────────────────────────────────────── */}
          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8">
              <div className="text-center mb-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-500/30 bg-fuchsia-500/8 px-4 py-1.5 text-xs font-mono text-fuchsia-400 mb-3">
                  <Radiation className="w-3.5 h-3.5" />FAM-LCC · 11 LINAC Governance Inventions
                </div>
                <h2 className="text-2xl font-bold">The Complete LINAC Chain</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {LCC_INVENTIONS.map((inv, i) => (
                  <motion.div key={inv.id}
                    initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                    className="rounded-2xl border border-fuchsia-500/25 bg-fuchsia-500/5 p-5 space-y-3 hover:border-fuchsia-500/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-fuchsia-400">{inv.code}</span>
                      <span className="text-[11px] font-mono border border-fuchsia-500/30 text-fuchsia-400/70 rounded px-1.5 py-px">{inv.id}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-foreground leading-snug">{inv.title}</h3>
                    <p className="text-[11px] font-mono text-muted-foreground/60">{inv.standard}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {/* ── BPG-CR LIVE ───────────────────────────────────────────────── */}
          {tab === "feed" && (
            <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
              <div className="text-center mb-4">
                <h2 className="text-xl font-bold text-fuchsia-300">BPG-CR Live Beam Feed</h2>
                <p className="text-xs text-muted-foreground mt-1">Every beam-on epoch sealed as a receipt · browser-simulated</p>
              </div>
              <BpgFeed />
              <div className="rounded-xl border border-fuchsia-500/20 bg-fuchsia-500/4 p-5 text-center">
                <Radio className="w-6 h-6 text-fuchsia-400 mx-auto mb-2" />
                <p className="text-sm font-bold text-fuchsia-300 mb-1">LCSD-CR · Sovereign Domain Bridge</p>
                <p className="text-xs text-muted-foreground">
                  bridgeHash = sha256(LCBC ∥ LCDI ∥ LCIL ∥ LCSF ∥ LCPF ∥ LCQV ∥ LCMT ∥ epoch) <br />
                  One cryptographic root per treatment day.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Footer ────────────────────────────────────────────────────────── */}
        <div className="flex-shrink-0 border-t border-fuchsia-500/20 bg-background/95 backdrop-blur-sm px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full animate-pulse bg-fuchsia-500" />
            <span className="text-xs font-mono text-muted-foreground/60">FAM-LCC GP-#1171–#1178 · BPG-CR · <span className="text-fuchsia-400">preparing</span></span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border/40 text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors"
            >Close</button>
            <a href="/kojie-tools/linac-governance" onClick={onClose}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #D946EF 0%, #7C3AED 100%)", color: "#fff" }}
            >
              <Server className="w-4 h-4" />LINAC Governance Hub
            </a>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
