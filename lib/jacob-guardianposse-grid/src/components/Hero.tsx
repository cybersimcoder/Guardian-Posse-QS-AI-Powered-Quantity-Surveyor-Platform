import { Link } from 'wouter';
import { ProjectIntakeLink } from '@/components/ProjectIntakeLink';
import { ArrowRight } from 'lucide-react';
import { LOCAL_HUB_MODE } from '@/lib/api';

const FLOW = [
  { step: '01', label: 'Install', note: 'Operator-approved, step by step' },
  { step: '02', label: 'Enroll', note: 'Add each Pi from the fleet view' },
  { step: '03', label: 'Observe', note: 'Signed telemetry as reported' },
  { step: '04', label: 'Verify', note: 'Check receipts and properties yourself' },
];

export function Hero() {
  return (
    <section data-testid="grid-hero" className="gp-qs-brand gw-stage relative border-b border-[var(--gp-nuclear-rule)]">
      <div className="mx-auto max-w-[76rem] px-5 sm:px-8 pt-12 md:pt-16 pb-12">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-end">
          <div className="min-w-0">
            <p className="gw-eyebrow mb-4" data-testid="text-hero-mode">
              {LOCAL_HUB_MODE ? 'Local Hub · this deployment' : 'Guardian Posse · Grid'}
            </p>
            <h1 className="gw-display text-[2.4rem] sm:text-[3.2rem] leading-[1.04] text-foreground">
              Install, run and evidence your<br className="hidden sm:block" />{' '}
              <span className="text-[hsl(var(--gp-forest-gold))] italic">critical-infrastructure fleet.</span>
            </h1>
            <p className="mt-5 max-w-[38rem] text-[0.95rem] leading-relaxed text-muted-foreground">
              Grid is where operators prepare installs, enroll Pi nodes, read the telemetry those nodes have signed,
              and assemble governance evidence for reviewers. What you see here is what your deployment recorded.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/pi-fleet" className="gw-btn gw-btn-gold" data-testid="link-hero-fleet">
                Open Pi Fleet <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/installer-pi" className="gw-btn gw-btn-line" data-testid="link-hero-installer">Pi setup guidance</Link>
              <Link href="/receipts" className="gw-btn gw-btn-line" data-testid="link-hero-receipts">Receipt ledger</Link>
              <ProjectIntakeLink />
            </div>
          </div>

          <ol className="gw-panel divide-y divide-[hsl(var(--gp-forest-border)/0.7)]" aria-label="Operator workflow">
            {FLOW.map(f => (
              <li key={f.step} className="flex items-baseline gap-4 px-5 py-3.5">
                <span className="font-mono text-[0.75rem] text-[hsl(var(--gp-forest-gold))]">{f.step}</span>
                <span className="font-semibold text-[0.9rem] w-20 shrink-0">{f.label}</span>
                <span className="text-[0.8rem] text-muted-foreground">{f.note}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
