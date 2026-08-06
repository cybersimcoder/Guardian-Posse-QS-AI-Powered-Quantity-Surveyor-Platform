import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'wouter';
import { Cpu, ShieldCheck, ScrollText, ClipboardCheck, Boxes, Bot, ArrowUpRight, Scale, HeartHandshake, GraduationCap, Download, Building2, Users, PenLine, Sparkles, BookOpen, ShieldAlert } from 'lucide-react';

const PILLARS = [
  {
    name: 'Nucleus GQC',
    role: 'Compression technology',
    body: 'Guardian Posse Nucleus GQC “Data-as-Codewords” moves far more telemetry over the links that already exist — software-only, lossless, with no hardware changes.',
    icon: Cpu,
    href: 'https://kojie.works',
    hrefLabel: 'kojie.works',
  },
  {
    name: 'Guardian Posse\u2122',
    role: 'The team · relay · ecosystem',
    body: 'Branded the \u201Cteam of 12 agents,\u201D the relay is designed to keep the portfolio\u2019s cybersecurity audit trails and automated compliance, and serves as the tokenizer and prime ecosystem platform across it.',
    icon: ShieldCheck,
    href: 'https://kojie.works',
    hrefLabel: 'kojie.works',
  },
];

const RELAY = [
  {
    icon: ScrollText,
    title: 'Cybersecurity audit trails',
    body: 'As Guardian Posse compresses and delivers, the relay is designed to record a tamper-evident trail of compression, decode, and delivery events — so the data plane is reviewable, not a black box.',
  },
  {
    icon: ClipboardCheck,
    title: 'Automated compliance',
    body: 'Those records are designed to roll up into continuous compliance evidence rather than point-in-time audits — paperwork generated from recorded events instead of reconstructed after the fact.',
  },
  {
    icon: Boxes,
    title: 'Tokenizer & prime ecosystem platform',
    body: 'Guardian Posse\u2122 tokenizes the data plane into verifiable units and hosts the portfolio’s projects on one platform — the common spine the rest of the ecosystem plugs into.',
  },
];

export function Ecosystem() {
  const reduce = useReducedMotion();
  return (
    <section id="ecosystem" className="py-12 bg-card border-t border-border relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10" />
      <motion.div
        aria-hidden
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[44rem] h-64 bg-primary/5 blur-[140px] pointer-events-none"
        animate={reduce ? undefined : { opacity: [0.45, 0.9, 0.45], scale: [1, 1.12, 1] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        <div className="text-center mb-14">
          <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
            The ecosystem · the bridge
          </span>
          <h2 className="text-3xl md:text-5xl font-bold mt-6 mb-5">The bridge is the team.</h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto leading-relaxed">
            Team and technology fused into one data plane:{' '}
            <strong className="text-foreground">Guardian Posse&trade;</strong> brings the team, and{' '}
            <strong className="text-foreground">Nucleus GQC</strong> brings the compression technology. The combination
            is the bridge — and the bridge is the innovation.
          </p>
        </div>

        {/* Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
          {PILLARS.map((p, i) => (
            <motion.a
              key={p.name}
              href={p.href}
              target="_blank" rel="noreferrer"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              whileHover={reduce ? undefined : { y: -4 }}
              className="group block border border-border bg-background rounded-xl p-6 hover:border-primary/40 hover:shadow-[0_0_30px_-12px_rgba(0,229,255,0.35)] transition-all"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-hover:rotate-0">
                  <p.icon className="w-5 h-5 text-primary" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
              <div className="font-bold text-foreground text-lg">{p.name}</div>
              <div className="text-xs font-mono uppercase tracking-widest text-primary mb-3">{p.role}</div>
              <p className="text-muted-foreground text-sm leading-relaxed mb-4">{p.body}</p>
              <span className="text-xs font-mono text-muted-foreground/80 group-hover:text-foreground transition-colors">{p.hrefLabel}</span>
            </motion.a>
          ))}
        </div>

        {/* Live in the field — shipping products built on the bridge */}
        <div className="mb-4 border border-primary/30 bg-background rounded-xl p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Scale className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Live in the field</div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
                <strong className="text-foreground">Verified Legal AI</strong> is the legal-data vertical, shipping — answers gated by
                multi-agent re-derivation with auditable ingestion integrity. The same relay discipline behind VeriGate,
                available for licensing and integration.
              </p>
            </div>
          </div>
          <a
            href="/verified-legal-ai/"
            data-testid="link-verified-legal-ai"
            className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 border border-primary/40 bg-primary/5 text-foreground font-bold rounded hover:bg-primary/10 transition-all uppercase tracking-wide text-xs"
          >
            Open product <ArrowUpRight className="w-4 h-4 text-primary" />
          </a>
        </div>

        {/* Trusted Partner — Brown Federal Services */}
        <div className="mb-6 border-2 border-cyan-500/30 bg-gradient-to-br from-cyan-500/5 to-blue-500/5 rounded-xl p-6">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 text-[13px] font-mono font-bold text-cyan-400 uppercase tracking-widest">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Trusted Partner
            </span>
            <span className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">Department of Energy · Project Controls · Nuclear D&amp;D</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-start gap-5">
            <div className="flex items-start gap-3 flex-1">
              <div className="w-10 h-10 rounded-lg bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <div className="font-bold text-foreground text-base mb-0.5">Brown Federal Services</div>
                <div className="text-xs font-mono uppercase tracking-widest text-cyan-400 mb-3">Guardian Posse × Brown Federal Services · Strategic Partnership</div>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl mb-3">
                  Brown Federal Services brings <strong className="text-foreground">Department of Energy executive relationships</strong> and
                  deep <strong className="text-foreground">project controls expertise</strong> to the Guardian Posse platform.
                  As a primary project controls partner, BFS deploys Guardian Posse's AI-governed nuclear decommissioning
                  toolset — VeriGate-sealed MARSSIM surveys, AI Governed radiation telemetry, and tamper-evident project controls —
                  directly to DOE program offices and major D&amp;D project sites.
                </p>
                <div className="flex flex-wrap gap-2">
                  {['DOE Executive Relationships', 'Project Controls', 'MARSSIM Survey AI', 'Nuclear Telemetry', 'NRC 10 CFR 50/61'].map(tag => (
                    <span key={tag} className="text-[13px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-cyan-500/25 bg-cyan-500/8 text-cyan-300/80">{tag}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 flex flex-col gap-2 md:min-w-[180px]">
              <Link
                href="/nuclear-telemetry"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold rounded hover:bg-cyan-500/25 transition-all uppercase tracking-wide text-xs whitespace-nowrap"
              >
                Live Nuclear Telemetry <ArrowUpRight className="w-4 h-4" />
              </Link>
              <Link
                href="/brown-ai-fde"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all uppercase tracking-wide text-xs whitespace-nowrap"
              >
                AI Services Offering <ArrowUpRight className="w-4 h-4" />
              </Link>
              <a
                href="https://brownfederalservices.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all uppercase tracking-wide text-xs whitespace-nowrap"
              >
                brownfederalservices.com <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        {/* Connected Platform — GP Writing */}
        <div className="mb-6 border-2 border-amber-500/30 bg-gradient-to-br from-amber-500/5 to-orange-500/5 rounded-xl p-6">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-amber-500/40 bg-amber-500/10 text-[13px] font-mono font-bold text-amber-400 uppercase tracking-widest">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              Connected Platform
            </span>
            <span className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">Creative AI · SpiderClaw V2 · Content Provenance</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-start gap-5">
            <div className="flex items-start gap-3 flex-1">
              <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                <PenLine className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="font-bold text-foreground text-base mb-0.5">GP Writing</div>
                <div className="text-xs font-mono uppercase tracking-widest text-amber-400 mb-3">Guardian Posse Creative Platform · Relay-Connected · SpiderClaw V2</div>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl mb-3">
                  GP Writing is the Guardian Posse creative platform for <strong className="text-foreground">AI-governed storytelling</strong> —
                  Comic Studio, Book Studio, Writing Studio, and Library — all running under the GP relay.
                  Every completed creative work receives a <strong className="text-foreground">CRTA Content Provenance Receipt</strong> anchoring
                  authorship, timestamp, and content hash into the tamper-evident GP chain. The
                  3-agent <strong className="text-foreground">Creative Content Governance team</strong> (OriginalityAnalyst · QualityGuardian · GovernanceWitness)
                  reviews submitted works for originality, prose quality, and IP compliance — the same
                  multi-agent discipline that governs every GP platform, applied to the creative domain.
                </p>
                <div className="flex flex-wrap gap-2">
                  {['Comic Studio', 'Book Studio', 'Writing Studio', 'CRTA Provenance', 'AI Content Governance', 'SpiderClaw V2'].map(tag => (
                    <span key={tag} className="text-[13px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-amber-500/25 bg-amber-500/8 text-amber-300/80">{tag}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 flex flex-col gap-2 md:min-w-[180px]">
              <a
                href="https://gpwriting.replit.app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold rounded hover:bg-amber-500/25 transition-all uppercase tracking-wide text-xs whitespace-nowrap"
              >
                Open GP Writing <ArrowUpRight className="w-4 h-4" />
              </a>
              <a
                href="/api/gpwriting/status"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all uppercase tracking-wide text-xs whitespace-nowrap"
              >
                Bridge Status <ShieldAlert className="w-3.5 h-3.5" />
              </a>
              <a
                href="/api/gpwriting/sdk"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all uppercase tracking-wide text-xs whitespace-nowrap"
              >
                SDK Docs <BookOpen className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* SpiderClaw download CTA */}
        <div className="mb-6 border border-green-500/30 bg-green-500/5 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded bg-green-500/15 border border-green-500/25 flex items-center justify-center shrink-0">
              <Download className="w-4 h-4 text-green-400" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-green-400 mb-1">Get SpiderClaw — local compliance agent</div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
                <strong className="text-foreground">One install. Continuous compliance. No cloud.</strong>{' '}
                SpiderClaw runs on your own hardware and auto-monitors CMMC L1 (12 of 17 practices) and SOC 2 (20 controls) —
                generating HMAC-signed evidence and SPRS-ready self-attestation packs automatically.
                Free for CMMC L1. Linux available now.
              </p>
            </div>
          </div>
          <div className="shrink-0 flex flex-col sm:flex-row gap-2">
            <Link
              href="/get-spiderclaw"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-green-500/20 border border-green-500/40 text-green-400 font-bold rounded hover:bg-green-500/30 transition-all uppercase tracking-wide text-xs whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Install SpiderClaw
            </Link>
            <Link
              href="/cmmc-l1-readiness"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all uppercase tracking-wide text-xs whitespace-nowrap"
            >
              CMMC L1 — 17 practices <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Guardian Posse relay spotlight */}
        <div className="border border-primary/30 bg-background rounded-xl p-8 md:p-10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-primary/5 blur-[120px] pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="font-bold text-foreground">Guardian Posse&trade; — the relay</div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">&ldquo;Team of 12&rdquo; relay&trade; · audit &amp; compliance</div>
              </div>
            </div>

            {/* The why behind the consensus — Family */}
            <div className="border-l-2 border-primary/60 pl-5 md:pl-6 mb-8">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary mb-3">
                <HeartHandshake className="w-4 h-4" />
                Why we build this way · Family
              </div>
              <p className="text-foreground/90 leading-relaxed max-w-3xl text-lg md:text-xl">
                Guardian Posse&trade; was founded on one rule: <strong className="text-foreground">never act alone.</strong>{' '}
                Every agent has someone watching behind it and beside it — so no single point can be fooled, turned, or
                coerced.
              </p>
              <p className="text-muted-foreground leading-relaxed max-w-3xl mt-3">
                That principle is written into the code where it matters most: VeriGate and the legal gate don&rsquo;t take
                a result on faith — each independently <span className="text-foreground">re-derives</span> the answer and
                only trusts it when the two derivations agree. The relay keeps the accountable record across it all. An
                adversary can&rsquo;t compromise a team that checks itself; the verification is the technology, and{' '}
                <span className="text-foreground">Family is the reason.</span>
              </p>
            </div>

            <p className="text-muted-foreground leading-relaxed max-w-3xl mb-8">
              The relay is how the savings stay trustworthy. It is designed to sit across the compressed data
              plane and turn raw activity into an accountable record — the same multi-agent verification discipline behind
              VeriGate, applied to security and compliance instead of just the decode boundary. Today it is wired but
              dormant: receipts persist to the durable ledger, and live evidence exchange begins once a Guardian Posse™
              session is configured.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
              {RELAY.map((r, i) => (
                <motion.div
                  key={r.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.08 }}
                  whileHover={reduce ? undefined : { y: -4 }}
                  className="group border border-border bg-card rounded-lg p-5 hover:border-primary/30 transition-colors"
                >
                  <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center mb-3 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-hover:rotate-0">
                    <r.icon className="w-4 h-4 text-primary" />
                  </div>
                  <h3 className="font-bold text-foreground text-sm mb-2">{r.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{r.body}</p>
                </motion.div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                href="/verigate-pi-testbed"
                className="inline-flex items-center justify-center px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
              >
                See VeriGate in the field
              </Link>
              <a
                href="https://kojie.works"
                target="_blank" rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
              >
                Explore the ecosystem <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed mt-8 max-w-3xl">
          Guardian Posse&trade; is a trademark of Guardian Posse, LLC. Audit-trail, compliance, and tokenization roles
          describe platform capabilities, not a certification — no deployment is represented as safety- or
          compliance-certified without separate written validation.
        </p>
      </div>
    </section>
  );
}
