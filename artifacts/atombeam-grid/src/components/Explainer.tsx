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
            <p className="text-muted-foreground text-lg mb-6 leading-relaxed">
              AtomBeam's USPTO-issued Machine Learning approach pre-trains a <em className="text-foreground/90 not-italic font-medium">codebook</em> on your
              specific payload structures. At runtime the encoder replaces 64 / 128 / 200-bit
              <em className="text-foreground/90 not-italic font-medium"> sourceblocks</em> with 3 – 10-bit <em className="text-foreground/90 not-italic font-medium">codewords</em>;
              the decoder restores them by reverse lookup.
            </p>
            <p className="text-muted-foreground text-sm mb-8 leading-relaxed font-mono">
              Never-seen payloads are handled by a mismatch-probability fallback covered by
              <a href="https://patents.google.com/patent/US11687241B2/en" target="_blank" rel="noreferrer" className="text-primary hover:underline ml-1">US&nbsp;11,687,241&nbsp;B2</a> —
              so the wire format never falls back to "raw bytes" silently.
            </p>

            <div className="space-y-6 mt-12">
              {[
                { icon: Cpu, title: "Silicon IP or Software", desc: "Runs in ~1 ms on low-end microcontrollers; embeddable directly in SoC (silicon IP licensed for new designs)." },
                { icon: Zap, title: "Stateless Per-Packet Execution", desc: "No cross-packet state — a dropped packet does not corrupt subsequent decodes. No session handshake." },
                { icon: Network, title: "Bit-Exact Reconstruction", desc: "Lossless by default. Mismatch codewords (US 11,687,241 B2) cover anything the codebook hasn't seen before." },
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
