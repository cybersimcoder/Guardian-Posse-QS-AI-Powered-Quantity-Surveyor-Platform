// RoiSubsea.tsx — Subsea / ROV Acoustic Modem ROI Calculator
// /roi-subsea · GP-DOC-ROI-SUB-001 · 2026-07-18

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Waves, Radio, DollarSign, Zap } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}

const DEPLOYMENT_TYPES = [
  { id: 'oil_gas',   label: 'Offshore Oil & Gas',        acousticCostPerDay: 4200,  kbpsLink: 24,   ratio: 12 },
  { id: 'survey',    label: 'Seabed Survey / Mapping',   acousticCostPerDay: 2800,  kbpsLink: 9.6,  ratio: 14 },
  { id: 'defense',   label: 'Naval / Defence ROV',       acousticCostPerDay: 8500,  kbpsLink: 9.6,  ratio: 12 },
  { id: 'science',   label: 'Scientific / Research',     acousticCostPerDay: 1800,  kbpsLink: 4.8,  ratio: 16 },
];

export default function RoiSubsea() {
  const [depId, setDepId]         = useState('oil_gas');
  const [rovCount, setRovCount]   = useState(6);
  const [opsDays, setOpsDays]     = useState(200);
  const [pcmCostPerRov, setPcmCostPerRov] = useState(85_000);

  const dep = DEPLOYMENT_TYPES.find(d => d.id === depId) ?? DEPLOYMENT_TYPES[0];

  // Raw link budget (kbps)
  const rawKbps = rovCount * dep.kbpsLink;
  const compressedKbps = rawKbps / dep.ratio;
  const savedKbps = rawKbps - compressedKbps;
  const kbpsFraction = savedKbps / rawKbps; // fraction of link freed

  // Cost saving = fraction freed × daily acoustic cost × ops days
  const annualAcousticSavings = kbpsFraction * dep.acousticCostPerDay * rovCount * opsDays;

  const pcmTotalCost = rovCount * pcmCostPerRov;
  const paybackMonths = pcmTotalCost > 0 && annualAcousticSavings > 0
    ? (pcmTotalCost / annualAcousticSavings) * 12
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
            <Waves className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Subsea / ROV</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Acoustic Modem ROI Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mb-8">
            Subsea acoustic modems are bandwidth-scarce (4–24 kbps) and expensive to operate.
            PCM compresses ROV telemetry 12–16×, fitting far more data into the same acoustic channel
            — or dramatically reducing the acoustic link time required.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          <motion.div variants={fade} className="space-y-6">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Inputs</h2>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">Deployment Type</label>
              <div className="grid grid-cols-2 gap-2">
                {DEPLOYMENT_TYPES.map(d => (
                  <button key={d.id} onClick={() => setDepId(d.id)}
                    className={`px-3 py-2 rounded border text-[13px] font-mono uppercase tracking-wider transition-all text-left ${
                      depId === d.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'
                    }`}>
                    {d.label}
                    <div className="text-[13px] mt-0.5 text-muted-foreground/60">${d.acousticCostPerDay.toLocaleString()}/ROV/day · {d.kbpsLink} kbps · {d.ratio}:1</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                ROVs / AUVs: <span className="text-primary">{rovCount}</span>
              </label>
              <input type="range" min={1} max={50} value={rovCount} onChange={e => setRovCount(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1</span><span>50</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Operational days / year: <span className="text-primary">{opsDays}</span>
              </label>
              <input type="range" min={30} max={365} value={opsDays} onChange={e => setOpsDays(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>30</span><span>365</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM integration cost per ROV: <span className="text-primary">${(pcmCostPerRov / 1000).toFixed(0)}K</span>
              </label>
              <input type="range" min={10000} max={500000} step={5000} value={pcmCostPerRov} onChange={e => setPcmCostPerRov(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$10K</span><span>$500K</span></div>
            </div>
          </motion.div>

          <motion.div variants={fade} className="space-y-4">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <Radio className="w-4 h-4 text-muted-foreground mb-2" />
                <div className="text-xs text-muted-foreground mb-1">Raw Acoustic Load</div>
                <div className="text-xl font-mono">{rawKbps.toFixed(1)} kbps</div>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <Zap className="w-4 h-4 text-primary mb-2" />
                <div className="text-xs text-muted-foreground mb-1">After PCM ({dep.ratio}:1)</div>
                <div className="text-xl font-mono text-primary">{compressedKbps.toFixed(1)} kbps</div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground mb-1">Acoustic Bandwidth Freed</div>
              <div className="text-2xl font-mono text-primary">{savedKbps.toFixed(1)} kbps</div>
              <div className="text-xs text-muted-foreground mt-1">= {(kbpsFraction * 100).toFixed(0)}% of raw link recovered</div>
            </div>

            <div className="rounded-lg border border-primary/40 bg-primary/8 p-5">
              <DollarSign className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Acoustic Ops Savings</div>
              <div className="text-3xl font-bold text-primary">{fmt(annualAcousticSavings)}</div>
              <div className="text-xs text-muted-foreground mt-2">
                Integration cost {fmt(pcmTotalCost)} · Payback <span className="text-primary font-mono">{paybackMonths > 0 ? `${paybackMonths.toFixed(1)} months` : '—'}</span>
              </div>
            </div>

            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-mono text-primary/70 leading-relaxed">
              ASSUMPTIONS · PCM compression ratio varies with telemetry entropy · Acoustic link cost modeled as fraction of vessel day-rate attributable to comms · GP-DOC-ROI-SUB-001
            </div>
          </motion.div>
        </div>

        <motion.div variants={fade} className="mt-12 border-t border-border pt-8">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'Maritime MARPOL Chain',    href: '/maritime-chain' },
              { label: 'AIS Track Integrity',      href: '/ais-track-integrity' },
              { label: 'Air-Sea Evidence Fusion',  href: '/air-sea-evidence-fusion' },
              { label: 'PCM Underwater ROV',       href: '/pcm-underwater-rov' },
              { label: 'PCM Bot ROI',              href: '/pcm-bot-roi' },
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
