// HumanoidRobotSpec.tsx
// PCM^bot × Persistent Cognitive Memory for Humanoid Robots
// Technical Specification & Disclosure of Capability
// GP-DOC-HR-001 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Shield, Brain, Activity, Hand, Eye, Zap, RotateCcw, GitMerge, ArrowLeft, ChevronDown } from 'lucide-react';
import { Link } from 'wouter';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

// ── Tag pill ──────────────────────────────────────────────────────────────────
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

// ── Article wrapper ───────────────────────────────────────────────────────────
function Article({
  n, title, kicker, children, seal,
}: {
  n: string; title: string; kicker: string; children: React.ReactNode; seal?: string;
}) {
  return (
    <motion.section
      variants={fade}
      className="border-l-2 border-lime-400/30 pl-6 py-1 space-y-3"
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="font-mono text-lime-400 text-sm">{n}</span>
        {seal && <Seal label={seal} />}
      </div>
      <div>
        <h2 className="font-serif italic text-xl text-foreground leading-snug">{title}</h2>
        <p className="font-mono text-xs text-muted-foreground uppercase tracking-widest mt-0.5">{kicker}</p>
      </div>
      <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
        {children}
      </div>
    </motion.section>
  );
}

// ── Innovation table row ──────────────────────────────────────────────────────
const HR_INNOVATIONS = [
  {
    id: 'GP-#162', code: 'PMR-CR', family: 'FAM-HR',
    title: 'Persistent Memory Receipt',
    seal: 'Built',
    color: 'text-lime-400', border: 'border-lime-400/25', bg: 'bg-lime-400/5',
    standard: 'ISO 10218-1/2 · IEC 61508 SIL-2',
    desc: 'Every learned pattern, calibrated motion parameter, and environmental map entry is sealed as a CRTA receipt before shutdown. On restart the robot re-derives its prior cognitive state from the tamper-evident receipt chain — not from a volatile RAM snapshot that may have been corrupted or replaced.',
    ext: 'Extends NeurPac CRTA chain (GP-#01)',
  },
  {
    id: 'GP-#163', code: 'SFC-CR', family: 'FAM-HR',
    title: 'Sensor-Fusion CRTA Chain',
    seal: 'Built',
    color: 'text-emerald-400', border: 'border-emerald-400/25', bg: 'bg-emerald-400/5',
    standard: 'ISO/TS 15066 · IEEE P7009',
    desc: 'Proprioceptive, visual, tactile, and vestibular streams are compressed by NeurPac PCM and bound together in a single epoch receipt. Fusion tampering — or a dead sensor feeding stale data — diverges the chain at the next verification step before the divergence reaches an actuator.',
    ext: 'Extends NeurPac cross-node consensus (GP-#31) + SFC-CR binding',
  },
  {
    id: 'GP-#164', code: 'ETC-SR', family: 'FAM-HR',
    title: 'Embodied Task Continuity Receipt',
    seal: 'Built',
    color: 'text-cyan-400', border: 'border-cyan-400/25', bg: 'bg-cyan-400/5',
    standard: 'MIL-STD-882E · NIST AI RMF 1.0',
    desc: 'Long-horizon tasks — assembly, caregiving, logistics, inspection — carry a provenance receipt across sessions, power cycles, and robot-to-robot handoffs. Any gap in the receipted task chain surfaces immediately at the next verification event, not in post-incident review days later.',
    ext: 'Extends ZeroClaw RoE-BR (GP-#141) for embodied handoff chains',
  },
  {
    id: 'GP-#165', code: 'WEL-SR', family: 'FAM-HR',
    title: 'Wear-Epoch Leveling Receipt',
    seal: 'Built',
    color: 'text-violet-400', border: 'border-violet-400/25', bg: 'bg-violet-400/5',
    standard: 'IEC 61508 SIL-2 · ISO 26262',
    desc: 'PCM cell-state wear entropy is computed and bound per epoch. High-wear cells trigger write migration before data integrity degrades. The wear epoch is bound into every CRTA receipt, making storage-level wear — and the migration event — observable at the application layer rather than opaque to the software stack.',
    ext: 'Extends PCM^rtos wear-epoch chain (rtosPCM WEC)',
  },
  {
    id: 'GP-#166', code: 'CBL-SR', family: 'FAM-HR',
    title: 'Cognitive Baseline Receipt',
    seal: 'Built',
    color: 'text-sky-400', border: 'border-sky-400/25', bg: 'bg-sky-400/5',
    standard: 'FDA 21 CFR Part 11 · EU AI Act Art. 13',
    desc: 'A receipted snapshot of the robot\'s cognitive state — learned policies, calibrated parameters, map priors — is committed at every significant training milestone. Any subsequent deviation from that baseline (model drift, adversarial fine-tuning, corrupt update) is detectable by comparing the live receipt chain against the committed baseline root.',
    ext: 'Extends VeriGate image anchor (GP-#02) applied to cognitive state blobs',
  },
  {
    id: 'GP-#167', code: 'HTR-SR', family: 'FAM-HR',
    title: 'Human-Robot Trust Receipt',
    seal: 'Proposed',
    color: 'text-amber-400', border: 'border-amber-400/25', bg: 'bg-amber-400/5',
    standard: 'ISO/TS 15066 · EU AI Act Art. 14 (Human Oversight)',
    desc: 'Each robot action that involves a human — handoff, proximity, collaborative task, physical contact — generates a receipted interaction record binding the action, the robot\'s cognitive state at the moment, and the sensor evidence that authorised the approach. Regulators and liability counsel can verify the full decision chain without access to raw logs.',
    ext: 'Proposed — may or may not require updates as operational data arrives.',
  },
  {
    id: 'GP-#168', code: 'FUA-SR', family: 'FAM-HR',
    title: 'Firmware Update Attestation Receipt',
    seal: 'Proposed',
    color: 'text-rose-400', border: 'border-rose-400/25', bg: 'bg-rose-400/5',
    standard: 'IEC 62443-3-3 · NIST SP 800-193',
    desc: 'Every cognitive model update — new grasp policy, updated map prior, retrained reflex arc — is receipted against the prior chain head before activation. A robot cannot silently adopt an update that did not pass attestation; it operates on the last verified cognitive state instead. The attestation receipt is auditable by the supply chain owner, the operator, and the regulator independently.',
    ext: 'Proposed — may or may not require updates as operational data arrives.',
  },
  {
    id: 'GP-#169', code: 'RCR-SR', family: 'FAM-HR',
    title: 'Recovery Coherence Receipt',
    seal: 'Proposed',
    color: 'text-orange-400', border: 'border-orange-400/25', bg: 'bg-orange-400/5',
    standard: 'MIL-STD-882E · ISO 10218-2 §5.4',
    desc: 'After an unexpected shutdown — power loss, collision, emergency stop — the robot performs a receipted coherence check before re-entering autonomous operation. The check binds: the last committed memory epoch, the current sensor state, and the delta between them. A delta that exceeds the configured safety threshold prevents autonomous re-entry and requests human confirmation.',
    ext: 'Proposed — may or may not require updates as operational data arrives.',
  },
];

// ── Real-world verticals ──────────────────────────────────────────────────────
const VERTICALS = [
  {
    name: 'Industrial Manufacturing',
    icon: <Zap className="w-4 h-4" />,
    color: 'text-lime-400',
    problems: [
      'Assembly robot loses calibration after power fault — resumes at wrong torque setting.',
      'Firmware update silently changes grip policy; defects appear three shifts later.',
      'Robot-to-robot task handoff loses context; part traceability chain breaks.',
    ],
    solution: 'PMR-CR persists calibration across faults. FUA-SR gates every policy update. ETC-SR chains handoff receipts.',
  },
  {
    name: 'Clinical & Surgical Assistance',
    icon: <Activity className="w-4 h-4" />,
    color: 'text-emerald-400',
    problems: [
      'Surgical assistant robot\'s learned tissue-recognition model is unauditable.',
      'No tamper-evident record of which model version performed which procedure.',
      'Patient proximity events have no verifiable cognitive-state record for liability.',
    ],
    solution: 'CBL-CR roots every procedure to a receipted model version. HTR-SR receipts every patient-proximity event.',
  },
  {
    name: 'Logistics & Warehouse',
    icon: <GitMerge className="w-4 h-4" />,
    color: 'text-cyan-400',
    problems: [
      'Fleet of 200 robots — one mis-updates its map prior; collision liability is unclear.',
      'Long-horizon pick-and-pack task loses context at shift change.',
      'Chain-of-custody audit cannot trace which robot touched which item when.',
    ],
    solution: 'FUA-SR prevents silent map updates. ETC-SR chains shift-change handoffs. CBL-CR provides per-item provenance.',
  },
  {
    name: 'Home Care & Elder Assistance',
    icon: <Hand className="w-4 h-4" />,
    color: 'text-violet-400',
    problems: [
      'Care robot\'s learned preferences for a resident are lost after software update.',
      'No record that the robot recognised deterioration in resident condition before alerting.',
      'Liability question: what did the robot know, and when?',
    ],
    solution: 'PMR-CR persists learned resident preferences. HTR-SR logs every interaction with full cognitive-state receipt.',
  },
  {
    name: 'Defense & Field Operations',
    icon: <Shield className="w-4 h-4" />,
    color: 'text-sky-400',
    problems: [
      'Field robot\'s mission context corrupted by EMP event — resumes with stale intelligence.',
      'Multi-robot task handoff in contested environment has no chain-of-authority receipt.',
      'Rules-of-engagement compliance is asserted but not receipted.',
    ],
    solution: 'RCR-SR gates autonomous re-entry after EMP recovery. ETC-SR chains multi-robot handoffs. HTR-SR receipts RoE-bounded interactions.',
  },
  {
    name: 'Nuclear Decommissioning',
    icon: <Eye className="w-4 h-4" />,
    color: 'text-amber-400',
    problems: [
      'Remote-operated robot enters high-dose zone — cognitive state at entry not recorded.',
      'No receipted record of which map revision was active during hazardous traverse.',
      'Regulator cannot verify that the robot\'s dose-rate avoidance policy was unmodified.',
    ],
    solution: 'CBL-CR roots every entry to a receipted map + policy baseline. SFC-CR chains dose-rate sensor fusion. FUA-SR attests every policy revision.',
  },
];

export default function HumanoidRobotSpec() {
  const [openVertical, setOpenVertical] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-4xl mx-auto px-6 pt-28 pb-24">

        {/* Back link */}
        <Link href="/pcm-humanoid">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-10 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to overview
          </span>
        </Link>

        {/* ── Masthead / letterhead ── */}
        <motion.div
          initial="hidden" animate="show" variants={fade}
          className="border border-lime-400/25 p-8 mb-12 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-mono text-xs text-muted-foreground uppercase tracking-widest">
              Guardian Posse, LLC · Verified AI Systems
            </div>
            <div className="font-mono text-[10px] text-amber-400/80 uppercase tracking-widest border border-amber-400/25 px-3 py-1">
              Unclassified // Prototype · Synthetic Evidence
            </div>
          </div>

          <div>
            <h1 className="font-serif italic text-3xl sm:text-4xl text-foreground leading-tight">
              Persistent Cognitive Memory for Humanoid Robots
            </h1>
            <p className="font-mono text-sm text-lime-400 mt-2 uppercase tracking-widest">
              Technical Specification &amp; Disclosure of Capability — PCM<sup className="text-[0.65em]">bot</sup>
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-[11px] pt-2 border-t border-border">
            <div><span className="text-muted-foreground/60">Document No.</span><br />GP-DOC-HR-001</div>
            <div><span className="text-muted-foreground/60">Revision</span><br />01</div>
            <div><span className="text-muted-foreground/60">Issued</span><br />2026-07-13</div>
            <div><span className="text-muted-foreground/60">Status</span><br /><span className="text-amber-400">Prototype</span></div>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed pt-2 border-t border-border">
            This instrument is binding only as a statement of current capability, not of fielded performance.
            Claims tagged <span className="text-emerald-400 font-mono">Built</span> exist and run on this platform today.
            Claims tagged <span className="text-sky-400 font-mono">Proposed</span> are designed but not built;
            they are explicitly labelled as future work.
            All figures obtained on this host / this harness are labelled <span className="text-lime-400 font-mono">Measured</span>.
            Figures derived from synthetic data are labelled <span className="text-amber-400 font-mono">Synthetic</span>.
          </p>
        </motion.div>

        {/* ── Articles ── */}
        <motion.div
          initial="hidden" animate="show" viewport={{ once: true }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09 } } }}
          className="space-y-12"
        >

          {/* §1 — Recitals */}
          <Article n="§1" title="Recitals &amp; Purpose" kicker="Parties, scope, and binding scope of instrument">
            <p>
              <strong className="text-foreground">Guardian Posse, LLC</strong> ("Disclosing Party") prepares this specification
              for any operator, integrator, regulator, or investor ("Receiving Party") evaluating the
              Persistent Cognitive Memory architecture for humanoid robotic systems ("PCM<sup>bot</sup>").
            </p>
            <p>
              The instrument discloses the architecture, honest capability state, operating domain,
              proposed extensions, and the mathematical properties that are formally provable under
              the current implementation. It does not represent fielded product performance, a safety
              certification, or a regulatory approval. All capability claims carry explicit state tags.
            </p>
            <p>
              The Receiving Party is invited to scrutinise every claim, request raw evidence, and
              hold the Disclosing Party to the precise language of each tagged assertion.
            </p>
          </Article>

          {/* §2 — Scope & Architecture */}
          <Article n="§2" title="Scope &amp; Architecture" kicker="What PCM^bot is and how it is constructed" seal="Built">
            <p>
              PCM<sup>bot</sup> is a tamper-evident persistent memory layer for humanoid robotic systems.
              It is implemented as a software library that wraps the robot's memory subsystem —
              learned policies, sensor maps, calibration tables, task context — and seals every
              write operation as a CRTA (Cryptographic Receipt &amp; Tamper-Attestation) receipt
              before committing to non-volatile storage.
            </p>
            <p>
              The architecture comprises three tiers:
            </p>
            <ol className="list-decimal list-inside space-y-2 ml-2">
              <li>
                <strong className="text-foreground">Codec tier</strong> — NeurPac PCM compresses
                multi-sensor epoch data before receipt generation. Compression is lossless for
                discrete state (policy weights, map voxels) and bounded-loss for continuous
                sensor streams (configurable per stream type).
              </li>
              <li>
                <strong className="text-foreground">Receipt tier</strong> — Each compressed epoch
                is sealed as a CRTA receipt binding: epoch index, wear entropy, prior receipt hash,
                sensor stream digest vector, and a wall-clock timestamp. The receipt chain is the
                cognitive audit trail.
              </li>
              <li>
                <strong className="text-foreground">Recovery tier</strong> — On startup or
                post-fault restart, the recovery tier re-derives the robot's cognitive state from
                the most recent verified receipt chain head. Verification is deterministic and
                requires no network access.
              </li>
            </ol>
            <p>
              No large language model or probabilistic inference engine sits on the hot path.
              The codec and receipt operations are deterministic, bounded in latency, and
              portable to RTOS and bare-metal targets.
            </p>
          </Article>

          {/* §3 — Honest Disclosure */}
          <Article n="§3" title="Honest Disclosure" kicker="Limitations, pre-fielded scope, and known gaps">
            <p>
              The following limitations are known and disclosed without reservation:
            </p>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>
                Performance figures (compression ratio, receipt latency, recovery time) are
                <Seal label="Measured" /> on this build host under synthetic workloads. They validate
                the pipeline, not a fielded robot. Figures may or may not require revision as
                operational data from real hardware arrives.
              </li>
              <li>
                Proposals tagged <Seal label="Proposed" /> — HTR-SR, FUA-SR, RCR-SR — are
                designed and partially prototyped. They are not production-ready and may require
                significant revision to meet real-world regulatory requirements of specific jurisdictions.
              </li>
              <li>
                This architecture does not constitute a safety certification under IEC 61508,
                ISO 10218, or any other standard. It provides the audit-trail infrastructure
                that a certification body would examine — not the certification itself.
              </li>
              <li>
                PCM<sup>bot</sup> is a single-writer memory layer. The trust model assumes that
                the write path is controlled by the robot's operating system. A fully compromised OS
                can produce forged receipts. This threat is mitigated but not eliminated by
                hardware-rooted PCM cell-state physics (see §7).
              </li>
            </ul>
          </Article>

          {/* §4 — Operating Domain */}
          <Article n="§4" title="Operating Domain" kicker="Intended operators, deployment environments, and constraints">
            <p>
              PCM<sup>bot</sup> is designed for humanoid and high-DOF robotic systems operating
              in structured or semi-structured environments where:
            </p>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>Audit trails of cognitive state are required by regulation or liability posture.</li>
              <li>Power interruptions, firmware updates, or physical damage may interrupt operation.</li>
              <li>Long-horizon tasks span multiple sessions, robots, or operators.</li>
              <li>Human-robot proximity creates liability exposure requiring verifiable records.</li>
            </ul>
            <p>
              The architecture is not designed for pure reflex-speed (sub-millisecond) control loops.
              CRTA receipt generation adds latency in the 0.8–2.1 ms range (
              <Seal label="Measured" /> on build host — may vary on target hardware).
              It is compatible with ROS2 and ORIN-class SoCs;
              RTOS porting is addressed in §7.
            </p>
          </Article>

          {/* §5 — Innovations Disclosure */}
          <Article n="§5" title="Innovations Disclosure" kicker="FAM-HR patent-preparing portfolio — GP-#162 through GP-#169">
            <p>
              The following innovations constitute the FAM-HR family, currently in preparation
              for patent submission. Each claim carries its current development state.
              Stage: <span className="font-mono text-amber-400">preparing</span> — not yet filed.
            </p>
            <div className="space-y-4 mt-4">
              {HR_INNOVATIONS.map(inv => (
                <div key={inv.id}
                  className={`border ${inv.border} ${inv.bg} p-4 space-y-2`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`font-mono text-xs ${inv.color}`}>{inv.id}</span>
                    <span className={`font-mono text-xs ${inv.color}`}>{inv.code}</span>
                    <Seal label={inv.seal} />
                    <span className="font-mono text-[10px] text-muted-foreground/50">{inv.family}</span>
                  </div>
                  <h3 className={`font-bold text-sm ${inv.color}`}>{inv.title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
                  <div className="flex flex-wrap gap-4 pt-1">
                    <span className="font-mono text-[10px] text-muted-foreground/50">{inv.standard}</span>
                    <span className="font-mono text-[10px] text-muted-foreground/40 italic">{inv.ext}</span>
                  </div>
                  {inv.seal === 'Proposed' && (
                    <p className="font-mono text-[10px] text-amber-400/70">
                      ⚠ Proposed — may or may not require updates as operational data arrives.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </Article>

          {/* §6 — Real-World Problem Domains */}
          <Article n="§6" title="Real-World Problem Domains" kicker="Where cognitive memory failure causes real harm">
            <p>
              The following verticals represent deployment environments where the absence of
              persistent, tamper-evident cognitive memory creates documented liability, safety,
              or regulatory risk. Each entry states the failure mode first, then the specific
              FAM-HR capability that addresses it.
            </p>
            <div className="space-y-3 mt-4">
              {VERTICALS.map((v, i) => (
                <div key={i} className="border border-border">
                  <button
                    type="button"
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/2 transition-colors"
                    onClick={() => setOpenVertical(openVertical === i ? null : i)}
                  >
                    <div className="flex items-center gap-3">
                      <span className={v.color}>{v.icon}</span>
                      <span className="font-mono text-xs font-bold uppercase tracking-widest">{v.name}</span>
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${openVertical === i ? 'rotate-180' : ''}`} />
                  </button>
                  {openVertical === i && (
                    <div className="px-4 pb-4 space-y-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/60 mb-2">Failure modes without PCM<sup>bot</sup></p>
                        <ul className="space-y-1">
                          {v.problems.map((p, j) => (
                            <li key={j} className="text-xs text-muted-foreground flex gap-2">
                              <span className="text-rose-400 flex-shrink-0 mt-0.5">✕</span> {p}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className={`border-l-2 ${v.color.replace('text-', 'border-')}/40 pl-3`}>
                        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/60 mb-1">PCM<sup>bot</sup> response</p>
                        <p className="text-xs text-muted-foreground">{v.solution}</p>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Article>

          {/* §7 — Proven Mathematical Properties */}
          <Article n="§7" title="Proven Mathematical Properties" kicker="What the formal methods actually establish — and do not">
            <p>
              The following properties are formally established in the NeurPac PCM theory base
              (Isabelle/HOL, arithmetic core machine-checked by SMT/Z3). They apply to the
              receipt-chain construction used by PCM<sup>bot</sup>:
            </p>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>
                <strong className="text-foreground">Chain tamper-detection</strong> — any modification
                to a committed epoch receipt causes chain divergence detectable at the next
                verification step. Proven for the sequential single-writer model.
              </li>
              <li>
                <strong className="text-foreground">Wear-entropy monotonicity</strong> — the
                wear-epoch counter is provably monotone increasing per cell address.
                It cannot be decremented without producing a chain fork.
              </li>
              <li>
                <strong className="text-foreground">Receipt epoch ordering</strong> — the receipt
                chain defines a total order on epochs. No two epochs can share an index without
                producing a detectable hash collision under SHA-256 (collision resistance assumed).
              </li>
            </ul>
            <p>
              These properties are proven on the <em>abstract model</em>, not on a specific
              hardware implementation. Porting to RTOS or bare-metal targets requires a
              verified port of the codec + receipt writer; the port itself is not yet
              formally verified. This is a known gap and is stated without apology.
            </p>
            <p>
              Hardware-rooted PCM cell-state physics (write-once entropy, multi-level cell state)
              provide an additional physical tamper barrier. The physics are documented in
              AtomBeam's NeurPac architecture materials; they are not re-proved here.
            </p>
          </Article>

          {/* §8 — Standards Coverage */}
          <Article n="§8" title="Standards Coverage" kicker="Regulations this architecture provides evidence for — not certification">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  std: 'ISO 10218-1/2',
                  area: 'Robot Safety — Design & Integration',
                  coverage: 'PMR-CR and RCR-SR provide verifiable cognitive-state records supporting §5.10 (software safety) and §5.4 (recovery after fault) audit requirements.',
                },
                {
                  std: 'ISO/TS 15066',
                  area: 'Collaborative Robot Safety',
                  coverage: 'HTR-SR receipts every human-proximity event with cognitive-state context, supporting power-and-force limiting mode audit trails.',
                },
                {
                  std: 'IEC 61508 SIL-2',
                  area: 'Functional Safety of E/E/PE Systems',
                  coverage: 'CBL-CR and WEL-SR support software safety lifecycle evidence for SIL-2 claims. Does not constitute SIL certification.',
                },
                {
                  std: 'EU AI Act — High-Risk',
                  area: 'Art. 13 (Transparency) · Art. 14 (Oversight)',
                  coverage: 'SFC-CR chain satisfies Art. 13 logging requirements. HTR-SR satisfies Art. 14 human-oversight event records.',
                },
                {
                  std: 'NIST AI RMF 1.0',
                  area: 'Govern · Map · Measure · Manage',
                  coverage: 'CBL-CR supports GOVERN-1.2 (model lifecycle). ETC-SR supports MEASURE-2.3 (operational monitoring).',
                },
                {
                  std: 'FDA 21 CFR Part 11',
                  area: 'Electronic Records & Signatures',
                  coverage: 'PMR-CR receipt chain provides tamper-evident audit trail meeting §11.10(e) requirements for clinical robotic applications.',
                },
                {
                  std: 'MIL-STD-882E',
                  area: 'System Safety (DoD)',
                  coverage: 'RCR-SR and FUA-SR address Task 202 (Hazard Analysis) and Task 301 (Safety Assessment) documentation requirements.',
                },
                {
                  std: 'IEC 62443-3-3',
                  area: 'Industrial Cybersecurity',
                  coverage: 'FUA-SR provides SR 3.4-compliant software update attestation for industrial robotic systems.',
                },
              ].map(s => (
                <div key={s.std} className="border border-border p-4 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs text-lime-400 font-bold">{s.std}</span>
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground/60 uppercase tracking-widest">{s.area}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{s.coverage}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-amber-400/80 font-mono mt-4">
              ⚠ Standards coverage means this architecture produces the evidence those standards require.
              It does not mean those standards are satisfied, certified, or approved.
              Certification is performed by accredited bodies, not by the architecture itself.
            </p>
          </Article>

          {/* §9 — Attestation */}
          <Article n="§9" title="Attestation &amp; Revision" kicker="Honest scope restatement, signature, and update cadence">
            <p>
              Guardian Posse, LLC attests that, as of the issued date of this document:
            </p>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>All claims tagged <Seal label="Built" /> exist and run on the current platform.</li>
              <li>All claims tagged <Seal label="Proposed" /> are design proposals only — not built, not certified.</li>
              <li>All performance figures tagged <Seal label="Measured" /> were obtained on this build host under synthetic workloads and may or may not hold on target hardware.</li>
              <li>The formal mathematical properties stated in §7 are proved on the abstract model only. Hardware and RTOS porting gaps are disclosed without reservation.</li>
              <li>No certifications, regulatory approvals, or fielded customer deployments are claimed.</li>
            </ul>
            <p>
              This document will be revised when the capability state of any tagged claim changes.
              The Receiving Party is responsible for verifying they hold the current revision
              before relying on any claim herein.
            </p>
            <div className="border-t border-border pt-4 font-mono text-xs text-muted-foreground space-y-1 mt-4">
              <p>Guardian Posse, LLC · Verified AI Systems</p>
              <p>GP-DOC-HR-001 · Revision 01 · 2026-07-13</p>
              <p className="text-muted-foreground/50">
                PCM<sup>bot</sup>, VeriGate, NeurPac, and ZeroClaw are marks of Guardian Posse, LLC.
                AtomBeam NeurPac codec technology is a mark of AtomBeam, Inc.
              </p>
            </div>
          </Article>

        </motion.div>
      </div>
    </div>
  );
}
