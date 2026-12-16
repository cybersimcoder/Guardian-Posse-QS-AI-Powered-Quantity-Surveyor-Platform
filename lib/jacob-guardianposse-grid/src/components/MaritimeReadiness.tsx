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

const SEAL = {
  measured: { label: 'Measured', cls: 'border-primary/40 text-primary bg-primary/5' },
  disclosed: {
    label: 'Guardian Posse-disclosed',
    cls: 'border-amber-300/40 text-amber-300 bg-amber-300/5',
  },
  synthetic: {
    label: 'Synthetic surrogate',
    cls: 'border-amber-300/40 text-amber-300 bg-amber-300/5',
  },
  proposed: { label: 'Proposed', cls: 'border-sky-300/40 text-sky-300 bg-sky-300/5' },
  gfe: { label: 'Needs GFE', cls: 'border-sky-300/40 text-sky-300 bg-sky-300/5' },
} as const;

type SealKey = keyof typeof SEAL;

type Panel = {
  title: string;
  tone: 'synthetic' | 'dependency';
  rows: { k: string; v: string }[];
};

type Action = {
  tag: string;
  icon: typeof Radio;
  tier: Tier;
  title: string;
  body: React.ReactNode;
  seals?: SealKey[];
  panel?: Panel;
  honest: React.ReactNode;
};

const ACTIONS: Action[] = [
  {
    tag: 'Action 1',
    icon: Radio,
    tier: 'evidenced',
    title: 'J-series (Link 16 / TADIL-J) benchmarking',
    seals: ['disclosed', 'synthetic', 'gfe'],
    body: (
      <>
        Not a cold start. A Link 16 / JREAP sample (L3Harris PCAP, 1,465 packets)
        compressed <strong>~58% (2×+ bandwidth)</strong>, and the SDA Link 16 test
        scenario reached <strong>86–89%</strong> (Guardian Posse-disclosed; SDA contract
        expanded) — <em>vendor-reported, not independently reproduced</em>. Our
        harness exercises the methodology now on a{' '}
        <strong>synthetic surrogate corpus</strong> structured to resemble J-series
        traffic profiles — generic message families only, no controlled MIL-STD-6016
        word formats.
      </>
    ),
    panel: {
      title: 'Synthetic surrogate corpus',
      tone: 'synthetic',
      rows: [
        { k: 'Position / PPLI-class reports', v: 'synthetic position & identity frames' },
        { k: 'Surveillance tracks', v: 'synthetic periodic track updates' },
        { k: 'Network status / management', v: 'synthetic status & housekeeping frames' },
      ],
    },
    honest: (
      <>
        Both throughput figures are <strong>Guardian Posse-reported</strong> (as cited in the
        GP-DEFEND abstract; no independent government test report is presented
        here) and not yet re-measured by our team; the corpus above is{' '}
        <strong>synthetic</strong>, not real J-series traffic. A PMW 160-grade
        benchmark needs real J-series captures (GFE), and codebook and framing
        parameters <strong>may or may not require updates or revision</strong> as real
        captures and operational data arrive.
      </>
    ),
  },
  {
    tag: 'Action 3',
    icon: Satellite,
    tier: 'principle',
    title: 'SATCOM / NMT / SubHDR inline compatibility',
    seals: ['proposed', 'gfe'],
    body: (
      <>
        The Nucleus partner codec operates <strong>inside the payload layer with zero waveform or
        radio change</strong> — it rides <em>above</em> NMT and SubHDR rather than
        touching them, so it is terminal-agnostic by construction. That makes inline
        compatibility architecturally plausible — a design position, <em>not</em> a
        terminal test result.
      </>
    ),
    panel: {
      title: 'Evidence preconditions',
      tone: 'dependency',
      rows: [
        { k: 'NMT interface spec / ICD', v: 'government-furnished (GFE)' },
        { k: 'SubHDR bench access', v: 'required · not yet available' },
        { k: 'Link latency / MTU profile', v: 'per-terminal · to be captured' },
        { k: 'Inline pass/fail bench run', v: 'not yet performed' },
      ],
    },
    honest: (
      <>
        There is <strong>no NMT or SubHDR integration or bench test on record</strong>.
        This is a feasibility position — &ldquo;designed to be terminal-transparent,&rdquo;
        not a demonstrated result against those specific terminals. The boundary above
        <strong> may or may not require updates or revision</strong> once real terminal
        interfaces and bench data are available.
      </>
    ),
  },
  {
    tag: 'CANES',
    icon: Network,
    tier: 'dependency',
    title: 'CANES baseline integration via NIWC Atlantic NIEF',
    seals: ['proposed', 'gfe'],
    body: (
      <>
        Because the encoder/decoder is <strong>payload-layer software</strong>, it can
        host on CANES infrastructure. NIWC Atlantic&rsquo;s NIEF is the natural
        lab-integration route toward a CANES baseline — a stated path, with{' '}
        <em>no work started</em>.
      </>
    ),
    panel: {
      title: 'Transition preconditions',
      tone: 'dependency',
      rows: [
        { k: 'PMW 160 sponsorship', v: 'enabling dependency' },
        { k: 'NIWC Atlantic NIEF lab access', v: 'lab-integration route' },
        { k: 'RMF / accreditation (ATO)', v: 'required before baseline' },
        { k: 'GFE traffic profiles', v: 'to be furnished' },
      ],
    },
    honest: (
      <>
        Nothing here is built or scoped beyond feasibility. CANES baseline integration
        is a formal <strong>NIEF lab-integration + RMF / accreditation</strong> effort
        that depends on sponsorship and facility access. The path above{' '}
        <strong>may or may not require updates or revision</strong> as the program is
        scoped.
      </>
    ),
  },
];

export function MaritimeReadiness() {
  return (
    <section id="maritime" className="py-12 bg-background border-t border-border relative overflow-hidden scroll-mt-20">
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
          <p className="text-foreground/85 text-xl leading-relaxed">
            A stated NIWC mission maps cleanly onto the Nucleus transport primitive — but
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
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-mono uppercase tracking-widest ${TIER[t].chip}`}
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
                    <span className="text-xs font-mono uppercase tracking-widest text-foreground/90">
                      {a.tag}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-mono uppercase tracking-widest ${TIER[a.tier].chip}`}
                  >
                    <CircleDot className={`w-2.5 h-2.5 ${TIER[a.tier].dot}`} />
                    {TIER[a.tier].label}
                  </span>
                </div>

                <h3 className="text-lg font-bold mb-3 leading-snug">{a.title}</h3>

                {a.seals && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {a.seals.map((s) => (
                      <span
                        key={s}
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-mono uppercase tracking-widest ${SEAL[s].cls}`}
                      >
                        {SEAL[s].label}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-base text-foreground/85 leading-relaxed mb-5">{a.body}</p>

                {a.panel && (
                  <div className="mb-5 border border-border/60 rounded-lg divide-y divide-border/60">
                    <div className="px-3 py-2 text-xs font-mono uppercase tracking-widest text-foreground/90">
                      {a.panel.title}
                    </div>
                    {a.panel.rows.map((r) => (
                      <div key={r.k} className="px-3 py-2 flex items-start justify-between gap-3">
                        <span className="text-sm text-foreground leading-snug">{r.k}</span>
                        <span
                          className={`text-xs font-mono text-right leading-snug shrink-0 max-w-[55%] ${
                            a.panel!.tone === 'synthetic' ? 'text-amber-300' : 'text-sky-300'
                          }`}
                        >
                          {r.v}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-4 border-t border-border/60">
                  <div className="text-xs font-mono uppercase tracking-widest text-foreground/90 mb-2">
                    Honest boundary
                  </div>
                  <p className="text-sm text-foreground/93 leading-relaxed">{a.honest}</p>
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
          <p className="text-base text-foreground/85 leading-relaxed">
            PMW 160 is the enabling dependency: it unlocks the real J-series data, the
            terminal benches, and the NIEF path. <strong>Action 1</strong> is the item we
            can move on now (methodology plus existing samples); <strong>Action 3</strong>{' '}
            and the <strong>CANES / NIEF</strong> route are honest feasibility-and-dependency
            positions, consistent with the GP-DEFEND transition framing — proposed,
            requiring government-furnished data, SME review, and platform access.
          </p>
          <a
            href={`${import.meta.env.BASE_URL}verigate-pi-testbed`}
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-xs shrink-0"
          >
            VeriGate testbed <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>

        <p className="mt-4 text-xs font-mono text-foreground/90 leading-relaxed max-w-4xl">
          Program names (NIWC Pacific / Atlantic, NMT, SubHDR, CANES, NIEF, PMW 160) denote
          alignment targets, not endorsements or in-place integrations. Throughput figures
          are Guardian Posse-disclosed; maritime-terminal compatibility is not represented as
          tested or certified absent separate written validation per deployment.
        </p>
      </div>
    </section>
  );
}
