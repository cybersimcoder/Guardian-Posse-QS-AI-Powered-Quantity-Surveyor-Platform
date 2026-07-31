import { motion } from 'framer-motion';
import {
  ArrowUpRight, ShieldCheck, Zap, BarChart3,
  Lock, Brain, CheckCircle2, ExternalLink, BookOpen, Cpu,
  ChevronRight, Building2, Globe,
} from 'lucide-react';

const PHASES = [
  {
    num: 1,
    phase: 'DEPLOY',
    title: 'AI-Governed Field Operations',
    scope: 'Stand up compliant AI agent loops across DOE program sites — every action receipted before it executes.',
    accent: 'text-blue-400',
    border: 'border-blue-500/30',
    bg: 'bg-blue-500/8',
    numBg: 'bg-blue-500',
    deliverables: [
      { label: 'MARSSIM AI Survey Deployment',     desc: 'VeriGate-sealed gamma, neutron, and thermal sensor streams with CRTA-chained survey point proofs.' },
      { label: 'Guardian QS Project Controls',     desc: 'AI-governed MARSSIM calculators, DCGL tracking, ALARA dose management, and NRC-ready FSS reports.' },
      { label: 'Nuclear Telemetry Chain',          desc: 'Live radiation ingestion to tamper-evident chain — every reading anchored at RTOS interrupt priority.' },
      { label: 'SpiderClaw Local Compliance Agent',desc: 'On-premises autonomous CMMC L1 + SOC 2 monitoring — no cloud, no manual evidence pulls.' },
      { label: 'SpiderClaw C2 Receipt Chain',        desc: 'Every agent action sealed into a tamper-evident receipt from deployment day one.' },
      { label: 'Nucleus Codec Integration',        desc: 'Lossless telemetry compression over existing bandwidth — move more signal without new infrastructure.' },
    ],
    gpCapabilities: [
      { icon: Zap,         label: 'SpiderClaw™ Deployment Agent', desc: 'Auto-deploys governance threads as agents go live — zero-config compliance wiring for every field deployment.' },
      { icon: ShieldCheck, label: 'SpiderClaw C2 Chain',            desc: 'Seals every agent action into a tamper-evident receipt from day one — the audit trail DOE program offices require.' },
      { icon: Cpu,         label: 'Nucleus Codec Compression',    desc: 'Every telemetry stream compressed losslessly before it leaves the sensor — full fidelity over constrained site links.' },
    ],
    href: '/spiderclaw',
  },
  {
    num: 2,
    phase: 'HARDEN',
    title: 'Compliance-Ready Evidence Chains',
    scope: 'Every AI output, sensor reading, and agent decision arrives with a cryptographic receipt auditors can verify offline.',
    accent: 'text-amber-400',
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/8',
    numBg: 'bg-amber-500',
    deliverables: [
      { label: 'VeriGate 5-Family Gate',           desc: 'Hash-anchored audit trail on every AI inference — pHash, SHA-256, Merkle, CRTA — before any output reaches a decision system.' },
      { label: 'FIPS Posture Reporting',           desc: 'Runtime FIPS state reported on every chain receipt — documented posture for 10 CFR 73.54 and NRC oversight.' },
      { label: 'Enclave Integrity Monitor',        desc: 'Tamper detection and runtime trust verification — chain-of-custody on every execution context.' },
      { label: 'CMMC L2 Evidence Package',         desc: '110 practices mapped to live evidence — printable chain report that satisfies C3PAO assessment.' },
      { label: 'Hash-Agile CRTA Migration',        desc: 'CNSA 2.0 SHA-384/512 receipt chains — post-quantum algorithm agility built in from the start.' },
      { label: 'Offline Verifier Bundle',          desc: 'Auditors verify chain integrity with no internet access — fully self-contained evidence packages.' },
    ],
    gpCapabilities: [
      { icon: ShieldCheck, label: 'VeriGate Audit Trails',     desc: 'Every AI call sealed with a CRTA receipt — the immutable audit trail DOE and NRC program offices demand.' },
      { icon: Lock,        label: 'Enclave Integrity Monitor', desc: 'Runtime tamper detection and FIPS posture reporting — hardened deployment environments with custody on every execution context.' },
    ],
    href: '/verigate-pi-testbed',
  },
  {
    num: 3,
    phase: 'MEASURE',
    title: 'Federal Program ROI & Compliance Metrics',
    scope: 'Quantify AI governance value for DOE program offices — from cost-per-survey-point to continuous CMMC readiness scores.',
    accent: 'text-green-400',
    border: 'border-green-500/30',
    bg: 'bg-green-500/8',
    numBg: 'bg-green-500',
    deliverables: [
      { label: 'SOC 2 Continuous Readiness Score', desc: 'Live readiness across all 5 Trust Service Criteria — auto-monitored with SpiderClaw, no manual evidence pulls.' },
      { label: 'CMMC Gap Analysis',               desc: 'Practice-level gap tracking against the 110-practice CMMC L2 evidence hub — always current.' },
      { label: 'ALARA Dose Tracking',             desc: 'Dose tracking chained to Guardian QS project controls — regulatory-compliant records for every survey cycle.' },
      { label: 'OSCAL Readiness Export',          desc: 'Machine-readable OSCAL package for FedRAMP and ATO submissions — one export, every required format.' },
      { label: 'Project EVM Integration',         desc: 'Earned Value Management data receipted alongside AI outputs — tamper-evident financial controls for DOE contracts.' },
      { label: 'ROI Evidence Package',            desc: 'Cost-per-survey-point, cycle-time reduction, and evidence throughput metrics for executive briefings.' },
    ],
    gpCapabilities: [
      { icon: BarChart3,    label: 'SOC 2 Type II Readiness', desc: 'Self-assess all 5 Trust Service Criteria — live readiness score with SpiderClaw auto-monitoring 20 controls.' },
      { icon: CheckCircle2, label: 'CMMC L2 Evidence Hub',    desc: '110 CMMC practices mapped to live evidence — the compliance package federal program offices require.' },
    ],
    href: '/soc2-readiness',
  },
  {
    num: 4,
    phase: 'EXPAND',
    title: 'Federal Program Sovereignty & Scale',
    scope: 'Extend AI governance across the full DOE portfolio — on-prem, offline, and air-gapped deployment for classified program sites.',
    accent: 'text-violet-400',
    border: 'border-violet-500/30',
    bg: 'bg-violet-500/8',
    numBg: 'bg-violet-500',
    deliverables: [
      { label: 'On-Prem + Air-Gap Deployment',    desc: 'Full Guardian Posse stack deployed on BFS-managed infrastructure — no cloud dependency, no data egress.' },
      { label: 'SpiderClaw Enterprise Mesh',      desc: 'Multi-site compliance monitoring with centralized chain aggregation — one dashboard across DOE D&D portfolio.' },
      { label: 'Post-Quantum Key Migration',      desc: 'ML-DSA-65 signed receipts at every program site — NIST PQC-compliant governance chain in production today.' },
      { label: 'Cross-Domain Sovereignty Chain', desc: 'Governance chain bridging nuclear, defense, and civil infrastructure — one receipt standard across domains.' },
      { label: 'IP & Patent Foundation',          desc: '28 filed inventions + machine-checked formal proofs — defensible IP for government and regulated-industry contracts.' },
      { label: 'License Termination Package',     desc: 'NRC License Termination Plan evidence sealed into Guardian QS — from DCGL survey through final status survey report.' },
    ],
    gpCapabilities: [
      { icon: Brain,    label: 'Full Governance Stack',   desc: 'SOC 2, CMMC, EU AI Act, and NRC 10 CFR — one chain report that satisfies every program office.' },
      { icon: BookOpen, label: 'IP & Patent Foundation', desc: '28 filed inventions + machine-checked formal proofs — the defensible IP story that wins government contracts.' },
    ],
    href: '/full-chain-audit',
  },
];

const STATS = [
  { n: '4',   l: 'Service Phases',   sub: 'Deploy · Harden · Measure · Expand' },
  { n: '28',  l: 'Filed Patents',    sub: 'Non-provisional utility · July 2026' },
  { n: '110', l: 'CMMC Practices',   sub: 'Mapped to live evidence' },
  { n: 'DOE', l: 'Primary Vertical', sub: 'Nuclear D&D program offices' },
];

export default function BrownAiFde() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Breadcrumb */}
      <div className="border-b border-border bg-card/40 px-6 py-2.5">
        <div className="container mx-auto max-w-5xl flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <a href="/" className="hover:text-foreground transition-colors">Home</a>
          <ChevronRight className="w-3 h-3" />
          <span className="text-foreground">Brown Federal Services × Guardian Posse — AI Services</span>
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
            <span className="text-xs font-mono uppercase tracking-widest text-cyan-400 border border-cyan-500/30 bg-cyan-500/10 rounded-full px-3 py-1">
              Trusted Partner
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
              Brown Federal Services × Guardian Posse
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
              DOE · NRC · Nuclear D&amp;D
            </span>
          </div>

          <h1 className="text-4xl md:text-6xl font-bold mb-5 leading-tight">
            AI Services for<br className="hidden md:block" />
            <span className="text-primary">Federal Programs</span>
          </h1>

          <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed mb-6">
            Brown Federal Services brings <strong className="text-foreground">Department of Energy executive relationships</strong> and
            deep <strong className="text-foreground">project controls expertise</strong> to federal D&amp;D programs.
            Guardian Posse provides the <strong className="text-foreground">AI governance layer</strong> —
            cryptographic audit trails, compliance evidence, and tamper-evident receipts —
            deployed directly to DOE program offices and major decommissioning sites.
          </p>

          <p className="text-muted-foreground max-w-2xl leading-relaxed mb-10">
            Together, BFS and Guardian Posse deliver the first AI-governed nuclear decommissioning service:
            MARSSIM surveys, radiation telemetry, project controls, and NRC-ready evidence packages —
            all sealed with a cryptographic receipt chain before any output reaches a regulator.
          </p>

          {/* KPI row */}
          <div className="flex flex-wrap gap-4 mb-10">
            {STATS.map((s) => (
              <div key={s.l} className="border border-border bg-card/60 rounded-xl p-4 text-center min-w-[110px]">
                <div className="font-mono text-2xl font-bold text-primary leading-none mb-1">{s.n}</div>
                <div className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold mb-0.5">{s.l}</div>
                <div className="text-xs text-muted-foreground">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* CTA row */}
          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
            >
              brownfederalservices.com
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="/guardianposse-grid/nuclear-telemetry"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
            >
              Live Nuclear Telemetry
              <ArrowUpRight className="w-4 h-4" />
            </a>
            <a
              href="mailto:kojie@kojie.works?subject=BFS%20AI%20Services%20Partnership"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-cyan-500/40 bg-cyan-500/5 text-cyan-300 font-bold rounded hover:bg-cyan-500/10 transition-all uppercase tracking-wide text-sm"
            >
              Partner / License
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Value proposition */}
      <section className="py-10 px-6 border-b border-border bg-card/30">
        <div className="container mx-auto max-w-5xl">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0 mt-0.5">
              <Building2 className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-cyan-400 mb-2">The Partnership</div>
              <h2 className="text-xl font-bold text-foreground mb-3">
                Brown Federal Services deploys. Guardian Posse governs.
              </h2>
              <p className="text-muted-foreground leading-relaxed max-w-3xl">
                Federal D&amp;D programs that use AI for MARSSIM surveys, radiation dose assessment, or project controls
                face an audit trail problem: AI outputs that can't be traced, receipted, or verified offline are
                rejected by DOE program offices and NRC oversight teams.
                BFS brings the client relationships and project controls discipline.
                Guardian Posse provides the cryptographic receipt chain that makes every AI output
                auditor-ready before it reaches a regulator — automatically.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-phase service model */}
      <section className="py-12 px-6">
        <div className="container mx-auto max-w-5xl">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">
            4-phase AI services delivery model · Guardian Posse capabilities per phase
          </div>

          <div className="space-y-10">
            {PHASES.map((phase, pi) => (
              <motion.div
                key={phase.phase}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: pi * 0.07 }}
                className={`border rounded-2xl overflow-hidden ${phase.border} ${phase.bg}`}
              >
                {/* Phase header */}
                <div className="flex items-center gap-4 px-6 pt-6 pb-4 border-b border-border/50">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-lg shrink-0 ${phase.numBg}`}>
                    {phase.num}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-mono uppercase tracking-widest font-bold mb-0.5 ${phase.accent}`}>
                      Phase {phase.num} — {phase.phase}
                    </div>
                    <div className="font-bold text-foreground text-base leading-tight">{phase.title}</div>
                  </div>
                  <div className="shrink-0 text-xs font-mono text-muted-foreground border border-border rounded-full px-3 py-1 hidden sm:block">
                    {phase.scope.slice(0, 38)}…
                  </div>
                </div>

                <div className="p-6 grid grid-cols-1 lg:grid-cols-5 gap-6">
                  {/* Service deliverables */}
                  <div className="lg:col-span-3">
                    <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Service deliverables</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {phase.deliverables.map((d) => (
                        <div
                          key={d.label}
                          className="flex items-start gap-3 p-3 rounded-lg border border-border/60 bg-background/60"
                        >
                          <CheckCircle2 className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${phase.accent}`} />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-foreground mb-0.5">{d.label}</div>
                            <div className="text-[13px] text-muted-foreground leading-relaxed">{d.desc}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* GP capabilities */}
                  <div className="lg:col-span-2">
                    <div className="text-xs font-mono uppercase tracking-widest text-primary mb-3">
                      Guardian Posse capabilities
                    </div>
                    <div className="space-y-3 mb-4">
                      {phase.gpCapabilities.map((c) => (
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
                      href={phase.href}
                      className={`inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest font-bold hover:gap-2.5 transition-all ${phase.accent}`}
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
          <div className="text-xs font-mono uppercase tracking-widest text-cyan-400 mb-4">
            Ready to bring AI governance to your DOE program?
          </div>
          <h2 className="text-3xl md:text-4xl font-bold mb-5">
            Brown Federal Services × Guardian Posse.<br className="hidden md:block" />
            AI-governed from day one.
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed mb-8">
            BFS brings the DOE relationships and project controls expertise.
            Guardian Posse brings the cryptographic receipt chain.
            Together: every AI output, survey reading, and agent decision arrives auditor-ready.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
            >
              Visit Brown Federal Services
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="mailto:kojie@kojie.works?subject=BFS%20AI%20Services%20Partnership"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 border border-primary/40 bg-primary/5 text-foreground font-bold rounded hover:bg-primary/10 transition-all uppercase tracking-wide text-sm"
            >
              Discuss a partnership
              <ArrowUpRight className="w-4 h-4" />
            </a>
            <a
              href="/guardianposse-grid/nuclear-telemetry"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all uppercase tracking-wide text-sm"
            >
              Live nuclear telemetry demo
              <Globe className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
