/**
 * CommsChainHub.tsx — Guardian Posse Communications Governance Hub
 *
 * Showcases three GP patent families that close the cryptographic receipt
 * gap in critical-domain communications:
 *   FAM-LCC  Linac Communications Chain        GP-#1171–#1178  (8 inventions)
 *   FAM-SAT  Satellite Communications Chain    GP-#1179–#1186  (8 inventions)
 *   FAM-HRC  Humanoid Robot Comms Chain        GP-#1187–#1194  (8 inventions)
 *
 * Total: 24 inventions · submitted 2026-07-25 · preparing for USPTO filing
 * Co-developed with Brown Federal Services
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Satellite, Radio, Shield, ShieldCheck, Cpu, Activity,
  Zap, Lock, ArrowRight, ArrowUpRight, ExternalLink,
  ChevronDown, ChevronUp, GitBranch, Layers, Globe,
  Bot, Brain, Hand, Eye, RefreshCw, AlertTriangle,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;

// ── Palette ───────────────────────────────────────────────────────────────────
const NAVY   = "#06182B";
const CYAN   = "#22d3ee";
const TEAL   = "#00c8a0";
const LIME   = "#84cc16";
const VIOLET = "#a78bfa";
const AMBER  = "#F59E0B";
const BLUE   = "#60a5fa";
const CORAL  = "#FF6B6B";
const EMERALD= "#34d399";

// ── Tiny atoms ────────────────────────────────────────────────────────────────
function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-bold tracking-wider border"
      style={{ borderColor: `${color}40`, color, background: `${color}12` }}
    >
      {label}
    </span>
  );
}

function ChainFlow({ steps, color }: { steps: string[]; color: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-1.5 py-0.5 rounded"
            style={{ color, background: `${color}15`, border: `1px solid ${color}30` }}>
            {s}
          </span>
          {i < steps.length - 1 && (
            <span style={{ color: `${color}50` }}>→</span>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Invention accordion card ──────────────────────────────────────────────────
interface Invention {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
}

function InventionCard({ inv, color }: { inv: Invention; color: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="rounded-lg border transition-colors cursor-pointer"
      style={{ borderColor: open ? `${color}35` : `${color}18`, background: open ? `${color}08` : `${color}04` }}
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono text-[10px] shrink-0 font-bold" style={{ color }}>{inv.gp}</span>
          <span className="font-mono text-[11px] shrink-0 font-bold text-white/80">{inv.code}</span>
          <span className="text-xs text-slate-300 truncate">{inv.title}</span>
        </div>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 shrink-0" style={{ color }} />
          : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-500" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-2.5 border-t" style={{ borderColor: `${color}18` }}>
              <div className="pt-3 text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${color}cc` }}>
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-600 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Family panel ──────────────────────────────────────────────────────────────
interface FamilyPanelProps {
  icon: React.ReactNode;
  label: string;
  family: string;
  range: string;
  tagline: string;
  color: string;
  what: string;
  inventions: Invention[];
  chainSteps: string[];
  links: { href: string; label: string; icon: React.ReactNode }[];
  standards: string[];
}

function FamilyPanel(p: FamilyPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="rounded-2xl border flex flex-col"
      style={{ borderColor: `${p.color}25`, background: `linear-gradient(160deg, ${p.color}06 0%, #06182b 60%)` }}
    >
      {/* header */}
      <div className="px-6 pt-6 pb-5 border-b" style={{ borderColor: `${p.color}18` }}>
        <div className="flex items-start gap-3 mb-3">
          <div className="p-2 rounded-lg shrink-0" style={{ background: `${p.color}18`, color: p.color }}>
            {p.icon}
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest mb-0.5" style={{ color: `${p.color}80` }}>
              {p.family}
            </div>
            <div className="font-bold text-white text-base leading-snug">{p.label}</div>
            <div className="font-mono text-[10px] mt-0.5" style={{ color: `${p.color}70` }}>{p.range} · 8 inventions</div>
          </div>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed mb-4">{p.tagline}</p>
        {/* what it closes */}
        <div className="rounded-lg p-3 text-xs leading-relaxed text-slate-300"
          style={{ background: `${p.color}08`, border: `1px solid ${p.color}18` }}>
          <span className="font-semibold" style={{ color: p.color }}>What FAM-{p.family.split("FAM-")[1]?.split(" ")[0] || p.family} closes: </span>
          {p.what}
        </div>
      </div>

      {/* inventions */}
      <div className="px-6 py-5 space-y-2 flex-1">
        <div className="font-mono text-[10px] uppercase tracking-widest text-slate-600 mb-3">Invention chain</div>
        {p.inventions.map(inv => (
          <InventionCard key={inv.gp} inv={inv} color={p.color} />
        ))}
      </div>

      {/* session chain flow */}
      <div className="px-6 py-4 border-t" style={{ borderColor: `${p.color}15` }}>
        <div className="font-mono text-[9px] text-slate-600 uppercase tracking-widest mb-2">Session chain flow</div>
        <ChainFlow steps={p.chainSteps} color={p.color} />
      </div>

      {/* standards */}
      <div className="px-6 py-3 border-t" style={{ borderColor: `${p.color}12` }}>
        <div className="font-mono text-[9px] text-slate-600 leading-relaxed">{p.standards.join(" · ")}</div>
      </div>

      {/* links */}
      <div className="px-6 py-4 border-t flex flex-wrap gap-3" style={{ borderColor: `${p.color}15` }}>
        {p.links.map(l => (
          <a key={l.href} href={l.href}
            className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors hover:opacity-80"
            style={{ color: p.color }}>
            {l.icon}{l.label}<ArrowUpRight className="w-3 h-3" />
          </a>
        ))}
      </div>
    </motion.div>
  );
}

// ── Data ──────────────────────────────────────────────────────────────────────

const LCC_INVENTIONS: Invention[] = [
  { gp: "GP-#1171", code: "LCBC", title: "Linac Beam Control Chain",
    gap: "Beam parameter commands execute with no cryptographic receipt binding",
    chain: "Seals energy / dose-rate / MU-set with HMAC + prevLcbcTag before beam enable",
    std: "IEC 60601-2-1 · IEC 62083 · AAPM TG-142 · 21 CFR Part 820" },
  { gp: "GP-#1172", code: "LCDI", title: "Dosimetry Integrity Chain",
    gap: "Ion-chamber readings not bound to commanding beam epoch",
    chain: "Binds per-pulse dose to LCBC receipt + prevLcdiTag — MU gap = non-maskable chain gap",
    std: "AAPM TG-51 · IEC 60731 · 21 CFR Part 11 · NIST SP 800-53" },
  { gp: "GP-#1173", code: "LCIL", title: "Interlock Loop Sovereignty",
    gap: "Hardware and software interlock states can diverge silently",
    chain: "Every interlock transition sealed with HMAC + prevLcilTag; beam_enable conditioned on clearance receipt",
    std: "IEC 60601-2-1 Annex BB · AAPM TG-40 · NRC 10 CFR 35.605 · NIST SP 800-82" },
  { gp: "GP-#1174", code: "LCSF", title: "Linac-to-Imager Sync Frame",
    gap: "Beam pulse and detector readout not cryptographically paired",
    chain: "CRTA tag per (beam_pulse_id, frame_id) pair; frames without sync receipt refused from treatment record",
    std: "IEC 60601-2-68 · AAPM TG-179 · DICOM PS 3.3 RT Image · 21 CFR Part 11" },
  { gp: "GP-#1175", code: "LCPF", title: "Photon Field Governance (MLC)",
    gap: "MLC leaf commands not bound to approved treatment plan",
    chain: "Leaf-position command sealed against plan_CRTA_root + prevLcpfTag; deviation = FAULT-CR",
    std: "IEC 60601-2-1 · AAPM TG-142 · DICOM RT Plan SOP · NRC 10 CFR 35" },
  { gp: "GP-#1176", code: "LCQV", title: "Linac QA Verification Chain",
    gap: "Daily QA results not chained to machine baseline — overrides silent",
    chain: "QA measurement sealed against machine_baseline; OPEN-CR blocks clinical use until physicist attestation",
    std: "AAPM TG-142 · ACR-ASTRO Practice Parameter · IEC 60601-2-1 · 21 CFR Part 11" },
  { gp: "GP-#1177", code: "LCMT", title: "Multi-Modal Treatment Session Chain",
    gap: "Five independent telemetry streams with no unified session receipt",
    chain: "LCBC + LCDI + LCIL + LCSF + LCPF roots → session Merkle root under ML-DSA-65",
    std: "AAPM TG-275 · IEC 62083 · 21 CFR Part 11 · DICOM RT Record · NRC 10 CFR 35" },
  { gp: "GP-#1178", code: "LCSD-CR", title: "Linac Comms Chain Service Declaration",
    gap: "No single artifact binds all linac chains for multi-year audit",
    chain: "7 FAM-LCC roots → Merkle root · dual ML-DSA-65 co-sig (facility QMP + GP)",
    std: "IEC 60601-2-1 · AAPM TG-142 · 21 CFR Part 820 · 10 CFR 35 · NSA CNSA 2.0" },
];

const SAT_INVENTIONS: Invention[] = [
  { gp: "GP-#1179", code: "SATBC", title: "Satellite Beam Control Chain",
    gap: "Telecommands execute with no cryptographic receipt binding",
    chain: "Seals each TC (TC_id, param_set, epoch) with HMAC + prevSatbcTag; missing ACK = FAULT-CR",
    std: "CCSDS 232.0-B-4 · ECSS-E-ST-70-41C · NIST SP 800-53 · NSA CNSA 2.0" },
  { gp: "GP-#1180", code: "SATDI", title: "Satellite Doppler Integrity Chain",
    gap: "Doppler shift not bound to predicted orbital ephemeris — spoofing undetectable",
    chain: "Binds per-pass Doppler to ephemeris_receipt + prevSatdiTag; deviation >3σ = SPOOF-CR",
    std: "CCSDS 401.0-B · ITU-R S.1540 · NIST SP 800-53 · 47 CFR Part 25" },
  { gp: "GP-#1181", code: "SATTM", title: "Satellite Telemetry Manifest Chain",
    gap: "Housekeeping frames not bound to commanding context — replay attacks invisible",
    chain: "Seals HK_frame (power, thermal, attitude) against SATBC_receipt + prevSattmTag",
    std: "CCSDS 133.0-B-2 · ECSS-E-ST-70-41C · NIST SP 800-53 · NASA-HDBK-4001" },
  { gp: "GP-#1182", code: "SATIL", title: "Satellite Interlock Loop Sovereignty",
    gap: "Safe-mode recovery commands not conditioned on signed clearance — exploitable window",
    chain: "Seals safe_mode_transition with HMAC + prevSatilTag; unsigned recovery = BLOCK-CR",
    std: "CCSDS 350.0-G-3 · ECSS-E-ST-70-41C · NIST SP 800-53 · MIL-STD-1553" },
  { gp: "GP-#1183", code: "SATPF", title: "Satellite Payload Frame Governance",
    gap: "Downlinked payload frames not cryptographically bound to spacecraft state at capture",
    chain: "CRTA tag per (frame_id, sensor_state_hash, acquisition_epoch) + prevSatpfTag",
    std: "CCSDS 722.1-B-1 · ITAR Part 121 · NIST SP 800-53 · NSA CNSA 2.0 · EO 14028" },
  { gp: "GP-#1184", code: "SATQV", title: "Satellite QA Verification Chain",
    gap: "Ground station contact-window measurements not chained to station baseline",
    chain: "Each contact measurement sealed against station_baseline + prevSatqvTag; OPEN-CR blocks mission-critical downlinks",
    std: "ITU-R S.524 · 47 CFR Part 25 · ECSS-E-ST-70 · NIST SP 800-53 · CCSDS 401.0-B" },
  { gp: "GP-#1185", code: "SATMT", title: "Satellite Multi-Modal Mission Chain",
    gap: "Five sub-chains with no unified contact-window receipt",
    chain: "SATBC + SATDI + SATTM + SATIL + SATPF → session Merkle root under ML-DSA-65",
    std: "CCSDS 350.0-G-3 · ITAR Part 121 · NIST SP 800-53 · NASA-STD-8739.8" },
  { gp: "GP-#1186", code: "SATSD-CR", title: "Satellite Comms Chain Service Declaration",
    gap: "No single artifact binds all satellite chains for ITU/FCC/DoD audit",
    chain: "6 FAM-SAT roots → Merkle root · dual ML-DSA-65 co-sig (mission operator + GP)",
    std: "CCSDS 350.0-G-3 · ITU-R S.1540 · ITAR Part 121 · NIST SP 800-53 · NSA CNSA 2.0" },
];

const HRC_INVENTIONS: Invention[] = [
  { gp: "GP-#1187", code: "HRBC", title: "Humanoid Robot Body Control Chain",
    gap: "Joint commands executed with no cryptographic receipt binding",
    chain: "Seals each joint_command (joint_id, target, torque_limit) with HMAC + prevHrbcTag; unacknowledged motion = HOLD-CR",
    std: "ISO 10218-1 · IEC 61800-5-2 · ISO/TS 15066 · NIST SP 800-53" },
  { gp: "GP-#1188", code: "HRSI", title: "Humanoid Robot Sensor Integrity Chain",
    gap: "Sensor fusion output not bound to individual sensor readings that produced it",
    chain: "Seals fused_frame (vision_hash, proprioception, haptic) against prevHrsiTag + HRBC epoch",
    std: "ISO 9283 · IEC 61496 · ISO/TS 15066 · NIST SP 800-53" },
  { gp: "GP-#1189", code: "HRIL", title: "Humanoid Robot Interlock Loop Sovereignty",
    gap: "E-stop clearance not conditioned on signed receipt — override exploitable",
    chain: "Seals interlock_event with HMAC + prevHrilTag; unsigned clearance = BLOCK-CR, motion prevented",
    std: "ISO 10218-1/2 · IEC 62061 · ISO 13849 · ANSI/RIA R15.06 · NIST SP 800-82" },
  { gp: "GP-#1190", code: "HRCP", title: "Humanoid Robot Command Protocol Chain",
    gap: "Robot action not traceable to specific human intent — autonomy audit fails",
    chain: "Seals human_command (modality, operator_id_hash, intent_class, confidence) + prevHrcpTag before joint commands issued",
    std: "ISO/TR 20218 · IEC 61508 · ISO 10218 · NIST AI RMF · EU AI Act Annex I" },
  { gp: "GP-#1191", code: "HRPF", title: "Humanoid Robot Perception Frame Governance",
    gap: "Robot action can be executed on spoofed or stale vision frames undetected",
    chain: "CRTA tag per (frame_id, raw_hash, model_version_hash, inference_epoch) + prevHrpfTag; missing = PERCEPTION-FAULT-CR",
    std: "ISO/IEC 25024 · ISO 10218 · NIST AI RMF · EU AI Act Annex I · IEC 61508 SIL-3" },
  { gp: "GP-#1192", code: "HRQV", title: "Humanoid Robot QA Verification Chain",
    gap: "Periodic safety checks not chained to robot baseline — out-of-tolerance results overridable",
    chain: "QA measurement sealed against robot_baseline + prevHrqvTag; OPEN-CR suspends autonomy until technician attestation",
    std: "ISO 9283 · ISO 10218 · IEC 61508 · ANSI/RIA R15.06 · OSHA 29 CFR 1910.217" },
  { gp: "GP-#1193", code: "HRMT", title: "Humanoid Robot Multi-Modal Session Chain",
    gap: "Five independent robot sub-chains with no unified deployment receipt",
    chain: "HRBC + HRSI + HRIL + HRCP + HRPF → session Merkle root under ML-DSA-65",
    std: "ISO 10218-1/2 · ISO/TS 15066 · IEC 62061 · EU AI Act Annex I · NIST AI RMF" },
  { gp: "GP-#1194", code: "HRSD-CR", title: "Humanoid Robot Comms Chain Service Declaration",
    gap: "No single artifact binds all robot comms chains for CE/UL/OSHA audit",
    chain: "6 FAM-HRC roots → Merkle root · dual ML-DSA-65 co-sig (facility operator + GP)",
    std: "ISO 10218 · IEC 62061 · ANSI/RIA R15.06 · EU AI Act · NSA CNSA 2.0 · OSHA 29 CFR 1910.217" },
];

// ── Page ──────────────────────────────────────────────────────────────────────
export default function CommsChainHub() {
  return (
    <div className="min-h-screen bg-[#040d18] text-white font-sans pb-24">

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        {/* ambient glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[400px] rounded-full opacity-30"
            style={{ background: `radial-gradient(circle, ${CYAN}18 0%, transparent 70%)` }} />
          <div className="absolute top-0 right-1/4 w-[600px] h-[400px] rounded-full opacity-20"
            style={{ background: `radial-gradient(circle, ${LIME}15 0%, transparent 70%)` }} />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] rounded-full opacity-15"
            style={{ background: `radial-gradient(circle, ${TEAL}20 0%, transparent 70%)` }} />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 pt-16 pb-14">
          {/* eyebrow */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex flex-wrap items-center justify-center gap-2 mb-8"
          >
            <Badge label="FAM-LCC · Linac" color={CYAN} />
            <Badge label="FAM-SAT · Satellite" color={TEAL} />
            <Badge label="FAM-HRC · Humanoid Robot" color={LIME} />
            <Badge label="24 inventions · GP-#1171–#1194" color={AMBER} />
            <Badge label="stage: preparing" color={VIOLET} />
          </motion.div>

          {/* headline */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="text-center mb-8"
          >
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-none mb-4">
              <span style={{ color: CYAN }}>GP</span> Communications{" "}
              <span style={{ color: TEAL }}>Governance</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-400 max-w-3xl mx-auto leading-relaxed">
              Three patent families. Three critical domains. One common gap —
              no existing system binds communications telemetry into a single
              cryptographic session receipt verifiable without system access.
              <strong className="text-white"> Guardian Posse closes all three.</strong>
            </p>
          </motion.div>

          {/* stat strip */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="flex flex-wrap items-center justify-center gap-8"
          >
            {[
              { n: "24", label: "New inventions", color: CYAN },
              { n: "3",  label: "Critical domains", color: TEAL },
              { n: "ML-DSA-65", label: "Dual co-signature", color: VIOLET },
              { n: "CNSA 2.0", label: "Post-quantum ready", color: AMBER },
            ].map(s => (
              <div key={s.label} className="text-center">
                <div className="text-2xl font-bold font-mono leading-none mb-1" style={{ color: s.color }}>{s.n}</div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">{s.label}</div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Common Gap ── */}
      <section className="mx-auto max-w-6xl px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.15 }}
          className="rounded-2xl border border-slate-700/60 p-7 mb-12"
          style={{ background: "linear-gradient(135deg, rgba(34,211,238,0.04) 0%, rgba(6,24,43,0.8) 50%, rgba(132,204,22,0.03) 100%)" }}
        >
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-4">
            The common gap · what all three domains share
          </div>
          <div className="grid sm:grid-cols-3 gap-6">
            {[
              { icon: <Activity className="w-5 h-5" />, color: CYAN,
                domain: "Linac treatment session",
                gap: "Beam control, dosimetry, interlock, imaging-sync, and MLC field shape all logged separately. No unified session receipt exists. ACR/AAPM/NRC inspectors cannot verify treatment integrity without system access." },
              { icon: <Satellite className="w-5 h-5" />, color: TEAL,
                domain: "Satellite contact window",
                gap: "Telecommands, housekeeping telemetry, Doppler integrity, and payload frames stored in separate mission databases. No single contact-window receipt verifiable by ITU, FCC, or DoD without system access." },
              { icon: <Bot className="w-5 h-5" />, color: LIME,
                domain: "Humanoid robot deployment",
                gap: "Joint commands, sensor fusion, interlocks, human intent commands, and perception frames recorded independently. No unified session receipt verifiable by CE, UL, or OSHA without system access." },
            ].map(g => (
              <div key={g.domain} className="flex flex-col gap-3">
                <div className="flex items-center gap-2" style={{ color: g.color }}>
                  {g.icon}
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider">{g.domain}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{g.gap}</p>
                <div className="text-xs font-semibold" style={{ color: g.color }}>
                  GP closes this with a Merkle-rooted session receipt + dual ML-DSA-65 co-signature.
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* ── Three family panels ── */}
        <div className="grid lg:grid-cols-3 gap-6">
          <FamilyPanel
            icon={<Activity className="w-5 h-5" />}
            label="Linac Communications Chain"
            family="FAM-LCC"
            range="GP-#1171–#1178"
            color={CYAN}
            tagline="Governs the full communications stack of a radiotherapy linear accelerator — from beam parameter commands to dosimetry pulses, interlock transitions, imaging-sync frames, and MLC field-shape governance."
            what="Every linac session generates 5 independent telemetry streams with no unified receipt. FAM-LCC introduces CRTA-anchored chains across all streams → single LCMT Merkle root → LCSD-CR dual co-signature verifiable by ACR, AAPM, and NRC without system access."
            inventions={LCC_INVENTIONS}
            chainSteps={["LCBC", "LCDI", "LCIL", "LCSF", "LCPF", "LCQV", "LCMT", "LCSD-CR"]}
            standards={["IEC 60601-2-1", "AAPM TG-275", "21 CFR Part 820", "NRC 10 CFR 35", "NSA CNSA 2.0", "NIST SP 800-53"]}
            links={[
              { href: `${BASE}linac`, label: "Linac Optical Lab", icon: <Activity className="w-3.5 h-3.5" /> },
              { href: `${BASE}nuclear-telemetry`, label: "Nuclear Telemetry", icon: <Shield className="w-3.5 h-3.5" /> },
            ]}
          />

          <FamilyPanel
            icon={<Satellite className="w-5 h-5" />}
            label="Satellite Communications Chain"
            family="FAM-SAT"
            range="GP-#1179–#1186"
            color={TEAL}
            tagline="Governs the full spacecraft communications stack — uplink/downlink command governance, Doppler integrity verification, housekeeping telemetry chains, safe-mode interlock sovereignty, and payload frame custody."
            what="No existing system binds telecommands, Doppler telemetry, housekeeping frames, and payload data into a single contact-window receipt. FAM-SAT introduces CRTA-anchored chains across all streams → SATMT Merkle root → SATSD-CR verifiable by ITU, FCC, DoD, and allied launch authorities."
            inventions={SAT_INVENTIONS}
            chainSteps={["SATBC", "SATDI", "SATTM", "SATIL", "SATPF", "SATQV", "SATMT", "SATSD-CR"]}
            standards={["CCSDS 350.0-G-3", "ITU-R S.1540", "ITAR Part 121", "47 CFR Part 25", "NSA CNSA 2.0", "EO 14028"]}
            links={[
              { href: `${BASE}satellite-telemetry`, label: "Satellite Telemetry", icon: <Satellite className="w-3.5 h-3.5" /> },
              { href: `${BASE}satellite-relay-node`, label: "Relay Node", icon: <Radio className="w-3.5 h-3.5" /> },
              { href: `${BASE}satellite-observed-dark`, label: "Dark Receipt", icon: <Eye className="w-3.5 h-3.5" /> },
            ]}
          />

          <FamilyPanel
            icon={<Bot className="w-5 h-5" />}
            label="Humanoid Robot Comms Chain"
            family="FAM-HRC"
            range="GP-#1187–#1194"
            color={LIME}
            tagline="Governs the full humanoid robot communications stack — body control receipts, sensor fusion integrity, interlock sovereignty, human intent command traceability, perception frame governance, and QA verification."
            what="Humanoid robots generate joint commands, sensor fusion, interlock events, human intent commands, and perception frames with no unified deployment receipt. FAM-HRC introduces CRTA-anchored chains → HRMT Merkle root → HRSD-CR dual co-signature verifiable by CE, UL, OSHA, and ISO auditors."
            inventions={HRC_INVENTIONS}
            chainSteps={["HRBC", "HRSI", "HRIL", "HRCP", "HRPF", "HRQV", "HRMT", "HRSD-CR"]}
            standards={["ISO 10218-1/2", "IEC 62061", "ISO/TS 15066", "EU AI Act Annex I", "NIST AI RMF", "ANSI/RIA R15.06"]}
            links={[
              { href: `${BASE}pcm-humanoid`, label: "PCM^bot Platform", icon: <Bot className="w-3.5 h-3.5" /> },
              { href: `${BASE}pcm-humanoid-spec`, label: "Robot Spec", icon: <Brain className="w-3.5 h-3.5" /> },
              { href: `${BASE}pcm-humanoid-governance`, label: "Governance", icon: <Shield className="w-3.5 h-3.5" /> },
            ]}
          />
        </div>
      </section>

      {/* ── Why GP Comms Governance ── */}
      <section className="mx-auto max-w-6xl px-6 pb-12">
        <div className="rounded-2xl border border-slate-700/60 p-8"
          style={{ background: "linear-gradient(135deg, rgba(167,139,250,0.04) 0%, #040d18 60%)" }}>
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            Why GP communications governance · the common architecture
          </div>
          <div className="grid sm:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Same pattern. Three domains.</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Every critical-domain communication system generates multiple independent telemetry streams.
                Every one of those systems stores them separately. None produces a unified session receipt
                that a regulator can verify without system access. FAM-LCC, FAM-SAT, and FAM-HRC apply
                the same CRTA-anchored chain pattern across all three — bind the streams, commit to a
                session Merkle root, dual co-sign under ML-DSA-65.
              </p>
              <p className="text-sm text-slate-400 leading-relaxed">
                The dual co-signature (facility operator + Guardian Posse) means the receipt is independently
                verifiable by accreditation bodies, auditors, and insurers — without contacting the facility
                or the platform. That is the governance gap no existing system closes.
              </p>
            </div>
            <div className="space-y-3">
              {[
                { icon: <ShieldCheck className="w-4 h-4" />, color: CYAN,
                  title: "CRTA chain per telemetry stream",
                  body: "Each stream gets its own anchored chain — beam control, dosimetry, interlock, imaging-sync, payload frame. Gaps are non-maskable." },
                { icon: <GitBranch className="w-4 h-4" />, color: TEAL,
                  title: "Session Merkle root unifies all streams",
                  body: "LCMT / SATMT / HRMT commits all sub-chain roots into one Merkle root per session. Any open sub-chain propagates as an open root." },
                { icon: <Lock className="w-4 h-4" />, color: VIOLET,
                  title: "ML-DSA-65 dual co-signature",
                  body: "SD-CR sealed under dual post-quantum signatures — facility authority + Guardian Posse. Verifiable forever, without system access." },
                { icon: <Globe className="w-4 h-4" />, color: LIME,
                  title: "Domain-specific regulatory mapping",
                  body: "LCC → ACR/AAPM/NRC. SAT → ITU/FCC/DoD. HRC → CE/UL/OSHA/ISO. Each family maps its chain to the exact inspectors who will ask for it." },
              ].map(f => (
                <div key={f.title} className="flex gap-3 items-start">
                  <div className="p-1.5 rounded-lg shrink-0 mt-0.5" style={{ background: `${f.color}15`, color: f.color }}>
                    {f.icon}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white mb-0.5">{f.title}</div>
                    <div className="text-xs text-slate-500 leading-relaxed">{f.body}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer links ── */}
      <section className="mx-auto max-w-6xl px-6">
        <div className="rounded-xl border border-slate-800 p-6 flex flex-wrap gap-4 items-center justify-between">
          <div className="font-mono text-[10px] text-slate-600 uppercase tracking-widest">
            Part of the GP Communications Governance suite · 24 inventions · GP-#1171–#1194
          </div>
          <div className="flex flex-wrap gap-3">
            {[
              { href: `${BASE}verigate-pi-testbed`, label: "VeriGate spec", color: CYAN },
              { href: `${BASE}cmmc`, label: "CMMC posture", color: TEAL },
              { href: `${BASE}`, label: "All platforms", color: VIOLET },
            ].map(l => (
              <a key={l.href} href={l.href}
                className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-70"
                style={{ color: l.color }}>
                {l.label} <ArrowUpRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
