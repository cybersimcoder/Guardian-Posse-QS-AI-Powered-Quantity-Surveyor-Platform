import { motion } from 'framer-motion';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function UseCases() {
  const { vertical } = useActiveVertical();

  return (
    <section className="py-24 bg-card border-t border-border relative overflow-hidden" id="usecases">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />

      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <div className="mb-16">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">{vertical.shortName}</div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">{vertical.useCasesTitle}</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">{vertical.useCasesSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {vertical.useCases.map((uc, i) => (
            <motion.div
              key={`${vertical.id}-${i}`}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              viewport={{ once: true }}
              className="bg-background border border-border p-8 rounded-xl hover:border-primary/50 transition-colors group"
              data-testid={`usecase-${vertical.id}-${i}`}
            >
              <div className="flex justify-between items-start mb-6">
                <h3 className="text-xl font-bold">{uc.title}</h3>
                <div className="text-right">
                  <div className="text-2xl font-mono text-primary font-bold">{uc.metric}</div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">{uc.label}</div>
                </div>
              </div>
              <p className="text-muted-foreground leading-relaxed">{uc.desc}</p>
            </motion.div>
          ))}
        </div>

        {vertical.benchmark === 'pending-validation' && (
          <div className="mt-10 rounded-md border border-amber-400/30 bg-amber-400/5 p-4 text-xs text-amber-200/80 font-mono">
            All reduction figures for {vertical.shortName} are mathematical estimates from payload profiles. No ROI, power, or operational-performance claims are made without benchmark validation per deployment.
          </div>
        )}
      </div>
    </section>
  );
}
