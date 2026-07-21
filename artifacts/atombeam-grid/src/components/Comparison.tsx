import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';

const COMPARISON = [
  {
    feature: "Works on tiny payloads (<512 B)",
    gzip: { value: "Ineffective", detail: "Overhead-bound" },
    zstd: { value: "Marginal", detail: "Still needs block size" },
    atombeam: { value: "Designed for it", detail: "Works on single bytes", isBest: true }
  },
  {
    feature: "Latency on a low-end MCU",
    gzip: { value: "10s of ms", detail: "High CPU cost" },
    zstd: { value: "Variable", detail: "Depends on window" },
    atombeam: { value: "~1 ms", detail: "Lightweight encode/decode", isBest: true }
  },
  {
    feature: "Stateful between packets",
    gzip: { value: "Yes", detail: "Dictionary build-up" },
    zstd: { value: "Yes", detail: "Shared dictionary" },
    atombeam: { value: "Stateless", detail: "Pre-trained codebook", isBest: true }
  },
  {
    feature: "Ciphertext-like output",
    gzip: { value: "No", detail: "Easily decompressed" },
    zstd: { value: "No", detail: "Easily decompressed" },
    atombeam: { value: "Yes", detail: "Obfuscated by default", isBest: true }
  },
  {
    feature: "Hardware footprint",
    gzip: { value: "Software only", detail: "Uses general CPU" },
    zstd: { value: "Software only", detail: "Uses general CPU" },
    atombeam: { value: "Silicon IP available", detail: "Embed directly in SoC", isBest: true }
  }
];

export function Comparison() {
  return (
    <section className="py-12 bg-card border-t border-border">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="mb-16">
          <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
            Technical Comparison
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Why not just use gzip?</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Standard compression falls apart on IoT edge devices. Nucleus GQC compression thrives exactly where traditional algorithms fail.
          </p>
        </div>

        <div className="overflow-x-auto pb-4">
          <div className="min-w-[800px] grid grid-cols-12 gap-4">
            <div className="col-span-3 pb-4"></div>
            <div className="col-span-3 text-center pb-4 border-b border-border/50 text-muted-foreground font-mono uppercase tracking-widest text-sm">gzip</div>
            <div className="col-span-3 text-center pb-4 border-b border-border/50 text-muted-foreground font-mono uppercase tracking-widest text-sm">zstd</div>
            <div className="col-span-3 text-center pb-4 border-b-2 border-primary text-primary font-mono uppercase tracking-widest text-sm font-bold">Guardian Posse</div>
            
            {COMPARISON.map((row, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                viewport={{ once: true }}
                className="col-span-12 grid grid-cols-12 gap-4 py-6 border-b border-border/30 items-center hover:bg-muted/10 transition-colors"
              >
                <div className="col-span-3 font-medium text-foreground">{row.feature}</div>
                
                <div className="col-span-3 text-center flex flex-col items-center justify-center">
                  <div className="text-sm font-medium opacity-80">{row.gzip.value}</div>
                  <div className="text-xs text-muted-foreground mt-1">{row.gzip.detail}</div>
                </div>
                
                <div className="col-span-3 text-center flex flex-col items-center justify-center">
                  <div className="text-sm font-medium opacity-80">{row.zstd.value}</div>
                  <div className="text-xs text-muted-foreground mt-1">{row.zstd.detail}</div>
                </div>
                
                <div className="col-span-3 text-center flex flex-col items-center justify-center bg-primary/5 rounded-lg py-3 border border-primary/20 relative overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/5 to-transparent translate-x-[-100%] animate-[shimmer_3s_infinite]" />
                  <div className="text-sm font-bold text-primary mb-1">{row.atombeam.value}</div>
                  <div className="text-xs text-primary/92 font-mono">{row.atombeam.detail}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
