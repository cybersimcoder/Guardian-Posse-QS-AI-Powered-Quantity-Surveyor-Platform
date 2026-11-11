/**
 * AcousticUltrasoundChain.tsx — Guardian Posse Acoustic Ultrasound Telemetry Chain
 * Acoustic probe telemetry bound to VeriGate Video Codec receipt chain (FAM-VC)
 * Regulations: FDA 21 CFR Part 11, IEC 62304, ISO 13485, IEC 60601-1, DICOM PS 3.15
 * Receipts: CFG-CR → EVD-CR → CRTA frame chain (FAM-VC) → COMPLIANCE-CR
 * Patent families: FAM-VC (GP-#409–#412) · FAM-VG (GP-#413–#416) · FAM-EM (GP-#421–#424)
 */

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu, Activity, Film, Eye, Shield, CheckCircle2, ChevronDown, ChevronUp,
  ArrowRight, FileText, Lock, Layers, RefreshCw, Zap, Radio, AlertTriangle,
} from "lucide-react";

const T      = "#00c8a0";
const AMBER  = "#F59E0B";
const LIME   = "#84cc16";
const CORAL  = "#FF6B6B";
const BLUE   = "#60a5fa";
const PURPLE = "#a78bfa";
const CYAN   = "#22d3ee";
const NAVY   = "#06182B";

// ── WebCrypto helpers ─────────────────────────────────────────────────────────
const KEY = new Uint8Array(32);
async function sha(d: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
async function hmac(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface FrameReceipt {
  frameIdx:   number;
  depth_cm:   number;
  freq_MHz:   number;
  pHash:      string;
  prevHash:   string;
  crtaTag:    string;
  verified:   boolean;
}
interface SessionResult {
  probeSerial:  string;
  firmwareHash: string;
  sessionId:    string;
  cfgCr:        string;
  frames:       FrameReceipt[];
  evdCr:        string;
  compCr:       string;
}

const PROBE_MODELS = [
  { id: "L12-5",  label: "Linear L12-5 (Vascular)",     freq: 9.0,  depth: 4.0 },
  { id: "C5-2",   label: "Curvilinear C5-2 (Abdominal)", freq: 3.5,  depth: 16.0 },
  { id: "P5-1",   label: "Phased Array P5-1 (Cardiac)",  freq: 2.5,  depth: 18.0 },
];

const Badge = ({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider border ${color}`}>{label}</span>
);
const SectionTitle = ({ icon, title, sub }: { icon: React.ReactNode; title: string | React.ReactNode; sub?: string }) => (
  <div className="mb-6">
    <div className="flex items-center gap-3 mb-1">
      <div className="p-1.5 rounded-lg flex-shrink-0" style={{ background: `${T}15`, color: T }}>{icon}</div>
      <h2 className="text-lg font-bold text-white">{title}</h2>
    </div>
    {sub && <p className="text-sm text-slate-300 ml-12">{sub}</p>}
  </div>
);

// ── 4 receipt chain steps ─────────────────────────────────────────────────────
const STEPS = [
  { step: 1, label: "Device Configuration Receipt", sub: "Probe serial · firmware hash · imaging settings", receipt: "CFG-CR", color: AMBER,
    icon: <Cpu className="w-5 h-5"/>,
    detail: "CFG-CR seals the ultrasound device configuration at session start — probe serial number, transducer frequency, imaging depth, gain settings, and firmware version hash. A replaced probe or a firmware update produces a different CFG-CR. The receipt is the identity of the acquisition device.",
    legacy: "Probe serial recorded manually in the DICOM modality worklist — a text field that can be edited. Firmware version stored in the DICOM header but not bound to the pixel data it produced." },

  { step: 2, label: "Session Telemetry Receipt", sub: "Patient ID hash · exam type · frame timestamps", receipt: "EVD-CR", color: BLUE,
    icon: <Activity className="w-5 h-5"/>,
    detail: "EVD-CR seals the session telemetry envelope — patient identifier hash (no raw PII), exam type, acquisition start/end timestamps, total frame count, and the probe orientation metadata stream. The EVD-CR root binds all frame-level receipts. A truncated session or a missing frame breaks the hash.",
    legacy: "Session metadata in the DICOM Study Description tag — free text, not bound to the actual frames captured. A technician can amend the study description after acquisition." },

  { step: 3, label: "Frame-Level CRTA Chain", sub: "VeriGate Video Codec — temporal pHash anchor per frame", receipt: "CRTA", color: T,
    icon: <Film className="w-5 h-5"/>,
    detail: "Each ultrasound frame is anchored via the FAM-VC temporal pHash chain (GP-#409–#412). The CRTA tag for frame N binds: frame pixel hash (pHash Hamming-gated), the prior frame's CRTA tag, the frame index, and the probe state at that frame. A replayed, substituted, or dropped frame breaks the chain at the point of tampering.",
    legacy: "DICOM files store pixel data as a JPEG 2000 or RLE-compressed byte stream with no binding between sequential frames. A frame can be deleted or substituted with no detectable change to the DICOM study." },

  { step: 4, label: "Compliance Audit Receipt", sub: "FDA 21 CFR Part 11 · ISO 13485 QMS binding", receipt: "COMPLIANCE-CR", color: LIME,
    icon: <CheckCircle2 className="w-5 h-5"/>,
    detail: "COMPLIANCE-CR maps the full session — CFG-CR → EVD-CR → CRTA chain — to the applicable regulatory citations: FDA 21 CFR Part 11 §11.10(e) audit trail, IEC 62304 software lifecycle record, and ISO 13485 §7.5.1 device history record. An AI-assisted measurement is bound to the specific frame and CRTA tag that produced it.",
    legacy: "FDA 21 CFR Part 11 audit trail stored in a separate database table — linked to the study by accession number, not by a cryptographic binding to the pixel data." },
];

// ── 6 gap cards ───────────────────────────────────────────────────────────────
const GAPS = [
  { icon: <Lock className="w-5 h-5"/>, color: CORAL,
    gap: "Ultrasound frames are not cryptographically bound to the device that captured them",
    detail: "DICOM metadata contains the probe model and serial number as editable text fields. Nothing binds those fields to the pixel data. A device recall or FDA audit cannot verify that a specific frame came from a specific probe. CRTA chain binding closes this by making the device identity part of every frame tag." },
  { icon: <Film className="w-5 h-5"/>, color: BLUE,
    gap: "DICOM pixel streams have no tamper-evidence across sequential frames",
    detail: "DICOM PS 3.5 defines a pixel data element (7FE0,0010) but provides no integrity guarantee between frames in a multi-frame object. A frame can be deleted, duplicated, or substituted from a different session and the DICOM study remains structurally valid. The temporal pHash chain makes any such change detectable." },
  { icon: <Activity className="w-5 h-5"/>, color: AMBER,
    gap: "Real-time telemetry (depth, gain, frequency) is not bound to the frame it influenced",
    detail: "Depth and gain settings change dynamically during a scan. The frame that produced a diagnostic finding was acquired with specific settings — but those settings are typically stored as a single snapshot in the DICOM header, not per-frame. EVD-CR + CFG-CR bind probe state to each CRTA-anchored frame." },
  { icon: <Eye className="w-5 h-5"/>, color: PURPLE,
    gap: "AI-assisted measurements are not traceable to the raw frame that produced them",
    detail: "AI caliper placements, automated measurements, and AI-generated annotations are stored as DICOM Structured Reports (SR) — linked to the study but not cryptographically bound to the specific frame pixel hash that drove the measurement. A frame substitution can change the underlying anatomy while the AI measurement remains unchanged." },
  { icon: <RefreshCw className="w-5 h-5"/>, color: T,
    gap: "Remote diagnostic sessions have no chain of custody for transmitted frames",
    detail: "Teleultrasound and remote proctoring transmit frame streams over HTTPS with no per-frame integrity guarantee. A compressed or dropped frame in the transmission is invisible to the receiving clinician. The CRTA chain provides a per-frame receipt that the receiver can verify against the chain root." },
  { icon: <AlertTriangle className="w-5 h-5"/>, color: LIME,
    gap: "Device recall investigations cannot trace which studies were affected by a specific firmware version",
    detail: "When the FDA issues a recall affecting a firmware version, the manufacturer must identify all studies conducted with that version. Without CFG-CR binding, this requires querying a separate device management database that may not be complete. CFG-CR binds firmware hash to every session — the recall scope is the set of studies whose CFG-CR contains the affected firmware hash." },
];

// ── Regulatory table ──────────────────────────────────────────────────────────
const REGS = [
  { code: "FDA 21 CFR Part 11 §11.10(e)", title: "Audit trail for electronic records",        gp: "EVD-CR + CRTA chain" },
  { code: "IEC 62304:2015 §5.7",          title: "Software unit verification records",        gp: "CFG-CR + COMPLIANCE-CR" },
  { code: "ISO 13485:2016 §7.5.1",        title: "Device history record (DHR)",               gp: "CFG-CR + EVD-CR + COMPLIANCE-CR" },
  { code: "IEC 60601-1-8",                title: "Medical electrical equipment alarms",       gp: "EVD-CR (alarm telemetry binding)" },
  { code: "DICOM PS 3.15 §E.3",           title: "Security profile — digital signatures",     gp: "CRTA chain (replaces DICOM sig)" },
  { code: "FDA Cybersecurity Guidance 2023", title: "Medical device software BOM + SBOM",   gp: "CFG-CR (firmware hash inventory)" },
  { code: "ISO 11073-10101",              title: "Medical device communications nomenclature", gp: "EVD-CR (telemetry binding)" },
  { code: "HIPAA §164.312(c)",            title: "Integrity controls for ePHI",               gp: "CRTA chain + COMPLIANCE-CR" },
];

// ── Video Codec + Image Gov bridges ──────────────────────────────────────────
const CODEC_BRIDGES = [
  { href: "/nucleus-video-codec",    label: "Video Codec Governance",  sub: "FAM-VC GP-#409–#412 · GOP Merkle · temporal pHash · CRTA iterative frame tag",     color: T },
  { href: "/nucleus-image-gov",      label: "Image Governance",        sub: "FAM-VG GP-#413–#416 · pHash Hamming gate · SHA-256 content anchor · chunk Merkle", color: BLUE },
  { href: "/nucleus-embedded-ai",    label: "Embedded AI Gov",         sub: "FAM-EM GP-#421–#424 · on-device AI inference receipt bound to frame CRTA tag",      color: PURPLE },
  { href: "/nucleus-human-oversight",label: "Human Oversight Gov",     sub: "FAM-HO GP-#417–#420 · clinician review receipt bound to AI measurement",            color: AMBER },
  { href: "/medical-device-chain",   label: "Medical Device Chain",    sub: "IEC 62304 · ISO 13485 · FDA 510(k) evidence chain for regulated SW",                color: CORAL },
  { href: "/acoustic-sensor-receipt",label: "Acoustic Sensor Receipt", sub: "Acoustic hardware sensor telemetry binding — ISR & sonar domain",                   color: CYAN },
];

export default function AcousticUltrasoundChain() {
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [expandedGap,  setExpandedGap]  = useState<number | null>(null);
  const [probeIdx,     setProbeIdx]     = useState(0);
  const [running,      setRunning]      = useState(false);
  const [session,      setSession]      = useState<SessionResult | null>(null);

  const runDemo = useCallback(async () => {
    setRunning(true);
    setSession(null);
    const probe = PROBE_MODELS[probeIdx];
    const ts    = Date.now();

    const probeSerial  = `GP-US-${probe.id}-${(ts % 99999).toString().padStart(5,"0")}`;
    const firmwareHash = await sha(`fw:${probe.id}:3.7.1:${ts}`);
    const sessionId    = await sha(`ses:${probeSerial}:${ts}`);
    const cfgCr        = await hmac(`CFG:${probeSerial}:${firmwareHash}:${probe.freq}MHz:${probe.depth}cm`);

    // Build 8 frame receipts
    const frameCount = 8;
    const frames: FrameReceipt[] = [];
    let prevHash = cfgCr;
    for (let i = 0; i < frameCount; i++) {
      const pHash   = await sha(`frame:${sessionId}:${i}:${probe.freq}:${probe.depth}:${Math.random()}`);
      const crtaTag = await hmac(`CRTA:${pHash}:${prevHash}:${i}`);
      frames.push({ frameIdx: i, depth_cm: probe.depth, freq_MHz: probe.freq, pHash, prevHash, crtaTag, verified: true });
      prevHash = crtaTag;
    }

    const evdCr  = await hmac(`EVD:${sessionId}:frames:${frameCount}:tail:${prevHash}`);
    const compCr = await hmac(`COMPLIANCE:${cfgCr}:${evdCr}:FDA-21CFR11:ISO13485`);

    setSession({ probeSerial, firmwareHash, sessionId, cfgCr, frames, evdCr, compCr });
    setRunning(false);
  }, [probeIdx]);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage:
            `radial-gradient(ellipse at 20% 50%, ${CYAN}18, transparent 55%),` +
            `radial-gradient(ellipse at 75% 30%, ${T}15, transparent 50%),` +
            `radial-gradient(ellipse at 50% 80%, ${BLUE}10, transparent 45%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="FDA 21 CFR PART 11"  color="border-red-500/40 text-red-300" />
              <Badge label="IEC 62304"           color="border-blue-500/40 text-blue-300" />
              <Badge label="ISO 13485"           color="border-teal-500/40 text-teal-300" />
              <Badge label="DICOM PS 3.15"       color="border-purple-500/40 text-purple-300" />
              <Badge label="FAM-VC VIDEO CODEC"  color="border-cyan-500/40 text-cyan-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Acoustic Ultrasound Telemetry Chain
              <span className="block text-xl md:text-2xl text-slate-300 font-normal mt-2">
                Every Frame Anchored — Probe Telemetry Bound to the VeriGate Video Codec Receipt
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Ultrasound imaging produces a real-time acoustic frame stream that today has no cryptographic
              integrity guarantee across sequential frames, no binding from the probe device to the pixel data
              it generated, and no chain of custody for AI-assisted measurements. Guardian Posse applies the
              FAM-VC Video Codec temporal pHash chain to every ultrasound frame — giving each acquisition a
              verifiable receipt that satisfies FDA 21 CFR Part 11, ISO 13485, and HIPAA integrity requirements.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/nucleus-video-codec"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                <Film className="w-4 h-4" /> Video Codec Governance
              </a>
              <a href="/medical-device-chain"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Medical Device Chain <ArrowRight className="w-4 h-4" />
              </a>
              <a href="/nucleus-image-gov"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Image Governance <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-14 pb-20">

        {/* ── 4-step receipt chain ── */}
        <section>
          <SectionTitle
            icon={<Layers className="w-5 h-5"/>}
            title="Ultrasound Receipt Chain — Four Binding Steps"
            sub="From device configuration to FDA audit trail. Click any step to expand the receipt specification." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${AMBER}60, ${BLUE}60, ${T}60, ${LIME}60)` }} />
            <div className="space-y-4">
              {STEPS.map((s, i) => (
                <motion.div key={i}
                  initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }}
                  className="flex gap-5 items-start">
                  <div className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 border-2 relative z-10"
                    style={{ borderColor: `${s.color}50`, background: `${s.color}12`, color: s.color }}>
                    {s.icon}
                  </div>
                  <div className="flex-1 p-4 rounded-xl border border-white/8 bg-white/2 cursor-pointer hover:bg-white/3 transition-colors min-w-0"
                    onClick={() => setExpandedStep(expandedStep === i ? null : i)}>
                    <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
                      <div>
                        <span className="text-sm font-bold text-white">{s.step}. {s.label}</span>
                        <span className="text-xs text-slate-400 ml-2 hidden md:inline">{s.sub}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <Badge label={s.receipt} color="border-teal-500/30 text-teal-400" />
                        {expandedStep === i
                          ? <ChevronUp className="w-3.5 h-3.5 text-slate-500"/>
                          : <ChevronDown className="w-3.5 h-3.5 text-slate-500"/>}
                      </div>
                    </div>
                    <AnimatePresence>
                      {expandedStep === i && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }} className="overflow-hidden">
                          <div className="grid md:grid-cols-2 gap-4 mt-3 pt-3 border-t border-white/5">
                            <div>
                              <p className="text-[13px] font-mono uppercase tracking-widest mb-1" style={{ color: T }}>
                                How {s.receipt} closes this gap
                              </p>
                              <p className="text-xs text-slate-200 leading-relaxed">{s.detail}</p>
                            </div>
                            <div>
                              <p className="text-[13px] font-mono uppercase tracking-widest text-slate-500 mb-1">Legacy practice</p>
                              <p className="text-xs text-slate-400 leading-relaxed">{s.legacy}</p>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Live demo ── */}
        <section>
          <SectionTitle
            icon={<Zap className="w-5 h-5"/>}
            title="Live Ultrasound Session Demo — WebCrypto Frame Chain"
            sub="Select a probe type and run a simulated acquisition. Every frame gets a real CRTA receipt computed in-browser." />

          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            {/* Controls */}
            <div className="px-5 py-4 border-b border-white/8 flex items-center gap-4 flex-wrap">
              <div className="flex gap-2">
                {PROBE_MODELS.map((p, i) => (
                  <button key={p.id} onClick={() => setProbeIdx(i)}
                    className={`px-3 py-1.5 rounded text-[13px] font-mono uppercase tracking-widest border transition-colors ${
                      probeIdx === i
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-white/20 text-slate-400 hover:text-white hover:border-white/40"
                    }`}>
                    {p.id}
                  </button>
                ))}
              </div>
              <span className="text-[13px] font-mono text-slate-400 flex-1 hidden md:block">
                {PROBE_MODELS[probeIdx].label} · {PROBE_MODELS[probeIdx].freq} MHz · {PROBE_MODELS[probeIdx].depth} cm depth
              </span>
              <button onClick={runDemo} disabled={running}
                className="flex items-center gap-2 px-4 py-2 rounded text-xs font-bold transition-all disabled:opacity-50"
                style={{ background: T, color: NAVY }}>
                {running
                  ? <><RefreshCw className="w-3.5 h-3.5 animate-spin"/> Computing...</>
                  : <><Zap className="w-3.5 h-3.5"/> Run Acquisition</>}
              </button>
            </div>

            {/* Results */}
            {!session && !running && (
              <div className="px-5 py-8 text-center text-slate-500 text-xs font-mono">
                Select a probe and click Run Acquisition to generate a receipt-bound ultrasound session
              </div>
            )}
            {running && (
              <div className="px-5 py-8 text-center">
                <div className="inline-flex items-center gap-2 text-xs font-mono text-primary animate-pulse">
                  <Activity className="w-4 h-4"/> Computing WebCrypto CRTA frame chain...
                </div>
              </div>
            )}
            {session && !running && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="divide-y divide-white/5">
                {/* Session header */}
                <div className="px-5 py-3 flex flex-wrap gap-4 text-[13px] font-mono">
                  <span className="text-slate-500">probe: <span className="text-white">{session.probeSerial}</span></span>
                  <span className="text-slate-500">fw: <span style={{ color: AMBER }}>{session.firmwareHash}</span></span>
                  <span className="text-slate-500">session: <span className="text-white">{session.sessionId}</span></span>
                </div>
                {/* CFG-CR */}
                <div className="px-5 py-3 flex items-center gap-3">
                  <Badge label="CFG-CR" color="border-amber-500/30 text-amber-400" />
                  <span className="text-[13px] font-mono text-slate-400">device config sealed:</span>
                  <span className="text-[13px] font-mono" style={{ color: AMBER }}>{session.cfgCr}</span>
                  <span className="ml-auto"><CheckCircle2 className="w-3.5 h-3.5 text-green-400"/></span>
                </div>
                {/* Frame chain header */}
                <div className="px-5 py-2 text-[13px] font-mono uppercase tracking-widest text-slate-500 flex gap-6">
                  <span className="w-8">FRAME</span>
                  <span className="w-14">FREQ</span>
                  <span className="w-14">DEPTH</span>
                  <span className="flex-1">pHASH</span>
                  <span className="flex-1 hidden md:block">CRTA TAG</span>
                  <span className="w-6 text-right">✓</span>
                </div>
                {/* Frame rows */}
                {session.frames.map(f => (
                  <div key={f.frameIdx} className="px-5 py-2 flex items-center gap-3 hover:bg-white/2 transition-colors text-[13px] font-mono">
                    <span className="w-8 text-slate-500">F{f.frameIdx.toString().padStart(2,"0")}</span>
                    <span className="w-14" style={{ color: CYAN }}>{f.freq_MHz} MHz</span>
                    <span className="w-14 text-slate-400">{f.depth_cm} cm</span>
                    <span className="flex-1 text-slate-300">{f.pHash}</span>
                    <span className="flex-1 hidden md:block" style={{ color: T }}>{f.crtaTag}</span>
                    <span className="w-6 text-right"><CheckCircle2 className="w-3 h-3 text-green-400"/></span>
                  </div>
                ))}
                {/* EVD-CR + COMPLIANCE-CR */}
                <div className="px-5 py-3 flex items-center gap-3">
                  <Badge label="EVD-CR" color="border-blue-500/30 text-blue-400" />
                  <span className="text-[13px] font-mono text-slate-400">session envelope sealed:</span>
                  <span className="text-[13px] font-mono" style={{ color: BLUE }}>{session.evdCr}</span>
                  <span className="ml-auto"><CheckCircle2 className="w-3.5 h-3.5 text-green-400"/></span>
                </div>
                <div className="px-5 py-3 flex items-center gap-3">
                  <Badge label="COMPLIANCE-CR" color="border-green-500/30 text-green-400" />
                  <span className="text-[13px] font-mono text-slate-400">FDA 21 CFR Part 11 + ISO 13485:</span>
                  <span className="text-[13px] font-mono" style={{ color: LIME }}>{session.compCr}</span>
                  <span className="ml-auto"><CheckCircle2 className="w-3.5 h-3.5 text-green-400"/></span>
                </div>
                <div className="px-5 py-3 text-[13px] font-mono text-slate-500 text-center">
                  All hashes computed via WebCrypto (SHA-256 / HMAC-SHA-256) in-browser · no server call
                </div>
              </motion.div>
            )}
          </div>
        </section>

        {/* ── 6 gap cards ── */}
        <section>
          <SectionTitle
            icon={<AlertTriangle className="w-5 h-5"/>}
            title="6 Unresolved Gaps in Medical Ultrasound Integrity"
            sub="Every gap is exploitable in a recall investigation, FDA audit, or malpractice proceeding." />
          <div className="grid md:grid-cols-2 gap-4">
            {GAPS.map((g, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                className="p-4 rounded-xl border border-white/8 bg-white/2 cursor-pointer hover:bg-white/3 transition-colors"
                onClick={() => setExpandedGap(expandedGap === i ? null : i)}>
                <div className="flex items-start gap-3 mb-1">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border mt-0.5"
                    style={{ borderColor: `${g.color}40`, background: `${g.color}12`, color: g.color }}>
                    {g.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white leading-snug">{g.gap}</p>
                  </div>
                  {expandedGap === i
                    ? <ChevronUp className="w-4 h-4 text-slate-500 flex-shrink-0 mt-1"/>
                    : <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0 mt-1"/>}
                </div>
                <AnimatePresence>
                  {expandedGap === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }} className="overflow-hidden">
                      <p className="text-xs text-slate-300 leading-relaxed ml-11 mt-2 pt-2 border-t border-white/5">{g.detail}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Video Codec + Image Gov bridge ── */}
        <section>
          <SectionTitle
            icon={<Film className="w-5 h-5"/>}
            title={<>Video Codec &amp; Image Governance Bridge — NUCLEUS<sup className="text-[13px] relative -top-1 font-bold" style={{ color: T }}>RTOS</sup></>}
            sub="The same FAM-VC temporal pHash chain that governs satellite video and drone footage governs ultrasound frames." />
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-5 py-4 mb-4 text-xs text-cyan-300/80 leading-relaxed">
            FAM-VC (GP-#409–#412) was designed for any frame-rate video stream — surveillance footage, drone telemetry,
            satellite sensor feeds. Medical ultrasound is the same problem: a temporally ordered frame sequence where
            authenticity, continuity, and device provenance must be verifiable. The same receipt chain applies.
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {CODEC_BRIDGES.map((b, i) => (
              <motion.a key={i} href={b.href}
                initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                className="flex items-start gap-3 p-4 rounded-xl border border-white/8 bg-white/2 hover:bg-white/4 transition-colors group">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                  style={{ borderColor: `${b.color}40`, background: `${b.color}12`, color: b.color }}>
                  <Film className="w-4 h-4"/>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors mb-0.5">{b.label}</p>
                  <p className="text-xs text-slate-300 leading-snug">{b.sub}</p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-600 flex-shrink-0 group-hover:text-primary transition-colors mt-0.5"/>
              </motion.a>
            ))}
          </div>
        </section>

        {/* ── Regulatory table ── */}
        <section>
          <SectionTitle
            icon={<FileText className="w-5 h-5"/>}
            title="Regulatory Mapping — Standards Closed by Receipt Chain"
            sub="FDA · IEC · ISO · DICOM · HIPAA" />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="grid grid-cols-3 px-5 py-2.5 border-b border-white/8 text-[13px] font-mono uppercase tracking-widest text-slate-500">
              <span>Standard / Clause</span><span>Requirement</span><span>GP Receipt</span>
            </div>
            {REGS.map((r, i) => (
              <div key={i} className="grid grid-cols-3 px-5 py-3 border-b border-white/5 items-start gap-2 hover:bg-white/2 transition-colors">
                <span className="text-xs font-mono" style={{ color: BLUE }}>{r.code}</span>
                <span className="text-xs text-slate-200">{r.title}</span>
                <Badge label={r.gp} color="border-teal-500/30 text-teal-400" />
              </div>
            ))}
          </div>
        </section>

        {/* ── Patent families ── */}
        <section>
          <SectionTitle
            icon={<Lock className="w-5 h-5"/>}
            title="Patent Families — Medical Imaging Receipt Foundation"
            sub="Three GP patent families underpin the acoustic ultrasound receipt chain." />
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { fam: "FAM-VC", range: "GP-#409–#412", title: "Video Codec Governance",
                receipts: "VCGR-CR · VCTS-CR · VCQM-CR · VCSD-CR",
                desc: "Temporal pHash chain · GOP Merkle root · quality-gate receipt · CRTA iterative frame tag",
                color: T },
              { fam: "FAM-VG", range: "GP-#413–#416", title: "VeriGate Image Governance",
                receipts: "IGVR-CR · IGTS-CR · IGQM-CR · IGSD-CR",
                desc: "pHash Hamming gate · SHA-256 content anchor · Merkle chunk geometry · image anchor schema",
                color: BLUE },
              { fam: "FAM-EM", range: "GP-#421–#424", title: "Embedded AI Governance",
                receipts: "EMGR-CR · EMTS-CR · EMQM-CR · EMSD-CR",
                desc: "On-device AI inference receipt · measurement-to-frame binding · CRTA tag provenance",
                color: PURPLE },
            ].map((p, i) => (
              <div key={i} className="p-4 rounded-xl border border-white/8 bg-white/2">
                <div className="flex items-center gap-2 mb-2">
                  <Badge label={p.fam} color={`border-${["teal","blue","purple"][i]}-500/40 text-${["teal","blue","purple"][i]}-300`} />
                  <span className="text-[13px] font-mono text-slate-500">{p.range}</span>
                </div>
                <p className="text-sm font-bold text-white mb-1">{p.title}</p>
                <p className="text-[13px] font-mono text-slate-300 mb-2">{p.receipts}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── CTA ── */}
        <section>
          <div className="rounded-2xl p-8 border border-white/10 text-center"
            style={{ background: `linear-gradient(135deg, ${CYAN}10, ${T}08, transparent)` }}>
            <h3 className="text-xl font-bold text-white mb-2">
              Every Ultrasound Frame — Verifiable Offline
            </h3>
            <p className="text-slate-300 text-sm mb-6 max-w-xl mx-auto">
              The same receipt chain that makes a drone footage stream auditable makes a cardiac
              echocardiogram auditable. FDA 21 CFR Part 11, ISO 13485, and HIPAA integrity requirements
              are satisfied by the same CRTA frame chain — no separate compliance tooling required.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <a href="/nucleus-video-codec"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                Video Codec Governance <ArrowRight className="w-4 h-4"/>
              </a>
              <a href="/medical-device-chain"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Medical Device Chain <ArrowRight className="w-4 h-4"/>
              </a>
              <a href="/nucleus-image-gov"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Image Governance <ArrowRight className="w-4 h-4"/>
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
