import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Gauge, Activity, ShieldCheck, Cpu, FileBadge, ArrowUpRight } from 'lucide-react';
import { Link } from 'wouter';

function useCountUp(target: number, decimals: number, active: boolean, duration = 1400) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(target * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [active, target, duration]);
  return val.toFixed(decimals);
}

type Metric = {
  icon: LucideIcon;
  prefix?: string;
  to: number;
  decimals: number;
  suffix: string;
  label: string;
  sub: string;
};

const METRICS: Metric[] = [
  {
    icon: Gauge,
    prefix: '3.2 – ',
    to: 12.6,
    decimals: 1,
    suffix: '×',
    label: 'Added bandwidth · peak of 9 SDA scenarios',
    sub: 'Full SDA spread 68.6 – 92.1% reduction (Link 16: 7 – 9×) · 100% lossless, bit-exact',
  },
  {
    icon: Activity,
    to: 58,
    decimals: 0,
    suffix: '%',
    label: 'JREAP sample reduction',
    sub: '2×+ bandwidth · separate L3Harris Link 16 / JREAP PCAP, 1,465 packets (30 – 450 B)',
  },
  {
    icon: ShieldCheck,
    to: 100,
    decimals: 0,
    suffix: '%',
    label: 'Data delivery restored',
    sub: 'Remote-edge telemetry · 9.5 → 2.8 MB/min (~70% reduction)',
  },
  {
    icon: Cpu,
    prefix: '~',
    to: 1,
    decimals: 0,
    suffix: ' ms',
    label: 'Encode / decode on MCU',
    sub: 'Microsecond-class on capable silicon · stateless, zero protocol change',
  },
  {
    icon: FileBadge,
    prefix: '~',
    to: 70,
    decimals: 0,
    suffix: '',
    label: 'Issued U.S. patents',
    sub: '110+ pending · codebook & asymmetric dual-codebook estate',
  },
];

function MetricValue({ metric, active }: { metric: Metric; active: boolean }) {
  const value = useCountUp(metric.to, metric.decimals, active);
  return (
    <div className="font-mono text-4xl md:text-5xl font-bold text-primary tracking-tight tabular-nums">
      {metric.prefix}
      {value}
      {metric.suffix}
    </div>
  );
}

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
};
const item = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } },
};

export function ProofMetrics() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const headline = useCountUp(12.6, 1, inView);

  return (
    <section
      ref={ref}
      id="proof"
      className="py-12 bg-background border-t border-border relative overflow-hidden"
    >
      <div className="absolute inset-0 bg-grid opacity-[0.12]" />
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[760px] h-[420px] bg-primary/5 blur-[150px] rounded-full pointer-events-none" />

      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl"
        >
          <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
            Defense-Validated Performance
          </div>
          <h2 className="text-3xl md:text-5xl font-bold leading-[1.05] mb-6">
            Up to{' '}
            <span className="text-gradient-volt italic font-serif tabular-nums">
              {headline}×
            </span>{' '}
            more data over the same denied link.
          </h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            These are not modeled best-cases — they are the harder numbers from defense
            evaluation and field telemetry: 100%-lossless SDA testing, a Link&nbsp;16 / JREAP
            packet capture, and a bandwidth-starved remote-edge deployment. Across nine SDA
            scenarios the measured spread is{' '}
            <span className="text-foreground font-semibold">3.2&nbsp;–&nbsp;12.6×</span>{' '}
            (68.6&nbsp;–&nbsp;92.1% reduction); Link&nbsp;16 alone runs 7&nbsp;–&nbsp;9×. The
            program target is <span className="text-foreground font-semibold">≥&nbsp;8×</span>{' '}
            under ≥10% loss and active jamming — bit-exact, every packet.
          </p>
        </motion.div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-60px' }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-12"
        >
          {METRICS.map((m) => {
            const Icon = m.icon;
            return (
              <motion.div
                key={m.label}
                variants={item}
                className="group border border-border bg-card/40 rounded-xl p-6 backdrop-blur-sm hover:border-primary/50 transition-colors relative overflow-hidden"
              >
                <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="flex items-center justify-between mb-4">
                  <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    {m.label}
                  </div>
                  <Icon className="w-4 h-4 text-primary/92" />
                </div>
                <MetricValue metric={m} active={inView} />
                <div className="text-xs font-mono text-muted-foreground mt-3 leading-relaxed">
                  {m.sub}
                </div>
              </motion.div>
            );
          })}

          <motion.div
            variants={item}
            className="border border-primary/30 bg-primary/[0.04] rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-primary mb-3">
                Raw → Assured throughput
              </div>
              <p className="text-sm text-foreground/90 leading-relaxed">
                Throughput only matters if autonomy can trust it. A prototype edge gate runs a
                deterministic integrity check — measured sub-millisecond on commodity hardware,
                on synthetic telemetry — before a payload is acted on.
              </p>
            </div>
            <Link
              href="/verigate-pi-testbed"
              className="mt-5 inline-flex items-center gap-2 text-primary font-bold uppercase tracking-wide text-sm hover:gap-3 transition-all"
            >
              See the verification testbed <ArrowUpRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </motion.div>

        <p className="mt-8 text-xs font-mono text-muted-foreground leading-relaxed max-w-4xl">
          Throughput, latency, and patent figures are Guardian Posse-reported — from 100%-lossless SDA
          testing, an L3Harris Link&nbsp;16 / JREAP packet capture, and remote-edge telemetry —
          and have not yet been independently re-measured by the team; independent re-measurement
          under instrumented, adversarial conditions is the first phase of the proposed DARPA DSO
          program. The edge verification gate is a <span className="text-foreground/93">prototype</span>{' '}
          measured on synthetic telemetry and commodity hardware — a measured-on-host figure, not a
          fielded &lt;1&nbsp;ms real-time guarantee; keyed codeword round-trip attestation (CRTA) is
          built and runs end-to-end on synthetic codewords with a co-located demo key — real per-link
          keys and encoder-side integration remain future work. The PCM codec is not represented as flight-critical, deterministic,
          RTOS-certified, or safety-certified in any vertical without separate written validation per
          deployment.
        </p>
      </div>
    </section>
  );
}
