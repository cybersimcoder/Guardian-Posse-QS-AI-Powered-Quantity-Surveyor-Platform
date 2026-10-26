import { motion } from 'framer-motion';
import { Layers } from 'lucide-react';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function DeploymentStack() {
  const { vertical } = useActiveVertical();

  return (
    <section className="py-12 bg-card border-t border-border" id="deployment-stack">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-12">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
            <Layers className="w-3 h-3" /> Deployment Stack · {vertical.shortName}
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">How We Deploy</h2>
          <p className="text-muted-foreground text-lg max-w-3xl">
            Four layers from edge to operations. The compression layer stays consistent across verticals;
            integration and orchestration adapt to your environment.
          </p>
        </div>

        <div className="relative">
          <div className="absolute left-6 top-2 bottom-2 w-px bg-border md:hidden" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {vertical.deploymentStack.map((layer, i) => (
              <motion.div
                key={`${vertical.id}-${i}`}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                viewport={{ once: true }}
                className="relative md:p-6 p-6 pl-12 md:pl-6 rounded-xl border border-border bg-background hover:border-primary/40 transition-colors"
                data-testid={`stack-layer-${vertical.id}-${i}`}
              >
                <div className="absolute md:static left-2 top-5 w-8 h-8 rounded-full bg-primary/10 border border-primary/40 text-primary font-mono text-sm flex items-center justify-center mb-4">
                  {i + 1}
                </div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">Layer {i + 1}</div>
                <h3 className="text-lg font-bold mb-2">{layer.layer}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{layer.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="mt-10 rounded-md border border-border bg-background/50 p-4 text-xs text-muted-foreground font-mono">
          Transport surface for {vertical.shortName}: <span className="text-foreground">{vertical.transportProtocols}</span>. Existing protocols remain untouched.
        </div>
      </div>
    </section>
  );
}
