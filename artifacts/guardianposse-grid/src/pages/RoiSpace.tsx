// RoiSpace.tsx — Space / SpaceRTOS Downlink Bandwidth ROI Calculator
// /roi-space · GP-DOC-ROI-SPACE-001 · 2026-07-18

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Satellite, Zap, TrendingDown, DollarSign } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}
function fmtMbps(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)} Gbps`;
  return `${n.toFixed(1)} Mbps`;
}

const ORBIT_PROFILES = [
  { id: 'leo',   label: 'LEO Constellation',          costPerMbpsMonth: 8500,  ratio: 9 },
  { id: 'meo',   label: 'MEO Navigation / GPS',        costPerMbpsMonth: 11000, ratio: 8 },
  { id: 'geo',   label: 'GEO Relay (Ku/Ka-band)',      costPerMbpsMonth: 18000, ratio: 7 },
  { id: 'lunar', label: 'Cislunar / Deep Space',       costPerMbpsMonth: 45000, ratio: 10 },
];

export default function RoiSpace() {
  const [orbitId, setOrbitId]           = useState('leo');
  const [satellites, setSatellites]     = useState(12);
  const [downlinkMbps, setDownlinkMbps] = useState(50);
  const [opsHrsDay, setOpsHrsDay]       = useState(8);
  const [pcmCostPerSat, setPcmCostPerSat] = useState(120_000);

  const orbit = ORBIT_PROFILES.find(o => o.id === orbitId) ?? ORBIT_PROFILES[0];

  // Raw downlink demand (Mbps per satellite during ops window)
  const totalRawMbps = satellites * downlinkMbps * (opsHrsDay / 24);
  // PCM compresses the bitstream → fewer Mbps needed
  const compressedMbps = totalRawMbps / orbit.ratio;
  const savedMbps = totalRawMbps - compressedMbps;

  // Annual cost of the SAVED bandwidth
  const annualBandwidthSavings = savedMbps * orbit.costPerMbpsMonth * 12;

  // PCM total cost
  const pcmTotalCost = satellites * pcmCostPerSat;
  const paybackMonths = pcmTotalCost > 0 && annualBandwidthSavings > 0
    ? (pcmTotalCost / annualBandwidthSavings) * 12
    : 0;

  return (
    <motion.div
      initial="hidden" animate="show"
      variants={{ show: { transition: { staggerChildren: 0.07 } } }}
      className="min-h-screen bg-background text-foreground"
    >
      {/* Header */}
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
            <Satellite className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Space / SpaceRTOS</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Downlink Bandwidth ROI Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mb-8">
            PCM compresses satellite telemetry 7–10× before downlink. Fewer Mbps purchased from ground station
            operators means direct, measurable cost savings per satellite per year.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Inputs */}
          <motion.div variants={fade} className="space-y-6">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Inputs</h2>

            {/* Orbit profile */}
            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">Orbit Profile</label>
              <div className="grid grid-cols-2 gap-2">
                {ORBIT_PROFILES.map(o => (
                  <button
                    key={o.id}
                    onClick={() => setOrbitId(o.id)}
                    className={`px-3 py-2 rounded border text-[13px] font-mono uppercase tracking-wider transition-all text-left ${
                      orbitId === o.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'
                    }`}
                  >
                    {o.label}
                    <div className="text-[13px] mt-0.5 text-muted-foreground/60">${(o.costPerMbpsMonth / 1000).toFixed(0)}K/Mbps/mo · {o.ratio}:1 PCM</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Satellites in constellation: <span className="text-primary">{satellites}</span>
              </label>
              <input type="range" min={1} max={200} value={satellites} onChange={e => setSatellites(+e.target.value)}
                className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1</span><span>200</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Raw downlink per satellite: <span className="text-primary">{downlinkMbps} Mbps</span>
              </label>
              <input type="range" min={1} max={500} value={downlinkMbps} onChange={e => setDownlinkMbps(+e.target.value)}
                className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1 Mbps</span><span>500 Mbps</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Ops window per day: <span className="text-primary">{opsHrsDay} hrs</span>
              </label>
              <input type="range" min={1} max={24} value={opsHrsDay} onChange={e => setOpsHrsDay(+e.target.value)}
                className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1 hr</span><span>24 hrs</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM integration cost per satellite: <span className="text-primary">${(pcmCostPerSat / 1000).toFixed(0)}K</span>
              </label>
              <input type="range" min={10000} max={500000} step={5000} value={pcmCostPerSat} onChange={e => setPcmCostPerSat(+e.target.value)}
                className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$10K</span><span>$500K</span></div>
            </div>
          </motion.div>

          {/* Results */}
          <motion.div variants={fade} className="space-y-4">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <TrendingDown className="w-4 h-4 text-primary mb-2" />
                <div className="text-xs text-muted-foreground mb-1">Raw Downlink Demand</div>
                <div className="text-xl font-mono text-foreground">{fmtMbps(totalRawMbps)}</div>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <Zap className="w-4 h-4 text-primary mb-2" />
                <div className="text-xs text-muted-foreground mb-1">After PCM ({orbit.ratio}:1)</div>
                <div className="text-xl font-mono text-primary">{fmtMbps(compressedMbps)}</div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground mb-1">Bandwidth Freed</div>
              <div className="text-2xl font-mono text-primary">{fmtMbps(savedMbps)}</div>
              <div className="text-xs text-muted-foreground mt-1">across {satellites} satellites</div>
            </div>

            <div className="rounded-lg border border-primary/40 bg-primary/8 p-4">
              <DollarSign className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Bandwidth Savings</div>
              <div className="text-3xl font-bold text-primary">{fmt(annualBandwidthSavings)}</div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground mb-1">PCM Integration Cost</div>
              <div className="text-xl font-mono">{fmt(pcmTotalCost)}</div>
              <div className="text-xs text-muted-foreground mt-1">
                Payback: <span className="text-primary font-mono">{paybackMonths > 0 ? `${paybackMonths.toFixed(1)} months` : '—'}</span>
              </div>
            </div>

            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-mono text-primary/70 leading-relaxed">
              ASSUMPTIONS · PCM compression ratio depends on telemetry entropy · Ground station costs vary by operator &amp; frequency band · ROI is directional; consult your implementation team for site-specific analysis · GP-DOC-ROI-SPACE-001
            </div>
          </motion.div>
        </div>

        {/* Related */}
        <motion.div variants={fade} className="mt-12 border-t border-border pt-8">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'Space Robot Chain',       href: '/pcm-space-robots' },
              { label: 'Satellite Telemetry',      href: '/satellite-telemetry' },
              { label: 'Satellite Dark Receipt',   href: '/satellite-observed-dark' },
              { label: 'PCM Bot ROI',              href: '/pcm-bot-roi' },
              { label: 'ROI Calculators',          href: '/pcm-calculators' },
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
