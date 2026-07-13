// HumanoidGovernance.tsx
// PCM^bot — AI & LLM Governance for Humanoid Systems
// EU AI Act Annex III · NIST AI RMF embodied · ISO 42001 · LLM weight provenance
// GP-DOC-HR-003 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Shield, Brain, Eye, Scale, AlertTriangle, FileCheck } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

const TAG: Record<string, string> = {
  Built:       'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Proposed:    'bg-sky-500/15 text-sky-400 border-sky-500/30',
  Mapped:      'bg-purple-500/15 text-purple-400 border-purple-500/30',
  Required:    'bg-red-500/15 text-red-400 border-red-500/30',
};
function Seal({ label }: { label: string }) {
  return (
    <span className={`font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 border rounded-sm ${TAG[label] ?? 'border-border text-muted-foreground'}`}>
      {label}
    </span>
  );
}

// ── Governance framework data ──────────────────────────────────────────────────

interface Obligation {
  id: string;
  title: string;
  text: string;
  pcmResponse: string;
  gp?: string;
  seal: string;
}

interface Framework {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  color: string;
  humanoidNote: string;
  obligations: Obligation[];
}

const FRAMEWORKS: Framework[] = [
  {
    id: 'eu-ai-act',
    label: 'EU AI Act — Annex III High-Risk',
    subtitle: 'Regulation (EU) 2024/1689 · Annex III, Category 4 & 8',
    icon: <Scale className="w-4 h-4" />,
    color: 'text-blue-400',
    humanoidNote: 'Humanoid robots operating in physical proximity to humans fall squarely under Annex III, Category 4 (employment/workers) and Category 8 (critical infrastructure) when deployed industrially, and may trigger Category 1 (biometric) obligations for face-recognition or emotion-detection sensors. Article 6(2) obligations are mandatory for any provider placing a compliant humanoid on the EU market.',
    obligations: [
      {
        id: 'art13',
        title: 'Art. 13 — Transparency & traceability',
        text: 'High-risk AI systems must be designed and developed in such a way as to ensure that their operation is sufficiently transparent to enable users to interpret the system\'s output and use it appropriately.',
        pcmResponse: 'Every perception→decision→action cycle is sealed into a CRTA receipt chain (SFC-CR, GP-#163). The receipt carries the sensor config, fused output, and chain tag — a machine-readable transparency artifact per run.',
        gp: 'GP-#163 / SFC-CR',
        seal: 'Built',
      },
      {
        id: 'art14',
        title: 'Art. 14 — Human oversight',
        text: 'High-risk AI systems shall be designed and developed in such a way that they can be effectively overseen by natural persons during the period in which the AI system is in use.',
        pcmResponse: 'HTR-SR (GP-#167) receipts every human-proximity interaction. The receipt stream is a real-time human-oversight feed: an operator can audit, pause, or countermand any action based on the receipted cognitive state at that moment.',
        gp: 'GP-#167 / HTR-SR',
        seal: 'Proposed',
      },
      {
        id: 'art15',
        title: 'Art. 15 — Accuracy, robustness, cybersecurity',
        text: 'High-risk AI systems shall be designed and developed in such a way that they achieve an appropriate level of accuracy, robustness, and cybersecurity, and perform consistently in those respects throughout their lifecycle.',
        pcmResponse: 'GPC-CR (GP-#143) bridges ZeroClaw cybersecurity chain receipts with physical-layer safety receipts. LWQP (GP-#57) provides supply-chain weight provenance — detecting adversarial model substitution before deployment.',
        gp: 'GP-#143 / GPC-CR + GP-#57 / LWQP',
        seal: 'Built',
      },
      {
        id: 'art17',
        title: 'Art. 17 — Quality management system',
        text: 'Providers of high-risk AI systems shall put a quality management system in place. The QMS shall cover the entire lifecycle: design, development, testing, post-market monitoring.',
        pcmResponse: 'ETC-SR (GP-#164) chains task provenance across the full operational lifecycle. FUA-SR (GP-#168) seals every firmware update event. Together they provide a continuous QMS evidence feed from deployment through end-of-life.',
        gp: 'GP-#164 / ETC-SR + GP-#168 / FUA-SR',
        seal: 'Proposed',
      },
      {
        id: 'art26',
        title: 'Art. 26 — Obligations of deployers',
        text: 'Deployers of high-risk AI systems shall take appropriate technical and organisational measures to ensure they use such systems in accordance with the instructions for use.',
        pcmResponse: 'RoE-BR (GP-#141) cryptographically binds usage constraints (speed limits, exclusion zones, proximity thresholds) to the operational receipt chain. A deployer\'s policy is sealed into the evidence record — violations are detectable.',
        gp: 'GP-#141 / RoE-BR',
        seal: 'Built',
      },
      {
        id: 'ann4',
        title: 'Annex IV — Technical documentation',
        text: 'Technical documentation shall be drawn up before a high-risk AI system is placed on the market, and shall be kept up to date. It shall contain at least: a general description, design specs, training data description, validation results.',
        pcmResponse: 'GP-DOC-HR-001 (HumanoidRobotSpec) is structured as the Annex IV technical documentation instrument. GCQ (GP-#34) provides training-data/weight quantization documentation. PMR-CR (GP-#162) provides validation receipt records.',
        gp: 'GP-DOC-HR-001 + GP-#34 / GCQ + GP-#162 / PMR-CR',
        seal: 'Built',
      },
    ],
  },
  {
    id: 'nist-ai-rmf',
    label: 'NIST AI RMF 1.0 — Embodied AI',
    subtitle: 'NIST AI 100-1 (Jan 2023) · Applied to physical AI systems',
    icon: <Shield className="w-4 h-4" />,
    color: 'text-emerald-400',
    humanoidNote: 'NIST AI RMF was written for general AI systems. For embodied agents (robots), MAP 1.1 (physical harm domain) and MEASURE 2.5 (real-time inference integrity) carry elevated weight. The key gap in standard NIST AI RMF guidance is that it does not address the physical irreversibility of robot actuator commands — a gap this architecture addresses at the receipt layer.',
    obligations: [
      {
        id: 'gov-1-1',
        title: 'GOVERN 1.1 — Policies and accountability',
        text: 'Organizational policies, processes, and procedures are in place for risk mapping, measurement, management, and governance.',
        pcmResponse: 'RoE-BR (GP-#141) implements GOVERN 1.1 at the technical layer: safety policy constraints are cryptographically bound to the operational receipt chain, not just documented in a policy manual.',
        gp: 'GP-#141 / RoE-BR',
        seal: 'Built',
      },
      {
        id: 'map-1-1',
        title: 'MAP 1.1 — Physical harm domain (embodied)',
        text: 'The context in which the AI system is being deployed is established. For embodied AI: physical proximity to humans, irreversibility of actuator commands, and failure mode severity are explicitly scoped.',
        pcmResponse: 'ZTA-MR (GP-#159) + HTR-SR (GP-#167) together scope and receipt the physical harm domain. ZTA-MR gates each actuator command behind an attested security policy. HTR-SR receipts every human-proximity event with the robot\'s cognitive state at that moment.',
        gp: 'GP-#159 / ZTA-MR + GP-#167 / HTR-SR',
        seal: 'Proposed',
      },
      {
        id: 'map-2-2',
        title: 'MAP 2.2 — Scientific findings & domain expertise',
        text: 'Scientific findings and organizational experience from other AI deployments, sector guidance, or expert input are used to inform risk identification.',
        pcmResponse: 'The PCM wear-entropy physics (WES, GP-#77) and the formal proof chain (Isabelle/HOL, SMT/Z3) represent the scientific foundation. Claims marked Built carry machine-checked proofs of the arithmetic core.',
        gp: 'GP-#77 / WES',
        seal: 'Built',
      },
      {
        id: 'mea-2-5',
        title: 'MEASURE 2.5 — Real-time inference integrity',
        text: 'The AI system\'s outputs are evaluated for consistency, accuracy, and bias. For embodied AI: inference must be evaluated in real time, not just at training time, because actuation cannot be rolled back.',
        pcmResponse: 'PQA (GP-#38) chains PSNR+SSIM quality scores per inference cycle into the CRTA receipt. GCQ (GP-#34) provides a formal fixed-point guarantee on the quantized weights used for that inference. Together these receipt "what model, what quality bound, what result" at each inference epoch.',
        gp: 'GP-#38 / PQA + GP-#34 / GCQ',
        seal: 'Built',
      },
      {
        id: 'mea-3-2',
        title: 'MEASURE 3.2 — Incident tracking',
        text: 'Risk metrics are collected and tracked for the AI system over its lifecycle and the organizational risk posture is reviewed accordingly.',
        pcmResponse: 'SFC-CR (GP-#163) + ETC-SR (GP-#164) provide continuous incident-trackable receipt streams. Any anomalous sensor event or task continuity gap is sealed into the chain — available for post-incident forensic review.',
        gp: 'GP-#163 + GP-#164',
        seal: 'Built',
      },
      {
        id: 'man-3-2',
        title: 'MANAGE 3.2 — Corrective action & feedback',
        text: 'Responses to identified risks are prioritized and implemented. Corrective actions are tracked and verified. The AI risk management process is continually updated.',
        pcmResponse: 'FUA-SR (GP-#168) receipts every corrective firmware update: prior state sealed, patch hash bound, post-update integrity verified before re-enabling actuators. This closes the MANAGE 3.2 corrective-action loop at the hardware layer.',
        gp: 'GP-#168 / FUA-SR',
        seal: 'Proposed',
      },
    ],
  },
  {
    id: 'iso-42001',
    label: 'ISO/IEC 42001:2023 — AIMS for Embodied AI',
    subtitle: 'AI Management System Standard · On-board model lifecycle',
    icon: <FileCheck className="w-4 h-4" />,
    color: 'text-purple-400',
    humanoidNote: 'ISO/IEC 42001 establishes an AI Management System (AIMS). For humanoid robots, the critical clause is §8.4 (AI system design objectives) because on-board neural models undergo quantization, compression, and in-field update cycles that must each be governed. The LWQP chain (PCM-XXXVII) directly implements §8.4 at the hardware level.',
    obligations: [
      {
        id: 'cl4',
        title: 'Clause 4 — Context of the organization (GOVERN)',
        text: 'The organization shall determine external and internal issues relevant to the AI system. For humanoids: physical operating context, safety-critical deployment class, and regulatory jurisdiction must be scoped.',
        pcmResponse: 'GP-DOC-HR-001 §1 (Recitals & Purpose) and §3 (Threat Model) are the ISO 42001 Clause 4 artifact for PCM^bot humanoid deployments. Every receipt envelope carries the deployment context (domain, RTOS, safety class) as a bound header.',
        seal: 'Built',
      },
      {
        id: 'cl62',
        title: 'Clause 6.2.2 — AI system design objectives',
        text: 'The organization shall establish and document design objectives for the AI system, including performance targets, bias mitigation targets, and explainability requirements.',
        pcmResponse: 'GCQ (GP-#34) formalizes design objectives for on-board weight quantization as a machine-checked theorem: the fixed-assignment centroid convergence guarantee IS the §6.2.2 design objective for the neural inference subsystem.',
        gp: 'GP-#34 / GCQ',
        seal: 'Built',
      },
      {
        id: 'cl83',
        title: 'Clause 8.3 — AI system lifecycle management',
        text: 'The organization shall plan, implement, and control processes needed for the development, deployment, operation, and retirement of AI systems, including version control and model update governance.',
        pcmResponse: 'LWQP (GP-#57) + TPR (GP-#41) together implement Clause 8.3 lifecycle management at the hardware layer: every weight checkpoint is receipted (LWQP), every compression/transcoding step is chain-linked (TPR), and every in-field update is attested (FUA-SR, GP-#168).',
        gp: 'GP-#57 / LWQP + GP-#41 / TPR + GP-#168 / FUA-SR',
        seal: 'Proposed',
      },
      {
        id: 'cl84',
        title: 'Clause 8.4 — Data governance (on-board model)',
        text: 'The organization shall establish and maintain policies for AI data governance, including data quality, data provenance, and data lineage for training and inference data.',
        pcmResponse: 'GCQ (GP-#34) provides training-data quantization provenance. PQA (GP-#38) receipts per-inference data quality. CSTB (GP-#43) bounds and receipts streaming data timing — the three together give a complete on-board data governance chain.',
        gp: 'GP-#34 + GP-#38 + GP-#43',
        seal: 'Built',
      },
      {
        id: 'cl10',
        title: 'Clause 10 — Improvement (post-market)',
        text: 'The organization shall continually improve the suitability, adequacy, and effectiveness of the AI management system. Nonconformities and corrective actions shall be documented and tracked.',
        pcmResponse: 'ETC-SR (GP-#164) provides continuous task-continuity evidence for post-market improvement analysis. RCR-SR (GP-#169) receipts inter-robot coordination nonconformities. FUA-SR (GP-#168) seals corrective-action deployment.',
        gp: 'GP-#164 + GP-#169 + GP-#168',
        seal: 'Proposed',
      },
    ],
  },
  {
    id: 'llm-governance',
    label: 'LLM-in-Robot Governance',
    subtitle: 'On-board language model weight provenance, inference integrity, and supply-chain attestation',
    icon: <Brain className="w-4 h-4" />,
    color: 'text-lime-400',
    humanoidNote: 'Humanoid robots increasingly embed quantized language and perception models on-device. This creates a governance gap not addressed by most AI frameworks: the on-board model is a physical artifact (flash/PCM cell state) subject to wear, supply-chain attack, and adversarial patch. The LWQP + GCQ chain is the first published architecture to close this gap with hardware-rooted tamper evidence.',
    obligations: [
      {
        id: 'weight-prov',
        title: 'Weight Provenance — Supply-chain attestation',
        text: 'An on-board language or perception model deployed to a humanoid robot must carry a tamper-evident chain of custody from training checkpoint through quantization, compression, and final flash programming. Without this, an adversary could substitute weights after manufacturing.',
        pcmResponse: 'LWQP (GP-#57) binds GCQ quantization provenance to the model checkpoint. The receipt chain covers: training-stage weight hash → GCQ centroid assignment → compression receipt (TPR, GP-#41) → deployment receipt → in-device flash write. Any break in the chain is a detectable integrity event.',
        gp: 'GP-#57 / LWQP + GP-#41 / TPR',
        seal: 'Built',
      },
      {
        id: 'inference-integrity',
        title: 'Inference Integrity — Per-run receipt',
        text: 'Every inference cycle on the humanoid\'s on-board model must be receipted: which model version ran, on what sensor input, producing what output, at what quality bound. Without per-run receipts, a biased or degraded model can produce uncaveated actuator commands.',
        pcmResponse: 'The AI Inference CRTA Bridge (InferenceCrta page) provides per-run inference receipts today. PQA (GP-#38) extends this to PSNR+SSIM quality bounds per cycle. For humanoids, the inference receipt is the technical implementation of EU AI Act Art. 13 transparency.',
        gp: 'GP-#38 / PQA',
        seal: 'Built',
      },
      {
        id: 'quantization-honesty',
        title: 'Quantization Honesty — Fixed-point guarantee',
        text: 'Quantization compresses model weights for MCU-class deployment. Any quantization method that silently degrades model behavior without updating the compliance receipt violates both ISO 42001 §8.4 and NIST AI RMF MEASURE 2.5. The quantization algorithm itself must carry a formal correctness guarantee.',
        pcmResponse: 'GCQ (GP-#34) is machine-checked by SMT (Z3): the fixed-assignment centroid convergence property is a proved theorem, not a heuristic. The proof covers the fixed-assignment variant; full-reassignment convergence is left open and explicitly not claimed — a STRICT-HONESTY commitment.',
        gp: 'GP-#34 / GCQ',
        seal: 'Built',
      },
      {
        id: 'kv-cache',
        title: 'KV-Cache Persistence — Cognitive continuity',
        text: 'Language model KV-cache state represents the robot\'s short-term "working memory." If this state is lost on power-down without a receipted checkpoint, the robot resumes a conversation or task with fabricated context — a safety and liability event.',
        pcmResponse: 'PMR-CR (GP-#162) + Cold-Boot Continuity (GP-#99) together address KV-cache persistence: PMR-CR seals the cognitive state (including KV-cache snapshot) before shutdown, and Cold-Boot Continuity restores it byte-identically on wakeup. The restored state is cryptographically bound to the shutdown receipt.',
        gp: 'GP-#162 / PMR-CR + GP-#99',
        seal: 'Built',
      },
      {
        id: 'model-update',
        title: 'In-Field Model Update — Change control',
        text: 'Deployers of high-risk AI systems must govern in-field model updates as rigorously as initial deployment. An unauthorized or unattested weight update is functionally equivalent to a supply-chain attack after manufacturing.',
        pcmResponse: 'FUA-SR (GP-#168) is the change-control receipt for in-field model updates: prior model weight hash sealed, update payload hash bound, post-update inference quality verified (PQA, GP-#38) before re-enabling actuation. The receipt chain makes unauthorized updates forensically detectable.',
        gp: 'GP-#168 / FUA-SR + GP-#38 / PQA',
        seal: 'Proposed',
      },
    ],
  },
  {
    id: 'fda',
    label: 'FDA 21 CFR Part 11 — Surgical & Medical Robots',
    subtitle: 'Electronic records and audit trails for FDA-regulated medical humanoids',
    icon: <Eye className="w-4 h-4" />,
    color: 'text-red-400',
    humanoidNote: 'Surgical assistance robots, rehabilitation robots, and any humanoid operating in a clinical setting are subject to FDA 21 CFR Part 11 (electronic records/signatures) and may trigger FDA\'s AI/ML Software as a Medical Device (SaMD) guidance. The PCM^bot receipt architecture is designed to satisfy Part 11 audit trail requirements at the hardware layer.',
    obligations: [
      {
        id: 'part11-b',
        title: '§11.10(b) — Audit trails',
        text: 'Computer systems used to create, modify, maintain, or transmit electronic records shall use computer-generated, time-stamped audit trails to independently record the date and time of operator entries and actions that create, modify, or delete electronic records.',
        pcmResponse: 'Every PMR-CR (GP-#162), SFC-CR (GP-#163), and ETC-SR (GP-#164) receipt is an independently generated, deterministically time-bound audit record. The CRTA chain provides the tamper-evident sequence — satisfying §11.10(b) at the hardware level without relying on a centralized audit server.',
        gp: 'GP-#162 + GP-#163 + GP-#164',
        seal: 'Built',
      },
      {
        id: 'part11-e',
        title: '§11.10(e) — Sequence of events',
        text: 'Audit trails shall document the date and time of operator entries and actions and shall preserve the sequence of events.',
        pcmResponse: 'CRTA chain ordering is cryptographically enforced: each receipt binds the previous receipt\'s tag (prevCrtaTag). Breaking the sequence is computationally detectable. The chain is the sequence-of-events record.',
        seal: 'Built',
      },
      {
        id: 'samd',
        title: 'FDA SaMD Guidance — AI/ML Lifecycle',
        text: 'FDA\'s 2021 AI/ML SaMD action plan requires predetermined change control plans (PCCPs) for AI systems that learn or update in the field. In-field weight updates must be governed under a PCCP.',
        pcmResponse: 'FUA-SR (GP-#168) is the technical implementation of a PCCP for on-board model updates: every update is receipted, bounded, and reversibility-evidenced. The receipt chain provides the PCCP audit trail FDA expects for continuously learning SaMD.',
        gp: 'GP-#168 / FUA-SR',
        seal: 'Proposed',
      },
    ],
  },
];

// ── Framework accordion ────────────────────────────────────────────────────────
function FrameworkSection({ fw }: { fw: Framework }) {
  const [open, setOpen] = useState(false);
  const [openObl, setOpenObl] = useState<string | null>(null);

  const builtCount    = fw.obligations.filter(o => o.seal === 'Built').length;
  const proposedCount = fw.obligations.filter(o => o.seal === 'Proposed').length;

  return (
    <motion.div variants={fade} className="border border-border bg-card/20 rounded-sm overflow-hidden">
      <button
        className="w-full text-left px-5 py-4 flex items-start gap-4 hover:bg-muted/5 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <span className={`mt-0.5 shrink-0 ${fw.color}`}>{fw.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <span className="font-mono text-sm font-semibold text-foreground">{fw.label}</span>
            <span className="font-mono text-[10px] text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 rounded-sm">
              {builtCount} built
            </span>
            {proposedCount > 0 && (
              <span className="font-mono text-[10px] text-sky-400 border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 rounded-sm">
                {proposedCount} proposed
              </span>
            )}
          </div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{fw.subtitle}</p>
        </div>
        <span className="shrink-0 text-muted-foreground mt-0.5">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-border px-5 py-4 space-y-4">
          {/* Humanoid note */}
          <div className="border-l-2 border-lime-400/40 pl-4 bg-lime-400/5 py-3 pr-3">
            <p className="font-mono text-[10px] uppercase tracking-widest text-lime-400 mb-1">Humanoid-specific context</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{fw.humanoidNote}</p>
          </div>

          {/* Obligations */}
          <div className="space-y-2">
            {fw.obligations.map(obl => (
              <div key={obl.id} className="border border-border/60 rounded-sm overflow-hidden">
                <button
                  className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-muted/5 transition-colors"
                  onClick={() => setOpenObl(o => o === obl.id ? null : obl.id)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <span className="font-mono text-xs text-foreground font-medium">{obl.title}</span>
                      <Seal label={obl.seal} />
                      {obl.gp && (
                        <span className="font-mono text-[9px] text-lime-400/70">{obl.gp}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground/60 leading-relaxed line-clamp-1">{obl.text}</p>
                  </div>
                  <span className="shrink-0 text-muted-foreground mt-0.5">
                    {openObl === obl.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>
                {openObl === obl.id && (
                  <div className="border-t border-border/40 px-4 py-3 space-y-3 bg-card/20">
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground mb-1">Obligation text</p>
                      <p className="text-xs text-muted-foreground leading-relaxed italic">"{obl.text}"</p>
                    </div>
                    <div className="border-l-2 border-emerald-400/40 pl-3">
                      <p className="font-mono text-[9px] uppercase tracking-widest text-emerald-400 mb-1">PCM^bot response</p>
                      <p className="text-xs text-foreground/80 leading-relaxed">{obl.pcmResponse}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ── Coverage summary ───────────────────────────────────────────────────────────
const COVERAGE_ROWS = [
  { framework: 'EU AI Act Annex III', obligations: 6, built: 4, proposed: 2, note: 'Art. 14 & 17 depend on HTR-SR / FUA-SR (proposed)' },
  { framework: 'NIST AI RMF 1.0',    obligations: 6, built: 4, proposed: 2, note: 'MAP 1.1 & MANAGE 3.2 depend on proposed innovations' },
  { framework: 'ISO/IEC 42001',      obligations: 5, built: 2, proposed: 3, note: 'Clauses 8.3, 8.4, 10 require FUA-SR lifecycle chain' },
  { framework: 'LLM-in-Robot',       obligations: 5, built: 4, proposed: 1, note: 'In-field model update governance (FUA-SR) is proposed' },
  { framework: 'FDA 21 CFR Part 11', obligations: 3, built: 2, proposed: 1, note: 'SaMD PCCP (FUA-SR) is proposed' },
];

export default function HumanoidGovernance() {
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
                AI &amp; LLM Governance for Humanoid Systems
              </h1>
              <p className="font-mono text-xs uppercase tracking-widest text-lime-400 mt-1">
                Regulatory mapping · EU AI Act · NIST AI RMF · ISO 42001 · LLM provenance · FDA
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 bg-amber-500/10 px-3 py-1.5">
              Unclassified // Prototype · Synthetic Evidence
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-border">
            {[
              { label: 'Document No.', value: 'GP-DOC-HR-003' },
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
            This instrument maps PCM<sup className="text-lime-400 text-[0.7em]">bot</sup> innovations to obligations under five AI governance frameworks as applied to humanoid robotic systems. The mapping identifies which obligations are addressed by <Seal label="Built" /> innovations today, and which require <Seal label="Proposed" /> innovations not yet built. This mapping is <em className="text-foreground/80 not-italic font-medium">general legal information only, not legal advice</em>. Compliance with any cited standard or regulation requires an independent conformance assessment by qualified professionals.
          </p>
        </motion.div>

        {/* Coverage summary */}
        <motion.div
          initial="hidden" animate="show" variants={fade}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mb-10"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">
            § Coverage summary — built vs. proposed
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">Framework</th>
                  <th className="text-right py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">Obligations</th>
                  <th className="text-right py-2 pr-4 text-emerald-400 font-normal uppercase tracking-widest">Built</th>
                  <th className="text-right py-2 pr-4 text-sky-400 font-normal uppercase tracking-widest">Proposed</th>
                  <th className="text-left py-2 text-muted-foreground font-normal uppercase tracking-widest">Gap note</th>
                </tr>
              </thead>
              <tbody>
                {COVERAGE_ROWS.map(r => (
                  <tr key={r.framework} className="border-b border-border/40 hover:bg-muted/5">
                    <td className="py-2.5 pr-4 text-foreground">{r.framework}</td>
                    <td className="py-2.5 pr-4 text-right text-muted-foreground">{r.obligations}</td>
                    <td className="py-2.5 pr-4 text-right text-emerald-400">{r.built}</td>
                    <td className="py-2.5 pr-4 text-right text-sky-400">{r.proposed}</td>
                    <td className="py-2.5 text-muted-foreground/70 text-[10px]">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/50 mt-2">
            Coverage = obligation has a named PCM innovation that addresses it. Coverage ≠ certification or conformance assessment.
          </p>
        </motion.div>

        {/* Framework accordions */}
        <motion.div
          initial="hidden" animate="show"
          variants={{ show: { transition: { staggerChildren: 0.08 } } }}
          className="space-y-3 mb-14"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">
            § Framework-level obligation mapping
          </h2>
          {FRAMEWORKS.map(fw => <FrameworkSection key={fw.id} fw={fw} />)}
        </motion.div>

        {/* Honest scope */}
        <motion.div
          initial="hidden" whileInView="show" variants={fade}
          viewport={{ once: true }}
          className="border border-amber-500/30 bg-amber-500/5 p-5 space-y-3 mb-10"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="font-mono text-[10px] uppercase tracking-widest text-amber-400">Honest scope</p>
          </div>
          <ul className="space-y-2 text-xs text-muted-foreground leading-relaxed">
            {[
              'This document is general legal information, not legal advice. Nothing here constitutes a legal opinion or creates an attorney-client relationship.',
              'Mapping an obligation to a PCM innovation does not constitute conformance, certification, or compliance with that obligation. Each obligation requires an independent assessment by qualified professionals.',
              'Proposed innovations do not exist. Gap entries in the coverage table represent obligations that PCM^bot cannot currently address. Claiming otherwise would be false.',
              'The EU AI Act Annex III categorization of any specific humanoid robot deployment must be assessed by a qualified conformity assessment body, not by this document.',
              'FDA 21 CFR Part 11 applicability to any specific robotic device requires review by a regulatory affairs professional with SaMD expertise.',
              'All innovation GP numbers cited are in "preparing" stage (patents filed 2026-07-13, pending USPTO examination). Patent filing ≠ patent grant.',
            ].map((item, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-amber-400/60 shrink-0">§</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4">
          <Link href="/pcm-humanoid-bridge">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              PCM Capability Bridge <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <Link href="/pcm-humanoid-rtos">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer">
              RTOS Selection Guide →
            </span>
          </Link>
          <Link href="/pcm-humanoid-spec">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer">
              Technical Spec (GP-DOC-HR-001) →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-10 text-center">
          Guardian Posse, LLC · GP-DOC-HR-003 · Prototype · 2026 · General information only, not legal advice
        </p>
      </div>
    </div>
  );
}
