// LocalTrainingGovernance.tsx
// FAM-LT — Local Training Governance
// GP-#633–#636 · PCM-DXX–DXXIII
// Air-gapped fine-tuning with CRTA-receipted training loops

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database, Shield, Lock, Zap, ArrowRight, Activity,
  GitMerge, BarChart2, CheckCheck, Terminal, Layers,
  Package, Cpu, RefreshCw,
} from 'lucide-react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import { InnovationModal, type InnovationItem } from '@/components/InnovationModal';
import {
  PATENT_633, PATENT_634, PATENT_635, PATENT_636,
} from '@/lib/patent';

function PcmRtos() {
  return <span>PCM<sup className="font-mono text-violet-400 text-[0.55em] tracking-wider align-super">RTOS</sup></span>;
}

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function shortHash(seed: string): string {
  const a = djb2(seed);
  const b = djb2(seed + '|lt');
  return a.toString(16).padStart(8, '0') + b.toString(16).slice(0, 4) + '…' + djb2(seed + 'k').toString(16).slice(-4);
}

// ── Training epoch ticker ───────────────────────────────────────────────────
function EpochTicker() {
  const [receipts, setReceipts] = useState<{
    epoch: number; step: number; loss: number; gradNorm: number; tag: string;
  }[]>([]);
  const counter = useRef(0);
  const epoch = useRef(1);
  const step = useRef(0);
  const loss = useRef(2.41);

  useEffect(() => {
    const id = setInterval(() => {
      counter.current += 1;
      step.current += 1;
      if (step.current > 12) { step.current = 1; epoch.current += 1; }
      loss.current = Math.max(0.08, loss.current - 0.012 + (djb2(`n${counter.current}`) % 100) / 5000);
      const gradNorm = 0.8 + (djb2(`g${counter.current}`) % 400) / 1000;
      const tag = shortHash(`ep${epoch.current}st${step.current}c${counter.current}`);
      setReceipts(prev => [{
        epoch: epoch.current, step: step.current,
        loss: loss.current, gradNorm, tag,
      }, ...prev].slice(0, 7));
    }, 800);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="font-mono text-[13px] space-y-1 max-h-56 overflow-hidden">
      <AnimatePresence initial={false}>
        {receipts.map((r, i) => (
          <motion.div key={r.tag}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1 - i * 0.12, y: 0 }}
            transition={{ duration: 0.3 }}
            className="flex items-center gap-2 rounded px-2 py-1 bg-violet-400/5 border border-violet-400/15">
            <span className="text-violet-400/70 w-16">E{r.epoch}·S{r.step}</span>
            <span className="text-amber-400/80 w-16">L={r.loss.toFixed(4)}</span>
            <span className="text-muted-foreground/50 w-16">∇={r.gradNorm.toFixed(3)}</span>
            <span className="text-violet-400/50 flex-1 truncate">{r.tag}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ── Topology diagram ────────────────────────────────────────────────────────
const PIPELINE = [
  { label: 'CUI Dataset', color: 'text-rose-400', border: 'border-rose-400/30', bg: 'bg-rose-400/5', tag: 'LTDP-CR' },
  { label: 'Training Loop', color: 'text-amber-400', border: 'border-amber-400/30', bg: 'bg-amber-400/5', tag: 'LTRG-CR' },
  { label: 'Checkpoint', color: 'text-cyan-400', border: 'border-cyan-400/30', bg: 'bg-cyan-400/5', tag: 'LTCP-CR' },
  { label: 'Agentic Action', color: 'text-violet-400', border: 'border-violet-400/30', bg: 'bg-violet-400/5', tag: 'LTAG-CR' },
];

// ── Inventions ──────────────────────────────────────────────────────────────
const INVENTIONS: InnovationItem[] = [
  {
    id: 'LTRG-CR',
    stage: PATENT_633.stage,
    title: 'Local Training Receipt Gate',
    subtitle: 'GP-#633 · PCM-DXX · LTRG-CR',
    color: 'text-amber-400',
    description:
      'CRTA chain over every gradient step. Each step stamps {epoch, step, batchHash, loss, gradNorm, modelHashDelta, learningRate, prevTag}. Chain gaps signal deleted or reordered training steps. An auditor verifies the complete training sequence — epochs, loss trajectory, data batches — without re-running training.',
    claims: [
      'Per-step CRTA tag binding batch identity, loss, gradient norm, and model delta',
      'Loss trajectory chain: retroactive loss substitution (masking overfitting) breaks the chain',
      'Batch identity binding: data poisoning that substitutes batches is chain-detectable',
      'Air-gap compatible: runs on WebCrypto / node:crypto — no cloud call required',
    ],
    standards: ['NIST AI RMF 1.0 MAP 5.1', 'EU AI Act Art. 10', 'CMMC L2 SI.L2-3.14.3', 'ISO/IEC 42001:2023 §8.4'],
  },
  {
    id: 'LTDP-CR',
    stage: PATENT_634.stage,
    title: 'Local Training Data Provenance',
    subtitle: 'GP-#634 · PCM-DXXI · LTDP-CR',
    color: 'text-rose-400',
    description:
      'Hash-chained dataset identifiers binding training data to model state. Each shard is hashed and Merkle-combined into a dataset root. The root is committed with CUI marking, data origin assertion, and split ratios. The model carries its training data provenance without exposing raw data.',
    claims: [
      'Dataset Merkle root — data poisoning changes root and breaks binding to downstream receipts',
      'CUI boundary assertion: CUI data stays air-gapped; receipt attests without exfiltrating content',
      'Train/val/test split provenance: split ratio manipulation is chain-detectable',
      'Cross-run data continuity: multiple fine-tuning runs on same dataset share one dataset root',
    ],
    standards: ['EU AI Act Art. 10', 'NIST AI RMF 1.0 MAP 5.1', 'CMMC L2 MP.L2-3.8.1', 'FTC AI guidance §3'],
  },
  {
    id: 'LTCP-CR',
    stage: PATENT_635.stage,
    title: 'Local Training Checkpoint Proof',
    subtitle: 'GP-#635 · PCM-DXXII · LTCP-CR',
    color: 'text-cyan-400',
    description:
      'Hash-anchored model state at each checkpoint save. Each save stamps {checkpointId, modelHash, epoch, step, trainingLoss, validationLoss, parentCheckpointId, prevTag}. Any deployed model weight file carries verifiable provenance back to its training run, training data, and gradient sequence.',
    claims: [
      'Model identity binding: post-training weight modification breaks the binding',
      'Rollback auditability: checkpoint parent chain proves model evolution step-by-step',
      'Cross-deployment provenance: inference action traceable to exact checkpoint epoch and loss',
      'Validation loss commitment: post-hoc "best checkpoint" selection with suppressed results is detectable',
    ],
    standards: ['NIST AI RMF 1.0 MEASURE 2.5', 'EU AI Act Art. 12', 'ISO/IEC 42001:2023 §8.5', 'CMMC L2 AU.L2-3.3.1'],
  },
  {
    id: 'LTAG-CR',
    stage: PATENT_636.stage,
    title: 'Local Training Agentic Gate',
    subtitle: 'GP-#636 · PCM-DXXIII · LTAG-CR',
    color: 'text-violet-400',
    description:
      'Governance receipts for every agentic action taken by a locally-trained model. Each action stamps {actionId, modelCheckpointId, trainingRunId, datasetRootHash, inputHash, actionType, outputHash, confidence, prevTag}. Closes the training → inference → action loop. SpiderClaw actions from GP-RTOS-trained models carry full training provenance.',
    claims: [
      'Action-to-training provenance: full chain from field action to training epoch — no re-running needed',
      'Data poisoning propagation: actions from a poisoned model are auditable at action granularity',
      'SpiderClaw integration: POAM updates and compliance decisions carry training provenance receipts',
      'Confidence-gated action: below-threshold actions produce LTAG-ALERT receipt before execution',
    ],
    standards: ['NIST AI RMF 1.0 GOVERN 1.7', 'EU AI Act Art. 9', 'CMMC L2 CA.L2-3.12.3', 'ISO/IEC 42001:2023 §8.6'],
  },
];

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

export default function LocalTrainingGovernance() {
  const [activeInv, setActiveInv] = useState<InnovationItem | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <section className="relative py-24 px-6 overflow-hidden">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-2 mb-6">
              <span className="font-mono text-[13px] text-violet-400 border border-violet-400/30 rounded px-2 py-px uppercase tracking-widest">FAM-LT</span>
              <span className="font-mono text-[13px] text-muted-foreground/50 border border-border/30 rounded px-2 py-px">GP-#633–#636 · PCM-DXX–DXXIII</span>
              <span className="font-mono text-[13px] text-muted-foreground/50 border border-border/30 rounded px-2 py-px">Air-Gap · Preparing</span>
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Local Training Governance
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mb-8">
              CRTA-receipt every gradient step. Fine-tune governance AI models on your own CUI data, inside your air gap — no cloud call, no weight exfiltration. Every training epoch, checkpoint, and agentic action is chain-provable back to the raw dataset.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
              {[
                { icon: Lock, label: 'Air-gap native', sub: 'No cloud required' },
                { icon: Shield, label: 'CUI boundary proof', sub: 'Data never leaves' },
                { icon: GitMerge, label: 'CRTA every step', sub: 'Epoch + checkpoint' },
                { icon: Cpu, label: 'GP-RTOS ready', sub: 'Kernel-level training' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="rounded-lg border border-violet-400/20 bg-violet-400/5 p-3 flex items-start gap-2">
                  <Icon className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-violet-300">{label}</div>
                    <div className="text-[13px] text-muted-foreground/60">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Epoch receipt live demo */}
          <motion.div variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.15 }}
            className="rounded-xl border border-violet-400/20 bg-violet-400/5 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-violet-400" />
              <span className="font-mono text-[13px] text-violet-400 uppercase tracking-widest">Live Training Epoch Receipt Chain</span>
              <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse ml-auto" />
            </div>
            <div className="font-mono text-[13px] text-muted-foreground/50 mb-2 flex gap-4">
              <span className="w-16">EPOCH·STEP</span>
              <span className="w-16">LOSS</span>
              <span className="w-16">GRAD NORM</span>
              <span>LTRG TAG</span>
            </div>
            <EpochTicker />
          </motion.div>
        </div>
      </section>

      {/* ── Pipeline topology ───────────────────────────────────────────── */}
      <section className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-8">Training → Action Pipeline</h2>

          {/* Flow diagram */}
          <div className="flex flex-wrap items-center gap-0 mb-10">
            {PIPELINE.map((stage, i) => (
              <div key={stage.label} className="flex items-center">
                <div className={`rounded-lg border ${stage.border} ${stage.bg} px-4 py-3`}>
                  <div className={`font-bold text-sm ${stage.color}`}>{stage.label}</div>
                  <div className={`font-mono text-[13px] mt-0.5 ${stage.color} opacity-70`}>{stage.tag}</div>
                </div>
                {i < PIPELINE.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-muted-foreground/30 mx-2 shrink-0" />
                )}
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-6 mb-12">
            {/* CUI boundary */}
            <div className="rounded-xl border border-rose-400/30 bg-rose-400/5 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Shield className="w-5 h-5 text-rose-400" />
                <span className="font-bold text-rose-300">CUI Boundary</span>
              </div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  'Training data stays inside the air-gap perimeter',
                  'LTDP-CR attests to data identity without exfiltrating content',
                  'Merkle root sent to auditor — raw shards never leave',
                  'CUI handling markings committed to receipt',
                  'Multi-facility boundary: each site has its own LTDP-CR',
                  'NRC / CMMC CUI data governance compliant',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* SpiderClaw integration */}
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/5 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Cpu className="w-5 h-5 text-cyan-400" />
                <span className="font-bold text-cyan-300">SpiderClaw Agentic Loop</span>
              </div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  'Locally-trained model feeds SpiderClaw action queue',
                  'Every action carries LTAG-CR receipt with training provenance',
                  'POAM updates from trained model are chain-auditable',
                  'Compliance reports cite specific training run and checkpoint',
                  'Confidence gate: below-threshold actions get LTAG-ALERT',
                  'Closes the training → inference → governance action loop',
                ].map(f => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCheck className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* GP-RTOS integration */}
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-6 mb-12">
            <div className="flex items-center gap-2 mb-4">
              <Layers className="w-5 h-5 text-emerald-400" />
              <span className="font-bold text-emerald-300">GP-RTOS Training Integration</span>
              <span className="ml-auto font-mono text-[13px] text-emerald-400 border border-emerald-400/30 rounded px-2 py-px">FAM-GR + FAM-LT</span>
            </div>
            <div className="grid md:grid-cols-3 gap-4 font-mono text-[13px] text-muted-foreground">
              <div>
                <div className="text-emerald-400 mb-1">Kernel Level</div>
                <div>GRTN-CR seals every task context switch during training run</div>
                <div className="mt-1 text-muted-foreground/50">Training task receipt ↔ LTRG-CR step receipt — interleaved chain</div>
              </div>
              <div>
                <div className="text-cyan-400 mb-1">Model Governance</div>
                <div>LTDP-CR binds dataset root at model load</div>
                <div className="mt-1 text-muted-foreground/50">LTCP-CR anchors model hash at each checkpoint save</div>
              </div>
              <div>
                <div className="text-violet-400 mb-1">Agentic Output</div>
                <div>LTAG-CR wraps every inference-to-action transition</div>
                <div className="mt-1 text-muted-foreground/50">SpiderClaw reads LTAG-CR confidence; below threshold = ALERT before action</div>
              </div>
            </div>
          </div>

          {/* Inventions */}
          <h2 className="text-2xl font-bold mb-6">FAM-LT Inventions</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {INVENTIONS.map((inv, i) => (
              <motion.button
                key={inv.id}
                variants={fade} initial="hidden" animate="show"
                transition={{ duration: 0.4, delay: i * 0.07 }}
                onClick={() => setActiveInv(inv)}
                className="text-left rounded-xl border border-border/40 bg-card/60 p-5 hover:border-violet-400/40 hover:bg-violet-400/5 transition-all group">
                <div className="flex items-start justify-between mb-2">
                  <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/30 group-hover:text-violet-400 transition-colors" />
                </div>
                <div className="font-semibold text-sm mb-1">{inv.title}</div>
                <div className="font-mono text-[13px] text-muted-foreground/50 mb-2">{inv.subtitle}</div>
                <p className="text-xs text-muted-foreground line-clamp-3">{inv.description}</p>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Footer nav ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto flex flex-wrap gap-3">
          {[
            { label: 'GP-RTOS Core', href: '/gp-rtos', color: 'text-emerald-400 border-emerald-400/30' },
            { label: 'On-Prem Deploy', href: '/on-prem-deploy', color: 'text-cyan-400 border-cyan-400/30' },
            { label: 'SpiderClaw AutoReport', href: '/spiderclaw-autoreport', color: 'text-violet-400 border-violet-400/30' },
            { label: 'Offline Compliance Chain', href: '/offline-compliance-chain', color: 'text-amber-400 border-amber-400/30' },
            { label: 'Training Data Chain', href: '/training-data-chain', color: 'text-muted-foreground border-border/40' },
          ].map(({ label, href, color }) => (
            <a key={label} href={href}
              className={`text-xs font-semibold border rounded px-3 py-1.5 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>

      <InnovationModal item={activeInv} onClose={() => setActiveInv(null)} />
    </div>
  );
}
