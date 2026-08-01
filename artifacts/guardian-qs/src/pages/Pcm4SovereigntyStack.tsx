/**
 * Pcm4SovereigntyStack.tsx — FAM-PCM4 Rev 1.0
 *
 * The Four-Convergence PCM Professional Cognitive Machine Stack
 * GP-#1733–#1742 · Patent GP-NP-63 · Filed 2026-08-01
 *
 * Four disciplines share the acronym PCM across engineering history.
 * GP unifies them into a single Pi-deployed sovereignty kernel for every vertical.
 *
 *   Pulse Control Memory    → deterministic RTOS-timed memory access (no side-channels)
 *   Phase Control Modulation → sensor signal I/O at Pi GPIO, phase drift = anomaly
 *   Pulse Control Modulation → PCM^RTOS codec: compression + CodeBook encryption
 *   Professional Cognitive   → domain AI inference, WCET-bounded, CRTA-receipted
 *                   Machine
 *
 * Route: /pcm4-stack
 */

import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  Cpu, Brain, Radio, Lock, Layers, Zap, Activity,
  Hash, Network, Package, ArrowRight, CheckCircle2,
  ShieldCheck, Atom, Heart, Scale, Bug, Server,
  GitMerge, BarChart3, Gauge, Wifi,
} from "lucide-react";

// ── Palette ─────────────────────────────────────────────────────────────────
const GOLD    = "#D4FF00";
const INDIGO  = "#818CF8";
const EMERALD = "#10B981";
const CYAN    = "#22D3EE";
const VIOLET  = "#A78BFA";
const ROSE    = "#FB7185";
const AMBER   = "#F59E0B";
const BG      = "#030810";
const CARD    = "#060c1a";
const BORDER  = "#0d1830";

function FadeIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.48, delay }}
    >
      {children}
    </motion.div>
  );
}

// ── Layer card — the four PCM disciplines ────────────────────────────────────
function LayerCard({
  num, acronym, expansion, role, color, icon: Icon, detail,
}: {
  num: string; acronym: string; expansion: string; role: string;
  color: string; icon: React.ElementType; detail: string;
}) {
  return (
    <div
      className="rounded-xl border p-5 space-y-3 relative overflow-hidden"
      style={{ background: CARD, borderColor: `${color}30` }}
    >
      {/* layer number watermark */}
      <div
        className="absolute top-3 right-4 text-[56px] font-black leading-none select-none pointer-events-none"
        style={{ color: `${color}08` }}
      >
        {num}
      </div>
      <div className="flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: `${color}18`, border: `1px solid ${color}35` }}
        >
          <Icon size={17} style={{ color }} />
        </div>
        <div>
          <div
            className="text-[9px] font-mono tracking-[0.2em] uppercase"
            style={{ color: `${color}80` }}
          >
            Layer {num} · PCM
          </div>
          <div className="text-sm font-bold text-white">{acronym}</div>
        </div>
      </div>
      <div>
        <div className="text-xs font-semibold" style={{ color }}>{expansion}</div>
        <div className="text-[10px] text-white/40 mt-0.5 font-mono uppercase tracking-widest">{role}</div>
      </div>
      <p className="text-xs text-white/55 leading-relaxed">{detail}</p>
    </div>
  );
}

// ── Invention card ───────────────────────────────────────────────────────────
function InventionCard({ gp, code, title, desc, icon: Icon, color, tags }: {
  gp: string; code: string; title: string; desc: string;
  icon: React.ElementType; color: string; tags: string[];
}) {
  return (
    <FadeIn>
      <div
        className="rounded-xl border p-5 space-y-3"
        style={{ background: CARD, borderColor: BORDER }}
      >
        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: `${color}18`, border: `1px solid ${color}35` }}
          >
            <Icon size={15} style={{ color }} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
              <span className="font-mono text-[9px] tracking-[0.2em] uppercase text-white/35">{gp}</span>
              <span
                className="font-mono text-[9px] tracking-[0.12em] px-1.5 py-0.5 rounded border"
                style={{ color, borderColor: `${color}40`, background: `${color}10` }}
              >
                {code}
              </span>
            </div>
            <h3 className="text-sm font-bold text-white leading-snug">{title}</h3>
          </div>
        </div>
        <p className="text-xs text-white/55 leading-relaxed">{desc}</p>
        <div className="flex flex-wrap gap-1.5">
          {tags.map(t => (
            <span
              key={t}
              className="text-[9px] font-mono px-2 py-0.5 rounded-full border text-white/45"
              style={{ borderColor: BORDER, background: "#ffffff08" }}
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    </FadeIn>
  );
}

// ── Vertical agent pill ──────────────────────────────────────────────────────
function VerticalAgent({
  icon: Icon, label, sub, color, code, gp,
}: {
  icon: React.ElementType; label: string; sub: string;
  color: string; code: string; gp: string;
}) {
  return (
    <div
      className="flex items-center gap-3 px-4 py-3.5 rounded-xl border"
      style={{ background: `${color}07`, borderColor: `${color}28` }}
    >
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: `${color}18` }}
      >
        <Icon size={16} style={{ color }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-bold text-white">{label}</div>
        <div className="text-[9px] font-mono text-white/35 mt-0.5">{sub}</div>
      </div>
      <div className="text-right flex-shrink-0">
        <div
          className="text-[9px] font-mono px-1.5 py-0.5 rounded border"
          style={{ color, borderColor: `${color}40`, background: `${color}10` }}
        >
          {code}
        </div>
        <div className="text-[8px] font-mono text-white/25 mt-0.5">{gp}</div>
      </div>
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function Pcm4SovereigntyStack() {
  return (
    <div className="min-h-screen" style={{ background: BG, color: "#fff" }}>

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b" style={{ borderColor: BORDER }}>
        <div className="absolute inset-0 pointer-events-none">
          <div
            className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[500px] rounded-full opacity-[0.06] blur-[130px]"
            style={{ background: `radial-gradient(ellipse, ${VIOLET} 0%, ${CYAN} 40%, ${GOLD} 80%, transparent 100%)` }}
          />
        </div>

        <div className="relative max-w-5xl mx-auto px-6 py-16 md:py-24 space-y-6">
          <FadeIn>
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <span
                className="text-[10px] font-mono tracking-[0.22em] uppercase px-3 py-1 rounded-full border"
                style={{ color: VIOLET, borderColor: `${VIOLET}40`, background: `${VIOLET}0d` }}
              >
                FAM-PCM4 · GP-#1733–#1742 · Patent GP-NP-63
              </span>
              <span
                className="text-[10px] font-mono tracking-[0.16em] uppercase px-3 py-1 rounded-full border"
                style={{ color: GOLD, borderColor: `${GOLD}40`, background: `${GOLD}0d` }}
              >
                Four-Convergence Invention
              </span>
            </div>

            <h1 className="text-3xl md:text-5xl font-black leading-tight tracking-tight">
              <span style={{ color: VIOLET }}>PCM</span>
              <sup className="text-lg md:text-2xl" style={{ color: GOLD }}>4</sup>
              <span className="text-white"> Professional Cognitive</span>
              <br />
              <span className="text-white">Machine Sovereignty Stack</span>
            </h1>

            <p className="text-sm md:text-base text-white/55 max-w-2xl leading-relaxed mt-4">
              Four engineering disciplines share the acronym PCM across a century of science.
              GP unifies them for the first time into a single sovereignty kernel —
              deployed on a Pi, receipted by VeriGate, and available as a white-label
              professional cognitive agent for every regulated vertical.
            </p>
          </FadeIn>

          {/* equation display */}
          <FadeIn delay={0.1}>
            <div
              className="rounded-2xl border px-6 py-5 font-mono text-center space-y-2"
              style={{ background: `${VIOLET}08`, borderColor: `${VIOLET}25` }}
            >
              <div className="text-[11px] text-white/35 uppercase tracking-widest mb-3">The Convergence Equation</div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs md:text-sm">
                {[
                  { label: "Pulse Control Memory",     color: CYAN,    abbr: "PCM¹" },
                  { label: "+",                         color: "rgba(255,255,255,0.2)", abbr: null },
                  { label: "Phase Control Modulation",  color: EMERALD, abbr: "PCM²" },
                  { label: "+",                         color: "rgba(255,255,255,0.2)", abbr: null },
                  { label: "Pulse Control Modulation",  color: AMBER,   abbr: "PCM³" },
                  { label: "+",                         color: "rgba(255,255,255,0.2)", abbr: null },
                  { label: "Professional Cognitive Machine", color: VIOLET, abbr: "PCM⁴" },
                ].map((item, i) =>
                  item.abbr ? (
                    <span key={i} className="flex flex-col items-center">
                      <span className="font-bold" style={{ color: item.color }}>{item.abbr}</span>
                      <span className="text-[9px] text-white/30 max-w-[100px] leading-tight text-center">{item.label}</span>
                    </span>
                  ) : (
                    <span key={i} className="text-base font-thin" style={{ color: item.color }}>{item.label}</span>
                  )
                )}
                <span className="text-white/30 text-base">=</span>
                <span
                  className="font-black text-base px-3 py-1 rounded-lg border"
                  style={{ color: GOLD, borderColor: `${GOLD}40`, background: `${GOLD}10` }}
                >
                  GP Pi Sovereignty
                </span>
              </div>
            </div>
          </FadeIn>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-14 space-y-16">

        {/* ── Four layers ── */}
        <section className="space-y-5">
          <FadeIn>
            <h2 className="text-lg font-bold text-white">The Four PCM Layers</h2>
            <p className="text-xs text-white/40 mt-1 max-w-2xl leading-relaxed">
              Each layer is independently patented, independently verifiable, and passes
              its output directly into the layer above. GP_RTOS enforces the boundary between
              each layer with WCET-certified task slots. No layer can be skipped or spoofed.
            </p>
          </FadeIn>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <LayerCard
              num="1" acronym="Pulse Control Memory" color={CYAN} icon={Cpu}
              expansion="Deterministic RTOS-Timed Memory"
              role="Hardware substrate · No side-channels"
              detail="GP_RTOS assigns every memory read/write a WCET-certified time slot at interrupt priority. Timing jitter — the root cause of memory side-channel attacks against AI models — is structurally eliminated before the first byte of model data is accessed."
            />
            <LayerCard
              num="2" acronym="Phase Control Modulation" color={EMERALD} icon={Radio}
              expansion="Sensor Signal Sovereignty"
              role="GPIO → Codec Bridge · Phase drift = anomaly"
              detail="Pi GPIO reads phase-modulated sensor signals across every domain — radiation, SCADA, ECG, sonar, network packets. Phase drift beyond the certified envelope triggers an anomaly receipt before the signal enters the cognitive layer. Real-world physics anchored in cryptography."
            />
            <LayerCard
              num="3" acronym="Pulse Control Modulation" color={AMBER} icon={Lock}
              expansion="PCM^RTOS Codec Sovereignty"
              role="Compression · CodeBook Encryption"
              detail="GP's PCM^RTOS codec compresses and encrypts all data flowing between the sensor bridge and the cognitive engine. The CodeBook is the only decryption key — stored in GP_RTOS secure memory (Layer 1). Cognitive inference never touches plaintext sensor data."
            />
            <LayerCard
              num="4" acronym="Professional Cognitive Machine" color={VIOLET} icon={Brain}
              expansion="Domain AI at Hardware Speed"
              role="WCET-Bounded · CRTA-Receipted · Vertical-Specific"
              detail="The Pi is not running a general chatbot. It runs a domain-expert cognitive engine: calibrated for one vertical, WCET-scheduled by GP_RTOS, fed only codec-decrypted sensor data from Layer 3, and sealing every output with a VeriGate CRTA Merkle receipt."
            />
          </div>
        </section>

        {/* ── Layer flow diagram ── */}
        <FadeIn>
          <div
            className="rounded-2xl border p-6 space-y-3"
            style={{ background: CARD, borderColor: BORDER }}
          >
            <div className="text-xs font-bold text-white mb-2">PCM⁴ Data Flow — Pi Edge Node</div>
            <div className="flex flex-col gap-2">
              {[
                { label: "Real-World Sensor",       sub: "Radiation · SCADA · ECG · Sonar · Packets",                       color: EMERALD, Icon: Radio      },
                { label: "↓ Phase Control Modulation (PCM²)",  sub: "GPIO phase-lock · drift anomaly receipt · CRTA stamp",  color: EMERALD, Icon: Activity   },
                { label: "↓ Pulse Control Modulation (PCM³)",  sub: "PCM^RTOS compress + CodeBook encrypt",                  color: AMBER,   Icon: Lock       },
                { label: "↓ Pulse Control Memory (PCM¹)",      sub: "WCET-bounded memory slot · no side-channel",            color: CYAN,    Icon: Cpu        },
                { label: "↓ Professional Cognitive Machine (PCM⁴)", sub: "Domain inference · WCET-scheduled · CRTA receipt", color: VIOLET,  Icon: Brain      },
                { label: "↓ VeriGate Merkle Root",             sub: "CRTA receipt → composite Merkle → signed audit pack",   color: GOLD,    Icon: Hash       },
              ].map((row, i) => (
                <motion.div
                  key={row.label}
                  initial={{ opacity: 0, x: -8 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: i * 0.05 }}
                  className="flex items-center gap-3 px-4 py-2.5 rounded-lg"
                  style={{ background: `${row.color}07`, border: `1px solid ${row.color}20` }}
                >
                  <row.Icon size={14} style={{ color: row.color }} className="flex-shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-white">{row.label}</div>
                    <div className="text-[9px] font-mono text-white/35 mt-0.5">{row.sub}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </FadeIn>

        {/* ── Vertical Agents ── */}
        <section className="space-y-5">
          <FadeIn>
            <h2 className="text-lg font-bold text-white">Professional Cognitive Machine Agents — All Verticals</h2>
            <p className="text-xs text-white/40 mt-1 max-w-2xl leading-relaxed">
              Each vertical gets its own PCM⁴ agent: domain-calibrated cognitive inference,
              phase-modulated sensor bridge, PCM codec sovereignty, and RTOS memory bounds —
              all pre-certified and Pi-deployable in one white-label pack.
            </p>
          </FadeIn>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VerticalAgent
              icon={Atom}       color={CYAN}    gp="GP-#1737" code="PCMNA-CR"
              label="Nuclear D&D Agent"
              sub="Dose / MARSSIM / NRC 10 CFR 73.54 · Phase-modulated radiation sensors · ALARA receipts"
            />
            <VerticalAgent
              icon={Activity}   color={EMERALD} gp="GP-#1738" code="PCMOA-CR"
              label="OT / ICS Agent"
              sub="SCADA anomaly · NERC CIP · IEC 62443 · Phase-modulated industrial signal bridge"
            />
            <VerticalAgent
              icon={Heart}      color={ROSE}    gp="GP-#1739" code="PCMMA-CR"
              label="Clinical Medical Agent"
              sub="ECG / EEG / CIED · Phase-modulated biomedical I/O · HIPAA-receipted inference"
            />
            <VerticalAgent
              icon={Bug}        color={AMBER}   gp="GP-#1740" code="PCMCA-CR"
              label="Cyber / CMMC Agent"
              sub="Network packet timing analysis · CMMC L2 evidence · Threat receipt chain"
            />
            <VerticalAgent
              icon={Scale}      color={VIOLET}  gp="GP-#1741" code="PCMLA-CR"
              label="Legal Reasoning Agent"
              sub="Document hash-pulse analysis · ABA citations · VeriGate evidence chain"
            />
            <VerticalAgent
              icon={Wifi}       color={GOLD}    gp="GP-#1742" code="PCMSA-CR"
              label="Sovereign Comms Agent"
              sub="Phase-modulated RF / mesh · PCM codec relay · CRTA-receipted every hop"
            />
          </div>
        </section>

        {/* ── 10 Inventions ── */}
        <section className="space-y-6">
          <FadeIn>
            <div className="flex items-center gap-3 flex-wrap">
              <div
                className="text-[10px] font-mono tracking-[0.18em] uppercase px-2.5 py-1 rounded border"
                style={{ color: VIOLET, borderColor: `${VIOLET}40`, background: `${VIOLET}0a` }}
              >
                10 Patent-Pending Inventions
              </div>
              <span className="text-xs text-white/30 font-mono">GP-#1733–#1742 · GP-NP-63</span>
            </div>
            <h2 className="text-lg font-bold text-white mt-2">Invention Detail</h2>
          </FadeIn>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InventionCard
              gp="GP-#1733" code="PCM4USK-CR" color={VIOLET} icon={Layers}
              title="PCM⁴ Unified Sovereignty Kernel"
              desc="Defines the four-layer PCM stack as a formal sovereignty primitive. Each layer's output is the next layer's certified input. GP_RTOS enforces layer boundaries with WCET-bounded task slots — no layer can be skipped, reordered, or spoofed. The first formal unification of four PCM disciplines in a single hardware-anchored kernel."
              tags={["Four-Layer Stack", "GP_RTOS", "Layer Boundary Enforcement", "First Unification"]}
            />
            <InventionCard
              gp="GP-#1734" code="PCMDS-CR" color={CYAN} icon={Cpu}
              title="Pulse Control Memory Deterministic Scheduler"
              desc="RTOS-timed memory read/write slots on Pi with WCET certification at interrupt priority. Eliminates memory timing jitter — the root cause of timing side-channel attacks against AI model weights. Every memory access is receipted; deviation from certified bounds triggers an anomaly seal."
              tags={["WCET Memory", "Side-Channel Prevention", "RTOS Interrupt", "Pi Memory"]}
            />
            <InventionCard
              gp="GP-#1735" code="PCMSB-CR" color={EMERALD} icon={Radio}
              title="Phase Control Modulation Sensor Bridge"
              desc="Pi GPIO reads phase-modulated sensor signals across any domain and converts them to PCM codec input. Phase drift beyond the certified envelope generates an anomaly CRTA receipt before the signal advances to the cognitive layer. Real-world physics is cryptographically anchored at the point of measurement."
              tags={["Phase Lock", "GPIO Sensor Bridge", "Drift Anomaly Receipt", "Physical Anchor"]}
            />
            <InventionCard
              gp="GP-#1736" code="PCM4CSG-CR" color={AMBER} icon={Lock}
              title="PCM⁴ Codec Sovereignty Gate"
              desc="PCM^RTOS codec applies compression and CodeBook encryption to all data flowing between the sensor bridge and the cognitive engine. Cognition never operates on plaintext sensor data. The CodeBook is provisioned into GP_RTOS Layer 1 secure memory — inaccessible outside the WCET-certified task."
              tags={["CodeBook Gate", "Sensor-to-Cognition Encryption", "Plaintext-Free Inference", "PCM^RTOS"]}
            />
            <InventionCard
              gp="GP-#1737" code="PCMNA-CR" color={CYAN} icon={Atom}
              title="PCM⁴ Nuclear D&D Cognitive Agent"
              desc="Pi running domain AI for nuclear decontamination: dose calculation, MARSSIM survey analysis, NRC 10 CFR 73.54 citations, ALARA planning. Phase-modulated radiation sensor bridge. Every inference WCET-bounded and CRTA-receipted. Feeds Guardian QS nuclear compliance chain directly."
              tags={["Nuclear D&D", "MARSSIM", "NRC 10 CFR 73.54", "ALARA", "Radiation Phase Bridge"]}
            />
            <InventionCard
              gp="GP-#1738" code="PCMOA-CR" color={EMERALD} icon={Activity}
              title="PCM⁴ OT/ICS Cognitive Agent"
              desc="Pi cognitive agent for operational technology: SCADA signal anomaly detection, NERC CIP compliance evidence, IEC 62443 zone mapping. Phase-modulated industrial signal bridge converts 4–20 mA and HART signals. Every anomaly receipted before SCADA software sees the value."
              tags={["SCADA", "NERC CIP", "IEC 62443", "4-20mA HART", "Industrial Phase Bridge"]}
            />
            <InventionCard
              gp="GP-#1739" code="PCMMA-CR" color={ROSE} icon={Heart}
              title="PCM⁴ Clinical Medical Cognitive Agent"
              desc="Pi clinical AI: ECG phase analysis, EEG phase drift anomaly detection, CIED device monitoring, radiation dose calculation. HIPAA-receipted bounded inference. Phase-modulated biomedical signal bridge converts analog waveforms to PCM codec input. Clinical-grade WCET latency guarantee."
              tags={["ECG/EEG Phase", "CIED Monitor", "HIPAA Receipts", "Clinical WCET", "Biomedical Bridge"]}
            />
            <InventionCard
              gp="GP-#1740" code="PCMCA-CR" color={AMBER} icon={Bug}
              title="PCM⁴ Cyber / CMMC Cognitive Agent"
              desc="Pi cyber AI analyzes network packet timing patterns as phase-modulated signals — packet inter-arrival timing is a phase signal, and drift indicates anomaly. CMMC L2 evidence generated and receipted per threat event. Integrates with SpiderClaw CRTA chain."
              tags={["Packet Timing Phase", "CMMC L2", "SpiderClaw Chain", "Threat Receipts", "Zero-Trust"]}
            />
            <InventionCard
              gp="GP-#1741" code="PCM4VFG-CR" color={GOLD} icon={GitMerge}
              title="PCM⁴ Vertical Fusion Gateway"
              desc="When multiple vertical PCM⁴ agents run on a Pi fleet, their CRTA receipts merge into a composite Merkle root. Cross-vertical compliance fusion: one signed bundle covers nuclear + OT + cyber + medical simultaneously. A single auditor download satisfies multiple framework requirements from separate domain receipts."
              tags={["Composite Merkle", "Cross-Vertical Fusion", "Pi Fleet", "Multi-Framework Bundle"]}
            />
            <InventionCard
              gp="GP-#1742" code="PCM4WLP-CR" color={INDIGO} icon={Package}
              title="PCM⁴ White-Label Vertical Pack"
              desc="Site Composer packages any vertical's PCM⁴ agent — sensor bridge, RTOS memory bounds, codec sovereignty gate, cognitive engine, and VeriGate relay — as a white-label product. One Pi ships with the full sovereignty stack pre-certified for the partner's domain. Zero GP UI surface; partner brand throughout."
              tags={["Site Composer", "White Label", "Pre-Certified Pi", "Partner Brand", "One-Box Deploy"]}
            />
          </div>
        </section>

        {/* ── Why it's novel ── */}
        <FadeIn>
          <div
            className="rounded-2xl border p-7 space-y-5"
            style={{ background: `${VIOLET}06`, borderColor: `${VIOLET}25` }}
          >
            <div className="flex items-center gap-2">
              <Brain size={18} style={{ color: VIOLET }} />
              <span className="text-sm font-bold text-white">Why This Is Genuinely Novel</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  title: "Four Disciplines, One Acronym",
                  desc: "PCM has meant four completely different things across signal processing, memory architecture, codec engineering, and AI theory — for decades. Nobody has formally unified them into a single sovereignty stack. GP does it here, in silicon, on a $35 Pi.",
                  color: VIOLET,
                },
                {
                  title: "Physics → Cryptography, Unbroken",
                  desc: "The chain from a physical sensor measurement (phase-modulated analog) to a cryptographic VeriGate receipt is unbroken at every layer. No software layer can inject uncertified data. The anomaly is detected before it enters cognition — not after.",
                  color: CYAN,
                },
                {
                  title: "WCET-Certified Domain AI",
                  desc: "General AI is not schedulable. GP's PCM⁴ cognitive engine runs inside a WCET-certified RTOS task — deterministic latency, hard deadline, auditable worst-case bound. This is the first AI inference system that can pass a safety-critical RTOS certification audit.",
                  color: GOLD,
                },
              ].map(({ title, desc, color }) => (
                <div key={title} className="space-y-2">
                  <div className="text-xs font-bold" style={{ color }}>{title}</div>
                  <p className="text-xs text-white/50 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </FadeIn>

        {/* ── Compliance ── */}
        <FadeIn>
          <div
            className="rounded-xl border p-6 space-y-4"
            style={{ background: `${GOLD}06`, borderColor: `${GOLD}25` }}
          >
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} style={{ color: GOLD }} />
              <span className="text-sm font-bold text-white">Compliance Frameworks — All Verticals Covered</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                "CMMC L2", "FedRAMP Moderate", "NIST AI RMF", "EU AI Act",
                "NERC CIP", "NRC 10 CFR 73.54", "IEC 62443 (OT/ICS)",
                "IEC 61508 (Safety)", "DO-178C (Avionics)", "HIPAA (Medical)",
                "ISO/IEC 42001 (AI Mgmt)", "NIST SP 800-53", "ITAR Provenance",
              ].map(f => (
                <span
                  key={f}
                  className="text-[10px] font-mono px-2.5 py-1 rounded-full border flex items-center gap-1"
                  style={{ color: GOLD, borderColor: `${GOLD}35`, background: `${GOLD}0a` }}
                >
                  <CheckCircle2 size={9} />
                  {f}
                </span>
              ))}
            </div>
          </div>
        </FadeIn>

        {/* ── CTA ── */}
        <FadeIn>
          <div
            className="rounded-2xl border p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
            style={{ background: CARD, borderColor: BORDER }}
          >
            <div className="space-y-1">
              <div className="text-base font-bold text-white">
                Deploy a PCM⁴ Professional Cognitive Machine for your vertical
              </div>
              <div className="text-xs text-white/40">
                One Pi · Four layers certified · All frameworks covered · White-label in one pack
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/gp-rtos-ai">
                <a
                  className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-lg transition-colors"
                  style={{ background: VIOLET, color: "#fff" }}
                >
                  GP_RTOS AI Stack <ArrowRight size={13} />
                </a>
              </Link>
              <Link href="/site-composer">
                <a
                  className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-lg border transition-colors"
                  style={{ borderColor: BORDER, color: "rgba(255,255,255,0.6)" }}
                >
                  Site Composer <ArrowRight size={13} />
                </a>
              </Link>
              <Link href="/hub">
                <a
                  className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-lg border transition-colors"
                  style={{ borderColor: BORDER, color: "rgba(255,255,255,0.6)" }}
                >
                  Platform Hub <ArrowRight size={13} />
                </a>
              </Link>
            </div>
          </div>
        </FadeIn>

        {/* ── Footer mark ── */}
        <div
          className="text-[9px] font-mono text-white/20 tracking-widest uppercase pt-4 border-t leading-relaxed"
          style={{ borderColor: BORDER }}
        >
          Guardian Posse, LLC · FAM-PCM4 · GP-#1733–#1742 · Patent Pending GP-NP-63 · Filed 2026-08-01 ·
          Pulse Control Memory × Phase Control Modulation × Pulse Control Modulation × Professional Cognitive Machine ·
          All rights reserved
        </div>
      </div>
    </div>
  );
}
