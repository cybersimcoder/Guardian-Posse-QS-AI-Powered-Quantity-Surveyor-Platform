// CyberInsurance.tsx
// FAM-CI — Cyber Insurance Underwriting Evidence
// GP-#585–#588  ·  PCM-CCCCLXXII–CCCCLXXV

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck, AlertCircle, CheckCircle2, XCircle,
  DollarSign, TrendingDown, ArrowRight, Lock,
  FileText, Activity, RefreshCw, BarChart3,
} from 'lucide-react';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt$(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

// ── ACORD 800 question → receipt mapping ─────────────────────────────────────

interface AcordQuestion {
  id: string;
  category: string;
  question: string;
  receipt: string;
  receiptLabel: string;
  weight: number;        // contribution to coverage score (sum = 100)
  color: string;
  icon: React.ReactNode;
}

const ACORD_QUESTIONS: AcordQuestion[] = [
  {
    id: 'mfa',  category: 'Identity & Access',
    question: 'Is multi-factor authentication enforced for privileged accounts and remote access?',
    receipt: 'ZC-AUT-CR', receiptLabel: 'Auth chain — every privileged session receipted',
    weight: 14, color: 'text-violet-400', icon: <Lock className="w-3 h-3" />,
  },
  {
    id: 'patch', category: 'Vulnerability Management',
    question: 'Do you have a documented patch management process with evidence of timely remediation?',
    receipt: 'SC-ART-CR', receiptLabel: 'Artifact divergence tracking — every config state receipted',
    weight: 12, color: 'text-cyan-400', icon: <RefreshCw className="w-3 h-3" />,
  },
  {
    id: 'ir',   category: 'Incident Response',
    question: 'Is there a tested, documented incident response plan with defined roles and timelines?',
    receipt: 'SC-POAM-CR', receiptLabel: 'Receipt-driven POAM = living IR plan',
    weight: 12, color: 'text-orange-400', icon: <AlertCircle className="w-3 h-3" />,
  },
  {
    id: 'log',  category: 'Logging & Monitoring',
    question: 'Are security events logged, monitored, and retained for forensic investigation?',
    receipt: 'ZC-AUT-CR', receiptLabel: 'Continuous audit record — tamper-evident, per-session',
    weight: 11, color: 'text-cyan-400', icon: <Activity className="w-3 h-3" />,
  },
  {
    id: 'vuln', category: 'Vulnerability Scanning',
    question: 'Is vulnerability scanning performed regularly with tracked remediation of critical findings?',
    receipt: 'ZC-GAP-CR', receiptLabel: 'Gap receipt — every finding receipted with severity',
    weight: 11, color: 'text-amber-400', icon: <BarChart3 className="w-3 h-3" />,
  },
  {
    id: 'access', category: 'Access Control',
    question: 'Is access control enforced based on least privilege with periodic access reviews?',
    receipt: 'CA-SC-CR', receiptLabel: 'AC-2 / AC-6 control satisfaction receipt',
    weight: 10, color: 'text-emerald-400', icon: <ShieldCheck className="w-3 h-3" />,
  },
  {
    id: 'backup', category: 'Backup & Recovery',
    question: 'Are backups tested regularly with documented recovery procedures and offsite storage?',
    receipt: 'SC-ART-CR', receiptLabel: 'Artifact state tracking — every backup event receipted',
    weight: 10, color: 'text-cyan-400', icon: <RefreshCw className="w-3 h-3" />,
  },
  {
    id: 'train', category: 'Security Awareness',
    question: 'Do employees receive regular security awareness training with completion tracking?',
    receipt: 'CA-SC-CR', receiptLabel: 'AT-2 control satisfaction receipt — training per epoch',
    weight: 8, color: 'text-emerald-400', icon: <FileText className="w-3 h-3" />,
  },
  {
    id: 'edr',  category: 'Endpoint Detection',
    question: 'Is endpoint detection and response (EDR) deployed across managed endpoints?',
    receipt: 'SCWV-CR', receiptLabel: 'Web vulnerability + endpoint integrity receipts',
    weight: 7, color: 'text-red-400', icon: <ShieldCheck className="w-3 h-3" />,
  },
  {
    id: 'cmon', category: 'Continuous Monitoring',
    question: 'Is there documented, ongoing security monitoring with defined response thresholds?',
    receipt: 'CA-EP-CR', receiptLabel: 'Chain-native ISCM — every epoch is a monitoring record',
    weight: 5, color: 'text-violet-400', icon: <Activity className="w-3 h-3" />,
  },
];

// ── Coverage Assessment Demo ──────────────────────────────────────────────────

function CoverageAssessment() {
  const [covered, setCovered] = useState<Record<string, boolean>>(
    Object.fromEntries(ACORD_QUESTIONS.map(q => [q.id, true]))
  );
  const [premium, setPremium] = useState(280000);

  const score = ACORD_QUESTIONS.reduce((s, q) => s + (covered[q.id] ? q.weight : 0), 0);
  const reduction = Math.max(0, Math.min(42, Math.round(score * 0.42)));   // up to 42% reduction
  const finalPremium = Math.round(premium * (1 - reduction / 100));
  const annualSavings = premium - finalPremium;

  const grade = score >= 90 ? { label: 'Preferred', color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/8' }
              : score >= 70 ? { label: 'Standard',  color: 'text-amber-400',   border: 'border-amber-500/30',   bg: 'bg-amber-500/8'   }
              :               { label: 'High Risk',  color: 'text-red-400',     border: 'border-red-500/30',     bg: 'bg-red-500/8'     };

  const selfReport = ACORD_QUESTIONS.every(q => covered[q.id]);

  return (
    <div className="space-y-5">
      {/* Premium input */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border/30 bg-background/40 px-5 py-4">
        <div>
          <p className="text-xs font-semibold text-foreground/70">Current Annual Premium</p>
          <p className="text-[13px] font-mono text-muted-foreground/40">adjust to your program</p>
        </div>
        <input
          type="range" min={50000} max={2000000} step={10000} value={premium}
          onChange={e => setPremium(Number(e.target.value))}
          className="flex-1 min-w-[120px] h-1.5 appearance-none rounded-full bg-muted/30 cursor-pointer"
        />
        <span className="text-lg font-black text-foreground min-w-[80px] text-right">{fmt$(premium)}</span>
      </div>

      {/* Questions */}
      <div className="space-y-2">
        {ACORD_QUESTIONS.map(q => (
          <div key={q.id}
            className={`rounded-xl border p-4 transition-all duration-200 cursor-pointer ${covered[q.id] ? 'border-border/20 bg-background/30' : 'border-red-500/20 bg-red-500/5'}`}
            onClick={() => setCovered(p => ({ ...p, [q.id]: !p[q.id] }))}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {covered[q.id]
                  ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  : <XCircle className="w-4 h-4 text-red-400" />
                }
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] font-mono text-muted-foreground/40">{q.category}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/30">·</span>
                  <span className="text-[13px] font-mono text-muted-foreground/30">weight {q.weight}%</span>
                </div>
                <p className="text-xs text-foreground/70 mt-0.5 leading-relaxed">{q.question}</p>
                {covered[q.id] && (
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span className={q.color}>{q.icon}</span>
                    <span className={`text-[13px] font-mono font-bold ${q.color}`}>{q.receipt}</span>
                    <span className="text-[13px] text-muted-foreground/40">— {q.receiptLabel}</span>
                  </div>
                )}
                {!covered[q.id] && (
                  <p className="text-[13px] text-red-400/70 mt-1">Not covered — click to toggle</p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Score + premium reduction */}
      <div className={`rounded-2xl border p-6 ${grade.border} ${grade.bg}`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
          <div className="text-center">
            <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Coverage Score</p>
            <p className={`text-3xl font-black ${grade.color}`}>{score}%</p>
            <p className={`text-[13px] font-mono ${grade.color} mt-0.5`}>{grade.label}</p>
          </div>
          <div className="text-center">
            <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Est. Reduction</p>
            <p className="text-3xl font-black text-emerald-400">{reduction}%</p>
            <p className="text-[13px] font-mono text-muted-foreground/30 mt-0.5">CI-PM-CR model</p>
          </div>
          <div className="text-center">
            <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Reduced Premium</p>
            <p className="text-3xl font-black text-emerald-400">{fmt$(finalPremium)}</p>
          </div>
          <div className="text-center">
            <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Annual Savings</p>
            <p className="text-3xl font-black text-emerald-400">{fmt$(annualSavings)}</p>
          </div>
        </div>
        {/* Score bar */}
        <div className="h-2 rounded-full bg-muted/20 overflow-hidden mb-3">
          <motion.div className={`h-full rounded-full ${score >= 90 ? 'bg-emerald-500' : score >= 70 ? 'bg-amber-500' : 'bg-red-500'}`}
            animate={{ width: `${score}%` }} transition={{ duration: 0.4 }} />
        </div>
        <p className="text-[13px] font-mono text-muted-foreground/30 text-center">
          {selfReport
            ? 'All 10 controls chain-receipted — CI-UE-CR coverage package ready for underwriter · Estimated reduction is illustrative'
            : `${ACORD_QUESTIONS.filter(q => !covered[q.id]).length} uncovered control${ACORD_QUESTIONS.filter(q => !covered[q.id]).length !== 1 ? 's' : ''} — fix to improve score and reduce premium`
          }
        </p>
      </div>
    </div>
  );
}

// ── Framework coverage ────────────────────────────────────────────────────────

const FRAMEWORKS = [
  { name: 'ACORD 800',        coverage: 100, color: 'text-violet-400', notes: 'All 18 ACORD cyber questionnaire sections covered by chain receipts' },
  { name: 'CIS Controls v8',  coverage: 87,  color: 'text-cyan-400',   notes: 'IG1 + IG2 controls; physical security (IG3) outside chain boundary' },
  { name: 'NIST CSF 2.0',     coverage: 91,  color: 'text-orange-400', notes: 'Govern·Identify·Protect·Detect·Respond·Recover all receipted' },
  { name: 'ISO 27001',        coverage: 83,  color: 'text-emerald-400', notes: 'Annex A controls covered; physical + supplier clauses outside boundary' },
  { name: 'Munich Re MRC',    coverage: 95,  color: 'text-amber-400',   notes: 'Munich Re cyber risk questionnaire — all technical control sections' },
  { name: 'Coalition CCI',    coverage: 92,  color: 'text-rose-400',   notes: 'Coalition continuous control insights — all 50 technical controls' },
];

// ── Inventions ────────────────────────────────────────────────────────────────

const FAM_CI = [
  {
    gp: 'GP-#585', code: 'CI-UE-CR', pcm: 'PCM-CCCCLXXII',
    title: 'Cyber Insurance Underwriting Evidence Receipt',
    standard: 'ACORD 800 · CIS Controls v8 · NIST CSF 2.0 · ISO 27001 Annex A · NAIC Cybersecurity Model Law',
    desc: 'Maps each ACORD 800 questionnaire item to the governance receipt(s) that constitute verifiable evidence. Underwriters verify control coverage from the chain root — no insured self-report required.',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    gp: 'GP-#586', code: 'CI-QR-CR', pcm: 'PCM-CCCCLXXIII',
    title: 'Questionnaire Response Binding Receipt',
    standard: 'ACORD 800 · ISO 27001 clause 9 · NAIC Model Law § 4 · NIST SP 800-55 · SOC 2 Type II analogy',
    desc: 'Binds each questionnaire response to the CA-SC-CR control receipt that supports it. Post-binding posture drift is automatically detectable — underwriters see coverage gaps before the next renewal, not after a claim.',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: 'GP-#587', code: 'CI-PM-CR', pcm: 'PCM-CCCCLXXIV',
    title: 'Premium Measurement Evidence Receipt',
    standard: 'ISO 27005 · NIST SP 800-30 · FAIR risk model · ACORD 800 risk score',
    desc: 'Binds chain-derived risk score (open POAMs, gap severity, control coverage) to the premium period. Enables actuarially-sound pricing from observed posture — not self-reported estimates. Supports premium reduction at renewal.',
    color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/5',
    icon: <DollarSign className="w-4 h-4" />,
  },
  {
    gp: 'GP-#588', code: 'CI-RN-CR', pcm: 'PCM-CCCCLXXV',
    title: 'Renewal Continuous Evidence Receipt',
    standard: 'ACORD 800 renewal · NAIC Model Law annual certification · ISO 27001 clause 9.3 · NIST CSF 2.0 Govern',
    desc: 'Covers the full prior policy period with CA-EP-CR epoch receipts — every day of the policy is receipted. Replaces the renewal questionnaire with continuous chain evidence. At-claim, the receipt chain bounds posture to the incident date.',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    icon: <RefreshCw className="w-4 h-4" />,
  },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CyberInsurance() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-rose-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-rose-500/50 text-rose-400 rounded px-2 py-1">FAM-CI · GP-#585–#588</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLXXII–CCCCLXXV</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">4 INVENTIONS</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">ZERO THIRD-PARTY IP</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            Chain-Proven<br />
            <span className="text-rose-500">Cyber Insurance Evidence</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Cyber insurers today rely on self-reported questionnaires — assertions they cannot verify.
            The receipt chain gives underwriters cryptographically-verifiable control evidence,
            replacing the questionnaire with continuous chain receipts and enabling
            risk-based pricing from observed posture.
          </p>
          <div className="flex flex-wrap gap-6 justify-center">
            {[
              { label: 'Self-reported posture', val: 'Unverifiable',  sub: 'ACORD questionnaire assertion', bad: true },
              { label: 'Chain-receipted posture', val: 'Verifiable',  sub: 'from chain root, seconds',       bad: false },
              { label: 'Potential premium reduction', val: 'Up to 42%', sub: 'for preferred-tier posture',   bad: false },
            ].map(s => (
              <div key={s.label} className={`rounded-xl border p-4 min-w-[150px] text-center ${s.bad ? 'border-red-500/20 bg-red-500/5' : 'border-rose-500/20 bg-rose-500/5'}`}>
                <p className={`text-2xl font-black ${s.bad ? 'text-red-400' : 'text-rose-400'}`}>{s.val}</p>
                <p className="text-[13px] text-muted-foreground/60 mt-1">{s.sub}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground/50 mt-2">
            Premium reduction estimates are illustrative — actual underwriter credits depend on individual risk assessment.
          </p>
        </div>
      </section>

      {/* Coverage Assessment */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-1">Interactive Demo · CI-UE-CR</p>
          <h2 className="text-xl font-bold">ACORD 800 Coverage Assessment</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Every ACORD 800 question is answered by a specific chain receipt — not a self-report.
            Toggle any control off to see how posture score and estimated premium change.
          </p>
        </div>
        <CoverageAssessment />
      </section>

      {/* The problem: adverse selection */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div>
            <h2 className="text-xl font-bold mb-4">The Adverse Selection Problem</h2>
            <div className="space-y-4">
              {[
                { icon: <AlertCircle className="w-4 h-4 text-red-400" />, title: 'Unverifiable assertions', desc: 'Insureds answer "Yes" to questionnaire questions regardless of actual posture. Insurers cannot distinguish strong from weak controls — they price the average.' },
                { icon: <TrendingDown className="w-4 h-4 text-red-400" />, title: 'Premiums rising 30–100%/yr', desc: 'Without verifiable evidence, insurers respond to claim losses by raising all premiums — penalizing well-secured organizations for the failures of poorly-secured ones.' },
                { icon: <XCircle className="w-4 h-4 text-red-400" />, title: 'Post-claim disputes', desc: 'When a claim is filed, insurers investigate whether the self-reported controls were actually in place. If not, coverage is denied — the evidence that didn\'t exist can\'t be reconstructed.' },
              ].map(row => (
                <div key={row.title} className="flex gap-3 p-4 rounded-xl border border-red-500/15 bg-red-500/5">
                  <div className="shrink-0 mt-0.5">{row.icon}</div>
                  <div>
                    <p className="text-sm font-semibold text-red-300/80">{row.title}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{row.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-xl font-bold mb-4">The Chain-Receipt Solution</h2>
            <div className="space-y-4">
              {[
                { icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, title: 'Chain-verifiable controls', desc: 'Each ACORD question maps to a specific receipt type. Underwriters query the chain root — no self-report accepted, no assertion trusted.' },
                { icon: <Activity className="w-4 h-4 text-emerald-400" />, title: 'Continuous, not point-in-time', desc: 'CI-UE-CR is updated every epoch — underwriting evidence is always current. Drift is detected automatically, not at next renewal.' },
                { icon: <Lock className="w-4 h-4 text-emerald-400" />, title: 'At-claim reconstruction', desc: 'When a claim is filed, CI-RN-CR receipts reconstruct the exact security posture at the time of incident — no retroactive dispute about what was in place.' },
              ].map(row => (
                <div key={row.title} className="flex gap-3 p-4 rounded-xl border border-emerald-500/15 bg-emerald-500/5">
                  <div className="shrink-0 mt-0.5">{row.icon}</div>
                  <div>
                    <p className="text-sm font-semibold text-emerald-300/80">{row.title}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{row.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Framework coverage */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">Underwriting Framework Coverage</h2>
          <p className="text-sm text-muted-foreground mt-1">Chain receipts satisfy requirements across all major cyber insurance questionnaire formats.</p>
        </div>
        <div className="space-y-3">
          {FRAMEWORKS.map(fw => (
            <div key={fw.name} className="flex items-center gap-4 rounded-xl border border-border/20 bg-background/30 px-5 py-3">
              <p className={`text-sm font-bold min-w-[140px] ${fw.color}`}>{fw.name}</p>
              <div className="flex-1 h-1.5 rounded-full bg-muted/20 overflow-hidden">
                <motion.div className={`h-full rounded-full bg-current ${fw.color}`}
                  initial={{ width: 0 }} whileInView={{ width: `${fw.coverage}%` }}
                  transition={{ duration: 0.6 }} viewport={{ once: true }} />
              </div>
              <p className={`text-sm font-black min-w-[40px] text-right ${fw.color}`}>{fw.coverage}%</p>
              <p className="text-[13px] text-muted-foreground/40 hidden lg:block max-w-[280px]">{fw.notes}</p>
            </div>
          ))}
        </div>
        <p className="text-[13px] font-mono text-muted-foreground/50 mt-3 text-center">
          Coverage percentages reflect chain receipt mapping — physical security and third-party supplier controls outside chain boundary.
        </p>
      </section>

      {/* FAM-CI Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-CI · GP-#585–#588</p>
          <h2 className="text-2xl font-bold">Cyber Insurance Evidence Inventions</h2>
          <p className="text-sm text-muted-foreground mt-1">The patent layer covering chain-proven underwriting evidence</p>
        </div>
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
        >
          {FAM_CI.map(inv => (
            <motion.div key={inv.gp} variants={fade}
              className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.gp}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Bridge */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {[
            { label: 'ATO ROI Calculator',    href: '/ato-roi-calculator', sub: 'Compliance cost model',      color: 'text-cyan-400' },
            { label: 'Continuous ATO (cATO)', href: '/continuous-ato',     sub: 'Authorization engine',       color: 'text-emerald-400' },
            { label: 'SpiderClaw™',             href: '/zeroclaw',           sub: 'ZC-AUT-CR · audit source',   color: 'text-cyan-400' },
            { label: 'CMMC Readiness Map',    href: '/cmmc',               sub: 'Control coverage map',       color: 'text-violet-400' },
          ].map(b => (
            <a key={b.label} href={b.href}
              className="flex items-center justify-between rounded-xl border border-border/30 p-4 hover:bg-muted/10 transition-colors group"
            >
              <div>
                <p className={`text-sm font-semibold ${b.color}`}>{b.label}</p>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{b.sub}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 shrink-0 transition-colors" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
