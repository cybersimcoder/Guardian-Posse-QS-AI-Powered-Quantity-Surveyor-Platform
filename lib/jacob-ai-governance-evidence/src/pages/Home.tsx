import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { Shield, Database, ShieldCheck, Radio, Lock, ArrowRight, FileSearch } from 'lucide-react';

const rise = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };
const stagger = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.08 } } };

const WORKFLOWS = [
  { n: '01', icon: Database, title: 'CMMC evidence collection', href: '/cmmc-l2', cta: 'Open CMMC workspace',
    body: 'Gather governance and cybersecurity artifacts from authorized sources. Each record keeps its origin, timestamp and hash so provenance can be reviewed later.' },
  { n: '02', icon: ShieldCheck, title: 'FedRAMP reference mappings', href: '/fedramp', cta: 'Explore retained mappings',
    body: 'Keep existing reference mappings visible while checking the applicable path, dates and current published rules. Reference mappings are not a live customer assessment.' },
  { n: '03', icon: Radio, title: 'Collect and preserve', href: '/evidence-collection-center', cta: 'Open collection center',
    body: 'Use the intake and documents you already trust. Records keep their origin and custody; collection status is not an assessment decision.' },
  { n: '04', icon: Lock, title: 'Enforce with the AI Governor', href: '/ai-governor', cta: 'Open AI Governor',
    body: 'Apply policy-authored engineering bounds and exact-payload authority to Governor-managed deterministic actions. Evidence authenticity and independent acceptance remain separate checks.' },
  { n: '05', icon: Radio, title: 'Cybersecurity sources', href: '/collect', cta: 'View source feeds',
    body: 'Inspect inbound feeds that can support collection, such as vulnerability catalogs and tool exports, with their source stated.' },
];

const LIFECYCLE = [
  ['Collected', 'Captured from a stated source'],
  ['Suggested', 'Mapped to a control, not yet reviewed'],
  ['Reviewed', 'Accepted or rejected by a named person'],
  ['Packaged', 'Exported with its provenance for assessors'],
];

export default function Home() {
  return (
    <div className="min-h-[100dvh] pt-16">
      <section className="evidence-masthead relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 grid-pattern opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/60 to-background" />
        <motion.div initial="hidden" animate="visible" variants={stagger}
          className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-24 sm:pt-28 sm:pb-32">
          <motion.p variants={rise} className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary mb-6">
            <Shield className="w-4 h-4" /> Jacob Evidence · Published by Guardian Posse®
          </motion.p>
          <motion.h1 variants={rise} className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.02] max-w-4xl">
            CMMC and FedRAMP evidence, with its{' '}
            <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>provenance</span> intact.
          </motion.h1>
          <motion.p variants={rise} className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl leading-relaxed">
            Understand what to collect for a CMMC or FedRAMP review—without losing the records and technical tools you already trust.
          </motion.p>
          <motion.div variants={rise} className="mt-10 flex flex-col sm:flex-row gap-3">
            <Link href="/jacob" data-testid="link-hero-collection"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-primary text-primary-foreground rounded font-semibold hover:bg-primary/90 transition-all">
              Ask Jacob for a guide <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/dashboard" data-testid="link-hero-projects"
              className="inline-flex items-center justify-center px-7 py-3.5 bg-secondary border border-border rounded font-semibold hover:bg-sidebar-accent transition-colors">
              Open your workspace
            </Link>
            <Link href="/evidence-collection-center" data-testid="link-hero-review"
              className="inline-flex items-center justify-center px-7 py-3.5 bg-secondary border border-border rounded font-semibold hover:bg-sidebar-accent transition-colors">
              Keep collecting
            </Link>
          </motion.div>
          <motion.p variants={rise} className="mt-8 text-xs text-muted-foreground/80 font-mono max-w-2xl">
            CMMC evidence collection supports evidence-backed self-assessment. It is not certification.
          </motion.p>
        </motion.div>
      </section>

      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">A clearer path through evidence</h2>
          <p className="text-muted-foreground mb-10 max-w-xl">Jacob explains what an assessor may examine, interview about, and test. Your organization’s records remain in the existing, access-controlled tools.</p>
          <div className="divide-y divide-border/60 border-y border-border/60">
            {WORKFLOWS.map((w, i) => {
              const Icon = w.icon;
              return (
                <motion.div key={w.n} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: i * 0.05 }}>
                  <Link href={w.href} data-testid={`link-workflow-${w.n}`}
                    className="group grid sm:grid-cols-[4rem_1fr_auto] gap-x-6 gap-y-2 items-start py-7 px-1 hover:bg-muted/20 transition-colors">
                    <span className="font-mono text-sm text-primary pt-1">{w.n}</span>
                    <div>
                      <h3 className="flex items-center gap-2 text-xl font-semibold"><Icon className="w-5 h-5 text-primary" />{w.title}</h3>
                      <p className="mt-2 text-muted-foreground leading-relaxed max-w-2xl">{w.body}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm text-primary font-mono sm:pt-1">
                      {w.cta} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-card/30 border-y border-border/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight mb-8"><FileSearch className="w-6 h-6 text-primary" />How a record is treated</h2>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-border/60 border border-border/60 rounded-lg overflow-hidden">
            {LIFECYCLE.map(([t, d], i) => (
              <li key={t} className="bg-background p-6">
                <span className="font-mono text-xs text-muted-foreground">Step {i + 1}</span>
                <p className="text-lg font-semibold mt-1">{t}</p>
                <p className="text-sm text-muted-foreground mt-1">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-2 gap-10">
          <div>
            <h2 className="text-2xl font-bold tracking-tight mb-3">Access boundary</h2>
            <p className="text-muted-foreground leading-relaxed">
              This page is public and shows no tenant data. Collection records, connections and review actions require a signed-in account, and
               each protected workflow enforces its own scope and approval checks. Sign-in alone does not grant execution authority.
            </p>
          </div>
          <div className="text-sm text-muted-foreground leading-relaxed space-y-3">
            <p>Evidence records support assessment preparation and do not constitute certification, an authorization decision, or legal advice.</p>
            <p>
              Start with the public, source-based{' '}
              <Link href="/jacob" className="text-primary underline underline-offset-2" data-testid="link-jacob-guide">Jacob evidence guide</Link>.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
