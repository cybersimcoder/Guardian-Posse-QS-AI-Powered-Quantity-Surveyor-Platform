import { motion } from 'framer-motion';
import { VERTICALS, type Account, type BenchmarkStatus } from '@/lib/verticals';
import { useActiveVertical } from '@/hooks/use-active-vertical';
import { ShieldCheck, Clock, AlertTriangle } from 'lucide-react';

function exclusivityLabel(x: string): string {
  if (x === 'requested') return 'Exclusivity Requested';
  if (x === 'milestone-gated') return 'Milestone-Gated Exclusivity';
  return 'Open Market';
}

function benchmarkLabel(b: BenchmarkStatus): { label: string; icon: typeof Clock; tone: string } {
  if (b === 'reference-deployment') return { label: 'Reference Deployment', icon: ShieldCheck, tone: 'text-primary border-primary/40 bg-primary/10' };
  if (b === 'pilot-in-progress') return { label: 'Pilot In Progress', icon: Clock, tone: 'text-amber-300 border-amber-400/40 bg-amber-400/10' };
  return { label: 'Benchmark Pending Validation', icon: AlertTriangle, tone: 'text-amber-300 border-amber-400/40 bg-amber-400/10' };
}

function statusDot(status: Account['status']) {
  if (status === 'protected') return 'bg-primary';
  if (status === 'pursuing') return 'bg-sky-400';
  return 'bg-amber-400';
}

function statusLabel(status: Account['status']) {
  if (status === 'protected') return 'Protected';
  if (status === 'pursuing') return 'Pursuing';
  return 'Gated';
}

export function Markets() {
  const { setVertical, verticalId } = useActiveVertical();

  return (
    <section className="py-24 bg-background border-t border-border" id="markets">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-12">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Strategic Markets</div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Named-Account Coverage</h2>
          <p className="text-muted-foreground text-lg max-w-3xl">
            Energration carries the customer relationships, deployment tooling, and operational integration for the named accounts below.
            Each vertical operates under a market-rider with milestone-gated exclusivity and a one-year post-term tail.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {VERTICALS.filter(v => v.id !== 'grid').map((v, i) => {
            const bench = benchmarkLabel(v.benchmark);
            const BenchIcon = bench.icon;
            const isActive = v.id === verticalId;
            return (
              <motion.div
                key={v.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                viewport={{ once: true }}
                className={`p-8 rounded-xl border transition-colors ${
                  isActive ? 'border-primary/60 bg-primary/5' : 'border-border bg-card hover:border-primary/30'
                }`}
                data-testid={`market-card-${v.id}`}
              >
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">{exclusivityLabel(v.exclusivity)}</div>
                    <h3 className="text-2xl font-bold">{v.fullName}</h3>
                  </div>
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider border ${bench.tone}`}>
                    <BenchIcon className="w-3 h-3" />
                    {bench.label}
                  </div>
                </div>

                <p className="text-muted-foreground text-sm mb-6 leading-relaxed">{v.accent}</p>

                <div className="mb-6">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Named Accounts</div>
                  <ul className="flex flex-wrap gap-2">
                    {v.accounts.map(a => (
                      <li
                        key={a.name}
                        title={a.note}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs bg-background border border-border"
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDot(a.status)}`} />
                        <span className="text-foreground">{a.name}</span>
                        <span className="text-muted-foreground font-mono text-[10px] uppercase tracking-wider">{statusLabel(a.status)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {v.cautions && v.cautions.length > 0 && (
                  <div className="mb-6 rounded-md border border-amber-400/30 bg-amber-400/5 p-3">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300 mb-2 flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3" /> Positioning Boundaries
                    </div>
                    <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                      {v.cautions.map((c, idx) => <li key={idx}>{c}</li>)}
                    </ul>
                  </div>
                )}

                <button
                  onClick={() => {
                    setVertical(v.id);
                    setTimeout(() => {
                      document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
                    }, 60);
                  }}
                  className="text-xs font-mono uppercase tracking-wider text-primary hover:text-primary/80 transition-colors"
                  data-testid={`market-activate-${v.id}`}
                >
                  → Activate {v.shortName} model
                </button>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-10 text-xs text-muted-foreground font-mono">
          <span className="inline-flex items-center gap-2 mr-4"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Protected</span>
          <span className="inline-flex items-center gap-2 mr-4"><span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Pursuing</span>
          <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Gated</span>
        </div>
      </div>
    </section>
  );
}
