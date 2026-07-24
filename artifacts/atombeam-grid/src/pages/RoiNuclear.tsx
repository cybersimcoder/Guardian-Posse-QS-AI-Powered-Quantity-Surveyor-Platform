// RoiNuclear.tsx — Nuclear Ops Telemetry & Compliance ROI Calculator
// /roi-nuclear · GP-DOC-ROI-NUC-001 · 2026-07-18

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Activity, ShieldCheck, DollarSign, Clock } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}

const PLANT_TYPES = [
  { id: 'bwr',   label: 'BWR — Boiling Water Reactor',    sensorsPerPlant: 3800, dataRateMbps: 120, regulatoryHrsMonth: 180 },
  { id: 'pwr',   label: 'PWR — Pressurized Water Reactor', sensorsPerPlant: 4200, dataRateMbps: 140, regulatoryHrsMonth: 200 },
  { id: 'smr',   label: 'SMR — Small Modular Reactor',    sensorsPerPlant: 1200, dataRateMbps: 45,  regulatoryHrsMonth: 80  },
  { id: 'decom', label: 'D&D — Decommissioning Site',     sensorsPerPlant: 800,  dataRateMbps: 30,  regulatoryHrsMonth: 240 },
];

export default function RoiNuclear() {
  const [typeId, setTypeId]           = useState('pwr');
  const [plants, setPlants]           = useState(3);
  const [networkCostMbps, setNetworkCostMbps] = useState(3200); // $/Mbps/month
  const [complianceHrRate, setComplianceHrRate] = useState(180); // $/hr for compliance work
  const [pcmCostPerPlant, setPcmCostPerPlant] = useState(850_000);
  const PCM_RATIO = 8;

  const type = PLANT_TYPES.find(t => t.id === typeId) ?? PLANT_TYPES[1];

  const totalRawMbps = plants * type.dataRateMbps;
  const compressedMbps = totalRawMbps / PCM_RATIO;
  const savedMbps = totalRawMbps - compressedMbps;
  const annualNetworkSavings = savedMbps * networkCostMbps * 12;

  // VeriGate + PCM replaces ~30% of manual compliance review hours
  const totalComplianceHrsYear = plants * type.regulatoryHrsMonth * 12;
  const autoReducedHrs = totalComplianceHrsYear * 0.3;
  const annualComplianceSavings = autoReducedHrs * complianceHrRate;

  const totalAnnualSavings = annualNetworkSavings + annualComplianceSavings;
  const pcmTotalCost = plants * pcmCostPerPlant;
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
            <Activity className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Nuclear Ops</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Telemetry & Compliance ROI Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mb-8">
            Nuclear I&amp;C systems generate thousands of sensor streams. PCM compresses them 8:1 in-flight,
            cutting private network costs. VeriGate receipts automate 10 CFR 50 compliance evidence, reducing
            manual review hours by ~30%.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          <motion.div variants={fade} className="space-y-6">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Inputs</h2>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">Reactor Type</label>
              <div className="grid grid-cols-2 gap-2">
                {PLANT_TYPES.map(t => (
                  <button key={t.id} onClick={() => setTypeId(t.id)}
                    className={`px-3 py-2 rounded border text-[13px] font-mono uppercase tracking-wider transition-all text-left ${
                      typeId === t.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'
                    }`}>
                    {t.label}
                    <div className="text-[13px] mt-0.5 text-muted-foreground/60">{t.sensorsPerPlant.toLocaleString()} sensors · {t.dataRateMbps} Mbps</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Plants / Sites: <span className="text-primary">{plants}</span>
              </label>
              <input type="range" min={1} max={20} value={plants} onChange={e => setPlants(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1</span><span>20</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Private network cost: <span className="text-primary">${networkCostMbps.toLocaleString()}/Mbps/mo</span>
              </label>
              <input type="range" min={500} max={10000} step={100} value={networkCostMbps} onChange={e => setNetworkCostMbps(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$500</span><span>$10K</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Compliance staff rate: <span className="text-primary">${complianceHrRate}/hr</span>
              </label>
              <input type="range" min={80} max={350} step={10} value={complianceHrRate} onChange={e => setComplianceHrRate(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$80</span><span>$350</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM + VeriGate cost per plant: <span className="text-primary">${(pcmCostPerPlant / 1000).toFixed(0)}K</span>
              </label>
              <input type="range" min={100000} max={5000000} step={50000} value={pcmCostPerPlant} onChange={e => setPcmCostPerPlant(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$100K</span><span>$5M</span></div>
            </div>
          </motion.div>

          <motion.div variants={fade} className="space-y-4">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <Activity className="w-4 h-4 text-muted-foreground mb-2" />
                <div className="text-xs text-muted-foreground mb-1">Raw I&C Bandwidth</div>
                <div className="text-xl font-mono">{totalRawMbps} Mbps</div>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <ShieldCheck className="w-4 h-4 text-primary mb-2" />
                <div className="text-xs text-muted-foreground mb-1">After PCM ({PCM_RATIO}:1)</div>
                <div className="text-xl font-mono text-primary">{compressedMbps.toFixed(1)} Mbps</div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <DollarSign className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Network Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualNetworkSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">{savedMbps.toFixed(0)} Mbps freed across {plants} plant{plants > 1 ? 's' : ''}</div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <Clock className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Compliance Labor Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualComplianceSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">{Math.round(autoReducedHrs).toLocaleString()} hrs automated via VeriGate receipts</div>
            </div>

            <div className="rounded-lg border border-primary/40 bg-primary/8 p-5">
              <div className="text-xs text-muted-foreground mb-1">Total Annual Savings</div>
              <div className="text-3xl font-bold text-primary">{fmt(totalAnnualSavings)}</div>
              <div className="text-xs text-muted-foreground mt-2">
                Integration cost {fmt(pcmTotalCost)} · Payback <span className="text-primary font-mono">{paybackMonths > 0 ? `${paybackMonths.toFixed(1)} months` : '—'}</span>
              </div>
            </div>

            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-mono text-primary/70 leading-relaxed">
              ASSUMPTIONS · PCM ratio 8:1 on mixed sensor telemetry · 30% compliance hour reduction via automated receipt chains · Consult counsel and AtomBeam for NRC-specific applicability · GP-DOC-ROI-NUC-001
            </div>
          </motion.div>
        </div>

        <motion.div variants={fade} className="mt-12 border-t border-border pt-8">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'Nuclear Water & Wells',     href: '/nuclear-water-wells' },
              { label: 'Corrective Action (CAP)',   href: '/nuclear-cap' },
              { label: 'ALARA Dose Chain',          href: '/alara-dose-chain' },
              { label: '10 CFR 50.59 Screen',       href: '/cfr-50-59-screen' },
              { label: 'RadCon Field Receipts',     href: '/radcon-field-receipts' },
              { label: 'Lifecycle Evidence Spine',  href: '/lifecycle-evidence-spine' },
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
