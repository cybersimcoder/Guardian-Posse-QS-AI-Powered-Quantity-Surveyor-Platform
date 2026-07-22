import { motion } from 'framer-motion';
import {
  GraduationCap, ArrowUpRight, ShieldCheck, Zap, BarChart3,
  Lock, Brain, CheckCircle2, ExternalLink, BookOpen, Cpu,
  ChevronRight,
} from 'lucide-react';

const WEEKS = [
  {
    num: 1,
    phase: 'BUILD',
    title: 'Build an Agent That Completes a Real Loop',
    days: 'Days 1–7',
    accent: 'text-blue-400',
    border: 'border-blue-500/30',
    bg: 'bg-blue-500/8',
    numBg: 'bg-blue-500',
    lessons: [
      { day: 1,  title: 'The Intelligence Shift',              sub: 'Why Deployment Beats Capability' },
      { day: 2,  title: 'What Is an FDE?',                      sub: 'Role, Responsibilities, and Career Path' },
      { day: 3,  title: 'The Palantir Blueprint',               sub: 'FDE Origins and On-Site Engineering' },
      { day: 4,  title: 'Deciding Where Intelligence Belongs',  sub: 'The Judgment Layer' },
      { day: 5,  title: 'Choosing the Right LLM',               sub: 'Matching Model to Mission' },
      { day: 6,  title: 'Agent Architecture Fundamentals',      sub: 'Tools, Memory, Planning — The Three Pillars' },
      { day: 7,  title: 'Build Your First Complete Agent Loop', sub: 'From Hello World to Production-Ready' },
    ],
    gpCapabilities: [
      { icon: Zap,         label: 'SpiderClaw™ Deployment Agent', desc: 'Auto-deploys governance threads as agents go live — zero-config compliance wiring for every FDE deployment.' },
      { icon: ShieldCheck, label: 'ZeroClaw C2 Chain',            desc: 'Seals every agent action into a tamper-evident receipt from day one — the audit trail your first client will ask for.' },
      { icon: Cpu,         label: 'Nucleus GQC Compression',      desc: 'Every telemetry stream compressed losslessly before it ever leaves the agent — move more signal over links that already exist.' },
    ],
    href: '/spiderclaw',
  },
  {
    num: 2,
    phase: 'HARDEN',
    title: 'Schemas, Failure Modes & Exception Handling',
    days: 'Days 8–14',
    accent: 'text-amber-400',
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/8',
    numBg: 'bg-amber-500',
    lessons: [
      { day: 8,  title: 'Schema Design for Reliable Outputs',        sub: 'The Contract Between LLM and System' },
      { day: 9,  title: 'Prompt Engineering for Production',          sub: 'What Works in a Demo Fails 5% of the Time' },
      { day: 10, title: 'Mapping & Anticipating Failure Modes',       sub: 'Know Your Failures Before Your Client Does' },
      { day: 11, title: 'Exception Handling & Graceful Degradation',  sub: 'Never Fail Silently, Never Fail Destructively' },
      { day: 12, title: 'Evaluation (Evals) Fundamentals',            sub: 'Turning "This Feels Right" Into Evidence' },
      { day: 13, title: 'Writing Effective Evals',                    sub: 'Rubrics, Datasets, and LLM-as-Judge' },
      { day: 14, title: 'Testing, Hardening & Audit Trails',          sub: 'The Checklist That Makes You Production-Ready' },
    ],
    gpCapabilities: [
      { icon: ShieldCheck, label: 'VeriGate Audit Trails',       desc: 'Every LLM call sealed with a CRTA receipt — the immutable audit trail Day 14 demands, generated automatically at inference time.' },
      { icon: Lock,        label: 'Enclave Integrity Monitor',   desc: 'Runtime tamper detection and FIPS posture reporting — hardened agent environments with chain-of-custody on every execution context.' },
    ],
    href: '/verigate',
  },
  {
    num: 3,
    phase: 'MEASURE',
    title: 'Revenue, Risk & Compliance Metrics',
    days: 'Days 15–21',
    accent: 'text-green-400',
    border: 'border-green-500/30',
    bg: 'bg-green-500/8',
    numBg: 'bg-green-500',
    lessons: [
      { day: 15, title: 'Measurement Frameworks for AI Systems', sub: "You Can't Manage What You Can't Measure" },
      { day: 16, title: 'Revenue Impact Metrics',                sub: 'Connecting Every Deployment to the Top Line' },
      { day: 17, title: 'Risk Metrics & Compliance',             sub: 'Measuring What Your Agent Keeps You Safe From' },
      { day: 18, title: 'Cost Analysis & ROI',                   sub: 'The Math That Sells Every Engagement' },
      { day: 19, title: 'Enterprise Integration',                sub: 'NetSuite, Salesforce, SAP — Deploy on Top' },
      { day: 20, title: 'Human-in-the-Loop Design',              sub: 'The Trust Ladder from Supervised to Autonomous' },
      { day: 21, title: 'Documenting & Presenting Value',        sub: 'The QBR That Gets You Retained and Referred' },
    ],
    gpCapabilities: [
      { icon: BarChart3,    label: 'SOC 2 Type II Readiness',  desc: 'Self-assess all 5 Trust Service Criteria — live readiness score with SpiderClaw auto-monitoring 20 controls without manual evidence pulls.' },
      { icon: CheckCircle2, label: 'CMMC L2 Evidence Hub',     desc: '110 CMMC practices mapped to live evidence — the compliance package Day 17 says you need to show clients in regulated industries.' },
    ],
    href: '/soc2-readiness',
  },
  {
    num: 4,
    phase: 'DEFEND',
    title: 'Engineer + VP Perspective',
    days: 'Days 22–30',
    accent: 'text-violet-400',
    border: 'border-violet-500/30',
    bg: 'bg-violet-500/8',
    numBg: 'bg-violet-500',
    lessons: [
      { day: 22, title: 'The FDE Mindset',                   sub: 'Engineer AND Consultant — The Rare Combination' },
      { day: 23, title: 'Communicating with Engineers',       sub: 'Code Reviews, Architecture Walkthroughs & Objections' },
      { day: 24, title: 'Communicating with Executives',      sub: 'Outcomes, Risk, and "What Does This Mean for Us?"' },
      { day: 25, title: 'Running the Discovery Sprint',       sub: 'The Engagement That Earns the Deployment Contract' },
      { day: 26, title: 'Pricing Your FDE Services',          sub: 'Value-Based Pricing — Charge What It\'s Worth' },
      { day: 27, title: 'Building Client Trust',              sub: 'Trust Earned in Sprints, Lost in Production' },
      { day: 28, title: 'Production Deployment',              sub: 'Go Live Without Drama' },
      { day: 29, title: 'Post-Deployment Optimization',       sub: 'The Compound Effect — Each Cycle Gets Better' },
      { day: 30, title: 'Portfolio, First Client & Career Path', sub: 'The 30-Day Milestone — Now Ship It' },
    ],
    gpCapabilities: [
      { icon: Brain,   label: 'Full Governance Stack',      desc: 'The evidence package executives require — SOC 2, CMMC, EU AI Act governance in one printable chain report that closes enterprise deals.' },
      { icon: BookOpen, label: 'IP & Patent Foundation',   desc: '28 filed inventions + machine-checked formal proofs — the defensible IP story that wins government and regulated-industry contracts.' },
    ],
    href: '/full-chain-audit',
  },
];

const STATS = [
  { n: '30', l: 'Lessons',  sub: '30-day curriculum' },
  { n: '4',  l: 'Weeks',    sub: 'BUILD · HARDEN · MEASURE · DEFEND' },
  { n: '8h', l: 'Material', sub: '~16 min per lesson' },
  { n: '240', l: 'Slides',  sub: '8 slides per deck' },
];

export default function BrownAiFde() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Breadcrumb */}
      <div className="border-b border-border bg-card/40 px-6 py-2.5">
        <div className="container mx-auto max-w-5xl flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <a href="/" className="hover:text-foreground transition-colors">Home</a>
          <ChevronRight className="w-3 h-3" />
          <span className="text-foreground">Brown AI × Guardian Posse — FDE Training</span>
        </div>
      </div>

      {/* Hero */}
      <section className="py-14 px-6 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <motion.div
          aria-hidden
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[44rem] h-56 bg-primary/6 blur-[140px] pointer-events-none"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className="container mx-auto max-w-5xl relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
              Partner Training
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
              Brown AI × Guardian Posse
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
              July 2026 Curriculum
            </span>
          </div>

          <h1 className="text-4xl md:text-6xl font-bold mb-5 leading-tight">
            FDE: AI Forward<br className="hidden md:block" />
            <span className="text-primary">Deployed Engineering</span>
          </h1>

          <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed mb-8">
            Brown AI trains engineers to become <strong className="text-foreground">Forward Deployed Engineers</strong> —
            the rarest combination of builder and consultant.
            Guardian Posse provides the <strong className="text-foreground">governance layer</strong> every FDE needs
            once their agents reach production: audit trails, compliance evidence, and tamper-evident receipts.
          </p>

          <p className="text-muted-foreground max-w-2xl leading-relaxed mb-10">
            This page maps all 30 lessons of the Brown AI curriculum to live Guardian Posse capabilities —
            so FDEs know exactly which tools to reach for at each phase of an engagement.
          </p>

          {/* KPI row */}
          <div className="flex flex-wrap gap-4 mb-10">
            {STATS.map((s) => (
              <div key={s.l} className="border border-border bg-card/60 rounded-xl p-4 text-center min-w-[100px]">
                <div className="font-mono text-2xl font-bold text-primary leading-none mb-1">{s.n}</div>
                <div className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold mb-0.5">{s.l}</div>
                <div className="text-xs text-muted-foreground">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* CTA row */}
          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href="http://72.62.82.129/brown-ai/fde-training/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
            >
              Start the 30-day curriculum
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="/spiderclaw"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
            >
              Deploy SpiderClaw
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Bridge intro */}
      <section className="py-10 px-6 border-b border-border bg-card/30">
        <div className="container mx-auto max-w-5xl">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
              <GraduationCap className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-primary mb-2">The Bridge</div>
              <h2 className="text-xl font-bold text-foreground mb-3">
                Brown AI teaches you to deploy agents. Guardian Posse governs them.
              </h2>
              <p className="text-muted-foreground leading-relaxed max-w-3xl">
                An FDE who can build a production agent loop (Week 1) but can't hand an auditor a tamper-evident
                evidence package (Week 2–3) will lose regulated-industry clients — nuclear, defense, healthcare,
                financial. Guardian Posse's receipt chain closes that gap automatically, so FDEs can focus
                on building while the governance layer runs itself.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-week curriculum × GP capabilities */}
      <section className="py-12 px-6">
        <div className="container mx-auto max-w-5xl">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">
            30 lessons × Guardian Posse capability mapping
          </div>

          <div className="space-y-10">
            {WEEKS.map((week, wi) => (
              <motion.div
                key={week.phase}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: wi * 0.07 }}
                className={`border rounded-2xl overflow-hidden ${week.border} ${week.bg}`}
              >
                {/* Week header */}
                <div className="flex items-center gap-4 px-6 pt-6 pb-4 border-b border-border/50">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-lg shrink-0 ${week.numBg}`}>
                    {week.num}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-mono uppercase tracking-widest font-bold mb-0.5 ${week.accent}`}>
                      Week {week.num} — {week.phase}
                    </div>
                    <div className="font-bold text-foreground text-base leading-tight">{week.title}</div>
                  </div>
                  <div className="shrink-0 text-xs font-mono text-muted-foreground border border-border rounded-full px-3 py-1 hidden sm:block">
                    {week.days}
                  </div>
                </div>

                <div className="p-6 grid grid-cols-1 lg:grid-cols-5 gap-6">
                  {/* Lesson list */}
                  <div className="lg:col-span-3">
                    <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Lessons</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {week.lessons.map((l) => (
                        <a
                          key={l.day}
                          href={`http://72.62.82.129/brown-ai/fde-training/Day_${String(l.day).padStart(2,'0')}_${l.title.replace(/[^a-zA-Z0-9]+/g,'_').replace(/_+$/,'')}.pptx`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 p-3 rounded-lg border border-border/60 bg-background/60 hover:border-primary/30 hover:bg-background transition-all group"
                        >
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-extrabold shrink-0 ${week.numBg}`}>
                            D{l.day}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-foreground truncate">{l.title}</div>
                            <div className="text-[11px] text-muted-foreground truncate">{l.sub}</div>
                          </div>
                          <ArrowUpRight className="w-3 h-3 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" />
                        </a>
                      ))}
                    </div>
                  </div>

                  {/* GP capabilities */}
                  <div className="lg:col-span-2">
                    <div className="text-xs font-mono uppercase tracking-widest text-primary mb-3">
                      Guardian Posse capabilities
                    </div>
                    <div className="space-y-3 mb-4">
                      {week.gpCapabilities.map((c) => (
                        <div key={c.label} className="p-3.5 rounded-xl border border-primary/20 bg-primary/5">
                          <div className="flex items-center gap-2 mb-1.5">
                            <c.icon className="w-4 h-4 text-primary shrink-0" />
                            <span className="text-sm font-bold text-foreground">{c.label}</span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{c.desc}</p>
                        </div>
                      ))}
                    </div>
                    <a
                      href={week.href}
                      className={`inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest font-bold hover:gap-2.5 transition-all ${week.accent}`}
                    >
                      Open tool <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA footer */}
      <section className="py-14 px-6 border-t border-border bg-card/40 relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="container mx-auto max-w-5xl relative z-10 text-center">
          <div className="text-xs font-mono uppercase tracking-widest text-primary mb-4">
            Ready to deploy your first governed agent?
          </div>
          <h2 className="text-3xl md:text-4xl font-bold mb-5">
            Start the curriculum. Ship with governance from day one.
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed mb-8">
            Brown AI gives you the engineering method. Guardian Posse gives you the compliance layer.
            Together they cover the full stack from prototype to enterprise-ready production deployment.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href="http://72.62.82.129/brown-ai/fde-training/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
            >
              Open Brown AI FDE Curriculum
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="/spiderclaw"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 border border-primary/40 bg-primary/5 text-foreground font-bold rounded hover:bg-primary/10 transition-all uppercase tracking-wide text-sm"
            >
              Deploy SpiderClaw governance agent
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
