import { motion } from 'framer-motion';
import {
  Anchor,
  Radio,
  Satellite,
  Network,
  ShieldCheck,
  ArrowUpRight,
  CircleDot,
} from 'lucide-react';

type Tier = 'evidenced' | 'principle' | 'dependency';

const TIER: Record<Tier, { label: string; dot: string; chip: string }> = {
  evidenced: {
    label: 'Evidenced baseline',
    dot: 'text-primary',
    chip: 'border-primary/40 text-primary bg-primary/5',
  },
  principle: {
    label: 'Compatible in principle',
    dot: 'text-amber-300',
    chip: 'border-amber-300/40 text-amber-300 bg-amber-300/5',
  },
  dependency: {
    label: 'Transition path · not started',
    dot: 'text-sky-300',
    chip: 'border-sky-300/40 text-sky-300 bg-sky-300/5',
  },
};

type Action = {
  tag: string;
  icon: typeof Radio;
  tier: Tier;
  title: string;
  body: React.ReactNode;
  honest: React.ReactNode;
};

const ACTIONS: Action[] = [
  {
    tag: 'Action 1',
    icon: Radio,
    tier: 'evidenced',
    title: 'J-series (Link 16 / TADIL-J) benchmarking',
    body: (
      <>
        Not a cold start. A Link 16 / JREAP sample (L3Harris PCAP, 1,465 packets)
        compacted <strong>~58% (2×+ bandwidth)</strong>, and the SDA Link 16 test
        scenario reached <strong>86–89%</strong> (AtomBeam-disclosed; SDA contract
        expanded). The benchmark methodology can run immediately on synthetic
        surrogate frames.
      </>
    ),
    honest: (
      <>
        Both figures are <strong>AtomBeam-reported</strong> (as cited in the
        NEURPAC-DEFEND abstract; no independent government test report is presented
        here), not yet re-measured by our team, and the harness currently runs{' '}
        <strong>synthetic Link-16-class surrogate frames</strong>. A PMW 160-grade
        benchmark needs real J-series captures (GFE).
      </>
    ),
  },
  {
    tag: 'Action 3',
    icon: Satellite,
    tier: 'principle',
    title: 'SATCOM / NMT / SubHDR inline compatibility',
    body: (
      <>
        NeurPac operates <strong>inside the payload layer with zero waveform or
        radio change</strong> — it rides <em>above</em> NMT and SubHDR rather than
        touching them, so it is terminal-agnostic by construction. That makes inline
        compatibility architecturally sound.
      </>
    ),
    honest: (
      <>
        There is <strong>no NMT or SubHDR integration or bench test on record</strong>.
        This is a feasibility position — &ldquo;designed to be terminal-transparent,&rdquo;
        not a demonstrated result against those specific terminals.
      </>
    ),
  },
  {
    tag: 'CANES',
    icon: Network,
    tier: 'dependency',
    title: 'CANES baseline integration via NIWC Atlantic NIEF',
    body: (
      <>
        Because the encoder/decoder is <strong>payload-layer software</strong>, it can
        host on CANES infrastructure. NIWC Atlantic&rsquo;s NIEF is the natural
        lab-integration route toward a CANES baseline.
      </>
    ),
    honest: (
      <>
        Nothing here is built or scoped beyond feasibility. CANES baseline integration
        is a formal <strong>NIEF lab-integration + RMF / accreditation</strong> effort
        that depends on sponsorship and facility access.
      </>
    ),
  },
];

export function MaritimeReadiness() {
  return (
    <section id="maritime" className="py-24 bg-background border-t border-border relative overflow-hidden scroll-mt-20">
      <div className="absolute top-0 left-0 w-[600px] h-[600px] bg-primary/5 blur-[140px] rounded-full pointer-events-none" />

      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
            <Anchor className="w-4 h-4" /> Maritime C4ISR · NIWC Pacific / Atlantic · PMW 160
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-6 leading-[1.05]">
            Built for the{' '}
            <span className="text-gradient-volt italic font-serif">contested maritime edge.</span>
          </h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            A stated NIWC mission maps cleanly onto the NeurPac transport primitive — but
            we keep an explicit line between what is <strong>measured</strong>, what is{' '}
            <strong>supported in principle</strong>, and what is a{' '}
            <strong>programmatic dependency</strong>. Nothing below is claimed as
            demonstrated maritime-terminal compatibility.
          </p>
        </div>

        {/* Tier legend */}
        <div className="flex flex-wrap gap-3 mb-10">
          {(Object.keys(TIER) as Tier[]).map((t) => (
            <span
              key={t}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-mono uppercase tracking-widest ${TIER[t].chip}`}
            >
              <CircleDot className={`w-3 h-3 ${TIER[t].dot}`} /> {TIER[t].label}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {ACTIONS.map((a, i) => {
            const Icon = a.icon;
            return (
              <motion.div
                key={a.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.08 }}
                className="flex flex-col border border-border bg-card/40 rounded-xl p-6 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="inline-flex items-center gap-2 text-foreground">
                    <Icon className="w-5 h-5 text-primary" />
                    <span className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
                      {a.tag}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono uppercase tracking-widest ${TIER[a.tier].chip}`}
                  >
                    <CircleDot className={`w-2.5 h-2.5 ${TIER[a.tier].dot}`} />
                    {TIER[a.tier].label}
                  </span>
                </div>

                <h3 className="text-lg font-bold mb-3 leading-snug">{a.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mb-5">{a.body}</p>

                <div className="mt-auto pt-4 border-t border-border/60">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
                    Honest boundary
                  </div>
                  <p className="text-xs text-muted-foreground/90 leading-relaxed">{a.honest}</p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Sponsorship dependency band */}
        <div className="mt-10 border border-border bg-card/40 rounded-xl p-6 md:p-8 backdrop-blur-sm flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <span className="font-mono text-xs uppercase tracking-widest text-foreground">
              PMW 160 sponsorship
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            PMW 160 is the enabling dependency: it unlocks the real J-series data, the
            terminal benches, and the NIEF path. <strong>Action 1</strong> is the item we
            can move on now (methodology plus existing samples); <strong>Action 3</strong>{' '}
            and the <strong>CANES / NIEF</strong> route are honest feasibility-and-dependency
            positions, consistent with the NEURPAC-DEFEND transition framing — proposed,
            requiring government-furnished data, SME review, and platform access.
          </p>
          <a
            href="/verigate"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-xs shrink-0"
          >
            Verification gate <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>

        <p className="mt-4 text-[11px] font-mono text-muted-foreground leading-relaxed max-w-4xl">
          Program names (NIWC Pacific / Atlantic, NMT, SubHDR, CANES, NIEF, PMW 160) denote
          alignment targets, not endorsements or in-place integrations. Throughput figures
          are AtomBeam-disclosed; maritime-terminal compatibility is not represented as
          tested or certified absent separate written validation per deployment.
        </p>
      </div>
    </section>
  );
}
