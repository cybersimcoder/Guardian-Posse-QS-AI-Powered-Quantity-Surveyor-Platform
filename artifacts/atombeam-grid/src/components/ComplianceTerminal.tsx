import { useState } from 'react';
import { Link } from 'wouter';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Terminal, ArrowUpRight, ShieldCheck, Lock } from 'lucide-react';
import {
  COMPLIANCE_MAP,
  getSector,
  RELEVANCE_META,
  type Relevance,
} from '@/data/complianceMap';
import { sectorRungFromRelevance } from '@/data/readiness';
import { RungBadge } from '@/components/RungBadge';

const ORDER: Relevance[] = ['evidenced', 'governs', 'gated'];

export function ComplianceTerminal() {
  const reduce = useReducedMotion();
  const [sectorId, setSectorId] = useState(COMPLIANCE_MAP[0].id);
  const sector = getSector(sectorId);

  return (
    <section
      id="ask-kojie"
      className="py-24 bg-background border-t border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 bg-grid opacity-10" />
      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        <div className="text-center mb-12">
          <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
            Ask Kojie about compliance · deterministic
          </span>
          <h2 className="text-3xl md:text-5xl font-bold mt-6 mb-5">
            Which standards govern your sector?
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto leading-relaxed">
            A fixed map — <strong className="text-foreground">no AI, no guesswork</strong>. Pick a
            sector and Kojie surfaces the standards that commonly govern it, bridged from the{' '}
            <a
              href="/talent-scout/"
              className="text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
              data-testid="link-talent-scout-root"
            >
              Talent Scout
            </a>{' '}
            compliance ontology — and where AtomBeam&rsquo;s posture honestly sits.
          </p>
        </div>

        {/* Terminal shell */}
        <div className="border border-border bg-card rounded-xl overflow-hidden shadow-[0_0_40px_-18px_rgba(212,255,0,0.3)]">
          {/* Title bar */}
          <div className="flex items-center gap-3 border-b border-border bg-background/60 px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-500/60" />
              <span className="w-3 h-3 rounded-full bg-amber-500/60" />
              <span className="w-3 h-3 rounded-full bg-primary/60" />
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
              <Terminal className="w-3.5 h-3.5" />
              kojie@compliance — ask
            </div>
          </div>

          <div className="p-5 md:p-7 font-mono">
            {/* Sector selector */}
            <div className="text-xs text-muted-foreground mb-3">
              <span className="text-primary">kojie@compliance</span>:<span className="text-sky-300">~</span>${' '}
              ask --sector
            </div>
            <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Select a sector">
              {COMPLIANCE_MAP.map((s) => {
                const active = s.id === sectorId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSectorId(s.id)}
                    data-testid={`sector-${s.id}`}
                    className={`rounded border px-3 py-1.5 text-xs uppercase tracking-wide transition-all ${
                      active
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : 'border-border bg-background/40 text-muted-foreground hover:border-primary/30 hover:text-foreground'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            {/* Echoed command + result */}
            <div className="text-xs text-muted-foreground mb-4 break-words">
              <span className="text-primary">kojie@compliance</span>:<span className="text-sky-300">~</span>${' '}
              <span className="text-foreground">
                ask --sector {sectorId} --standards
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={sectorId}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
              >
                {/* Sector blurb + caution */}
                <p className="text-sm text-muted-foreground leading-relaxed mb-2">
                  <span className="text-primary">→</span> {sector.blurb}
                </p>
                <p className="text-xs leading-relaxed text-amber-200/90 border-l-2 border-amber-500/50 bg-amber-500/5 pl-3 py-2 mb-6">
                  {sector.caution}
                </p>

                {/* Standards list */}
                <div className="space-y-3">
                  {sector.standards.map((std) => {
                    const meta = RELEVANCE_META[std.relevance];
                    const rung = sectorRungFromRelevance(std.relevance);
                    return (
                      <div
                        key={std.id}
                        data-testid={`standard-${std.id}`}
                        className="border border-border bg-background/40 rounded-lg p-4 hover:border-primary/30 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="min-w-0">
                            <div className="font-bold text-foreground text-sm leading-tight">
                              {std.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {std.citation}
                            </div>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-widest ${meta.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                            {meta.label}
                          </span>
                        </div>
                        <div className="mb-2">
                          <RungBadge rung={rung} />
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed mb-1.5">
                          <span className="text-foreground/70">Governs:</span> {std.scope}
                        </p>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          <span className="text-foreground/70">AtomBeam:</span> {std.posture}
                        </p>
                        {std.bridge && (
                          <a
                            href={std.bridge.href}
                            data-testid={`bridge-${std.id}`}
                            className="inline-flex items-center gap-1 mt-3 text-[11px] uppercase tracking-wide text-primary hover:underline decoration-primary/40 underline-offset-4"
                          >
                            {std.bridge.label}
                            <ArrowUpRight className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Product-level evidence bridge (explicitly NOT a standard) */}
                {sector.evidence && (
                  <div
                    data-testid="sector-evidence"
                    className="mt-3 border border-primary/30 bg-primary/[0.04] rounded-lg p-4"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-[10px] uppercase tracking-widest text-primary">
                        Evidence bridge · not a standard
                      </span>
                    </div>
                    <div className="font-bold text-foreground text-sm leading-tight">
                      {sector.evidence.label}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-1.5">
                      {sector.evidence.detail}
                    </p>
                    <a
                      href={sector.evidence.bridge.href}
                      data-testid="bridge-evidence"
                      className="inline-flex items-center gap-1 mt-3 text-[11px] uppercase tracking-wide text-primary hover:underline decoration-primary/40 underline-offset-4"
                    >
                      {sector.evidence.bridge.label}
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Legend */}
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[10px] uppercase tracking-widest text-muted-foreground border-t border-border pt-4">
              {ORDER.map((r) => (
                <span key={r} className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${RELEVANCE_META[r].dot}`} />
                  {RELEVANCE_META[r].label}
                </span>
              ))}
            </div>
            <div className="mt-3 text-[10px] uppercase tracking-widest text-muted-foreground/80">
              Readiness ladder · evidenced → L2 · governs → L1 · gated → L0
            </div>
          </div>
        </div>

        {/* Honesty footer */}
        <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed mt-8 max-w-3xl flex items-start gap-2">
          <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-muted-foreground/60" />
          <span>
            This terminal is a <strong className="text-foreground/80">fixed lookup</strong>, not an
            AI answer and not a legal opinion. <strong className="text-foreground/80">Governs this
            sector</strong> means the standard applies to your system — compaction is one component
            inside it. <strong className="text-foreground/80">AtomBeam posture evidences</strong>{' '}
            means a self-assessed map or a built mechanism supplies supporting evidence, never a
            certification. <strong className="text-foreground/80">Separate validation required</strong>{' '}
            marks flight-critical, RTOS-certified, FIPS, or safety claims AtomBeam does not make
            without written validation per deployment.
          </span>
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-4">
          <Link
            href="/cmmc"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            <ShieldCheck className="w-4 h-4" /> CMMC readiness map
          </Link>
          <Link
            href="/readiness"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
            data-testid="link-readiness-terminal"
          >
            <ShieldCheck className="w-4 h-4" /> Readiness dashboard
          </Link>
          <a
            href="/talent-scout/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
          >
            Explore the Talent Scout ontology <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
