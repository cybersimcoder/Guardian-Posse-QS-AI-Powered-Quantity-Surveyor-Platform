import { motion } from 'framer-motion';
import { VERTICALS } from '@/lib/verticals';
import { useActiveVertical } from '@/hooks/use-active-vertical';

const VERTICAL_ICONS: Record<string, string> = {
  defense_maritime: '⚓',
  drone_uas:        '🛸',
  logistics_iot:    '📦',
  legal_infra:      '⚖️',
  optical_lab:      '🔬',
  space_rtos:       '🛰️',
  nuclear_ops:      '☢️',
  automotive_adas:  '🚗',
  subsea_rov:       '🌊',
  vr_synthetic:     '🥽',
  recruiting_hr:    '🎯',
};

export function Markets() {
  const { setVertical, verticalId } = useActiveVertical();

  const cards = VERTICALS.filter(v => v.id !== 'grid');

  return (
    <section className="py-12 bg-background border-t border-border" id="markets">
      <div className="container mx-auto px-6 max-w-7xl">
        <div className="mb-10">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Industries We Serve</div>
          <h2 className="text-3xl md:text-4xl font-bold mb-3">
            Nucleus Compression, Verified, Receipted —<br className="hidden md:block" /> Across Every Operational Edge
          </h2>
          <p className="text-muted-foreground max-w-2xl">
            The same PCM codec pipeline and VeriGate integrity gate, tuned to each industry's telemetry, transport, and operational reality.
            Pick a vertical — the ROI calculator, use cases, and deployment stack adapt in place.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cards.map((v, i) => {
            const isActive = v.id === verticalId;
            const icon = VERTICAL_ICONS[v.id] ?? '⚡';
            const topIndustries = v.industries.slice(0, 2);
            const extraCount = v.industries.length - 2;
            const topStats = v.industrySnapshot.slice(0, 2);

            return (
              <motion.div
                key={v.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                viewport={{ once: true }}
                className={`group relative flex flex-col rounded-xl border transition-all duration-200 overflow-hidden ${
                  isActive
                    ? 'border-primary/60 bg-primary/5 shadow-md shadow-primary/10'
                    : 'border-border bg-card hover:border-primary/30 hover:shadow-sm'
                }`}
                data-testid={`market-card-${v.id}`}
              >
                <div className="p-4 flex flex-col flex-1 gap-3">
                  {/* Header */}
                  <div className="flex items-start gap-2">
                    <span className="text-xl leading-none mt-0.5 shrink-0">{icon}</span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold leading-snug truncate">{v.shortName}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 line-clamp-2">{v.accent}</p>
                    </div>
                  </div>

                  {/* Industry tags */}
                  <div className="flex flex-wrap gap-1.5">
                    {topIndustries.map(label => (
                      <span
                        key={label}
                        className="inline-flex items-center px-2 py-0.5 rounded text-[13px] bg-background border border-border text-muted-foreground leading-tight"
                      >
                        {label}
                      </span>
                    ))}
                    {extraCount > 0 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[13px] bg-background border border-border text-muted-foreground/60 leading-tight">
                        +{extraCount}
                      </span>
                    )}
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-2">
                    {topStats.map(s => (
                      <div key={s.label} className="rounded-md border border-border bg-background/60 px-2.5 py-2">
                        <div className="text-sm font-mono text-primary leading-tight truncate">{s.value}</div>
                        <div className="text-[13px] text-muted-foreground uppercase tracking-wide mt-0.5 leading-tight line-clamp-2">{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer CTA */}
                <div className="px-4 pb-3 pt-1 border-t border-border/50 mt-auto">
                  <button
                    onClick={() => {
                      setVertical(v.id);
                      setTimeout(() => {
                        document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
                      }, 60);
                    }}
                    className="text-[13px] font-mono uppercase tracking-wider text-primary hover:text-primary/80 transition-colors"
                    data-testid={`market-activate-${v.id}`}
                  >
                    → See the {v.shortName} model
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
