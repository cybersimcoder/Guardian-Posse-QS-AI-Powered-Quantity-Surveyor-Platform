import { motion } from 'framer-motion';
import { Server, Cpu, Radio, Database, ArrowRight, Network } from 'lucide-react';

const SOURCES = [
  { title: 'Facility systems', items: ['Power', 'Cooling', 'BMS'] },
  { title: 'IT systems', items: ['Servers', 'Network', 'Storage'] },
  { title: 'Security / Access', items: ['Logs', 'Events', 'Camera metadata'] },
];

const COLLECTORS = ['Syslog', 'SNMP', 'MQTT', 'API'];
const TRANSPORT = ['LAN', 'WAN', 'DR', 'Cloud'];
const DESTINATIONS = ['DCIM', 'SIEM', 'Storage', 'Dashboards'];

function Stage({
  icon: Icon,
  title,
  subtitle,
  chips,
  highlight = false,
}: {
  icon: typeof Server;
  title: string;
  subtitle?: string;
  chips: string[];
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-5 h-full flex flex-col gap-3 backdrop-blur ${
        highlight
          ? 'bg-primary/10 border-primary shadow-[0_0_30px_rgba(212,255,0,0.12)]'
          : 'bg-card/60 border-border'
      }`}
    >
      <div className="flex items-center gap-2">
        <Icon className={`w-4 h-4 ${highlight ? 'text-primary' : 'text-foreground/80'}`} />
        <span
          className={`text-[11px] font-mono uppercase tracking-widest ${
            highlight ? 'text-primary' : 'text-muted-foreground'
          }`}
        >
          {title}
        </span>
      </div>
      {subtitle && (
        <div className={`text-sm font-semibold ${highlight ? 'text-primary' : 'text-foreground'}`}>
          {subtitle}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 mt-auto">
        {chips.map((c) => (
          <span
            key={c}
            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
              highlight
                ? 'border-primary/40 text-primary bg-primary/5'
                : 'border-border text-foreground/80 bg-background/40'
            }`}
          >
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

function Arrow({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-2 shrink-0">
      <ArrowRight className="w-5 h-5 text-primary" />
      {label && (
        <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
      )}
    </div>
  );
}

export function DCPipeline() {
  return (
    <section className="py-24 bg-background relative overflow-hidden" id="dc-pipeline">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
      <div className="container mx-auto px-6 max-w-7xl relative z-10">
        <div className="mb-16 max-w-3xl">
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1 rounded-full border border-primary/30 bg-primary/5">
            <span className="text-[10px] font-mono uppercase tracking-widest text-primary">
              Data Center Strategy
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-4">
            One package: power, cooling, fiber, <span className="text-primary">data efficiency</span>.
          </h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            Energration designs the data-center readiness layer as a single commercial package — not
            separate engineering silos. AtomBeam's Neurpac encode/decode pair sits in-line between
            collectors and destinations, compacting structured telemetry by 4× typical without
            touching the applications above or the transport below.
          </p>
        </div>

        {/* Sources row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
          {SOURCES.map((s) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4 }}
            >
              <Stage icon={Server} title="Source" subtitle={s.title} chips={s.items} />
            </motion.div>
          ))}
        </div>

        {/* Pipeline row */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="flex flex-col lg:flex-row items-stretch gap-3 lg:gap-0"
        >
          <div className="flex-1">
            <Stage icon={Radio} title="Collectors" subtitle="Ingest" chips={COLLECTORS} />
          </div>
          <Arrow />
          <div className="flex-1">
            <Stage
              icon={Cpu}
              title="Neurpac Encoder"
              subtitle="Data → codewords"
              chips={['ML codebook', '~4× typical', 'In-line']}
              highlight
            />
          </div>
          <Arrow label="compacted" />
          <div className="flex-1">
            <Stage icon={Network} title="Transport" subtitle="LAN · WAN · DR · Cloud" chips={TRANSPORT} />
          </div>
          <Arrow label="compacted" />
          <div className="flex-1">
            <Stage
              icon={Cpu}
              title="Neurpac Decoder"
              subtitle="Restore usable data"
              chips={['Bit-exact', 'Sub-ms', 'In-line']}
              highlight
            />
          </div>
          <Arrow />
          <div className="flex-1">
            <Stage icon={Database} title="Ops destinations" subtitle="Tools of record" chips={DESTINATIONS} />
          </div>
        </motion.div>

        <p className="text-xs font-mono text-muted-foreground mt-6 max-w-3xl">
          Note: applications above the collector and storage below the decoder see identical
          payloads. Compaction is fully transparent — no schema rewrites, no re-tooling of
          downstream DCIM / SIEM / dashboards.
        </p>
      </div>
    </section>
  );
}
