import { motion } from 'framer-motion';
import { Cpu, Network, Zap } from 'lucide-react';

export function Explainer() {
  return (
    <section className="py-24 bg-background" id="how-it-works">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          
          <div>
            <h2 className="text-3xl md:text-5xl font-bold mb-6">Not Compression.<br />Compaction.</h2>
            <p className="text-muted-foreground text-lg mb-6 leading-relaxed">
              Standard compression algorithms (gzip, zlib) require large data blocks to find redundancies, making them useless for the small, frequent payloads of IoT and smart grid telemetry.
            </p>
            <p className="text-muted-foreground text-lg mb-8 leading-relaxed">
              AtomBeam's patented Machine Learning approach pre-trains a codebook on your specific data structures. At runtime, the chip simply recognizes patterns and transmits micro-codewords instead of raw data.
            </p>

            <div className="space-y-6 mt-12">
              {[
                { icon: Cpu, title: "Silicon IP or Software", desc: "Runs in ~1ms on low-end microcontrollers or directly via SoC." },
                { icon: Zap, title: "Stateless Execution", desc: "No complex handshake or session overhead required." },
                { icon: Network, title: "Lossless Pattern Matching", desc: "Reconstructs the exact original payload with zero degradation." }
              ].map((feature, i) => (
                <div key={i} className="flex gap-4">
                  <div className="shrink-0 mt-1">
                    <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <feature.icon className="w-5 h-5 text-primary" />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground mb-1">{feature.title}</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed">{feature.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative border border-border bg-card rounded-xl p-8 overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[100px] pointer-events-none" />
            
            <div className="space-y-8 relative z-10">
              <div>
                <div className="text-xs font-mono text-muted-foreground mb-2 uppercase tracking-widest">Traditional Transmission</div>
                <div className="flex flex-wrap gap-1 opacity-50">
                  {Array.from({ length: 48 }).map((_, i) => (
                    <div key={i} className="w-4 h-4 bg-muted-foreground/30 rounded-sm" />
                  ))}
                </div>
                <div className="text-[10px] font-mono mt-2 text-right">100% Bandwidth</div>
              </div>

              <div className="h-px bg-border/50 w-full" />

              <div>
                <div className="text-xs font-mono text-primary mb-2 uppercase tracking-widest flex justify-between">
                  <span>AtomBeam Compaction</span>
                  <span>~75% Reduction</span>
                </div>
                <div className="flex gap-4 items-center">
                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <motion.div 
                        key={i} 
                        initial={{ scale: 0.8, opacity: 0 }}
                        whileInView={{ scale: 1, opacity: 1 }}
                        transition={{ delay: i * 0.05 }}
                        viewport={{ once: true }}
                        className="w-4 h-4 bg-primary rounded-sm shadow-[0_0_8px_rgba(212,255,0,0.4)]" 
                      />
                    ))}
                  </div>
                  <div className="text-xs font-mono text-muted-foreground">
                    Codewords only
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
