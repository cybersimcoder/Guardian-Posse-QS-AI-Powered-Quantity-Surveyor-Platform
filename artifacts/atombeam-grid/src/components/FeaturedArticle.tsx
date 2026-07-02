import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Gauge, Radio, ServerCog, ShieldCheck } from 'lucide-react';

const ATOMBEAM_URL = 'https://www.atombeamtech.com/';
const ENERGRATION_URL = 'https://energration.com';

const PROBLEMS = [
  {
    icon: Gauge,
    title: 'Grid modernization without a backhaul rebuild',
    body: "AMI, DERMS, and SCADA traffic is outgrowing networks that were never designed for it. NeurPac compaction lets utilities push far more telemetry over the links they already own — Energration handles the integration into the live grid.",
  },
  {
    icon: Radio,
    title: 'More mission data over contested RF',
    body: 'Bandwidth-denied and satellite links cap how much can move. Stateless, per-packet compaction multiplies effective throughput on the same RF — delivered into defense and remote-edge networks rather than left on a bench.',
  },
  {
    icon: ServerCog,
    title: 'Data-center readiness for the compute buildout',
    body: 'The cost of moving data is becoming the constraint on modern compute. Software-only compaction cuts what has to traverse the network — paired with Energration’s delivery-layer engineering for the sites that have to be ready first.',
  },
  {
    icon: ShieldCheck,
    title: 'Compaction and security in one pass',
    body: 'AtomBeam reports that NeurPac compacts and encrypts in a single Data-as-Codewords operation. Guardian Posse™ adds a verification gate at the decode boundary so the savings never come at the cost of trust in the bytes.',
  },
];

export function FeaturedArticle() {
  const reduce = useReducedMotion();
  return (
    <section id="featured" className="py-24 bg-background border-t border-border relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10" />
      <motion.div
        aria-hidden
        className="absolute top-0 right-1/4 w-[40rem] h-64 bg-primary/5 blur-[140px] pointer-events-none"
        animate={reduce ? undefined : { opacity: [0.5, 1, 0.5], scale: [1, 1.1, 1], x: [0, 30, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        {/* Eyebrow + honesty framing */}
        <div className="flex flex-wrap items-center gap-3 mb-8">
          <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
            Featured · A joint perspective
          </span>
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
            Value proposition — not an announcement
          </span>
        </div>

        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-3xl md:text-5xl font-bold mb-6 max-w-3xl leading-tight"
        >
          The data is exploding.<br />The networks aren’t.
        </motion.h2>

        <p className="text-muted-foreground text-lg leading-relaxed max-w-3xl mb-6">
          AtomBeam frames the problem plainly on{' '}
          <a href={ATOMBEAM_URL} target="_blank" rel="noreferrer" className="text-foreground font-medium underline decoration-primary/40 underline-offset-4 hover:decoration-primary transition-colors">
            atombeamtech.com
          </a>
          : <em className="not-italic text-foreground/90">data grows, networks don’t have to.</em> Their{' '}
          <span className="text-foreground/90 font-medium">NeurPac</span> “Data-as-Codewords” technology — by AtomBeam’s
          own published figures — cuts roughly <span className="text-foreground/90 font-medium">75% of the data</span>,
          delivers about <span className="text-foreground/90 font-medium">4× more bandwidth</span>, and requires
          <span className="text-foreground/90 font-medium"> zero hardware changes</span>, compacting and encrypting in a
          single real-time operation. It is the physics layer for moving more over the links that already exist.
        </p>

        <p className="text-muted-foreground text-lg leading-relaxed max-w-3xl mb-10">
          Great physics still has to reach the field. That is where{' '}
          <a href={ENERGRATION_URL} target="_blank" rel="noreferrer" className="text-foreground font-medium underline decoration-primary/40 underline-offset-4 hover:decoration-primary transition-colors">
            Energration
          </a>{' '}
          comes in — delivery centers across four continents and a 95% on-time, on-budget record turning a codebook into
          a deployed grid integration. And <span className="text-foreground/90 font-medium">Guardian Posse™</span> brings the
          verification discipline that keeps a smaller, faster wire format trustworthy. Three roles, one idea:
          move more data, prove every byte, and don’t make anyone rebuild their network to do it.
        </p>

        {/* Problems we can solve together */}
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-5 border-l-2 border-primary pl-3">
          Key problems we could solve as a team
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-12">
          {PROBLEMS.map((p, i) => (
            <motion.div
              key={p.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.06 }}
              whileHover={reduce ? undefined : { y: -4 }}
              className="group border border-border bg-card rounded-xl p-6 hover:border-primary/30 hover:shadow-[0_0_30px_-12px_rgba(0,229,255,0.35)] transition-all"
            >
              <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-hover:rotate-0">
                <p.icon className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-bold text-foreground mb-2">{p.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{p.body}</p>
            </motion.div>
          ))}
        </div>

        {/* Deeplinks */}
        <div className="flex flex-col sm:flex-row items-stretch gap-4">
          <a
            href={ATOMBEAM_URL}
            target="_blank" rel="noreferrer"
            className="group flex-1 flex items-center justify-between gap-4 border border-border bg-card rounded-xl px-6 py-5 hover:border-primary/40 hover:bg-card/80 transition-all"
          >
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Explore the technology</div>
              <div className="font-bold text-foreground">AtomBeam — atombeamtech.com</div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
          </a>
          <a
            href={ENERGRATION_URL}
            target="_blank" rel="noreferrer"
            className="group flex-1 flex items-center justify-between gap-4 border border-border bg-card rounded-xl px-6 py-5 hover:border-primary/40 hover:bg-card/80 transition-all"
          >
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">See how it gets delivered</div>
              <div className="font-bold text-foreground">Energration — energration.com</div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
          </a>
        </div>

        <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed mt-8 max-w-3xl">
          Note: this is a forward-looking value proposition — not a press release or formal announcement. No joint
          statement, milestone, or commercial terms have been published yet; this lays out the case for working as a
          team. AtomBeam performance figures (≈75% reduction, ≈4× bandwidth, zero hardware changes) are AtomBeam’s own
          published claims; verify against your payloads before relying on them.
        </p>
      </div>
    </section>
  );
}
