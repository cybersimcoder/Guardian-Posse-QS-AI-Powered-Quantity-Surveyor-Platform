// RoiAutomotive.tsx — Automotive / ADAS Fleet OTA & Sensor Data ROI Calculator
// /roi-automotive · GP-DOC-ROI-AUTO-001 · 2026-07-18

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Car, Zap, DollarSign, Clock } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}

const FLEET_TYPES = [
  { id: 'consumer',   label: 'Consumer AV Fleet',     updateGb: 3.2,  cellCostGb: 0.12, otaWindowHrs: 0.5, hrlyFleetCost: 0 },
  { id: 'robotaxi',   label: 'Robotaxi / Ride-Share', updateGb: 8.5,  cellCostGb: 0.18, otaWindowHrs: 1.2, hrlyFleetCost: 38 },
  { id: 'trucking',   label: 'Autonomous Trucking',   updateGb: 12.0, cellCostGb: 0.14, otaWindowHrs: 2.0, hrlyFleetCost: 55 },
  { id: 'industrial', label: 'Industrial / Factory',  updateGb: 5.0,  cellCostGb: 0.09, otaWindowHrs: 1.0, hrlyFleetCost: 80 },
];

export default function RoiAutomotive() {
  const [typeId, setTypeId]             = useState('trucking');
  const [fleetSize, setFleetSize]       = useState(500);
  const [updatesYear, setUpdatesYear]   = useState(12);
  const [pcmCostPerVehicle, setPcmCostPerVehicle] = useState(1_800);
  const PCM_RATIO = 6;

  const type = FLEET_TYPES.find(t => t.id === typeId) ?? FLEET_TYPES[2];

  const rawDataPerVehicleYear = type.updateGb * updatesYear; // GB/vehicle/year
  const compressedGbPerVehicle = rawDataPerVehicleYear / PCM_RATIO;
  const savedGbPerVehicle = rawDataPerVehicleYear - compressedGbPerVehicle;

  const annualCellSavings = savedGbPerVehicle * type.cellCostGb * fleetSize;

  // OTA downtime saved (shorter window = more vehicle uptime)
  const savedOtaHrPerVehicleYear = (type.otaWindowHrs - type.otaWindowHrs / PCM_RATIO) * updatesYear;
  const annualUptimeSavings = savedOtaHrPerVehicleYear * fleetSize * type.hrlyFleetCost;

  const totalAnnualSavings = annualCellSavings + annualUptimeSavings;
  const pcmTotalCost = fleetSize * pcmCostPerVehicle;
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
            <Car className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Automotive / ADAS</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Fleet OTA & Sensor Data ROI Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mb-8">
            OTA updates over cellular LTE/5G represent a significant recurring cost for large AV fleets.
            PCM compresses update payloads 6:1, shortening OTA windows and slashing per-GB cellular bills.
            VeriGate receipts provide tamper-evident FMEA evidence for ADAS certification.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          <motion.div variants={fade} className="space-y-6">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Inputs</h2>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">Fleet Type</label>
              <div className="grid grid-cols-2 gap-2">
                {FLEET_TYPES.map(t => (
                  <button key={t.id} onClick={() => setTypeId(t.id)}
                    className={`px-3 py-2 rounded border text-[13px] font-mono uppercase tracking-wider transition-all text-left ${
                      typeId === t.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'
                    }`}>
                    {t.label}
                    <div className="text-[13px] mt-0.5 text-muted-foreground/60">{t.updateGb} GB/update · ${t.cellCostGb}/GB cell</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Fleet size: <span className="text-primary">{fleetSize.toLocaleString()} vehicles</span>
              </label>
              <input type="range" min={10} max={50000} step={10} value={fleetSize} onChange={e => setFleetSize(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>10</span><span>50,000</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                OTA updates per year: <span className="text-primary">{updatesYear}</span>
              </label>
              <input type="range" min={1} max={52} value={updatesYear} onChange={e => setUpdatesYear(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>1</span><span>52</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM integration cost per vehicle: <span className="text-primary">${pcmCostPerVehicle.toLocaleString()}</span>
              </label>
              <input type="range" min={500} max={10000} step={100} value={pcmCostPerVehicle} onChange={e => setPcmCostPerVehicle(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$500</span><span>$10K</span></div>
            </div>
          </motion.div>

          <motion.div variants={fade} className="space-y-4">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="text-xs text-muted-foreground mb-1">Raw OTA Data / Year</div>
                <div className="text-xl font-mono">{(rawDataPerVehicleYear * fleetSize / 1000).toFixed(1)} TB</div>
                <div className="text-[13px] text-muted-foreground mt-0.5">across fleet</div>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <Zap className="w-4 h-4 text-primary mb-1" />
                <div className="text-xs text-muted-foreground mb-1">After PCM ({PCM_RATIO}:1)</div>
                <div className="text-xl font-mono text-primary">{(compressedGbPerVehicle * fleetSize / 1000).toFixed(1)} TB</div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <DollarSign className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Cellular Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualCellSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">{(savedGbPerVehicle * fleetSize / 1000).toFixed(1)} TB saved over cellular</div>
            </div>

            {type.hrlyFleetCost > 0 && (
              <div className="rounded-lg border border-border bg-card p-4">
                <Clock className="w-4 h-4 text-primary mb-2" />
                <div className="text-xs text-muted-foreground mb-1">Annual Uptime Savings</div>
                <div className="text-2xl font-mono text-primary">{fmt(annualUptimeSavings)}</div>
                <div className="text-xs text-muted-foreground mt-1">{(savedOtaHrPerVehicleYear * fleetSize).toFixed(0)} hrs OTA window recovered fleet-wide</div>
              </div>
            )}

            <div className="rounded-lg border border-primary/40 bg-primary/8 p-5">
              <div className="text-xs text-muted-foreground mb-1">Total Annual Savings</div>
              <div className="text-3xl font-bold text-primary">{fmt(totalAnnualSavings)}</div>
              <div className="text-xs text-muted-foreground mt-2">
                Integration cost {fmt(pcmTotalCost)} · Payback <span className="text-primary font-mono">{paybackMonths > 0 ? `${paybackMonths.toFixed(1)} months` : '—'}</span>
              </div>
            </div>

            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-mono text-primary/70 leading-relaxed">
              ASSUMPTIONS · PCM 6:1 on compressed sensor/update payloads · OTA downtime savings apply only to revenue-generating fleets · VeriGate ADAS evidence chain reduces recertification effort · GP-DOC-ROI-AUTO-001
            </div>
          </motion.div>
        </div>

        <motion.div variants={fade} className="mt-12 border-t border-border pt-8">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'AV Sensor Chain',      href: '/av-chain' },
              { label: 'SIL Functional Safety', href: '/sil-functional-safety' },
              { label: 'PCM Bot ROI',           href: '/pcm-bot-roi' },
              { label: 'PCM Calculators',       href: '/pcm-calculators' },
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
