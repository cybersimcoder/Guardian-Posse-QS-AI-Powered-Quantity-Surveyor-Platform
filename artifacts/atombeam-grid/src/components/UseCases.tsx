import { motion } from 'framer-motion';

const USE_CASES = [
  {
    title: "AMI Smart Metering",
    metric: "6.0x",
    label: "Reduction",
    desc: "Compact the massive daily firehose of 15-minute interval data from millions of residential endpoints. Reclaim backhaul capacity for grid operations."
  },
  {
    title: "DERMS / Inverter Telemetry",
    metric: "4.0x",
    label: "Reduction",
    desc: "High-frequency 5-second polling from distributed solar and storage requires huge bandwidth. Compaction makes real-time DERMS economically viable."
  },
  {
    title: "Substation IEC 61850",
    metric: "8.0x",
    label: "Reduction",
    desc: "MMS and GOOSE messages are highly structured. AtomBeam achieves peak compaction ratios here, ideal for protection and metering links."
  },
  {
    title: "Wide-Area PMUs",
    metric: "60 Hz",
    label: "Delivery",
    desc: "Synchrophasors stream at 60Hz. Even a 3.5x reduction significantly lowers the transport costs and latency of these continuous data streams."
  }
];

export function UseCases() {
  return (
    <section className="py-24 bg-card border-t border-border relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
      
      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <div className="mb-16">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Built for Grid Modernization</h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Energration delivers solutions across the entire utility value chain. Compaction applies to every structured payload.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {USE_CASES.map((uc, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              viewport={{ once: true }}
              className="bg-background border border-border p-8 rounded-xl hover:border-primary/50 transition-colors group"
            >
              <div className="flex justify-between items-start mb-6">
                <h3 className="text-xl font-bold">{uc.title}</h3>
                <div className="text-right">
                  <div className="text-2xl font-mono text-primary font-bold">{uc.metric}</div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">{uc.label}</div>
                </div>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                {uc.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
