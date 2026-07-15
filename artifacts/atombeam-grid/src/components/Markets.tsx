import { motion } from 'framer-motion';
import { VERTICALS } from '@/lib/verticals';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function Markets() {
  const { setVertical, verticalId } = useActiveVertical();

  return (
    <section className="py-12 bg-background border-t border-border" id="markets">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-12">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Industries We Serve</div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Nucleus Compression, Verified, Receipted —<br className="hidden md:block" /> Across Every Operational Edge</h2>
          <p className="text-muted-foreground text-lg max-w-3xl">
            The same PCM codec pipeline and VeriGate integrity gate, tuned to each industry's telemetry, transport, and operational reality.
            Pick a vertical — the ROI calculator, use cases, and deployment stack adapt in place.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {VERTICALS.filter(v => v.id !== 'grid').map((v, i) => {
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
                <h3 className="text-2xl font-bold mb-2">{v.fullName}</h3>
                <p className="text-muted-foreground text-sm mb-6 leading-relaxed">{v.accent}</p>

                <div className="mb-6">
                  <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Where We Plug In</div>
                  <ul className="flex flex-wrap gap-2">
                    {v.industries.map(label => (
                      <li
                        key={label}
                        className="inline-flex items-center px-3 py-1.5 rounded-md text-xs bg-background border border-border text-foreground"
                      >
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mb-6 grid grid-cols-3 gap-3">
                  {v.industrySnapshot.map((s) => (
                    <div key={s.label} className="rounded-md border border-border bg-background/60 p-3">
                      <div className="text-lg font-mono text-primary leading-tight">{s.value}</div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider mt-1 leading-tight">{s.label}</div>
                      {s.note && <div className="text-xs text-muted-foreground/88 mt-1 italic">{s.note}</div>}
                    </div>
                  ))}
                </div>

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
                  → See the {v.shortName} model
                </button>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
