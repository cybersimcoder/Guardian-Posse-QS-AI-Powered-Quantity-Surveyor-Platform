import { motion } from 'framer-motion';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function Architecture() {
  const { vertical } = useActiveVertical();

  return (
    <section className="py-12 bg-background border-t border-border overflow-hidden">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-16">
          <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
            Deployment Topology · {vertical.shortName}
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Zero Protocol Changes</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Guardian Posse sits entirely inside the payload. Your existing transport layers remain untouched.
          </p>
        </div>

        <div className="relative p-8 md:p-16 border border-border bg-card/30 rounded-xl backdrop-blur-sm">
          <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-4 md:gap-0">

            <div className="w-full md:w-1/4 flex flex-col items-center">
              <div className="border border-border bg-background p-6 rounded-lg w-full text-center shadow-lg relative">
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Edge Device</div>
                <div className="space-y-2 mb-6 text-sm">
                  {vertical.edgeDevices.map(d => (
                    <div key={d} className="bg-muted p-2 rounded">{d}</div>
                  ))}
                </div>

                <div className="border border-primary bg-primary/10 text-primary p-3 rounded font-bold text-sm relative z-10 shadow-[0_0_15px_rgba(0,229,255,0.15)]">
                  Guardian Posse SDK / Chip
                  <div className="text-xs font-mono opacity-80 mt-1 uppercase font-normal">Compaction Layer</div>
                </div>
              </div>
            </div>

            <div className="w-full md:w-1/4 flex justify-center items-center h-24 md:h-auto my-4 md:my-0 relative">
              <div className="absolute h-px w-full md:w-full bg-border md:top-1/2 left-0 top-1/2 -translate-y-1/2 hidden md:block" />
              <div className="absolute w-px h-full bg-border top-0 left-1/2 -translate-x-1/2 block md:hidden" />

              <div className="bg-background border border-border/50 px-4 py-2 rounded-full relative z-10 text-xs font-mono uppercase tracking-widest text-muted-foreground text-center max-w-[220px]">
                Existing Transport<br/>
                <span className="opacity-50 text-xs normal-case">{vertical.transportProtocols}</span>
              </div>

              <motion.div
                animate={{ x: [0, 100], opacity: [0, 1, 0] }}
                transition={{ repeat: Infinity, duration: 2, ease: 'linear' }}
                className="absolute w-3 h-3 rounded-full bg-primary shadow-[0_0_10px_rgba(0,229,255,0.8)] hidden md:block"
                style={{ top: 'calc(50% - 6px)', left: '10%' }}
              />
            </div>

            <div className="w-full md:w-1/4 flex flex-col items-center">
              <div className="border border-border bg-background p-6 rounded-lg w-full text-center shadow-lg relative">
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Headend / Cloud</div>

                <div className="border border-primary bg-primary/10 text-primary p-3 rounded font-bold text-sm mb-6 relative z-10 shadow-[0_0_15px_rgba(0,229,255,0.15)]">
                  Guardian Posse Library
                  <div className="text-xs font-mono opacity-80 mt-1 uppercase font-normal">Decompaction Layer</div>
                </div>

                <div className="space-y-2 text-sm">
                  {vertical.headend.map(h => (
                    <div key={h} className="bg-muted p-2 rounded">{h}</div>
                  ))}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}
