// RoiVr.tsx — VR / Synthetic Domain Telemetry & Cloud Egress ROI Calculator
// /roi-vr · GP-DOC-ROI-VR-001 · 2026-07-18

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Monitor, Cloud, DollarSign, Zap } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}

const SIM_TYPES = [
  { id: 'defense',   label: 'Defense / Mission Sim',     gbPerSim: 18,   storageCostGbMo: 0.023, egresoCostGb: 0.09,  ratio: 8 },
  { id: 'training',  label: 'Training / Simulation',     gbPerSim: 6,    storageCostGbMo: 0.023, egresoCostGb: 0.09,  ratio: 9 },
  { id: 'digital_twin', label: 'Digital Twin / OT',      gbPerSim: 42,   storageCostGbMo: 0.023, egresoCostGb: 0.09,  ratio: 8 },
  { id: 'media',     label: 'VR Media / Entertainment',  gbPerSim: 3,    storageCostGbMo: 0.023, egresoCostGb: 0.12,  ratio: 10 },
];

export default function RoiVr() {
  const [typeId, setTypeId]               = useState('defense');
  const [simsPerDay, setSimsPerDay]       = useState(50);
  const [retentionMonths, setRetentionMonths] = useState(12);
  const [pcmCostPerNode, setPcmCostPerNode] = useState(25_000);
  const [nodeCount, setNodeCount]         = useState(8);

  const type = SIM_TYPES.find(t => t.id === typeId) ?? SIM_TYPES[0];

  const rawGbPerYear = simsPerDay * 365 * type.gbPerSim;
  const compressedGbPerYear = rawGbPerYear / type.ratio;
  const savedGbPerYear = rawGbPerYear - compressedGbPerYear;

  // Storage savings (retained data)
  const storageSavedGbMo = savedGbPerYear * retentionMonths / 12;
  const annualStorageSavings = storageSavedGbMo * type.storageCostGbMo * 12;

  // Egress savings (every sim result pushed to analysis cluster)
  const annualEgressSavings = savedGbPerYear * type.egresoCostGb;

  const totalAnnualSavings = annualStorageSavings + annualEgressSavings;
  const pcmTotalCost = nodeCount * pcmCostPerNode;
  const paybackMonths = pcmTotalCost > 0 && totalAnnualSavings > 0
    ? (pcmTotalCost / totalAnnualSavings) * 12
    : 0;

  return (
    <motion.div
      initial="hidden" animate="show"
      variants={{ show: { transition: { staggerChildren: 0.07 } } }}
      className="min-h-screen bg-background text-foreground"
    >
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="container mx-auto px-6 py-3 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <span className="text-muted-foreground/40">|</span>
          <span className="text-xs font-mono text-primary uppercase tracking-widest">ROI Calculators</span>
        </div>
      </div>

      <div className="container mx-auto px-6 py-12 max-w-4xl">
        <motion.div variants={fade}>
          <div className="flex items-center gap-3 mb-2">
            <Monitor className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">VR / Synthetic Domain</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Simulation Telemetry & Cloud Egress ROI Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mb-8">
            VR and digital-twin platforms generate massive telemetry streams per simulation session.
            PCM compresses session recordings 8–10×, slashing cloud storage bills and egress costs while
            VeriGate receipts provide tamper-evident simulation audit trails for accreditation.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          <motion.div variants={fade} className="space-y-6">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Inputs</h2>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">Simulation Domain</label>
              <div className="grid grid-cols-2 gap-2">
                {SIM_TYPES.map(t => (
                  <button key={t.id} onClick={() => setTypeId(t.id)}
                    className={`px-3 py-2 rounded border text-[13px] font-mono uppercase tracking-wider transition-all text-left ${
                      typeId === t.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'
                    }`}>
                    {t.label}
                    <div className="text-[13px] mt-0.5 text-muted-foreground/60">{t.gbPerSim} GB/sim · {t.ratio}:1 PCM</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Simulations per day: <span className="text-primary">{simsPerDay}</span>
              </label>
              <input type="range" min={1} max={1000} value={simsPerDay} onChange={e => setSimsPerDay(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1</span><span>1,000</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Data retention: <span className="text-primary">{retentionMonths} months</span>
              </label>
              <input type="range" min={1} max={84} value={retentionMonths} onChange={e => setRetentionMonths(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1 mo</span><span>7 yrs</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM nodes: <span className="text-primary">{nodeCount}</span>
              </label>
              <input type="range" min={1} max={100} value={nodeCount} onChange={e => setNodeCount(+e.target.value)} className="w-full accent-primary" />
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM cost per node: <span className="text-primary">${(pcmCostPerNode / 1000).toFixed(0)}K</span>
              </label>
              <input type="range" min={5000} max={200000} step={1000} value={pcmCostPerNode} onChange={e => setPcmCostPerNode(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$5K</span><span>$200K</span></div>
            </div>
          </motion.div>

          <motion.div variants={fade} className="space-y-4">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <Cloud className="w-4 h-4 text-muted-foreground mb-2" />
                <div className="text-xs text-muted-foreground mb-1">Raw Telemetry / Year</div>
                <div className="text-xl font-mono">{(rawGbPerYear / 1000).toFixed(1)} TB</div>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <Zap className="w-4 h-4 text-primary mb-2" />
                <div className="text-xs text-muted-foreground mb-1">After PCM ({type.ratio}:1)</div>
                <div className="text-xl font-mono text-primary">{(compressedGbPerYear / 1000).toFixed(1)} TB</div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <DollarSign className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Storage Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualStorageSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">{(storageSavedGbMo / 1000).toFixed(0)} TB-mo freed at {retentionMonths}-month retention</div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <Cloud className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Egress Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualEgressSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">{(savedGbPerYear / 1000).toFixed(1)} TB less egress per year</div>
            </div>

            <div className="rounded-lg border border-primary/40 bg-primary/8 p-5">
              <div className="text-xs text-muted-foreground mb-1">Total Annual Savings</div>
              <div className="text-3xl font-bold text-primary">{fmt(totalAnnualSavings)}</div>
              <div className="text-xs text-muted-foreground mt-2">
                Integration cost {fmt(pcmTotalCost)} · Payback <span className="text-primary font-mono">{paybackMonths > 0 ? `${paybackMonths.toFixed(1)} months` : '—'}</span>
              </div>
            </div>

            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-mono text-primary/70 leading-relaxed">
              ASSUMPTIONS · Cloud storage at $0.023/GB-mo · Egress costs vary by provider · PCM ratio depends on telemetry entropy; simulation replay data often achieves 10:1 · GP-DOC-ROI-VR-001
            </div>
          </motion.div>
        </div>

        <motion.div variants={fade} className="mt-12 border-t border-border pt-8">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'VR AI Accountability',  href: '/vr-ai-accountability' },
              { label: 'VR Domain Gov Bridge',  href: '/nucleus-vr-domain-gov' },
              { label: 'Video Codec Governance', href: '/nucleus-video-codec' },
              { label: 'PCM Bot ROI',           href: '/pcm-bot-roi' },
            ].map(l => (
              <Link key={l.href} href={l.href}
                className="px-3 py-1.5 rounded border border-border text-xs font-mono text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors">
                {l.label} →
              </Link>
            ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
