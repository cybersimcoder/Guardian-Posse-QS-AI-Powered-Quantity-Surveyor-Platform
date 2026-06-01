import { motion } from 'framer-motion';
import { Satellite, Radio, ArrowUpRight } from 'lucide-react';

export function SDAProof() {
  return (
    <section className="py-24 bg-background border-t border-border relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 blur-[140px] rounded-full pointer-events-none" />

      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
              <Satellite className="w-4 h-4" /> Defense Validation · Space Development Agency
            </div>
            <h2 className="text-3xl md:text-5xl font-bold mb-6 leading-[1.05]">
              Link 16 reduced<br/>
              <span className="text-gradient-volt italic font-serif">86 – 89%.</span>
            </h2>
            <p className="text-muted-foreground text-lg mb-6 leading-relaxed">
              The U.S. Space Development Agency expanded its AtomBeam contract after the
              compaction layer reduced Link 16 satellite-tactical data streams by 86&nbsp;–&nbsp;89%
              — multiplying effective bandwidth by seven to nine times over the same RF link.
              Link 16 is one of nine SDA test scenarios; across all nine, AtomBeam reports
              68.6&nbsp;–&nbsp;92.1% reduction (3.2&nbsp;–&nbsp;12.6× bandwidth).
            </p>
            <p className="text-muted-foreground leading-relaxed mb-8">
              The defense-grade payload profile (tight latency budget, lossless reconstruction,
              constrained edge hardware) is structurally the same problem profile as smart-grid
              SCADA, AMI, and DER telemetry. The same compaction architecture that survived
              SDA's evaluation runs unchanged on a utility headend.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <a
                href="#calculator"
                className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
              >
                Model the grid equivalent <ArrowUpRight className="w-4 h-4" />
              </a>
              <span className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
                Source: SDA contract expansion announcement, 2024
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="border border-border bg-card/40 rounded-xl p-6 md:p-8 backdrop-blur-sm">
              <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-5 flex items-center gap-2">
                <Radio className="w-3.5 h-3.5" /> Link-16 Throughput · Before / After Neurpac
              </div>

              {[
                { label: 'Original payload', pct: 100, tone: 'muted' as const, note: 'Raw Link-16 message stream' },
                { label: 'After AtomBeam compaction', pct: 12.5, tone: 'primary' as const, note: '≈ 87.5% reduction · 8× effective bandwidth' },
              ].map((row) => (
                <div key={row.label} className="mb-6 last:mb-0">
                  <div className="flex items-baseline justify-between mb-2">
                    <div className={`text-sm ${row.tone === 'primary' ? 'text-primary font-bold' : 'text-foreground'}`}>
                      {row.label}
                    </div>
                    <div className={`font-mono text-sm ${row.tone === 'primary' ? 'text-primary' : 'text-muted-foreground'}`}>
                      {row.pct}%
                    </div>
                  </div>
                  <div className="h-3 w-full rounded bg-muted overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${row.pct}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 1.2, ease: 'easeOut' }}
                      className={
                        row.tone === 'primary'
                          ? 'h-full bg-primary shadow-[0_0_18px_rgba(212,255,0,0.55)]'
                          : 'h-full bg-muted-foreground/40'
                      }
                    />
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground mt-2">{row.note}</div>
                </div>
              ))}

              <div className="mt-6 pt-6 border-t border-border/60 grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="font-mono text-2xl text-primary font-bold">7 – 9×</div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">Link 16 multiplier</div>
                </div>
                <div>
                  <div className="font-mono text-2xl text-primary font-bold">Lossless</div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">Bit-exact reconstruction</div>
                </div>
                <div>
                  <div className="font-mono text-2xl text-primary font-bold">Expanded</div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-1">SDA contract follow-on</div>
                </div>
              </div>
            </div>

            <p className="mt-4 text-[11px] font-mono text-muted-foreground leading-relaxed">
              Link-16 figures are AtomBeam-disclosed range. Grid-vertical performance is benchmarked
              per payload profile during the Energration pilot — see ROI calculator for your own
              meter / IED / SCADA payload size.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
