// HumanoidBridge.tsx
// PCM^bot — Cross-Family Capability Bridge to Humanoid Robots
// Which existing PCM families already serve humanoid subsystems
// GP-DOC-HR-002 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronUp,
  Cpu, Zap, Brain, Shield, Thermometer, Radio,
  Activity, GitMerge, Eye, RotateCcw,
} from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

const TAG: Record<string, string> = {
  Built:     'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Measured:  'bg-lime-400/15 text-lime-400 border-lime-400/30',
  Proposed:  'bg-sky-500/15 text-sky-400 border-sky-500/30',
  Synthetic: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
};
function Seal({ label }: { label: string }) {
  return (
    <span className={`font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 border rounded-sm ${TAG[label] ?? 'border-border text-muted-foreground'}`}>
      {label}
    </span>
  );
}

function PcmBot({ accent = 'text-lime-400' }: { accent?: string }) {
  return (
    <span>
      PCM<sup className={`font-mono ${accent} text-[0.55em] tracking-wider align-super`}>bot</sup>
    </span>
  );
}

// ── Subsystem data ─────────────────────────────────────────────────────────────

interface PcmBridge {
  family: string;
  innovation: string;
  gp: string;
  desc: string;
  seal: string;
  extension?: string;
}

interface Subsystem {
  id: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  problem: string;
  bridges: PcmBridge[];
}

const SUBSYSTEMS: Subsystem[] = [
  {
    id: 'locomotion',
    label: 'Locomotion & Joint State',
    icon: <Activity className="w-4 h-4" />,
    color: 'text-lime-400',
    problem: 'Motor parameters, joint angles, and gait memory must survive power cycles and firmware updates without reset.',
    bridges: [
      {
        family: 'FAM-HR',
        innovation: 'Persistent Memory Receipt (PMR-CR)',
        gp: 'GP-#162',
        desc: 'Seals motor parameters, calibration offsets, and environmental maps into a tamper-evident receipt before every shutdown. On cold-boot, the robot re-authenticates its own joint state against that receipt.',
        seal: 'Built',
        extension: 'PMR-CR already runs on this platform. Humanoid deployment may require updates to the envelope schema for multi-DOF joint trees.',
      },
      {
        family: 'FAM-S / PCM-LXX',
        innovation: 'Wear-Leveled Entropy Source (WES)',
        gp: 'GP-#77',
        desc: 'Uses PCM cell resistance drift as a physical clock — maps hardware fatigue to a "cognitive age" counter. In a humanoid, high-cycle joints (wrists, ankles) accumulate wear faster; WES surfaces that as a verifiable state variable.',
        seal: 'Built',
        extension: 'WES is implemented. Per-joint WES binding for a multi-limb tree is a schema extension, not a re-implementation.',
      },
      {
        family: 'FAM-HR / PCM-VII',
        innovation: 'Analog Codec (continuous resistance)',
        gp: 'GP-#07',
        desc: 'Extends discrete codewords into continuous resistance interpolation, storing analog motor intensities rather than quantized steps. Enables smooth joint trajectory replay from persistent memory.',
        seal: 'Built',
        extension: 'Codec is built. Joint-trajectory replay framing is a proposed application layer on top.',
      },
      {
        family: 'FAM-HR',
        innovation: 'Wear-Epoch Leveling Receipt (WEL-SR)',
        gp: 'GP-#165',
        desc: 'Generates per-joint wear epochs — isolates which limbs are near end-of-life and surfaces that in the compliance receipt stream. Directly maps to ISO 26262 degradation monitoring obligations.',
        seal: 'Built',
        extension: 'WEL-SR is wired. Multi-joint ledger aggregation is a configuration extension.',
      },
    ],
  },
  {
    id: 'perception',
    label: 'Perception & Sensor Fusion',
    icon: <Eye className="w-4 h-4" />,
    color: 'text-sky-400',
    problem: 'Sensor readings from cameras, LIDAR, IMUs, and tactile arrays must be timestamped, receipted, and verifiable — especially when used as evidence in a liability event.',
    bridges: [
      {
        family: 'FAM-HR',
        innovation: 'Sensor-Fusion Continuity Receipt (SFC-CR)',
        gp: 'GP-#163',
        desc: 'Receipts multi-modal sensor states at each perception epoch. Each receipt binds the sensor configuration, fused output, and a CRTA chain tag — providing a tamper-evident record of what the robot "saw" and when.',
        seal: 'Built',
        extension: 'SFC-CR runs on this platform. Humanoid sensor schema (tactile + force arrays) requires a domain-specific envelope.',
      },
      {
        family: 'FAM-T / PCM-LXXIII',
        innovation: 'State-Transition CRTA (STC)',
        gp: 'GP-#88',
        desc: 'Chains perception→decision→action transitions into a CRTA receipt sequence. Any gap in the chain is a detectable integrity event — critical for collision-liability forensics.',
        seal: 'Built',
        extension: 'STC chain is built. Perception-to-actuator latency binding for humanoid motion cycles is a proposed extension.',
      },
      {
        family: 'FAM-T / PCM-LXXIV',
        innovation: 'Read-Disturb Attestation (RDA)',
        gp: 'GP-#89',
        desc: 'Detects anomalous sensor read patterns (e.g., stuck IMU registers, camera brownout) and seals those disturbance events into the receipt chain — preventing "silent" sensor failure from producing uncaveated decisions.',
        seal: 'Built',
        extension: 'RDA is wired. Humanoid tactile array integration requires sensor-class-specific disturbance thresholds.',
      },
    ],
  },
  {
    id: 'cognition',
    label: 'Cognition & On-board AI',
    icon: <Brain className="w-4 h-4" />,
    color: 'text-purple-400',
    problem: 'On-board language/perception models must carry tamper-evident weight provenance. Quantized "brains" must be auditable against supply-chain tampering. Inference results must be receipted.',
    bridges: [
      {
        family: 'NeurPac / PCM-XXXVII',
        innovation: 'LLM Weight Quantization Provenance (LWQP)',
        gp: 'GP-#57',
        desc: 'Binds GCQ (Geometric Centroid Quantization) to LLM weight checkpoints. A humanoid can verify its own quantized model against a CRTA-receipted provenance chain — detecting supply-chain substitution or adversarial patch.',
        seal: 'Built',
        extension: 'LWQP is built. On-device inference checkpoint verification requires the LWQP verifier binary to run on the robot\'s compute module.',
      },
      {
        family: 'NeurPac / PCM-XV (GCQ)',
        innovation: 'Geometric Centroid Quantization (GCQ)',
        gp: 'GP-#34',
        desc: 'Fixed-point Lloyd/LBG centroid quantization with a machine-checked fixed-assignment guarantee (SMT / Z3). Compresses neural weights for MCU-class humanoid processors while preserving a verifiable fidelity bound.',
        seal: 'Built',
        extension: 'GCQ is built and formally verified (fixed-assignment). Full-reassignment convergence claim is left open — not overclaimed.',
      },
      {
        family: 'NeurPac / PCM-XIX',
        innovation: 'PSNR+SSIM CRTA (PQA)',
        gp: 'GP-#38',
        desc: 'Chains perceptual quality scores (PSNR, SSIM) for visual perception models into the CRTA receipt. A humanoid\'s vision inference can be audited against its declared quality bounds.',
        seal: 'Built',
        extension: 'PQA is built for video/image quality. Embodied-vision model quality binding requires a perception-specific CRTA envelope.',
      },
      {
        family: 'NeurPac / PCM-XXII',
        innovation: 'Transcoding Provenance Receipt (TPR)',
        gp: 'GP-#41',
        desc: 'Receipts model compression and transcoding events (quantization → deployment → update). Provides a chain of custody for every model version deployed to a humanoid fleet.',
        seal: 'Built',
        extension: 'TPR is built. Fleet-wide model version governance requires a multi-robot ledger aggregation layer.',
      },
    ],
  },
  {
    id: 'safety',
    label: 'Safety, Trust & ZTA',
    icon: <Shield className="w-4 h-4" />,
    color: 'text-emerald-400',
    problem: 'Every proximity interaction with a human must be receipted. Rules of engagement must be cryptographically bound. Zero-trust attestation must gate every safety-critical action.',
    bridges: [
      {
        family: 'FAM-HR',
        innovation: 'Human-Robot Trust Receipt (HTR-SR)',
        gp: 'GP-#167',
        desc: 'Generates a receipted record of every human-proximity interaction, binding the robot\'s cognitive state, sensor evidence, and safety envelope at the moment of contact. Designed for ISO/TS 15066 human-robot collaboration audits.',
        seal: 'Proposed',
        extension: 'HTR-SR is designed but not yet built. May or may not require updates relative to this specification.',
      },
      {
        family: 'FAM-MD',
        innovation: 'Zero Trust Attestation — Medical (ZTA-MR)',
        gp: 'GP-#159',
        desc: 'Hardware-attested security policy for every proximity-gated decision. Originated in medical-device context; bridges directly to humanoid safety enforcement — every actuator command requires a valid ZTA receipt.',
        seal: 'Built',
        extension: 'ZTA-MR is built. Humanoid actuation binding extends the medical device ZTA envelope to multi-DOF motor commands.',
      },
      {
        family: 'FAM-ZC',
        innovation: 'Rules of Engagement Bridge (RoE-BR)',
        gp: 'GP-#141',
        desc: 'Cryptographically binds RoE constraints (speed limits, proximity thresholds, exclusion zones) to the operational receipt chain. Originally designed for UAVs; maps directly to ISO 10218-1/2 robot safety constraints.',
        seal: 'Built',
        extension: 'RoE-BR is built. ISO 10218-specific constraint vocabulary requires a humanoid RoE schema extension.',
      },
      {
        family: 'FAM-ZC',
        innovation: 'Guardian Posse Cyber Receipt (GPC-CR)',
        gp: 'GP-#143',
        desc: 'Cross-domain root that bridges cybersecurity chain (ZeroClaw) with physical safety receipts. For humanoids, this closes the gap between a cyber-intrusion event and a physical safety response.',
        seal: 'Built',
        extension: 'GPC-CR is a cross-domain bridge. Humanoid physical-layer binding is a proposed extension.',
      },
    ],
  },
  {
    id: 'power',
    label: 'Power & Thermal Management',
    icon: <Thermometer className="w-4 h-4" />,
    color: 'text-amber-400',
    problem: 'Mobile humanoids operate on battery with aggressive thermal envelopes. Power-down events must not corrupt cognitive state. Thermal excursions must be receipted.',
    bridges: [
      {
        family: 'FAM-X',
        innovation: 'Thermal Headroom Receipt',
        gp: 'GP-#93',
        desc: 'Receipts thermal margins per compute zone before and after heavy inference bursts. For humanoids, this prevents thermal throttling from silently degrading perception without an audit trace.',
        seal: 'Built',
        extension: 'Thermal receipts are built. Per-joint thermal sensing (motor + drive ASIC) is a humanoid-specific envelope extension.',
      },
      {
        family: 'FAM-X',
        innovation: 'Power-Budget Receipt',
        gp: 'GP-#94',
        desc: 'Tracks and receipts power-draw budgets across the compute/actuation boundary. Enables a humanoid to prove it operated within its declared power envelope during a regulatory audit.',
        seal: 'Built',
        extension: 'Power receipts are built. Multi-actuator power accounting for humanoid limbs is a configuration extension.',
      },
      {
        family: 'FAM-V / PCM-LXXXIV',
        innovation: 'Cold-Boot Continuity',
        gp: 'GP-#99',
        desc: 'Ensures the cognitive context (motor calibration, learned behaviors, task state) is byte-identically restored after a power-loss event. The "wakes up as it went to sleep" guarantee for humanoid cognitive persistence.',
        seal: 'Built',
        extension: 'Cold-boot continuity is built. Full humanoid context (joint state + task planner state) requires a combined PMR-CR + CBC envelope.',
      },
    ],
  },
  {
    id: 'telemetry',
    label: 'Telemetry & Task Continuity',
    icon: <Radio className="w-4 h-4" />,
    color: 'text-cyan-400',
    problem: 'Long-horizon tasks span power cycles and robot-to-robot handoffs. Telemetry must be receipted end-to-end. Multi-robot coordination must be cryptographically evidenced.',
    bridges: [
      {
        family: 'FAM-HR',
        innovation: 'Embodied Task Continuity Receipt (ETC-SR)',
        gp: 'GP-#164',
        desc: 'Chains task provenance across power cycles, operator handoffs, and robot-to-robot coordination events. Ensures a long-horizon pick-and-place or care task has an unbroken audit chain regardless of interruptions.',
        seal: 'Built',
        extension: 'ETC-SR is wired. Multi-robot task ledger federation requires a distributed CRTA chain extension.',
      },
      {
        family: 'FAM-HR',
        innovation: 'Robot Coordination Receipt (RCR-SR)',
        gp: 'GP-#169',
        desc: 'Receipts inter-robot coordination events (handoffs, shared workspace arbitration, swarm consensus). Provides forensic evidence for any multi-robot collision or coordination failure investigation.',
        seal: 'Proposed',
        extension: 'RCR-SR is designed but not yet built. May or may not require updates relative to this specification.',
      },
      {
        family: 'NeurPac / PCM-XXIII',
        innovation: 'Cross-Stream Jitter Bound (CSTB)',
        gp: 'GP-#43',
        desc: 'Bounds and receipts timing jitter across multiple concurrent data streams. For humanoids, this provides a tamper-evident jitter budget between perception, cognition, and actuation pipelines.',
        seal: 'Built',
        extension: 'CSTB is built for video streams. Humanoid pipeline timing receipt requires perception-to-actuation latency chain binding.',
      },
      {
        family: 'FAM-HR',
        innovation: 'Firmware Update Attestation (FUA-SR)',
        gp: 'GP-#168',
        desc: 'Receipts the full pre/post state of a firmware update event: prior cognitive state sealed, update payload hash bound, post-update cognitive integrity verified before re-enabling actuators.',
        seal: 'Proposed',
        extension: 'FUA-SR is designed but not yet built. May or may not require updates relative to this specification.',
      },
    ],
  },
];

// ── Subsystem card ─────────────────────────────────────────────────────────────
function SubsystemCard({ s }: { s: Subsystem }) {
  const [open, setOpen] = useState(false);
  const builtCount   = s.bridges.filter(b => b.seal === 'Built').length;
  const proposedCount = s.bridges.filter(b => b.seal === 'Proposed').length;

  return (
    <motion.div
      variants={fade}
      className="border border-border bg-card/30 rounded-sm overflow-hidden"
    >
      <button
        className="w-full text-left px-5 py-4 flex items-start gap-4 hover:bg-muted/5 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <span className={`mt-0.5 shrink-0 ${s.color}`}>{s.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm font-semibold text-foreground">{s.label}</span>
            <span className="font-mono text-[10px] text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 rounded-sm">
              {builtCount} built
            </span>
            {proposedCount > 0 && (
              <span className="font-mono text-[10px] text-sky-400 border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 rounded-sm">
                {proposedCount} proposed
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{s.problem}</p>
        </div>
        <span className="shrink-0 text-muted-foreground mt-0.5">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-border divide-y divide-border">
          {s.bridges.map(b => (
            <div key={b.gp} className="px-5 py-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-lime-400 font-semibold">{b.gp}</span>
                <span className="font-mono text-[10px] text-muted-foreground border border-border px-1.5 py-0.5">{b.family}</span>
                <Seal label={b.seal} />
              </div>
              <p className="font-mono text-xs text-foreground">{b.innovation}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
              {b.extension && (
                <p className="text-[11px] text-amber-400/70 font-mono border-l border-amber-400/30 pl-3 leading-relaxed">
                  ↳ {b.extension}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// ── Summary matrix ─────────────────────────────────────────────────────────────
const MATRIX_ROWS = [
  { family: 'FAM-HR', domain: 'Humanoid native', subsystems: ['Locomotion', 'Perception', 'Safety', 'Telemetry'], built: 5, proposed: 3 },
  { family: 'FAM-S / FAM-T', domain: 'Codec + CRTA core', subsystems: ['Locomotion', 'Perception'], built: 3, proposed: 0 },
  { family: 'FAM-V / FAM-X', domain: 'Prod bridge + power', subsystems: ['Power', 'Telemetry'], built: 3, proposed: 0 },
  { family: 'FAM-MD', domain: 'Medical device ZTA', subsystems: ['Safety'], built: 1, proposed: 0 },
  { family: 'FAM-ZC', domain: 'ZeroClaw cyber', subsystems: ['Safety'], built: 2, proposed: 0 },
  { family: 'NeurPac (PCM-XV, XXXVII, XIX, XXII, XXIII)', domain: 'On-board AI + telemetry', subsystems: ['Cognition', 'Telemetry'], built: 5, proposed: 0 },
];

export default function HumanoidBridge() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-5xl mx-auto px-6 pt-28 pb-24">

        {/* Back */}
        <Link href="/pcm-humanoid">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-10 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to PCM<sup className="text-lime-400 text-[0.55em]">bot</sup> overview
          </span>
        </Link>

        {/* Masthead */}
        <motion.div
          initial="hidden" animate="show" variants={fade}
          transition={{ duration: 0.5 }}
          className="border border-border bg-card/20 p-6 mb-12 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Guardian Posse, LLC · Verified AI Systems</p>
              <h1 className="font-serif italic text-3xl text-foreground mt-2 leading-tight">
                PCM Cross-Family Capability Bridge
              </h1>
              <p className="font-mono text-xs uppercase tracking-widest text-lime-400 mt-1">
                Which existing PCM inventions serve humanoid robot subsystems
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 bg-amber-500/10 px-3 py-1.5">
              Unclassified // Prototype · Synthetic Evidence
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-border">
            {[
              { label: 'Document No.', value: 'GP-DOC-HR-002' },
              { label: 'Revision',     value: '01' },
              { label: 'Issued',       value: '2026-07-13' },
              { label: 'Status',       value: 'Prototype' },
            ].map(({ label, value }) => (
              <div key={label}>
                <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-widest">{label}</p>
                <p className={`font-mono text-sm mt-0.5 ${value === 'Prototype' ? 'text-amber-400' : 'text-foreground'}`}>{value}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed border-t border-border pt-4">
            This instrument maps <strong className="text-foreground">existing, built PCM innovations</strong> (from FAM-HR, FAM-S, FAM-T, FAM-V, FAM-X, FAM-MD, FAM-ZC, and NeurPac families) to humanoid robot subsystems. Claims tagged <Seal label="Built" /> exist and run on this platform today. Claims tagged <Seal label="Proposed" /> are designed but not yet built; they are explicitly labelled as future work and may or may not require updates relative to this specification.
          </p>
        </motion.div>

        {/* Summary matrix */}
        <motion.div
          initial="hidden" animate="show" variants={fade}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mb-12"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">
            § Cross-family bridge summary
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">Family</th>
                  <th className="text-left py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">Domain</th>
                  <th className="text-left py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">Robot subsystems</th>
                  <th className="text-right py-2 pr-4 text-emerald-400 font-normal uppercase tracking-widest">Built</th>
                  <th className="text-right py-2 text-sky-400 font-normal uppercase tracking-widest">Proposed</th>
                </tr>
              </thead>
              <tbody>
                {MATRIX_ROWS.map(r => (
                  <tr key={r.family} className="border-b border-border/40 hover:bg-muted/5">
                    <td className="py-2.5 pr-4 text-lime-400">{r.family}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{r.domain}</td>
                    <td className="py-2.5 pr-4 text-foreground/70">{r.subsystems.join(' · ')}</td>
                    <td className="py-2.5 pr-4 text-right text-emerald-400">{r.built}</td>
                    <td className="py-2.5 text-right text-sky-400">{r.proposed || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Subsystem cards */}
        <motion.div
          initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          className="space-y-3 mb-14"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">
            § Subsystem-level bridge detail
          </h2>
          {SUBSYSTEMS.map(s => <SubsystemCard key={s.id} s={s} />)}
        </motion.div>

        {/* Honest scope */}
        <motion.div
          initial="hidden" whileInView="show" variants={fade}
          viewport={{ once: true }}
          className="border border-border/50 bg-card/20 p-6 space-y-3 mb-10"
        >
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Honest scope of this document</p>
          <ul className="space-y-2 text-xs text-muted-foreground leading-relaxed list-none">
            {[
              'Built innovations run on this platform. They do not run on humanoid hardware absent a porting and validation effort.',
              'Proposed innovations are design-stage only. No prototypes exist. Claims are design-level, not performance-level.',
              '"Extension required" annotations describe engineering work that must be completed before any Built innovation can be deployed on humanoid hardware.',
              'This bridge document is a capability mapping, not a certification or a warranty. Compliance with ISO 10218, ISO/TS 15066, IEC 61508 SIL-2, or any other standard requires a separate, independent conformance assessment.',
              'All CRTA receipts shown in demos are deterministic mock data. No real humanoid hardware was used.',
            ].map((item, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-lime-400/60 shrink-0">§</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4">
          <Link href="/pcm-humanoid-spec">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              Full Technical Spec <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <Link href="/pcm-humanoid-governance">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer">
              AI Governance Mapping →
            </span>
          </Link>
          <Link href="/pcm-humanoid-rtos">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer">
              RTOS Selection Guide →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-10 text-center">
          Guardian Posse, LLC · GP-DOC-HR-002 · Prototype · 2026
        </p>
      </div>
    </div>
  );
}
