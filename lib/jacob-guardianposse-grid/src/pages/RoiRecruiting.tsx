// RoiRecruiting.tsx — Recruiting / HR Tech Workflow Efficiency ROI Calculator
// /roi-recruiting · GP-DOC-ROI-REC-001 · 2026-07-18

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { ArrowLeft, Users, Clock, DollarSign, TrendingUp } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1000)}K`;
  return `$${Math.round(n)}`;
}

const ORG_TYPES = [
  { id: 'enterprise',  label: 'Enterprise (10K+ EE)',   videoGbPerCandidate: 0.8, processCostPerHire: 4800, transferCostGb: 0.09 },
  { id: 'mid_market',  label: 'Mid-Market (1–10K EE)',  videoGbPerCandidate: 0.5, processCostPerHire: 3200, transferCostGb: 0.09 },
  { id: 'staffing',    label: 'Staffing Agency',        videoGbPerCandidate: 0.6, processCostPerHire: 1200, transferCostGb: 0.09 },
  { id: 'tech_firm',   label: 'Tech / SaaS Firm',       videoGbPerCandidate: 1.2, processCostPerHire: 6500, transferCostGb: 0.09 },
];

export default function RoiRecruiting() {
  const [typeId, setTypeId]               = useState('enterprise');
  const [hiresPerYear, setHiresPerYear]   = useState(400);
  const [candidatesPerHire, setCandidatesPerHire] = useState(18);
  const [recruiterHrRate, setRecruiterHrRate] = useState(95);
  const [reviewHrsPerCandidate, setReviewHrsPerCandidate] = useState(1.5);
  const [pcmCostFlat, setPcmCostFlat]   = useState(180_000);
  const PCM_RATIO = 8;
  const VIDEO_REVIEW_SPEEDUP = 0.25; // PCM + AI pre-screen cuts review time by 25%

  const type = ORG_TYPES.find(t => t.id === typeId) ?? ORG_TYPES[0];

  const totalCandidatesYear = hiresPerYear * candidatesPerHire;
  const totalVideoGbYear = totalCandidatesYear * type.videoGbPerCandidate;
  const compressedVideoGb = totalVideoGbYear / PCM_RATIO;
  const savedVideoGb = totalVideoGbYear - compressedVideoGb;

  // Storage/transfer savings
  const annualTransferSavings = savedVideoGb * type.transferCostGb;

  // Recruiter time savings — PCM-compressed videos load faster, AI pre-screen works better on clean streams
  const totalReviewHrsYear = totalCandidatesYear * reviewHrsPerCandidate;
  const savedReviewHrs = totalReviewHrsYear * VIDEO_REVIEW_SPEEDUP;
  const annualTimeSavings = savedReviewHrs * recruiterHrRate;

  // Faster time-to-fill → less vacancy cost (rough estimate: 1 week faster × $500/open role/week)
  const annualVacancySavings = hiresPerYear * 500;

  const totalAnnualSavings = annualTransferSavings + annualTimeSavings + annualVacancySavings;
  const paybackMonths = pcmCostFlat > 0 && totalAnnualSavings > 0
    ? (pcmCostFlat / totalAnnualSavings) * 12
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
            <Users className="w-6 h-6 text-primary" />
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Recruiting / HR Tech</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Candidate Pipeline ROI Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mb-8">
            Video interviews and resume packages are large, slow to transfer, and expensive to store.
            PCM compresses candidate media 8:1, cutting storage and transfer costs while reducing
            recruiter review time by ~25% through cleaner, faster-loading streams.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-8">
          <motion.div variants={fade} className="space-y-6">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Inputs</h2>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2">Organization Type</label>
              <div className="grid grid-cols-2 gap-2">
                {ORG_TYPES.map(t => (
                  <button key={t.id} onClick={() => setTypeId(t.id)}
                    className={`px-3 py-2 rounded border text-[13px] font-mono uppercase tracking-wider transition-all text-left ${
                      typeId === t.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/40'
                    }`}>
                    {t.label}
                    <div className="text-[13px] mt-0.5 text-muted-foreground/60">{t.videoGbPerCandidate} GB/candidate · ${t.processCostPerHire.toLocaleString()} cost/hire</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Hires per year: <span className="text-primary">{hiresPerYear.toLocaleString()}</span>
              </label>
              <input type="range" min={10} max={5000} step={10} value={hiresPerYear} onChange={e => setHiresPerYear(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>10</span><span>5,000</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Candidates screened per hire: <span className="text-primary">{candidatesPerHire}</span>
              </label>
              <input type="range" min={3} max={100} value={candidatesPerHire} onChange={e => setCandidatesPerHire(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>3</span><span>100</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Recruiter hourly rate: <span className="text-primary">${recruiterHrRate}/hr</span>
              </label>
              <input type="range" min={40} max={250} step={5} value={recruiterHrRate} onChange={e => setRecruiterHrRate(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$40</span><span>$250</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                Review time per candidate: <span className="text-primary">{reviewHrsPerCandidate} hrs</span>
              </label>
              <input type="range" min={0.25} max={8} step={0.25} value={reviewHrsPerCandidate} onChange={e => setReviewHrsPerCandidate(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>15 min</span><span>8 hrs</span></div>
            </div>

            <div>
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-1">
                PCM platform cost (annual): <span className="text-primary">${(pcmCostFlat / 1000).toFixed(0)}K</span>
              </label>
              <input type="range" min={10000} max={1000000} step={5000} value={pcmCostFlat} onChange={e => setPcmCostFlat(+e.target.value)} className="w-full accent-primary" />
              <div className="flex justify-between text-[13px] text-muted-foreground mt-0.5"><span>$10K</span><span>$1M</span></div>
            </div>
          </motion.div>

          <motion.div variants={fade} className="space-y-4">
            <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground border-b border-border pb-2">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="text-xs text-muted-foreground mb-1">Total Candidate Pool</div>
                <div className="text-xl font-mono">{totalCandidatesYear.toLocaleString()}</div>
                <div className="text-[13px] text-muted-foreground mt-0.5">per year</div>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <div className="text-xs text-muted-foreground mb-1">Video Compressed</div>
                <div className="text-xl font-mono text-primary">{(compressedVideoGb / 1000).toFixed(1)} TB</div>
                <div className="text-[13px] text-muted-foreground mt-0.5">vs {(totalVideoGbYear / 1000).toFixed(1)} TB raw</div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <Clock className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Annual Recruiter Time Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualTimeSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">{Math.round(savedReviewHrs).toLocaleString()} hrs recovered (25% review speedup)</div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <TrendingUp className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Vacancy & Transfer Savings</div>
              <div className="text-2xl font-mono text-primary">{fmt(annualVacancySavings + annualTransferSavings)}</div>
              <div className="text-xs text-muted-foreground mt-1">Faster fill + {(savedVideoGb / 1000).toFixed(1)} TB transfer reduction</div>
            </div>

            <div className="rounded-lg border border-primary/40 bg-primary/8 p-5">
              <DollarSign className="w-4 h-4 text-primary mb-2" />
              <div className="text-xs text-muted-foreground mb-1">Total Annual Savings</div>
              <div className="text-3xl font-bold text-primary">{fmt(totalAnnualSavings)}</div>
              <div className="text-xs text-muted-foreground mt-2">
                Platform cost {fmt(pcmCostFlat)} · Payback <span className="text-primary font-mono">{paybackMonths > 0 ? `${paybackMonths.toFixed(1)} months` : '—'}</span>
              </div>
            </div>

            <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-mono text-primary/70 leading-relaxed">
              ASSUMPTIONS · 25% review-time reduction via PCM-accelerated video loading + pre-screen signal quality · $500/role/week vacancy cost is a midmarket estimate · GP-DOC-ROI-REC-001
            </div>
          </motion.div>
        </div>

        <motion.div variants={fade} className="mt-12 border-t border-border pt-8">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'Kojie Talent Scout',  href: 'https://kojie.works' },
              { label: 'PCM Bot ROI',         href: '/pcm-bot-roi' },
              { label: 'PCM Calculators',     href: '/pcm-calculators' },
            ].map(l => (
              <a key={l.href} href={l.href}
                className="px-3 py-1.5 rounded border border-border text-xs font-mono text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors">
                {l.label} →
              </a>
            ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
